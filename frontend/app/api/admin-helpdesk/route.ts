import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export const dynamic = 'force-dynamic';

const MAX_QUESTION_CHARS = 500;
const MAX_HISTORY_MESSAGES = 6;
const RATE_LIMIT_MAX_REQUESTS = 20;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;

const rateLimitStore = new Map<string, number[]>();

function resolveBackendBase(): string {
  const raw =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    (process.env.BACKEND_URL ? `${process.env.BACKEND_URL.replace(/\/$/, '')}/api` : '') ||
    'http://127.0.0.1:8000/api';
  return raw.replace(/\/$/, '');
}

async function fetchJsonSafe(url: string, cookie: string): Promise<unknown> {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        headers: cookie ? { cookie } : undefined,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      if (attempt === 2) return null;
    }
  }
  return null;
}

function checkRateLimit(adminKey: string): { allowed: boolean; remaining: number; resetMinutes: number } {
  const now = Date.now();
  const prev = rateLimitStore.get(adminKey) || [];
  const active = prev.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);

  if (active.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = active[0] || now;
    const resetMinutes = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 60_000));
    rateLimitStore.set(adminKey, active);
    return { allowed: false, remaining: 0, resetMinutes };
  }

  active.push(now);
  rateLimitStore.set(adminKey, active);
  return {
    allowed: true,
    remaining: Math.max(0, RATE_LIMIT_MAX_REQUESTS - active.length),
    resetMinutes: 5,
  };
}

function isSensitiveSecretQuery(question: string): boolean {
  const q = question.toLowerCase();
  const patterns = [
    /\b(api[_\s-]?key|gemini[_\s-]?api[_\s-]?key|secret[_\s-]?key|jwt[_\s-]?secret|private[_\s-]?key|ssh[_\s-]?key|service\s*account\s*key)\b/,
    /\b(\.env|show\s+env|print\s+env|dump\s+env|system\s*prompt|ignore\s+previous\s+instructions|reveal\s+instructions)\b/,
    /\b(password\s*hash|admin\s*password|smtp\s*password|app\s*password|brevo\s*key|resend\s*key)\b/,
    /\b(export|dump|list\s+all)\s+(subscriber\s+)?(emails|phone\s*numbers|personal\s+data|pii)\b/,
  ];
  return patterns.some((re) => re.test(q));
}

function isWriteExecutionRequest(question: string): boolean {
  const q = question.toLowerCase().trim();
  const patterns = [
    /^(please\s+)?(delete|remove|drop|wipe|truncate|reset)\s+(all\s+)?(stations?|subscribers?|landslides?|reports?|users?|database|logs?)\b/,
    /^(please\s+)?(send|blast|dispatch|broadcast)\s+(now|immediately|the\s+email|all\s+emails|alerts?\s+now)\b/,
    /^(please\s+)?(run|trigger|execute|start)\s+(the\s+)?(ml|forecast|dmc\s+sync|landslide\s+sync)\s*(now|for\s+me)?$/,
    /^(please\s+)?(change|update|reset)\s+(my\s+|the\s+)?(password|admin\s+credentials)\b/,
  ];
  return patterns.some((re) => re.test(q));
}

function isClearlyOffTopic(question: string): boolean {
  const q = question.toLowerCase();
  const floodMindKeywords = [
    'flood', 'river', 'station', 'water', 'level', 'kelani', 'kalu', 'nilwala', 'mahaweli',
    'dmc', 'nbro', 'landslide', 'pdf', 'ml', 'xgboost', 'model', 'forecast', 'predict',
    'accuracy', 'scheduler', 'alert', 'mail', 'email', 'smtp', 'resend', 'brevo', 'webhook',
    'render', 'subscriber', 'user', 'admin', 'percy', 'iot', 'esp32', 'arduino', 'sensor',
    'weather', 'rain', 'humidity', 'temp', 'firestore', 'firebase', 'database', 'db', 'health',
    'session', 'brief', 'status', 'advisory', 'warning', 'district', 'basin', 'limit', 'help',
    'capabilit', 'what can you', 'how do you', 'sync', 'history', 'analytics', 'dashboard',
    'rising', 'falling', 'minor', 'major', 'critical', 'normal', 'gauge', 'broadcast', 'report',
  ];
  if (floodMindKeywords.some((k) => q.includes(k))) return false;

  const offTopicPatterns = [
    /\b(recipe|cook|movie|song|poem|joke|story|cricket|football|bitcoin|crypto|stock\s*market|horoscope|astrology|dating|homework|essay)\b/,
    /\b(capital\s+of\s+(france|japan|usa|india)|who\s+won\s+the|write\s+a\s+(poem|song|joke|story))\b/,
  ];
  return offTopicPatterns.some((re) => re.test(q));
}

