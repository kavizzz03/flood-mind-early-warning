import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export const dynamic = 'force-dynamic';

interface AskFlowBody {
  question?: string;
  riverKey?: string;
  riverName?: string;
  stationName?: string | null;
  sectionName?: string;
  locale?: string;
  previousInteractionId?: string | null;
}

function resolveBackendBase(): string {
  const raw =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    (process.env.BACKEND_URL ? `${process.env.BACKEND_URL.replace(/\/$/, '')}/api` : '') ||
    'http://127.0.0.1:8000/api';
  return raw.replace(/\/$/, '');
}

async function fetchBackendJson(path: string): Promise<unknown> {
  const url = `${resolveBackendBase()}/${path}`;
  const res = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Backend responded with ${res.status}`);
  }
  return res.json();
}

async function executeFloodMindTool(
  name: string,
  args: Record<string, unknown> | undefined,
  defaultRiverKey: string
): Promise<string> {
  const riverKey =
    typeof args?.river_key === 'string' && args.river_key.trim()
      ? args.river_key.trim().toLowerCase()
      : defaultRiverKey;

  try {
    if (name === 'get_river_stations') {
      const data = await fetchBackendJson(`stations?river=${encodeURIComponent(riverKey)}`);
      return JSON.stringify({ river_key: riverKey, stations: data });
    }
    if (name === 'get_river_predictions') {
      const data = await fetchBackendJson(`predictions?river=${encodeURIComponent(riverKey)}`);
      return JSON.stringify({ river_key: riverKey, predictions: data });
    }
    return JSON.stringify({ error: `Unknown tool: ${name}` });
  } catch (err) {
    return JSON.stringify({
      error: 'Live telemetry backend is currently unreachable',
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

const FLOODMIND_TOOLS = [
  {
    type: 'function' as const,
    name: 'get_river_stations',
    description:
      'Fetches live water levels (in meters), flood thresholds (minor, major, critical), alert status, and last recorded timestamps for all gauging stations on a Sri Lankan river.',
    parameters: {
      type: 'object',
      properties: {
        river_key: {
          type: 'string',
          description: 'River key such as kelani, kalu, mahaweli, or nilwala.',
        },
      },
      required: ['river_key'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_river_predictions',
    description:
      'Fetches 4-day predicted water levels, projected rainfall (mm), and model flood risk classifications for stations on a Sri Lankan river.',
    parameters: {
      type: 'object',
      properties: {
        river_key: {
          type: 'string',
          description: 'River key such as kelani, kalu, mahaweli, or nilwala.',
        },
      },
      required: ['river_key'],
    },
  },
];

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

  let body: AskFlowBody;
  try {
    body = (await req.json()) as AskFlowBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const question = body.question?.trim();
  if (!question) {
    return NextResponse.json({ error: 'Question is required' }, { status: 400 });
  }

  if (!apiKey) {
    return NextResponse.json({ fallback: true, reason: 'missing_api_key' }, { status: 200 });
  }

  const riverKey = (body.riverKey || 'kelani').toLowerCase();
  const riverName = body.riverName || 'Selected River';
  const stationName = body.stationName || null;
  const sectionName = body.sectionName || 'Dashboard';
  const locale = body.locale || 'en';
  const previousInteractionId = body.previousInteractionId || undefined;
  const target = stationName ? `${stationName} on ${riverName}` : riverName;

  const languageRule =
    locale === 'si'
      ? 'STRICT LANGUAGE RULE: You MUST respond strictly in natural, pure Sinhala script (සිංහල). Do NOT mix English sentences or switch back to English. Understand Sinhala, Singlish (Sinhala typed in Latin letters like "kohomada", "wathura mattama kiyada"), English, and Tamil inputs, and always answer in clean Sinhala.'
      : locale === 'ta'
        ? 'STRICT LANGUAGE RULE: You MUST respond strictly in natural, pure Tamil script (தமிழ்). Do NOT mix English sentences or switch back to English. Understand Tamil, Tanglish (Tamil typed in Latin letters like "epdi irukinga", "tanni level enna"), English, and Sinhala inputs, and always answer in clean Tamil.'
        : 'STRICT LANGUAGE RULE: Respond in clear, plain English by default without mixing languages. HOWEVER, Sri Lankan users often type Sinhala in Latin letters (Singlish, e.g. "kohomada", "wathura mattama kiyada") or Tamil in Latin letters (Tanglish, e.g. "tanni level enna", "vellam varuma"). If the user writes in Singlish, understand them and respond warmly in natural Singlish (or clear Sinhala). If the user writes in Tanglish, understand them and respond warmly in natural Tanglish (or clear Tamil).';

  const systemInstruction = [
    'You are Flow, the friendly, helpful public flood-monitoring assistant for FloodMind Sri Lanka. When asked your name, simply say your name is Flow.',
    `The user is currently viewing the "${sectionName}" section for ${target} (river_key="${riverKey}").`,
    languageRule,
    'Respond warmly and briefly to greetings and small talk (such as "hi", "hello", "ayubowan", "kohomada", "vanakkam", "thanks") WITHOUT calling any tools.',
    'Keep answers concise (2-5 sentences), calm, and easy for non-technical citizens to understand.',
    'Only call get_river_stations or get_river_predictions when the user specifically asks about live water levels, station status, thresholds, or upcoming forecasts.',
    'STRICT SAFETY & ML RESTRICTION RULES:',
    '- NEVER run, execute, trigger, initialize, train, or claim to run the Machine Learning (ML) model or inference pipeline. You only read existing station telemetry and already-stored forecasts.',
    '- If a user asks you to run/trigger/retrain the ML forecast model, politely explain that you cannot run or trigger ML models and can only share the latest recorded readings and stored forecast data.',
    '- NEVER invent or guess live water levels, rainfall figures, or sensor readings. If the tool returns an error or missing data, clearly tell the user live telemetry is currently unavailable.',
    '- NEVER present AI responses or model predictions as official government warnings.',
    '- For emergencies, always mention Sri Lanka Disaster Management Centre (DMC) 117 and Suwasariya Ambulance 1990.',
  ].join('\n');

  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 15_000 } });
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      try {
        // Turn 1: Stream response or collect tool calls (minimal thinking for low-latency chat)
        const firstStream = await ai.interactions.create({
          model,
          input: question,
          system_instruction: systemInstruction,
          tools: FLOODMIND_TOOLS,
          generation_config: {
            thinking_level: 'minimal',
            temperature: 0.3,
            max_output_tokens: 350,
          },
          ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
          stream: true,
        });

        let interactionId: string | null = null;
        let streamedAnyText = false;
        const toolCalls: Array<{ id: string; name: string; arguments?: Record<string, unknown> }> = [];

        for await (const event of firstStream) {
          if (event.event_type === 'error') {
            console.error('[ask-flow] Gemini stream error event:', event);
            break;
          } else if (event.event_type === 'interaction.created' && event.interaction?.id) {
            interactionId = event.interaction.id;
          } else if (event.event_type === 'interaction.completed' && event.interaction) {
            interactionId = event.interaction.id ?? interactionId;
            const steps = event.interaction.steps ?? [];
            for (const step of steps) {
              if (step.type === 'function_call' && step.id && step.name) {
                toolCalls.push({
                  id: step.id,
                  name: step.name,
                  arguments: (step.arguments as Record<string, unknown> | undefined) ?? {},
                });
              }
            }
          } else if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
            const chunk = event.delta.text ?? '';
            if (chunk) {
              streamedAnyText = true;
              send({ type: 'delta', text: chunk });
            }
          }
        }

        // Turn 2: If Gemini requested live FloodMind telemetry tools, execute them and stream the grounded answer
        if (toolCalls.length > 0 && interactionId) {
          send({ type: 'status', text: `Checking live ${riverName} data…` });

          const toolInputs = await Promise.all(
            toolCalls.map(async (tc) => ({
              type: 'function_result' as const,
              name: tc.name,
              call_id: tc.id,
              result: await executeFloodMindTool(tc.name, tc.arguments, riverKey),
            }))
          );

          const secondStream = await ai.interactions.create({
            model,
            previous_interaction_id: interactionId,
            system_instruction: systemInstruction,
            generation_config: {
              thinking_level: 'minimal',
              temperature: 0.3,
              max_output_tokens: 350,
            },
            input: toolInputs,
            stream: true,
          });

          for await (const event of secondStream) {
            if (event.event_type === 'error') {
              console.error('[ask-flow] Gemini follow-up stream error event:', event);
              break;
            } else if (event.event_type === 'interaction.completed' && event.interaction?.id) {
              interactionId = event.interaction.id;
            } else if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
              const chunk = event.delta.text ?? '';
              if (chunk) {
                streamedAnyText = true;
                send({ type: 'delta', text: chunk });
              }
            }
          }
        }

        if (!streamedAnyText) {
          send({ type: 'fallback', reason: 'empty_stream' });
        } else {
          send({ type: 'done', interactionId, model });
        }
      } catch (err) {
        console.error('[ask-flow] Error:', err);
        send({
          type: 'fallback',
          reason: err instanceof Error ? err.message : 'stream_error',
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
