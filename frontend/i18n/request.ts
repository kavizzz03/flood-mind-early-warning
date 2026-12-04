import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getRequestConfig } from 'next-intl/server';
import { routing, type AppLocale } from './routing';

async function readCatalog(locale: AppLocale): Promise<Record<string, Record<string, string>>> {
  const candidates = [
    path.resolve(process.cwd(), '..', 'messages', `${locale}.json`),
    path.resolve(process.cwd(), 'messages', `${locale}.json`),
  ];

  for (const filePath of candidates) {
    try {
      const raw = await readFile(/*turbopackIgnore: true*/ filePath, 'utf8');
      return JSON.parse(raw) as Record<string, Record<string, string>>;
    } catch {
      // try next candidate
    }
  }

  throw new Error(`Could not load message catalog for locale "${locale}"`);
}

async function loadMessages(locale: AppLocale): Promise<Record<string, Record<string, string>>> {
  const en = await readCatalog('en');
  if (locale === 'en') return en;

  const target = await readCatalog(locale);
  const merged: Record<string, Record<string, string>> = {};
  for (const [ns, entries] of Object.entries(en)) {
    merged[ns] = { ...entries, ...(target[ns] ?? {}) };
  }
  return merged;
}

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = await requestLocale;

  if (!locale || !routing.locales.includes(locale as AppLocale)) {
    locale = routing.defaultLocale;
  }

  return {
    locale,
    messages: await loadMessages(locale as AppLocale),
    timeZone: 'Asia/Colombo',
  };
});