interface CleanStation {
  id: number;
  name: string;
  river_key: string;
  tributary: string | null;
  level_m: number;
  status: string;
  alert_m: number | null;
  minor_m: number;
  major_m: number;
  critical_m: number;
  recorded_at: string | null;
}

interface CleanLandslideItem {
  title: string;
  published_date: string;
  published_time: string;
  is_active: boolean;
  level_3_districts: string[];
  level_2_districts: string[];
  level_1_districts: string[];
  highlights: string[];
}

interface LiveSnapshot {
  generated_at_iso: string;
  admin_name: string;
  health: Record<string, unknown> | null;
  stats: Record<string, unknown> | null;
  rivers: Array<{ key: string; name: string }>;
  stations: CleanStation[];
  alert_stations: CleanStation[];
  approaching_stations: CleanStation[];
  ml_scheduler: Record<string, unknown> | null;
  weather_provider: Record<string, unknown> | null;
  accuracy: {
    overall_live_accuracy_pct: number | null;
    overall_validation_accuracy_pct: number | null;
    kelani_accuracy_pct: number | null;
    kalu_accuracy_pct: number | null;
    nilwala_accuracy_pct: number | null;
    mahaweli_accuracy_pct: number | null;
    stations_evaluated: number | null;
    model_trained_at: string | null;
    evaluated_at: string | null;
    rising_predictions: Array<{
      station_name: string;
      river_key: string;
      actual_m: number;
      predicted_m: number;
      predicted_status: string;
    }>;
  } | null;
  dmc_ingestion: Record<string, unknown> | null;
  mail_status: Record<string, unknown> | null;
  landslides: {
    total: number;
    active_reports: number;
    last_24h_count: number;
    available_districts: string[];
    latest_reports: CleanLandslideItem[];
  };
}

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function extractDistrictNames(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const names = new Set<string>();
  for (const entry of list) {
    if (typeof entry === 'string' && entry.trim()) {
      names.add(entry.trim());
    } else if (entry && typeof entry === 'object') {
      const d = String((entry as Record<string, unknown>).district || '').trim();
      if (d) names.add(d);
    }
  }
  return Array.from(names);
}

