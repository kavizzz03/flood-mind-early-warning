#!/usr/bin/env node
/**
 * Applies approved translation feedback submissions into messages/{locale}.json
 * and locks those keys in messages/.locked.json so future automated translation
 * runs will never overwrite human-verified corrections.
 *
 * Usage:
 *   npm run i18n:apply-feedback -- --file approved-feedback.json
 *   OR with backend admin session cookie / URL:
 *   ADMIN_API_URL=http://127.0.0.1:8000/api ADMIN_COOKIE="floodmind_admin_session=..." npm run i18n:apply-feedback
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

interface FeedbackRow {
  id: string;
  language: 'en' | 'si' | 'ta';
  original_text: string;
  suggested_text: string;
  message_key?: string | null;
  status: string;
}

type Catalog = Record<string, Record<string, string>>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MESSAGES_DIR = path.join(ROOT, 'messages');
const LOCKED_PATH = path.join(MESSAGES_DIR, '.locked.json');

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

function findKeyByValue(catalog: Catalog, needle: string): string | null {
  const target = needle.trim();
  for (const [ns, entries] of Object.entries(catalog)) {
    for (const [k, v] of Object.entries(entries)) {
      if (v.trim() === target) return `${ns}.${k}`;
    }
  }
  return null;
}

async function loadApprovedFeedback(): Promise<FeedbackRow[]> {
  const fileIdx = process.argv.indexOf('--file');
  if (fileIdx >= 0 && process.argv[fileIdx + 1]) {
    const raw = fs.readFileSync(path.resolve(process.argv[fileIdx + 1]), 'utf8');
    const parsed = JSON.parse(raw) as FeedbackRow[];
    return parsed.filter((r) => r.status === 'approved');
  }

  const base = (process.env.ADMIN_API_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '');
  const cookie = process.env.ADMIN_COOKIE || '';
  if (!cookie) {
    console.log(
      'No --file provided and ADMIN_COOKIE not set. Pass --file <exported.json> or set ADMIN_COOKIE to fetch approved feedback from the backend.'
    );
    return [];
  }

  const res = await fetch(`${base}/admin/translation-feedback?status=approved`, {
    headers: { Cookie: cookie },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch approved feedback: HTTP ${res.status}`);
  }
  return (await res.json()) as FeedbackRow[];
}

async function main(): Promise<void> {
  const rows = await loadApprovedFeedback();
  if (rows.length === 0) {
    console.log('No approved translation feedback items to apply.');
    return;
  }

  const locked = new Set<string>(readJson<string[]>(LOCKED_PATH, []));
  const catalogs: Record<string, Catalog> = {
    en: readJson<Catalog>(path.join(MESSAGES_DIR, 'en.json'), {}),
    si: readJson<Catalog>(path.join(MESSAGES_DIR, 'si.json'), {}),
    ta: readJson<Catalog>(path.join(MESSAGES_DIR, 'ta.json'), {}),
  };

  let applied = 0;
  let alertsTouched = false;

  for (const row of rows) {
    const lang = row.language;
    const cat = catalogs[lang];
    if (!cat) continue;

    const resolvedKey = row.message_key?.trim() || findKeyByValue(cat, row.original_text);
    if (!resolvedKey || !resolvedKey.includes('.')) {
      console.warn(`[skip] Feedback #${row.id} (${lang}): could not match key for "${row.original_text}"`);
      continue;
    }

    const [ns, key] = resolvedKey.split('.', 2);
    if (!cat[ns] || !(key in cat[ns])) {
      console.warn(`[skip] Feedback #${row.id} (${lang}): unknown key "${resolvedKey}"`);
      continue;
    }

    cat[ns][key] = row.suggested_text.trim();
    locked.add(`${lang}:${resolvedKey}`);
    applied++;
    if (ns === 'alerts') alertsTouched = true;
    console.log(`[applied] ${lang}:${resolvedKey} -> "${row.suggested_text.trim()}" (locked)`);
  }

  if (applied > 0) {
    for (const lang of ['en', 'si', 'ta']) {
      writeJson(path.join(MESSAGES_DIR, `${lang}.json`), catalogs[lang]);
    }
    writeJson(LOCKED_PATH, Array.from(locked).sort());
    if (alertsTouched) {
      execSync('node scripts/sync-alerts.mjs', { cwd: ROOT, stdio: 'inherit' });
    }
  }

  console.log(`Done. Applied and locked ${applied} approved correction(s).`);
}

main().catch((err) => {
  console.error('apply-feedback failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
