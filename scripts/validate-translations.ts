#!/usr/bin/env node
/**
 * Automated i18n quality validation script for FloodMind.
 * Usage: npm run i18n:validate
 *
 * Checks:
 *   1. Placeholder / ICU plural & select structure integrity (fatal -> exit non-zero)
 *   2. English leak check (fatal -> exit non-zero)
 *   3. Length ratio > 1.8x check (warning)
 *   4. SMS UCS-2 segment check on `alerts.*Sms` (>70 chars/segment or >2 segments / 134 chars)
 *   5. Back-translation + meaning rating (1-5) using a DIFFERENT LLM model when API key is set
 *   6. Naturalness rating (1-5) + single retry with feedback when <4 (respects .locked.json)
 *
 * Outputs:
 *   - i18n-review-report.md
 *   - i18n-critical-review.md (alerts + emergencyKit side by side, marked "critical": true)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { callLlmJson, resolveReviewConfig, resolveTranslateConfig } from './llm-client.ts';

type Locale = 'si' | 'ta';
type Catalog = Record<string, Record<string, string>>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MESSAGES_DIR = path.join(ROOT, 'messages');
const LOCKED_PATH = path.join(MESSAGES_DIR, '.locked.json');
const REVIEW_REPORT_PATH = path.join(ROOT, 'i18n-review-report.md');
const CRITICAL_REPORT_PATH = path.join(ROOT, 'i18n-critical-review.md');

// Short proper nouns, acronyms, units, or phone formats that are intentionally identical across locales
const ALLOWED_IDENTICAL = new Set([
  'FloodMind',
  '24H',
  '947XXXXXXXX',
  '(947XXXXXXXX)',
  '94771234567',
  'perera@domain.lk',
  'A.B. Perera',
  'Team Fable Four',
  'DevFest AI Kasthiram 2026',
  'm',
  'mm',
  'cm',
  '°C',
  '%',
  'N/A',
  '{hours}H',
  '{weeks}W',
  '{months}M',
  '{years}Y',
]);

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

function extractPlaceholders(str: string): string[] {
  const tokens: string[] = [];
  // Detect ICU plural/select headers like {count, plural, ...}
  const icuRe = /\{(\w+)\s*,\s*(plural|select)\s*,/g;
  let m: RegExpExecArray | null;
  while ((m = icuRe.exec(str)) !== null) {
    tokens.push(`ICU:${m[1]}:${m[2]}`);
  }
  // Detect simple {var} placeholders
  const varRe = /\{(\w+)\}/g;
  while ((m = varRe.exec(str)) !== null) {
    tokens.push(`VAR:${m[1]}`);
  }
  // Detect balanced braces count
  const open = (str.match(/\{/g) || []).length;
  const close = (str.match(/\}/g) || []).length;
  if (open !== close) {
    tokens.push(`UNBALANCED_BRACES:${open}/${close}`);
  }
  return tokens.sort();
}

const ALLOWED_IDENTICAL_KEYS = new Set([
  'subscriber.langEn',
  'subscriber.langSi',
  'subscriber.langTa',
]);

function isEnglishLeak(fullKey: string, enVal: string, trVal: string, locale: Locale): boolean {
  if (!trVal || !trVal.trim()) return true;
  if (ALLOWED_IDENTICAL_KEYS.has(fullKey)) return false;
  if (ALLOWED_IDENTICAL.has(enVal.trim())) return false;
  if (enVal.trim() === trVal.trim()) return true;

  // Check if target script characters exist when English has >= 4 alphabetic chars
  const strippedEn = enVal.replace(/\{[^}]+\}/g, '').replace(/FloodMind|Google|SMS|XGBoost|DMC|DDMCU|117|1990|119|110/g, '').trim();
  const alphaCount = (strippedEn.match(/[A-Za-z]/g) || []).length;
  if (alphaCount < 4) return false;

  const scriptRegex = locale === 'si' ? /[\u0D80-\u0DFF]/ : /[\u0B80-\u0BFF]/;
  return !scriptRegex.test(trVal);
}

function ucs2Segments(text: string): { chars: number; segments: number } {
  // Replace placeholders with realistic sample values to measure actual SMS length
  const sample = text
    .replace(/\{station\}/g, 'Hanwella')
    .replace(/\{level\}/g, '10.25')
    .replace(/\{threshold\}/g, '10.00');
  const chars = sample.length; // JS string length is UTF-16 code units = UCS-2 chars
  const segments = chars <= 70 ? 1 : Math.ceil(chars / 67);
  return { chars, segments };
}

interface FlagItem {
  locale: Locale;
  key: string;
  en: string;
  tr: string;
  detail: string;
  backTranslation?: string;
}

async function main(): Promise<void> {
  const en = readJson<Catalog>(path.join(MESSAGES_DIR, 'en.json'), {});
  const si = readJson<Catalog>(path.join(MESSAGES_DIR, 'si.json'), {});
  const ta = readJson<Catalog>(path.join(MESSAGES_DIR, 'ta.json'), {});
  const locked = new Set<string>(readJson<string[]>(LOCKED_PATH, []));

  const catalogs: Record<Locale, Catalog> = { si, ta };

  const placeholderErrors: FlagItem[] = [];
  const leakErrors: FlagItem[] = [];
  const lengthWarnings: FlagItem[] = [];
  const smsWarnings: FlagItem[] = [];
  const meaningFlags: FlagItem[] = [];
  const naturalnessFlags: FlagItem[] = [];

  for (const locale of ['si', 'ta'] as Locale[]) {
    const cat = catalogs[locale];
    for (const [ns, entries] of Object.entries(en)) {
      for (const [k, enVal] of Object.entries(entries)) {
        const fullKey = `${ns}.${k}`;
        const trVal = cat[ns]?.[k] ?? '';

        // 1. Placeholder / ICU check
        const enPh = extractPlaceholders(enVal);
        const trPh = extractPlaceholders(trVal);
        if (JSON.stringify(enPh) !== JSON.stringify(trPh)) {
          placeholderErrors.push({
            locale,
            key: fullKey,
            en: enVal,
            tr: trVal,
            detail: `Expected [${enPh.join(', ')}], got [${trPh.join(', ')}]`,
          });
        }

        // 2. English leak check
        if (isEnglishLeak(fullKey, enVal, trVal, locale)) {
          leakErrors.push({
            locale,
            key: fullKey,
            en: enVal,
            tr: trVal,
            detail: 'Appears untranslated / missing target script',
          });
        }

        // 3. Length check (> 1.8x English)
        if (enVal.length >= 12 && trVal.length > enVal.length * 1.8) {
          lengthWarnings.push({
            locale,
            key: fullKey,
            en: enVal,
            tr: trVal,
            detail: `Ratio ${(trVal.length / enVal.length).toFixed(2)}x (${trVal.length} vs ${enVal.length} chars)`,
          });
        }

        // 4. SMS UCS-2 check on alerts.*Sms
        if (ns === 'alerts' && k.endsWith('Sms')) {
          const { chars, segments } = ucs2Segments(trVal);
          if (chars > 70 || segments > 2) {
            smsWarnings.push({
              locale,
              key: fullKey,
              en: enVal,
              tr: trVal,
              detail: `${chars} UCS-2 chars (${segments} segment${segments === 1 ? '' : 's'})`,
            });
          }
        }
      }
    }
  }

  // 5 & 6. Optional LLM back-translation & naturalness checks (using a DIFFERENT model than translator)
  const translateCfg = resolveTranslateConfig();
  const reviewCfg = resolveReviewConfig(translateCfg);
  const llmChecksEnabled = Boolean(reviewCfg.apiKey) && process.env.SKIP_LLM_CHECKS !== '1';

  if (llmChecksEnabled) {
    console.log(
      `Running LLM back-translation & naturalness checks with ${reviewCfg.provider}/${reviewCfg.model} (translator: ${translateCfg.provider}/${translateCfg.model})...`
    );

    for (const locale of ['si', 'ta'] as Locale[]) {
      const langName = locale === 'si' ? 'Sinhala' : 'Tamil';
      const cat = catalogs[locale];

      for (const [ns, entries] of Object.entries(en)) {
        const translatedBatch: Record<string, string> = {};
        for (const k of Object.keys(entries)) {
          if (cat[ns]?.[k]) translatedBatch[k] = cat[ns][k];
        }
        if (Object.keys(translatedBatch).length === 0) continue;

        // 5a. Back-translate WITHOUT seeing original English
        const backTranslated = await callLlmJson<Record<string, string>>(
          reviewCfg,
          `Translate each Sri Lankan ${langName} UI string faithfully back into plain English. Return JSON only with identical keys.`,
          JSON.stringify(translatedBatch, null, 2)
        );

        // 5b. Rate meaning match 1-5 against original English
        const comparePayload: Record<string, { original: string; backTranslation: string }> = {};
        for (const [k, enVal] of Object.entries(entries)) {
          comparePayload[k] = { original: enVal, backTranslation: backTranslated[k] || '' };
        }
        const meaningScores = await callLlmJson<Record<string, { score: number; reason: string }>>(
          reviewCfg,
          `Compare each original English string with its back-translation. Rate meaning accuracy from 1 (wrong/dangerous) to 5 (exact match). Return JSON mapping each key to {"score": 1-5, "reason": "short note"}.`,
          JSON.stringify(comparePayload, null, 2)
        );

        for (const [k, rating] of Object.entries(meaningScores)) {
          if (typeof rating?.score === 'number' && rating.score < 4) {
            meaningFlags.push({
              locale,
              key: `${ns}.${k}`,
              en: entries[k],
              tr: cat[ns]?.[k] || '',
              backTranslation: backTranslated[k] || '',
              detail: `Score ${rating.score}/5: ${rating.reason || 'Meaning drift'}`,
            });
          }
        }

        // 6. Naturalness check + single retry for <4 (skipping locked keys)
        const natScores = await callLlmJson<Record<string, { score: number; suggestion?: string; reason?: string }>>(
          reviewCfg,
          `You are a native Sri Lankan ${langName} reviewer. Rate how natural, everyday, and clear each UI string sounds to ordinary residents (1=unnatural/literal, 5=completely natural). If score < 4, provide a more natural rewording keeping all {placeholders} intact. Return JSON mapping each key to {"score": 1-5, "reason": "...", "suggestion": "..."}.`,
          JSON.stringify(translatedBatch, null, 2)
        );

        let updatedNs = false;
        for (const [k, rating] of Object.entries(natScores)) {
          if (typeof rating?.score === 'number' && rating.score < 4) {
            const fullKey = `${ns}.${k}`;
            const suggestion = (rating.suggestion || '').trim();
            if (suggestion && !locked.has(fullKey) && !locked.has(`${locale}:${fullKey}`)) {
              const phOk = JSON.stringify(extractPlaceholders(entries[k])) === JSON.stringify(extractPlaceholders(suggestion));
              if (phOk) {
                cat[ns][k] = suggestion;
                updatedNs = true;
              }
            }
            naturalnessFlags.push({
              locale,
              key: fullKey,
              en: entries[k],
              tr: cat[ns]?.[k] || '',
              detail: `Initial score ${rating.score}/5: ${rating.reason || 'Retried with native feedback'}`,
            });
          }
        }

        if (updatedNs) {
          writeJson(path.join(MESSAGES_DIR, `${locale}.json`), cat);
        }
      }
    }
  } else {
    console.log('Skipping LLM back-translation/naturalness checks (no API key set or SKIP_LLM_CHECKS=1).');
  }

  // Write i18n-review-report.md
  const reviewLines: string[] = [
    '# FloodMind i18n Validation & Review Report',
    '',
    `- **Generated at:** ${new Date().toISOString()}`,
    `- **LLM Quality Checks:** ${llmChecksEnabled ? `Ran (${reviewCfg.provider}/${reviewCfg.model})` : 'Skipped (set GEMINI_API_KEY or ANTHROPIC_API_KEY to run back-translation & naturalness scoring)'}`,
    `- **Placeholder / ICU errors:** ${placeholderErrors.length}`,
    `- **English leak errors:** ${leakErrors.length}`,
    `- **Length (>1.8x) warnings:** ${lengthWarnings.length}`,
    `- **SMS UCS-2 warnings:** ${smsWarnings.length}`,
    `- **Back-translation meaning flags (<4/5):** ${meaningFlags.length}`,
    `- **Naturalness flags (<4/5):** ${naturalnessFlags.length}`,
    '',
  ];

  const appendSection = (title: string, items: FlagItem[]) => {
    reviewLines.push(`## ${title} (${items.length})`, '');
    if (items.length === 0) {
      reviewLines.push('_None._', '');
      return;
    }
    reviewLines.push('| Locale | Key | Original (EN) | Translation | Details |');
    reviewLines.push('|---|---|---|---|---|');
    for (const it of items) {
      const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
      const extra = it.backTranslation ? `Back-tr: "${it.backTranslation}" — ${it.detail}` : it.detail;
      reviewLines.push(`| ${it.locale} | \`${it.key}\` | ${esc(it.en)} | ${esc(it.tr)} | ${esc(extra)} |`);
    }
    reviewLines.push('');
  };

  appendSection('Placeholder / ICU Errors', placeholderErrors);
  appendSection('English Leak Errors', leakErrors);
  appendSection('SMS UCS-2 Length Warnings', smsWarnings);
  appendSection('UI Overflow Risk (>1.8x English Length)', lengthWarnings);
  appendSection('Back-Translation Meaning Flags (<4/5)', meaningFlags);
  appendSection('Naturalness Review Flags (<4/5)', naturalnessFlags);

  fs.writeFileSync(REVIEW_REPORT_PATH, reviewLines.join('\n'), 'utf8');

  // Write i18n-critical-review.md (alerts + emergencyKit side by side, marked "critical": true)
  const criticalLines: string[] = [
    '# FloodMind Safety-Critical Translation Review',
    '',
    '<!-- "critical": true -->',
    '> **Metadata:** `{"critical": true, "namespaces": ["alerts", "emergencyKit"]}`',
    '',
    'Review these life-safety warnings and emergency checklist items side by side. Any edits applied via feedback or manually should be added to `messages/.locked.json`.',
    '',
  ];

  for (const ns of ['alerts', 'emergencyKit']) {
    criticalLines.push(`## Namespace: \`${ns}\` (\`"critical": true\`)`, '');
    criticalLines.push('| Key | English | සිංහල (Sinhala) | தமிழ் (Tamil) | Critical |');
    criticalLines.push('|---|---|---|---|---|');
    for (const [k, enVal] of Object.entries(en[ns] || {})) {
      const esc = (s: string) => (s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
      criticalLines.push(
        `| \`${ns}.${k}\` | ${esc(enVal)} | ${esc(si[ns]?.[k] || '')} | ${esc(ta[ns]?.[k] || '')} | \`"critical": true\` |`
      );
    }
    criticalLines.push('');
  }

  fs.writeFileSync(CRITICAL_REPORT_PATH, criticalLines.join('\n'), 'utf8');

  console.log(`Reports written:`);
  console.log(`  - ${path.relative(ROOT, REVIEW_REPORT_PATH)}`);
  console.log(`  - ${path.relative(ROOT, CRITICAL_REPORT_PATH)}`);
  console.log(
    `Summary: placeholderErrors=${placeholderErrors.length}, leakErrors=${leakErrors.length}, lengthWarnings=${lengthWarnings.length}, smsWarnings=${smsWarnings.length}`
  );

  if (placeholderErrors.length > 0 || leakErrors.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Validation failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