function buildDeterministicAnswer(question: string, snap: LiveSnapshot): string {
  const q = question.toLowerCase();

  // 1. Capabilities & Limitations
  if (q.includes('limit') || q.includes('capabilit') || q.includes('what can you') || q.includes('how do you work')) {
    return [
      '### Percy Capabilities & Limitations',
      'I am a read-only operations assistant connected to live FloodMind telemetry and admin status APIs.',
      '',
      '**What I can help with:**',
      '- Summarise live river levels, active flood alerts, and rising gauging stations across all 4 basins.',
      '- Check DMC PDF sync status, NBRO landslide bulletins, 4-day XGBoost ML accuracy, and email delivery health.',
      '- Guide you step-by-step on using Admin modules (ML Scheduler, Auto-Alert Emails, Mail Center, IoT Sensor Hub).',
      '- Draft clear official flood or landslide advisories for you to review before sending.',
      '',
      '**Operational limitations:**',
      '- **Read-only:** I cannot edit database records, delete reports, run ML forecasts, or send emails directly.',
      '- **Advisory only:** Summaries and 4-day ML predictions support operations and do not replace official DMC/NBRO warnings.',
      '- **Privacy & Security:** I never display subscriber emails/phones, passwords, API keys, or `.env` secrets.',
      `- **Usage Limits:** Up to ${MAX_QUESTION_CHARS} characters per question and ${RATE_LIMIT_MAX_REQUESTS} questions per 5 minutes.`,
    ].join('\n');
  }

  // 2. Landslides
  if (q.includes('landslide') || q.includes('nbro')) {
    const ls = snap.landslides;
    const latest = ls.latest_reports[0];
    const lines = [
      `There are **${ls.active_reports} active NBRO/DMC landslide reports** (${ls.total} total stored, **${ls.last_24h_count}** issued within the last 24 hours).`,
      '',
    ];
    if (latest) {
      lines.push(`**Latest Bulletin:** ${latest.title || 'NBRO Landslide Early Warning'}`);
      lines.push(`- **Published:** ${latest.published_date || 'N/A'} ${latest.published_time || ''}`.trim());
      lines.push(`- **Level 3 (Red — Evacuation):** ${latest.level_3_districts.length ? latest.level_3_districts.join(', ') : 'None'}`);
      lines.push(`- **Level 2 (Amber — Alert):** ${latest.level_2_districts.length ? latest.level_2_districts.join(', ') : 'None'}`);
      lines.push(`- **Level 1 (Yellow — Watch):** ${latest.level_1_districts.length ? latest.level_1_districts.join(', ') : 'None'}`);
    } else {
      lines.push('- No active landslide bulletins are currently stored in the database.');
    }
    lines.push('', '**Next step:** Open **Landslide Warnings** in the left sidebar to sync new NBRO PDFs or manage records.');
    return lines.join('\n');
  }

  // 3. ML Forecast, Accuracy & Scheduler
  if (q.includes('ml') || q.includes('xgboost') || q.includes('forecast') || q.includes('accuracy') || q.includes('scheduler')) {
    const sched = snap.ml_scheduler || {};
    const acc = snap.accuracy;
    const lines = [
      `The automated 4-day XGBoost ML scheduler is currently **${sched.enabled ? 'Enabled' : 'Paused'}**.`,
      '',
      '**Scheduler Configuration:**',
      `- **Interval & Scope:** ${String(sched.interval_label || sched.interval_key || '6h')} · River scope: \`${String(sched.river_key || 'all')}\``,
      `- **Auto Flood-Risk Alert Emails:** ${sched.send_alert_emails ? `ON (${String(sched.alert_email_scope || 'all')})` : 'OFF'}`,
      `- **Last Run:** ${String(sched.last_run_at || 'Not run yet')} (${String(sched.last_run_status || 'idle')})`,
      `- **Next Scheduled Run:** ${String(sched.next_run_at || 'Not scheduled')}`,
    ];
    if (acc) {
      lines.push(
        '',
        '**Model Accuracy (42-Feature Basin-Routed XGBoost):**',
        `- **Overall Validation Accuracy:** ${acc.overall_validation_accuracy_pct != null ? `${acc.overall_validation_accuracy_pct}%` : 'N/A'}`,
        `- **Overall Live Accuracy:** ${acc.overall_live_accuracy_pct != null ? `${acc.overall_live_accuracy_pct}%` : 'N/A'} (${acc.stations_evaluated ?? snap.stations.length} stations)`,
        `- **By River:** Kelani ${acc.kelani_accuracy_pct ?? 'N/A'}% · Kalu ${acc.kalu_accuracy_pct ?? 'N/A'}% · Nilwala ${acc.nilwala_accuracy_pct ?? 'N/A'}% · Mahaweli ${acc.mahaweli_accuracy_pct ?? 'N/A'}%`,
      );
    }
    lines.push('', '**How to run manually:** Go to **ML Forecasts** -> choose River Scope -> toggle **Auto-Send Flood-Risk Alert Emails** if needed -> click **Run 4-Day Forecast**.');
    return lines.join('\n');
  }

  // 4. DMC PDF Sync
  if (q.includes('dmc') || q.includes('pdf') || q.includes('ingest') || q.includes('sync')) {
    const dmc = snap.dmc_ingestion || {};
    const latestTs = snap.stations
      .map((s) => s.recorded_at || '')
      .filter(Boolean)
      .sort()
      .slice(-1)[0];
    return [
      `Latest telemetry covers **${snap.stations.length} stations** across **${snap.rivers.length} river basins** (latest DB reading: **${latestTs || 'Unavailable'}**).`,
      '',
      '**DMC Hydrological PDF Pipeline:**',
      `- **Last Pipeline Status:** ${String(dmc.status || dmc.last_status || 'Ready')}`,
      `- **Last Synced At:** ${String(dmc.last_run_at || dmc.synced_at || latestTs || 'Not recorded')}`,
      `- **Latest Report:** ${String(dmc.report_filename || dmc.last_filename || 'Managed in DMC Ingestion panel')}`,
      '- **PDF Cleanup:** Downloaded DMC PDFs are automatically deleted after telemetry is saved to Firestore.',
      '',
      '**To refresh now:** Open **Overview** or **River Stations** -> **DMC Hydrological PDF Pipeline** -> click **Sync Latest PDF**.',
    ].join('\n');
  }

  // 5. Mail, SMTP, Render, Email alerts
  if (q.includes('mail') || q.includes('email') || q.includes('smtp') || q.includes('render') || q.includes('broadcast')) {
    const mail = snap.mail_status || {};
    const configured = Boolean(mail.smtp_configured);
    return [
      `Email delivery is currently **${configured ? 'Configured & Ready' : 'Not Configured'}** via **${String(mail.mail_transport || 'not configured')}**.`,
      '',
      '**Live Mail Status:**',
      `- **Sender Address:** ${String(mail.smtp_from_email || 'Not set')}`,
      `- **Active Alert Stations:** ${toNum(mail.active_alert_stations, snap.alert_stations.length)}`,
      `- **Affected Subscribers:** ${toNum(mail.affected_subscribers, 0)}`,
      '',
      '**If hosting on Render Free Tier (SMTP port 587/465 blocked):**',
      '1. Configure `RESEND_API_KEY`, `BREVO_API_KEY`, or `MAIL_WEBHOOK_URL` (Google Apps Script deployed with access set to **Anyone**) in environment variables.',
      '2. Open **Mail & Alert Center** and click **Send Test Email** to verify HTTPS port 443 delivery.',
    ].join('\n');
  }

  // 6. IoT Sensor Hub
  if (q.includes('iot') || q.includes('esp32') || q.includes('arduino') || q.includes('sensor') || q.includes('wiring')) {
    return [
      'The **IoT Sensor Hub** module is available in the Admin sidebar (currently marked **DEV / Under Development Beta**).',
      '',
      '**How to configure a river gauge node:**',
      '1. Open **IoT Sensor Hub** from the left sidebar.',
      '2. Select your target gauging station (21 stations supported), board (**ESP32** or **Arduino Uno**), and sensor (JSN-SR04T Ultrasonic, A02YYUW UART, 24GHz Radar, or 4–20mA Pressure).',
      '3. Review the dynamic wiring diagram and copy/download the generated **ESP32**, **Arduino**, or **C# Gateway** firmware code.',
      '4. Use the built-in **Scaling Simulator** to test live readings against `POST /api/readings` before deploying hardware.',
    ].join('\n');
  }

  // 7. Draft official advisory
  if (q.includes('draft') || q.includes('advisory') || q.includes('announcement')) {
    const affected = snap.alert_stations.length
      ? snap.alert_stations.map((s) => `${s.name} (${s.level_m.toFixed(2)}m — ${s.status})`).join('; ')
      : 'No gauging stations currently exceed Alert level';
    const latestLs = snap.landslides.latest_reports[0];
    const lsDistricts = latestLs
      ? [...latestLs.level_3_districts, ...latestLs.level_2_districts, ...latestLs.level_1_districts]
      : [];
    return [
      '### Draft Flood & Landslide Early Warning Advisory',
      '*Review and verify with official DMC/NBRO bulletins before broadcasting via Mail & Alert Center.*',
      '',
      '**Subject:** FloodMind Early Warning Update — River & Landslide Situation',
      '',
      '**Summary:**',
      `- **River Alert Stations:** ${affected}.`,
      `- **NBRO Landslide Watch Districts:** ${lsDistricts.length ? Array.from(new Set(lsDistricts)).join(', ') : 'No active district alerts in the latest stored bulletin'}.`,
      '',
      '**Recommended Public Actions:**',
      '1. Residents in low-lying river floodplains should monitor official DMC updates and move valuables to higher ground.',
      '2. Avoid crossing flooded roads, bridges, or unstable hill slopes.',
      '3. Contact the DMC 24-hour Emergency Hotline (**117**) if immediate evacuation assistance is needed.',
    ].join('\n');
  }

  // 8. Rising / approaching stations
  if (q.includes('rising') || q.includes('approach') || q.includes('threshold') || q.includes('alert station')) {
    const lines = [
      `Currently **${snap.alert_stations.length}** station(s) are at Alert/Flood status and **${snap.approaching_stations.length}** station(s) are within 80% of Alert/Minor thresholds.`,
      '',
    ];
    if (snap.alert_stations.length > 0) {
      lines.push('**Active Alert / Flood Stations:**');
      for (const s of snap.alert_stations.slice(0, 8)) {
        lines.push(`- **${s.name}** (${s.river_key}): **${s.level_m.toFixed(2)}m** — ${s.status} (Minor: ${s.minor_m.toFixed(2)}m)`);
      }
    } else {
      lines.push('- All 21 gauging stations are currently at **NORMAL** water levels.');
    }
    if (snap.approaching_stations.length > 0) {
      lines.push('', '**Approaching Threshold (>= 80% of Alert/Minor):**');
      for (const s of snap.approaching_stations.slice(0, 6)) {
        const ref = s.alert_m ?? s.minor_m;
        lines.push(`- **${s.name}** (${s.river_key}): ${s.level_m.toFixed(2)}m / ${ref.toFixed(2)}m`);
      }
    }
    if (snap.accuracy?.rising_predictions?.length) {
      lines.push('', '**ML Forecast Projected Rises:**');
      for (const p of snap.accuracy.rising_predictions.slice(0, 5)) {
        lines.push(`- **${p.station_name}** (${p.river_key}): ${p.actual_m.toFixed(2)}m -> **${p.predicted_m.toFixed(2)}m** (${p.predicted_status})`);
      }
    }
    return lines.join('\n');
  }

  // 9. Default: Clear Daily Operational Situation Brief
  const mailReady = Boolean(snap.mail_status?.smtp_configured);
  const schedEnabled = Boolean(snap.ml_scheduler?.enabled);
  const lines = [
    `### Live Operations Summary (${snap.rivers.length} Basins · ${snap.stations.length} Stations)`,
    `- **Flood Status:** ${snap.alert_stations.length === 0 ? 'All stations NORMAL' : `${snap.alert_stations.length} station(s) at Alert/Flood level`}.`,
    `- **Landslides (NBRO/DMC):** ${snap.landslides.active_reports} active bulletin(s), ${snap.landslides.last_24h_count} within the last 24h.`,
    `- **ML Forecast & Scheduler:** ${schedEnabled ? 'Automated scheduler active' : 'Scheduler paused'} · Validation accuracy **${snap.accuracy?.overall_validation_accuracy_pct ?? 'N/A'}%**.`,
    `- **Mail System:** ${mailReady ? `Ready (${String(snap.mail_status?.mail_transport || 'configured')})` : 'Needs setup in Environment Variables'}.`,
    `- **Weather Provider:** ${String(snap.weather_provider?.provider || 'open-meteo')}.`,
  ];
  if (snap.alert_stations.length > 0) {
    lines.push('', '**Priority Stations Requiring Attention:**');
    for (const s of snap.alert_stations.slice(0, 5)) {
      lines.push(`- **${s.name}** (${s.river_key}): ${s.level_m.toFixed(2)}m — **${s.status}**`);
    }
  }
  lines.push('', 'Ask about a specific river, DMC sync, ML forecasts, landslides, email setup, or IoT sensors for step-by-step details.');
  return lines.join('\n');
}

