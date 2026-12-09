#!/usr/bin/env node
/**
 * Copies the `alerts` namespace from messages/{en,si,ta}.json into
 * backend/app/core/alerts_messages/{en,si,ta}.json so the backend never reads
 * frontend message files at runtime.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const messagesDir = path.join(rootDir, 'messages');
const outDir = path.join(rootDir, 'backend', 'app', 'core', 'alerts_messages');

fs.mkdirSync(outDir, { recursive: true });

const enPath = path.join(messagesDir, 'en.json');
const enData = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const enAlerts = enData.alerts || {};

for (const locale of ['en', 'si', 'ta']) {
  const srcPath = path.join(messagesDir, `${locale}.json`);
  let localeAlerts = {};
  if (fs.existsSync(srcPath)) {
    const parsed = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
    localeAlerts = parsed.alerts || {};
  }
  const merged = locale === 'en' ? enAlerts : { ...enAlerts, ...localeAlerts };
  const dstPath = path.join(outDir, `${locale}.json`);
  fs.writeFileSync(dstPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  console.log(`Synced alerts -> ${path.relative(rootDir, dstPath)} (${Object.keys(merged).length} keys)`);
}
