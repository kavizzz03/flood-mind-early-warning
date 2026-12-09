/**
 * Provider-agnostic LLM client for i18n translation and validation.
 * Supports:
 *   - TRANSLATE_PROVIDER=gemini (default) -> uses GEMINI_API_KEY or GOOGLE_API_KEY
 *   - TRANSLATE_PROVIDER=anthropic        -> uses ANTHROPIC_API_KEY
 * Supports separate review provider/model via REVIEW_PROVIDER / REVIEW_MODEL so
 * back-translation and naturalness checks use a DIFFERENT model when available.
 */

export type ProviderName = 'gemini' | 'anthropic';

export interface ModelConfig {
  provider: ProviderName;
  model: string;
  apiKey: string;
}

const DEFAULT_TRANSLATE_MODELS: Record<ProviderName, string> = {
  gemini: 'gemini-2.5-flash',
  anthropic: 'claude-sonnet-5-5',
};

const DEFAULT_REVIEW_MODELS: Record<ProviderName, string> = {
  gemini: 'gemini-2.5-pro',
  anthropic: 'claude-3-5-haiku-latest',
};

function readApiKey(provider: ProviderName): string {
  if (provider === 'anthropic') {
    return (process.env.ANTHROPIC_API_KEY || '').trim();
  }
  return (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
}

export function resolveTranslateConfig(): ModelConfig {
  const raw = (process.env.TRANSLATE_PROVIDER || 'gemini').trim().toLowerCase();
  const provider: ProviderName = raw === 'anthropic' ? 'anthropic' : 'gemini';
  const model = (process.env.TRANSLATE_MODEL || DEFAULT_TRANSLATE_MODELS[provider]).trim();
  const apiKey = readApiKey(provider);
  return { provider, model, apiKey };
}

export function resolveReviewConfig(translator: ModelConfig): ModelConfig {
  const rawProvider = (process.env.REVIEW_PROVIDER || '').trim().toLowerCase();
  const explicitModel = (process.env.REVIEW_MODEL || '').trim();

  if (rawProvider === 'anthropic' || rawProvider === 'gemini') {
    const provider = rawProvider as ProviderName;
    const key = readApiKey(provider);
    if (key) {
      return {
        provider,
        model: explicitModel || DEFAULT_REVIEW_MODELS[provider],
        apiKey: key,
      };
    }
  }

  // Prefer the opposite provider if its API key is available
  const otherProvider: ProviderName = translator.provider === 'gemini' ? 'anthropic' : 'gemini';
  const otherKey = readApiKey(otherProvider);
  if (otherKey) {
    return {
      provider: otherProvider,
      model: explicitModel || DEFAULT_TRANSLATE_MODELS[otherProvider],
      apiKey: otherKey,
    };
  }

  // Otherwise use a different model on the same provider
  const altModel =
    explicitModel ||
    (translator.model === DEFAULT_REVIEW_MODELS[translator.provider]
      ? DEFAULT_TRANSLATE_MODELS[translator.provider]
      : DEFAULT_REVIEW_MODELS[translator.provider]);

  return {
    provider: translator.provider,
    model: altModel,
    apiKey: translator.apiKey,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export async function callLlmJson<T = Record<string, unknown>>(
  cfg: ModelConfig,
  systemPrompt: string,
  userPrompt: string,
  maxRetries = 5
): Promise<T> {
  if (!cfg.apiKey) {
    throw new Error(
      `Missing API key for provider "${cfg.provider}". Set ${
        cfg.provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY'
      } in your environment.`
    );
  }

  let lastErr: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      let rawText = '';

      if (cfg.provider === 'anthropic') {
        const res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': cfg.apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: cfg.model,
            max_tokens: 4096,
            temperature: 0.2,
            system: systemPrompt,
            messages: [{ role: 'user', content: userPrompt }],
          }),
        });

        if (res.status === 429 || res.status >= 500) {
          const body = await res.text();
          throw Object.assign(new Error(`Anthropic HTTP ${res.status}: ${body}`), { retryable: true });
        }
        if (!res.ok) {
          throw new Error(`Anthropic HTTP ${res.status}: ${await res.text()}`);
        }
        const json = (await res.json()) as { content?: Array<{ type: string; text?: string }> };
        rawText = (json.content || [])
          .filter((c) => c.type === 'text' && c.text)
          .map((c) => c.text)
          .join('\n');
      } else {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          cfg.model
        )}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
        });

        if (res.status === 429 || res.status >= 500) {
          const body = await res.text();
          throw Object.assign(new Error(`Gemini HTTP ${res.status}: ${body}`), { retryable: true });
        }
        if (!res.ok) {
          throw new Error(`Gemini HTTP ${res.status}: ${await res.text()}`);
        }
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        rawText = (json.candidates?.[0]?.content?.parts || [])
          .map((p) => p.text || '')
          .join('\n');
      }

      const cleaned = extractJsonText(rawText);
      return JSON.parse(cleaned) as T;
    } catch (err) {
      lastErr = err;
      const isRetryable = Boolean((err as { retryable?: boolean })?.retryable);
      if (!isRetryable || attempt === maxRetries) {
        break;
      }
      const delayMs = Math.min(32000, 1500 * Math.pow(2, attempt)) + Math.floor(Math.random() * 500);
      console.warn(
        `[${cfg.provider}/${cfg.model}] Retryable error on attempt ${attempt + 1}/${maxRetries}: ${
          err instanceof Error ? err.message : String(err)
        }. Waiting ${delayMs}ms...`
      );
      await sleep(delayMs);
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