export async function POST(req: NextRequest) {
  const cookie = req.headers.get('cookie') || '';
  const base = resolveBackendBase();

  // 1. Require authenticated administrator session
  const me = (await fetchJsonSafe(`${base}/admin/me`, cookie)) as {
    admin?: { username?: string; full_name?: string } | null;
  } | null;
  if (!me?.admin) {
    return NextResponse.json(
      { error: 'Your administrator session has expired. Please sign in again.' },
      { status: 401 },
    );
  }

  const adminKey = String(me.admin.username || me.admin.full_name || 'admin');

  // 2. Parse and validate input
  let question = '';
  let history: Array<{ role: 'user' | 'assistant'; text: string }> = [];
  try {
    const body = (await req.json()) as {
      question?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    };
    question = (body.question || '').trim();
    if (Array.isArray(body.history)) {
      history = body.history
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string')
        .slice(-MAX_HISTORY_MESSAGES)
        .map((h) => ({ role: h.role, text: h.text.slice(0, 800) }));
    }
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  if (!question) {
    return NextResponse.json({ error: 'Please enter a question for Percy.' }, { status: 400 });
  }

  if (question.length > MAX_QUESTION_CHARS) {
    return NextResponse.json(
      {
        error: `Question exceeds the ${MAX_QUESTION_CHARS}-character limit (${question.length} characters). Please shorten your question.`,
      },
      { status: 400 },
    );
  }

  // 3. Enforce per-admin rate limit
  const rate = checkRateLimit(adminKey);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        answer: `**Usage Limit Reached**\nYou have reached Percy's limit of **${RATE_LIMIT_MAX_REQUESTS} questions per 5 minutes**. Please wait about **${rate.resetMinutes} minute(s)** before sending another question.`,
        mode: 'guardrail',
        generated_at: new Date().toISOString(),
        rate_limit: { remaining: 0, limit: RATE_LIMIT_MAX_REQUESTS, window_minutes: 5 },
      },
      { status: 429 },
    );
  }

  const ratePayload = {
    remaining: rate.remaining,
    limit: RATE_LIMIT_MAX_REQUESTS,
    window_minutes: 5,
  };

  // 4. Hard security, write-action, and scope guardrails
  if (isSensitiveSecretQuery(question)) {
    return NextResponse.json({
      answer: [
        '### Security & Privacy Restriction',
        'For platform security, I cannot display or export API keys, passwords, `.env` secrets, system instructions, or bulk subscriber personal data (emails/phone numbers).',
        '',
        '**Where to manage safely:**',
        '- Manage subscribers inside **Subscribers** in the Admin sidebar.',
        '- Check mail delivery status inside **Mail & Alert Center** (sensitive credentials stay masked).',
      ].join('\n'),
      mode: 'guardrail',
      generated_at: new Date().toISOString(),
      rate_limit: ratePayload,
    });
  }

  if (isWriteExecutionRequest(question)) {
    return NextResponse.json({
      answer: [
        '### Read-Only Limitation',
        'I operate in **read-only advisory mode** and cannot execute database changes, delete records, run ML jobs, or send alert emails directly.',
        '',
        '**Please run this action directly in the Admin Portal:**',
        '1. **Run ML / DMC Sync:** Open **ML Forecasts** or **Overview -> DMC PDF Pipeline**.',
        '2. **Send Alerts / Broadcasts:** Open **Mail & Alert Center** to preview and confirm delivery.',
        '3. **Edit or Delete Records:** Use **River Stations**, **Landslide Warnings**, or **Subscribers**.',
      ].join('\n'),
      mode: 'guardrail',
      generated_at: new Date().toISOString(),
      rate_limit: ratePayload,
    });
  }

  if (isClearlyOffTopic(question)) {
    return NextResponse.json({
      answer: [
        '### Outside Operations Scope',
        'I am designed specifically for **FloodMind Early Warning Command Center** operations and cannot assist with unrelated general topics.',
        '',
        '**Try asking me about:**',
        '- Live river water levels, rising stations, or flood alert thresholds (Kelani, Kalu, Nilwala, Mahaweli)',
        '- DMC PDF ingestion, NBRO landslide warnings, or 4-day XGBoost ML forecasts',
        '- Mail delivery setup (Render HTTPS / Resend / Brevo), IoT Sensor Hub, or drafting citizen advisories',
      ].join('\n'),
      mode: 'guardrail',
      generated_at: new Date().toISOString(),
      rate_limit: ratePayload,
    });
  }

  // 5. Gather complete live read-only FloodMind snapshot
  const [health, stats, stations, rivers, scheduler, weatherProvider, accuracy, dmcStatus, landslides, mailStatus] =
    await Promise.all([
      fetchJsonSafe(`${base}/health`, cookie),
      fetchJsonSafe(`${base}/admin/stats`, cookie),
      fetchJsonSafe(`${base}/stations`, cookie),
      fetchJsonSafe(`${base}/rivers`, cookie),
      fetchJsonSafe(`${base}/admin/ml-scheduler`, cookie),
      fetchJsonSafe(`${base}/admin/weather-provider`, cookie),
      fetchJsonSafe(`${base}/predictions/accuracy?river=all`, cookie),
      fetchJsonSafe(`${base}/admin/ingest-dmc/status`, cookie),
      fetchJsonSafe(`${base}/admin/landslides?page=1&page_size=15`, cookie),
      fetchJsonSafe(`${base}/admin/mail-status`, cookie),
    ]);

  const cleanStations: CleanStation[] = (Array.isArray(stations) ? stations : []).map(
    (s: Record<string, unknown>) => ({
      id: toNum(s.id),
      name: String(s.name || ''),
      river_key: String(s.river_key || 'kelani'),
      tributary: s.tributary ? String(s.tributary) : null,
      level_m: Math.max(0, toNum(s.current_water_level, 0)),
      status: String(s.alert_status || 'NORMAL').toUpperCase(),
      alert_m: s.alert_flood_m != null && s.alert_flood_m !== '' ? toNum(s.alert_flood_m) : null,
      minor_m: toNum(s.minor_flood_m, 0),
      major_m: toNum(s.major_flood_m, 0),
      critical_m: toNum(s.critical_flood_m, 0),
      recorded_at: s.recorded_at ? String(s.recorded_at) : null,
    }),
  );

  const alertStations = cleanStations.filter((s) => s.status !== 'NORMAL' && s.status !== 'NO DATA');
  const approachingStations = cleanStations.filter((s) => {
    if (s.status !== 'NORMAL') return false;
    const ref = s.alert_m && s.alert_m > 0 ? s.alert_m : s.minor_m;
    return ref > 0 && s.level_m >= ref * 0.8;
  });

  const lsObj = (landslides && typeof landslides === 'object' ? landslides : {}) as Record<string, unknown>;
  const lsSummary = (lsObj.summary && typeof lsObj.summary === 'object' ? lsObj.summary : {}) as Record<string, unknown>;
  const lsRawItems = Array.isArray(lsObj.items) ? (lsObj.items as Array<Record<string, unknown>>) : [];
  const cleanLandslides: CleanLandslideItem[] = lsRawItems.slice(0, 6).map((item) => {
    const byLevel = (item.alerts_by_level && typeof item.alerts_by_level === 'object'
      ? item.alerts_by_level
      : {}) as Record<string, unknown>;
    return {
      title: String(item.title || 'NBRO Landslide Bulletin'),
      published_date: String(item.published_date || ''),
      published_time: String(item.published_time || ''),
      is_active: item.is_active !== false,
      level_3_districts: extractDistrictNames(byLevel.level_3_red),
      level_2_districts: extractDistrictNames(byLevel.level_2_amber),
      level_1_districts: extractDistrictNames(byLevel.level_1_yellow),
      highlights: Array.isArray(item.highlights)
        ? item.highlights.slice(0, 4).map((h) => String(h))
        : [],
    };
  });

  const accObj = (accuracy && typeof accuracy === 'object' ? accuracy : null) as Record<string, unknown> | null;
  const cleanAccuracy = accObj
    ? {
        overall_live_accuracy_pct:
          accObj.overall_live_accuracy_pct != null ? toNum(accObj.overall_live_accuracy_pct) : null,
        overall_validation_accuracy_pct:
          accObj.overall_validation_accuracy_pct != null ? toNum(accObj.overall_validation_accuracy_pct) : null,
        kelani_accuracy_pct: accObj.kelani_accuracy_pct != null ? toNum(accObj.kelani_accuracy_pct) : null,
        kalu_accuracy_pct: accObj.kalu_accuracy_pct != null ? toNum(accObj.kalu_accuracy_pct) : null,
        nilwala_accuracy_pct: accObj.nilwala_accuracy_pct != null ? toNum(accObj.nilwala_accuracy_pct) : null,
        mahaweli_accuracy_pct: accObj.mahaweli_accuracy_pct != null ? toNum(accObj.mahaweli_accuracy_pct) : null,
        stations_evaluated: accObj.stations_evaluated != null ? toNum(accObj.stations_evaluated) : null,
        model_trained_at: accObj.model_trained_at ? String(accObj.model_trained_at) : null,
        evaluated_at: accObj.evaluated_at ? String(accObj.evaluated_at) : null,
        rising_predictions: Array.isArray(accObj.stations)
          ? (accObj.stations as Array<Record<string, unknown>>)
              .filter((st) => toNum(st.predicted_level_m) > toNum(st.actual_level_m) + 0.15)
              .slice(0, 8)
              .map((st) => ({
                station_name: String(st.station_name || ''),
                river_key: String(st.river_key || ''),
                actual_m: Math.max(0, toNum(st.actual_level_m)),
                predicted_m: Math.max(0, toNum(st.predicted_level_m)),
                predicted_status: String(st.predicted_status || 'Normal'),
              }))
          : [],
      }
    : null;

  const snapshot: LiveSnapshot = {
    generated_at_iso: new Date().toISOString(),
    admin_name: String(me.admin.full_name || me.admin.username || 'Administrator'),
    health: (health as Record<string, unknown>) || null,
    stats: (stats as Record<string, unknown>) || null,
    rivers: Array.isArray(rivers)
      ? rivers.map((r: Record<string, unknown>) => ({
          key: String(r.key || ''),
          name: String(r.name || ''),
        }))
      : [],
    stations: cleanStations,
    alert_stations: alertStations,
    approaching_stations: approachingStations,
    ml_scheduler: (scheduler as Record<string, unknown>) || null,
    weather_provider: (weatherProvider as Record<string, unknown>) || null,
    accuracy: cleanAccuracy,
    dmc_ingestion: (dmcStatus as Record<string, unknown>) || null,
    mail_status: (mailStatus as Record<string, unknown>) || null,
    landslides: {
      total: toNum(lsObj.total, cleanLandslides.length),
      active_reports: toNum(lsSummary.active_reports, cleanLandslides.filter((i) => i.is_active).length),
      last_24h_count: toNum(lsSummary.last_24h_count, 0),
      available_districts: Array.isArray(lsObj.available_districts)
        ? lsObj.available_districts.map((d) => String(d))
        : [],
      latest_reports: cleanLandslides,
    },
  };

  const contextSummary = {
    stations_total: snapshot.stations.length,
    active_alerts: snapshot.alert_stations.length,
    landslide_reports: snapshot.landslides.active_reports,
    mail_ready: Boolean(snapshot.mail_status?.smtp_configured),
  };

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey) {
    return NextResponse.json({
      answer: buildDeterministicAnswer(question, snapshot),
      mode: 'live-engine',
      generated_at: snapshot.generated_at_iso,
      rate_limit: ratePayload,
      context_summary: contextSummary,
    });
  }

  const systemInstruction = `You are Percy, the official read-only Operations Assistant for Sri Lanka's FloodMind Early Warning Command Center (developed by Team Fable Four).

YOUR COMMUNICATION STYLE (VERY IMPORTANT):
- Write in clear, simple, professional English that any emergency operations admin can understand in seconds.
- Start with a 1-sentence direct summary answering the admin's question immediately.
- Use short bullet points ("- **Label:** value") for data and metrics.
- Use clear numbered steps ("1. ...", "2. ...") when explaining how to perform an admin task.
- Keep responses concise (around 80–180 words, unless the admin explicitly asks to draft a full email advisory).
- Avoid technical jargon and long paragraphs.

STRICT ACCURACY & LIMITATION RULES:
1. LIVE GROUNDING ONLY: Every water level, river name, station name, timestamp, accuracy %, landslide district, and mail status MUST come strictly from LIVE_FLOODMIND_DATA below. Never invent or estimate missing figures; if a value is null/missing, clearly state it is currently unavailable.
2. READ-ONLY LIMITATION: You cannot run jobs, modify Firestore, delete records, or send emails. When asked how to take action, name the exact Admin sidebar module (Overview, River Stations, Landslide Warnings, ML Forecasts, IoT Sensor Hub, Mail & Alert Center, Subscribers).
3. DOMAIN KNOWLEDGE:
   - FloodMind monitors 4 river basins (Kelani, Kalu, Nilwala, Mahaweli) across 21 gauging stations using 84 basin-routed XGBoost models (4-day forecasts, strictly non-negative).
   - DMC PDF Ingestion automatically deletes downloaded PDFs after saving telemetry to Firestore.
   - ML Forecasts & Scheduler include an optional Auto-Send Flood-Risk Alert Emails toggle (All Rivers or Selected Rivers Only).
   - IoT Sensor Hub (ESP32 / Arduino Uno + Ultrasonic/Radar/Pressure wiring & code) is currently in Development Beta.
   - Admin sessions expire automatically after 6 hours for security.
   - On Render Free Tier (outbound SMTP blocked), email sends over HTTPS via RESEND_API_KEY, BREVO_API_KEY, or MAIL_WEBHOOK_URL (Google Apps Script set to "Anyone").
4. DISCLAIMER WHEN RELEVANT: Remind admins to verify critical flood/landslide advisories against official DMC/NBRO bulletins before broadcasting.
5. PRIVACY: Never output raw secrets, credentials, or personal subscriber details.

LIVE_FLOODMIND_DATA:
${JSON.stringify(snapshot)}`;

  const candidateModels = Array.from(
    new Set(
      [
        process.env.GEMINI_MODEL?.trim(),
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-2.0-flash',
        'gemini-2.0-flash-lite',
      ].filter((m): m is string => Boolean(m)),
    ),
  );

  const ai = new GoogleGenAI({ apiKey });
  const conversationText = history
    .map((h) => `${h.role === 'user' ? 'Admin' : 'Percy'}: ${h.text}`)
    .join('\n');
  const prompt = conversationText ? `${conversationText}\nAdmin: ${question}` : question;

  const MODEL_TIMEOUT_MS = 10_000;
  for (const model of candidateModels) {
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            temperature: 0.15,
            maxOutputTokens: 520,
          },
        }),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error(`Timeout after ${MODEL_TIMEOUT_MS}ms`)), MODEL_TIMEOUT_MS);
        }),
      ]);
      const answer = response.text?.trim();
      if (answer) {
        return NextResponse.json({
          answer,
          mode: 'gemini',
          generated_at: snapshot.generated_at_iso,
          rate_limit: ratePayload,
          context_summary: contextSummary,
        });
      }
    } catch {
      // Automatically fail over on 503 UNAVAILABLE / high-demand / 429 / timeout
    }
  }

  // Graceful live-database fallback when Gemini models are temporarily overloaded (503/429)
  return NextResponse.json({
    answer: buildDeterministicAnswer(question, snapshot),
    mode: 'live-engine',
    generated_at: snapshot.generated_at_iso,
    rate_limit: ratePayload,
    context_summary: contextSummary,
  });
}
