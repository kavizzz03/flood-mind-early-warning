#!/usr/bin/env node
/**
 * Natural-sounding Sinhala & Tamil localization generator for FloodMind.
 * Usage: npm run i18n:translate
 *
 * Env vars:
 *   TRANSLATE_PROVIDER = gemini (default) | anthropic
 *   TRANSLATE_MODEL    = gemini-2.5-flash (default for gemini) | claude-sonnet-5-5 (default for anthropic)
 *   GEMINI_API_KEY / GOOGLE_API_KEY / ANTHROPIC_API_KEY
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { callLlmJson, resolveTranslateConfig } from './llm-client.ts';

type Locale = 'si' | 'ta';
type Catalog = Record<string, Record<string, string>>;
type Hashes = Record<string, string>;
type Glossary = Record<string, { si: string; ta: string; needsReview?: boolean }>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MESSAGES_DIR = path.join(ROOT, 'messages');
const GLOSSARY_PATH = path.join(ROOT, 'i18n', 'glossary.json');
const REFERENCE_DIR = path.join(ROOT, 'i18n', 'reference');
const HASHES_PATH = path.join(MESSAGES_DIR, '.hashes.json');
const LOCKED_PATH = path.join(MESSAGES_DIR, '.locked.json');

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJson(filePath: string, data: unknown): void {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function buildSystemPrompt(locale: Locale): string {
  const langName = locale === 'si' ? 'Sinhala' : 'Tamil';
  return `You are a native ${langName} speaker and professional UI localizer from Sri Lanka. You are localizing a flood early-warning web app used by ordinary residents in flood-prone areas of Sri Lanka, including people with limited formal education and many on mobile phones.
Do NOT translate word for word. Understand the meaning and intent of each English string, then write it the way a Sri Lankan ${langName} speaker would naturally say it on a government or news service for the public.
Register: clear, everyday, respectful spoken-standard language. Avoid literary, archaic, or overly formal bookish words and avoid heavy Sanskritized or Indian-Tamil-specific vocabulary; use the vocabulary used in Sri Lanka. Where an English loanword is what people actually say (for example 'SMS', 'email', 'Google'), keep it or transliterate it.
Tone: warnings must sound urgent but calm, with direct imperative instructions (what to do now). Buttons and labels must be short and fit a small UI.
Keep every {placeholder}, ICU plural/select structure, HTML tag and emoji exactly unchanged. Never translate 'FloodMind'.
Use the glossary terms exactly as given. Match the style of the reference texts if provided.
Return only JSON.`;
}

function getUiContextHint(namespace: string, key: string): string {
  if (namespace === 'alerts' && key.endsWith('Sms')) {
    return 'SMS template, UCS-2 encoding, MUST be very short (target <= 70 characters, absolute max 134 characters / 2 segments)';
  }
  if (namespace === 'alerts' && key.startsWith('modal')) {
    return 'urgent flood warning modal text; calm, direct imperative instructions';
  }
  if (namespace === 'header' && !key.includes('Advice') && !key.includes('Note')) {
    return 'navigation or header button label, max ~20 characters';
  }
  if (key.endsWith('Aria')) {
    return 'screen-reader accessibility aria-label, concise';
  }
  if (key.includes('Placeholder')) {
    return 'form input placeholder, short';
  }
  if (namespace === 'emergencyKit') {
    return 'safety-critical emergency preparedness checklist item, clear action wording';
  }
  if (namespace === 'charts') {
    return 'chart axis, legend, or table header label, concise';
  }
  if (namespace === 'tools') {
    return 'compact UI control button or tooltip, max ~20 characters';
  }
  return `UI text in "${namespace}" section`;
}

function readReferenceText(locale: Locale): string {
  const refPath = path.join(REFERENCE_DIR, `${locale}.txt`);
  if (!fs.existsSync(refPath)) return '';
  return fs.readFileSync(refPath, 'utf8').trim();
}

async function main(): Promise<void> {
  const cfg = resolveTranslateConfig();
  console.log(`Translation config: provider=${cfg.provider}, model=${cfg.model}`);

  const enCatalog = readJson<Catalog>(path.join(MESSAGES_DIR, 'en.json'), {});
  const glossary = readJson<Glossary>(GLOSSARY_PATH, {});
  const hashes = readJson<Hashes>(HASHES_PATH, {});
  const locked = new Set<string>(readJson<string[]>(LOCKED_PATH, []));

  const locales: Locale[] = ['si', 'ta'];
  let totalTranslated = 0;

  for (const locale of locales) {
    const targetPath = path.join(MESSAGES_DIR, `${locale}.json`);
    const targetCatalog = readJson<Catalog>(targetPath, {});
    const refText = readReferenceText(locale);
    const systemPrompt = buildSystemPrompt(locale);

    const glossaryLines = Object.entries(glossary)
      .map(([enTerm, entry]) => `- "${enTerm}" => "${entry[locale]}"`)
      .join('\n');

    for (const [namespace, entries] of Object.entries(enCatalog)) {
      if (!targetCatalog[namespace]) targetCatalog[namespace] = {};

      const pending: Record<string, { text: string; context: string }> = {};
      for (const [key, enText] of Object.entries(entries)) {
        const fullKey = `${namespace}.${key}`;
        const hashKey = `${locale}:${fullKey}`;
        const currentHash = sha256(enText);

        if (locked.has(fullKey) || locked.has(hashKey)) {
          continue;
        }
        const existing = targetCatalog[namespace][key];
        const prevHash = hashes[hashKey];
        if (existing && prevHash === currentHash) {
          continue;
        }
        pending[key] = {
          text: enText,
          context: getUiContextHint(namespace, key),
        };
      }

      const pendingKeys = Object.keys(pending);
      if (pendingKeys.length === 0) {
        continue;
      }

      console.log(`[${locale}] Translating namespace "${namespace}" (${pendingKeys.length} keys)...`);

      const userPrompt = [
        `Namespace: ${namespace}`,
        `Target language: ${locale === 'si' ? 'Sinhala (Sri Lanka)' : 'Tamil (Sri Lanka)'}`,
        '',
        'Mandatory Glossary (use these terms consistently):',
        glossaryLines,
        ...(refText ? ['', 'Official Sri Lankan reference style examples:', refText] : []),
        '',
        'Translate each key below. Return a single JSON object mapping the exact same keys to their translated strings.',
        JSON.stringify(pending, null, 2),
      ].join('\n');

      const translatedBatch = await callLlmJson<Record<string, string>>(cfg, systemPrompt, userPrompt);

      let batchCount = 0;
      for (const key of pendingKeys) {
        const val = translatedBatch[key];
        if (typeof val === 'string' && val.trim().length > 0) {
          targetCatalog[namespace][key] = val.trim();
          hashes[`${locale}:${namespace}.${key}`] = sha256(entries[key]);
          batchCount++;
          totalTranslated++;
        } else {
          console.warn(`[${locale}] Missing key "${namespace}.${key}" in model response; will retry on next run.`);
        }
      }

      // Persist immediately after each namespace batch so a failed run can resume cleanly
      writeJson(targetPath, targetCatalog);
      writeJson(HASHES_PATH, hashes);
      console.log(`[${locale}] Saved "${namespace}" (${batchCount}/${pendingKeys.length} keys written).`);
    }
  }

  console.log(`Done. Total keys translated in this run: ${totalTranslated}`);
}

main().catch((err) => {
  console.error('Translation failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
