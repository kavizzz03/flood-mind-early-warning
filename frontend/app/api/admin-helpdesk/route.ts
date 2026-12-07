import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export const dynamic = 'force-dynamic';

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
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      if (attempt === 2) return null;
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  const cookie = req.headers.get('cookie') || '';
  const base = resolveBackendBase();

  // Require authenticated administrator session
  const me = (await fetchJsonSafe(`${base}/admin/me`, cookie)) as {
    admin?: { username?: string; full_name?: string } | null;
  } | null;
  if (!me?.admin) {
    return NextResponse.json({ error: 'Administrator authentication required.' }, { status: 401 });
  }

  let question = '';
  let history: Array<{ role: 'user' | 'assistant'; text: string }> = [];
  try {
    const body = (await req.json()) as {
      question?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    };
    question = (body.question || '').trim();
    if (Array.isArray(body.history)) history = body.history.slice(-8);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!question) {
    return NextResponse.json({ error: 'Question cannot be empty.' }, { status: 400 });
  }

  // Gather live read-only FloodMind backend & Firestore snapshot
  const [health, stats, stations, rivers, scheduler, weatherProvider, accuracy, dmcStatus, landslides] =
    await Promise.all([
      fetchJsonSafe(`${base}/health`, cookie),
      fetchJsonSafe(`${base}/admin/stats`, cookie),
      fetchJsonSafe(`${base}/stations`, cookie),
      fetchJsonSafe(`${base}/rivers`, cookie),
      fetchJsonSafe(`${base}/admin/ml-scheduler`, cookie),
      fetchJsonSafe(`${base}/admin/weather-provider`, cookie),
      fetchJsonSafe(`${base}/predictions/accuracy?river=all`, cookie),
      fetchJsonSafe(`${base}/admin/dmc-ingestion/status`, cookie),
      fetchJsonSafe(`${base}/admin/landslides?page=1&page_size=25`, cookie),
    ]);

  const stationList = Array.isArray(stations) ? stations : [];
  const alertStations = stationList.filter((s: Record<string, unknown>) => {
    const st = String(s.alert_status || 'NORMAL').toUpperCase();
    return st !== 'NORMAL';
  });

  const snapshot = {
    generated_at_iso: new Date().toISOString(),
    admin: me.admin,
    health,
    stats,
    rivers_count: Array.isArray(rivers) ? rivers.length : 0,
    rivers: Array.isArray(rivers)
      ? rivers.map((r: Record<string, unknown>) => ({ key: r.key, name: r.name }))
      : [],
    stations_total: stationList.length,
    alert_stations: alertStations.map((s: Record<string, unknown>) => ({
      id: s.id,
      name: s.name,
      river_key: s.river_key,
      current_water_level_m: s.current_water_level,
      alert_status: s.alert_status,
      recorded_at: s.recorded_at,
    })),
    stations_summary: stationList.map((s: Record<string, unknown>) => ({
      id: s.id,
      name: s.name,
      river_key: s.river_key,
      level_m: s.current_water_level,
      status: s.alert_status || 'NORMAL',
      minor_m: s.minor_flood_m,
      major_m: s.major_flood_m,
      critical_m: s.critical_flood_m,
      recorded_at: s.recorded_at,
    })),
    ml_scheduler: scheduler,
    weather_provider: weatherProvider,
    accuracy_summary: accuracy
      ? {
          overall_live_accuracy_pct: (accuracy as Record<string, unknown>).overall_live_accuracy_pct,
          overall_validation_accuracy_pct: (accuracy as Record<string, unknown>).overall_validation_accuracy_pct,
          kelani_accuracy_pct: (accuracy as Record<string, unknown>).kelani_accuracy_pct,
          kalu_accuracy_pct: (accuracy as Record<string, unknown>).kalu_accuracy_pct,
          evaluated_at: (accuracy as Record<string, unknown>).evaluated_at,
          stations_with_large_rise: Array.isArray((accuracy as Record<string, unknown>).stations)
            ? ((accuracy as Record<string, unknown>).stations as Array<Record<string, unknown>>)
                .filter((st) => Number(st.predicted_level_m) > Number(st.actual_level_m) + 0.1)
                .map((st) => ({
                  station_name: st.station_name,
                  river_key: st.river_key,
                  actual_m: st.actual_level_m,
                  predicted_m: st.predicted_level_m,
                  predicted_status: st.predicted_status,
                }))
            : [],
        }
      : null,
    dmc_ingestion: dmcStatus,
    landslides_summary: landslides
      ? {
          total: (landslides as Record<string, unknown>).total,
          items: Array.isArray((landslides as Record<string, unknown>).items)
            ? ((landslides as Record<string, unknown>).items as Array<Record<string, unknown>>).slice(0, 12).map((l) => ({
                district: l.district,
                ds_division: l.ds_division,
                level: l.level,
                risk_label: l.risk_label,
                issued_at: l.issued_at,
                status: l.status,
              }))
            : [],
        }
      : null,
  };

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey) {
    return NextResponse.json({
      answer:
        `Live FloodMind snapshot (Gemini key not configured in frontend/.env):\n` +
        `• Stations: ${snapshot.stations_total} monitored (${snapshot.alert_stations.length} active flood alerts)\n` +
        `• Landslides: ${(snapshot.landslides_summary?.total as number) ?? 0} reports\n` +
        `• ML Scheduler: ${(scheduler as Record<string, unknown> | null)?.enabled ? 'Enabled' : 'Paused'}\n` +
        `• Weather Provider: ${(weatherProvider as Record<string, unknown> | null)?.provider || 'open-meteo'}`,
      mode: 'snapshot-fallback',
    });
  }

  const systemInstruction = `You are the FloodMind Admin Help Desk, a read-only operational assistant for Sri Lanka's FloodMind Early Warning System Command Center.

STRICT RULES:
1. READ-ONLY ACCESS: You can ONLY read and explain the live FloodMind backend & Firestore data provided in LIVE_FLOODMIND_DATA below. You CANNOT execute write actions (do not pretend to send emails, delete records, create alerts, or run DMC/ML jobs). If the admin asks to perform an action, explain clearly which button/module in the Command Center performs it (e.g., Quick Actions -> Sync DMC Reports, Run ML Forecast, Create Alert, or Mail & Alert Center) and remind them it requires administrator confirmation.
2. GROUNDING: Base every number, station name, timestamp, accuracy %, and status strictly on LIVE_FLOODMIND_DATA. Never invent station readings or timestamps. If a field is null or missing, state that it is currently unavailable.
3. STYLE: Be concise, structured (use short bullet points), and actionable for an emergency operations administrator.

LIVE_FLOODMIND_DATA:
${JSON.stringify(snapshot)}`;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const conversationText = history
      .map((h) => `${h.role === 'user' ? 'Admin' : 'Help Desk'}: ${h.text}`)
      .join('\n');
    const prompt = conversationText ? `${conversationText}\nAdmin: ${question}` : question;

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.2,
        maxOutputTokens: 600,
      },
    });

    const answer = response.text?.trim() || 'No response generated from Gemini.';
    return NextResponse.json({ answer, mode: 'gemini' });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        answer:
          `Gemini Help Desk encountered an error (${detail}). Live snapshot:\n` +
          `• Stations: ${snapshot.stations_total} monitored (${snapshot.alert_stations.length} active flood alerts)\n` +
          `• Landslides: ${(snapshot.landslides_summary?.total as number) ?? 0} reports\n` +
          `• ML Scheduler: ${(scheduler as Record<string, unknown> | null)?.enabled ? 'Enabled' : 'Paused'}`,
        mode: 'fallback',
      },
      { status: 200 },
    );
  }
}
