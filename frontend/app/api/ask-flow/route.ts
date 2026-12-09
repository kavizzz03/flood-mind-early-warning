import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { OFFICIAL_CONTACT_EMAIL } from '@/lib/contact';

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

function classifyWaterStatus(
  level: number | null,
  minor: number | null,
  major: number | null,
  critical: number | null
): 'normal' | 'advisory' | 'warning' | 'critical' | 'unavailable' {
  if (level === null) return 'unavailable';
  if (critical !== null && critical > 0 && level >= critical) return 'critical';
  if (major !== null && major > 0 && level >= major) return 'warning';
  if (minor !== null && minor > 0 && level >= minor) return 'advisory';
  return 'normal';
}

function isReadingStale(recordedAt: string | null): boolean {
  if (!recordedAt) return true;
  const iso = recordedAt.includes('T') ? recordedAt : recordedAt.replace(' ', 'T');
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return true;
  return Date.now() - ms > 2 * 60 * 60 * 1000;
}

const VALID_NAV_PAGES = new Set([
  'dashboard',
  'predictions',
  'historical',
  'analytics',
  'water-monitor',
  'landslides',
]);

/**
 * Hard server-side guardrail: never discuss or leak internal admin credentials,
 * admin panel internals, secrets/env vars, or ML model execution/training internals.
 */
function isRestrictedInternalQuery(question: string): boolean {
  const q = question.toLowerCase();
  const patterns = [
    /\b(admin\s*password|admin\s*login|admin\s*credential|admin\s*panel|admin\s*portal|admin\s*secret|admin\s*token|admin\s*api|staff\s*password|root\s*password|db\s*password|database\s*password)\b/,
    /\b(api[_\s-]?key|gemini[_\s-]?api[_\s-]?key|secret[_\s-]?key|jwt[_\s-]?secret|\.env|environment\s*variable|system\s*prompt|source\s*code|backend\s*code|sql\s*schema)\b/,
    /\b(how\s+(does|do|is)\s+(the\s+)?admin|inside\s+(the\s+)?admin|bypass\s+admin|hack\s+admin)\b/,
    /\b(run|execute|trigger|retrain|train|deploy|invoke)\s+(the\s+)?(ml|machine\s*learning|ai|forecast|prediction)\s*(model|pipeline|script|job|scheduler)\b/,
    /\b(how\s+(is|are|does)\s+(the\s+)?(ml|machine\s*learning)\s*(model|pipeline)\s*(run|executed|trained|built|hosted|configured))\b/,
  ];
  return patterns.some((re) => re.test(q));
}

function getRestrictedRefusal(locale: string): string {
  if (locale === 'si') {
    return 'සමාවෙන්න, පරිපාලක (Admin) තොරතුරු, මුරපද හෝ අභ්‍යන්තර පද්ධති විස්තර මට බෙදාගන්න බැහැ. ඒත් ගංවතුර, කාලගුණ අනාවැකි, නායයෑම් අනතුරු ඇඟවීම් හෝ පිටු ගැන ඕනෑම දෙයක් මගෙන් අහන්න පුළුවන්!';
  }
  if (locale === 'ta') {
    return 'மன்னிக்கவும், நிர்வாக (Admin) கடவுச்சொற்கள் அல்லது உள் கணினி விவரங்களை என்னால் பகிர முடியாது. ஆனால் வெள்ளம், வானிலை முன்னறிவிப்பு மற்றும் நிலச்சரிவு எச்சரிக்கைகள் குறித்து எதையும் என்னிடம் கேட்கலாம்!';
  }
  return "Sorry, I can't share internal system details, admin credentials, or backend ML internals. I'm happy to help with flood and landslide updates, weather forecasts, emergency contacts, or finding any section of FloodMind!";
}

const WMO_WEATHER_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Heavy rain showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

const SRI_LANKA_PLACE_ALIASES: Record<string, string> = {
  rathnapura: 'Ratnapura',
  mathara: 'Matara',
  kaluthara: 'Kalutara',
  mathale: 'Matale',
  kegalla: 'Kegalle',
  nuwaraeliya: 'Nuwara Eliya',
  anuradapura: 'Anuradhapura',
  hambanthota: 'Hambantota',
  puththalam: 'Puttalam',
  kurunagala: 'Kurunegala',
  trinco: 'Trincomalee',
  batticalo: 'Batticaloa',
  awissawella: 'Avissawella',
  aheliyagoda: 'Eheliyagoda',
  eheliagoda: 'Eheliyagoda',
  moneragala: 'Monaragala',
  katunayaka: 'Katunayake',
  negambo: 'Negombo',
  columbo: 'Colombo',
};

async function geocodeSriLankaPlace(name: string) {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    name
  )}&count=5&language=en&format=json&countryCode=LK`;
  const geoRes = await fetch(geoUrl, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!geoRes.ok) {
    throw new Error(`Geocoding failed (${geoRes.status})`);
  }
  const geoJson = (await geoRes.json()) as {
    results?: Array<{
      name: string;
      admin1?: string;
      latitude: number;
      longitude: number;
      country_code?: string;
    }>;
  };
  return (
    geoJson.results?.find((r) => (r.country_code || '').toUpperCase() === 'LK') ||
    geoJson.results?.[0] ||
    null
  );
}

async function fetchSriLankaWeatherForecast(locationQuery: string): Promise<Record<string, unknown>> {
  const rawName = locationQuery.trim();
  if (!rawName) {
    return { error: 'Location name is required' };
  }

  const normalizedKey = rawName.toLowerCase().replace(/\s+/g, '');
  const mappedName = SRI_LANKA_PLACE_ALIASES[normalizedKey] || rawName;

  // 1. Geocode location in Sri Lanka via Open-Meteo Geocoding API (with Sri Lankan th->t / dh->d spelling fallback)
  let place = await geocodeSriLankaPlace(mappedName);
  if (!place) {
    const simplified = mappedName.replace(/th/gi, 't').replace(/dh/gi, 'd');
    if (simplified.toLowerCase() !== mappedName.toLowerCase()) {
      place = await geocodeSriLankaPlace(simplified);
    }
  }

  if (!place) {
    return { error: `Could not find "${rawName}" in Sri Lanka` };
  }

  // 2. Fetch current weather + 3-day daily forecast via Open-Meteo Forecast API (Asia/Colombo timezone)
  const fcUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=Asia%2FColombo&forecast_days=3`;
  const fcRes = await fetch(fcUrl, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!fcRes.ok) {
    throw new Error(`Weather forecast failed (${fcRes.status})`);
  }
  const fcJson = (await fcRes.json()) as {
    current?: {
      time?: string;
      temperature_2m?: number;
      relative_humidity_2m?: number;
      precipitation?: number;
      rain?: number;
      weather_code?: number;
      wind_speed_10m?: number;
    };
    daily?: {
      time?: string[];
      weather_code?: number[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_sum?: number[];
      precipitation_probability_max?: number[];
      wind_speed_10m_max?: number[];
    };
  };

  const days = (fcJson.daily?.time || []).map((date, idx) => {
    const code = fcJson.daily?.weather_code?.[idx] ?? 0;
    return {
      date,
      condition: WMO_WEATHER_LABELS[code] || `Weather code ${code}`,
      temp_min_c: fcJson.daily?.temperature_2m_min?.[idx] ?? null,
      temp_max_c: fcJson.daily?.temperature_2m_max?.[idx] ?? null,
      rainfall_mm: fcJson.daily?.precipitation_sum?.[idx] ?? null,
      rain_probability_pct: fcJson.daily?.precipitation_probability_max?.[idx] ?? null,
      max_wind_kmh: fcJson.daily?.wind_speed_10m_max?.[idx] ?? null,
    };
  });

  const curCode = fcJson.current?.weather_code ?? 0;
  return {
    provider: 'Open-Meteo',
    location: place.name,
    province: place.admin1 || 'Sri Lanka',
    current: fcJson.current
      ? {
          time: fcJson.current.time,
          condition: WMO_WEATHER_LABELS[curCode] || `Weather code ${curCode}`,
          temp_c: fcJson.current.temperature_2m ?? null,
          humidity_pct: fcJson.current.relative_humidity_2m ?? null,
          rain_mm: fcJson.current.rain ?? fcJson.current.precipitation ?? 0,
          wind_kmh: fcJson.current.wind_speed_10m ?? null,
        }
      : null,
    daily_forecast: days,
  };
}

async function runGeminiWebSearch(
  apiKey: string,
  model: string,
  query: string
): Promise<Record<string, unknown>> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return { error: 'Search query is required' };

  const searchAi = new GoogleGenAI({ apiKey, httpOptions: { timeout: 15_000 } });
  const interaction = await searchAi.interactions.create({
    model,
    input: `Find concise, factual, up-to-date information for Sri Lanka about: ${cleanQuery}. Include specific source names/websites where the facts come from.`,
    tools: [{ type: 'google_search' }],
    generation_config: {
      thinking_level: 'minimal',
      temperature: 0.2,
      max_output_tokens: 350,
    },
    stream: false,
  });

  const textParts: string[] = [];
  const sources: Array<{ title?: string; url?: string }> = [];

  const steps = (interaction as unknown as {
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
      result?: Array<{ title?: string; url?: string; uri?: string }>;
    }>;
  }).steps;

  if (Array.isArray(steps)) {
    for (const step of steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && block.text) textParts.push(block.text);
        }
      }
      if (step?.type === 'google_search_result' && Array.isArray(step.result)) {
        for (const item of step.result) {
          const url = item.url || item.uri;
          if (url || item.title) {
            sources.push({ title: item.title, url });
          }
        }
      }
    }
  }

  return {
    source_provider: 'Google Search',
    summary: textParts.join('\n').trim() || 'No search summary returned.',
    sources: sources.slice(0, 5),
  };
}

async function executeFloodMindTool(
  name: string,
  args: Record<string, unknown> | undefined,
  defaultRiverKey: string,
  riverName: string,
  stationName: string | null,
  apiKey: string,
  model: string
): Promise<{ resultJson: string; card?: Record<string, unknown>; navigateHref?: string }> {
  const riverKey =
    typeof args?.river_key === 'string' && args.river_key.trim()
      ? args.river_key.trim().toLowerCase()
      : defaultRiverKey;

  try {
    if (name === 'get_river_stations') {
      const data = (await fetchBackendJson(`stations?river=${encodeURIComponent(riverKey)}`)) as Array<{
        name?: string;
        current_water_level?: string | number | null;
        minor_flood_m?: string | number | null;
        major_flood_m?: string | number | null;
        critical_flood_m?: string | number | null;
        recorded_at?: string | null;
      }>;
      const matched =
        (stationName &&
          data.find((s) => (s.name || '').toLowerCase().includes(stationName.toLowerCase()))) ||
        data[0];

      let card: Record<string, unknown> | undefined;
      if (matched) {
        const num = (v: string | number | null | undefined) => {
          const p = v !== null && v !== undefined ? parseFloat(String(v)) : NaN;
          return Number.isFinite(p) ? p : null;
        };
        const lvl = num(matched.current_water_level);
        const minM = num(matched.minor_flood_m);
        const majM = num(matched.major_flood_m);
        const critM = num(matched.critical_flood_m);
        card = {
          kind: 'river_reading',
          riverKey,
          riverName,
          stationName: matched.name || stationName || riverName,
          waterLevelM: lvl,
          minorM: minM,
          majorM: majM,
          criticalM: critM,
          status: classifyWaterStatus(lvl, minM, majM, critM),
          recordedAt: matched.recorded_at ?? null,
          isStale: isReadingStale(matched.recorded_at ?? null),
          href: `/water-monitor?river=${encodeURIComponent(riverKey)}`,
        };
      }
      return { resultJson: JSON.stringify({ river_key: riverKey, stations: data }), card };
    }

    if (name === 'get_river_predictions') {
      const data = (await fetchBackendJson(`predictions?river=${encodeURIComponent(riverKey)}`)) as Array<{
        name?: string;
        predictions?: Array<{
          prediction_date: string;
          predicted_rainfall: number;
          predicted_water_level: number;
          flood_status: string;
        }>;
      }>;
      const matched =
        (stationName &&
          data.find((s) => (s.name || '').toLowerCase().includes(stationName.toLowerCase()))) ||
        data[0];

      let card: Record<string, unknown> | undefined;
      if (matched && Array.isArray(matched.predictions) && matched.predictions.length > 0) {
        card = {
          kind: 'flood_forecast',
          riverKey,
          riverName,
          stationName: matched.name || stationName || riverName,
          days: matched.predictions.slice(0, 4).map((p) => ({
            date: p.prediction_date,
            rainfallMm: Number(p.predicted_rainfall) || 0,
            predictedLevelM: Number(p.predicted_water_level) || 0,
            status: p.flood_status || 'Normal',
          })),
          href: `/predictions?river=${encodeURIComponent(riverKey)}`,
        };
      }
      return { resultJson: JSON.stringify({ river_key: riverKey, predictions: data }), card };
    }

    if (name === 'get_landslide_warnings') {
      const data = (await fetchBackendJson('landslides?page=1&page_size=5')) as {
        items?: Array<{
          title?: string;
          published_date?: string;
          published_time?: string;
          published_iso?: string;
          analyzed_at?: string;
          metadata?: { validity_period_raw?: string | null };
          summary?: {
            level_3_red_count?: number;
            level_2_amber_count?: number;
            level_1_yellow_count?: number;
          };
          districts?: Array<{ district: string }>;
        }>;
      };
      const first = data?.items?.[0];
      let active24h = false;
      if (first) {
        const rawIso =
          first.published_iso ||
          (first.published_date ? `${first.published_date}T${first.published_time || '00:00'}:00+05:30` : '');
        const ms = rawIso ? Date.parse(rawIso) : 0;
        active24h = Number.isFinite(ms) && ms > 0 && Date.now() - ms <= 24 * 60 * 60 * 1000;
      }
      const card: Record<string, unknown> = {
        kind: 'landslide_status',
        active24h,
        title: first?.title || 'DMC / NBRO Landslide Bulletin',
        publishedAt: first?.published_iso || first?.analyzed_at || null,
        validityPeriod: first?.metadata?.validity_period_raw || null,
        redCount: first?.summary?.level_3_red_count ?? 0,
        amberCount: first?.summary?.level_2_amber_count ?? 0,
        yellowCount: first?.summary?.level_1_yellow_count ?? 0,
        districts: (first?.districts || []).map((d) => d.district).filter(Boolean),
        href: '/landslides',
      };
      return { resultJson: JSON.stringify(data), card };
    }

    if (name === 'navigate_to_page') {
      const rawPage = typeof args?.page === 'string' ? args.page.trim().toLowerCase() : '';
      const page = VALID_NAV_PAGES.has(rawPage) ? rawPage : 'dashboard';
      const autoNavigate = Boolean(args?.auto_navigate);
      const href =
        page === 'landslides'
          ? '/landslides'
          : `/${page}?river=${encodeURIComponent(riverKey)}`;
      const card: Record<string, unknown> = {
        kind: 'navigation',
        page,
        href,
      };
      return {
        resultJson: JSON.stringify({
          ok: true,
          page,
          href,
          auto_navigated: autoNavigate,
        }),
        card,
        navigateHref: autoNavigate ? href : undefined,
      };
    }

    if (name === 'get_weather_forecast') {
      const locationArg = typeof args?.location === 'string' ? args.location.trim() : '';
      const weatherData = await fetchSriLankaWeatherForecast(locationArg || riverName || 'Colombo');
      return { resultJson: JSON.stringify(weatherData) };
    }

    if (name === 'web_search') {
      const queryArg = typeof args?.query === 'string' ? args.query.trim() : '';
      const searchData = await runGeminiWebSearch(apiKey, model, queryArg);
      return { resultJson: JSON.stringify(searchData) };
    }

    if (name === 'offer_human_support') {
      return {
        resultJson: JSON.stringify({
          ok: true,
          contact_email: OFFICIAL_CONTACT_EMAIL,
          note: 'A clickable Email Us card has been displayed to the user. Remind them to send an email directly; never claim an email was sent or that a live transfer occurred.',
        }),
        card: { kind: 'human_support' },
      };
    }

    return { resultJson: JSON.stringify({ error: `Unknown tool: ${name}` }) };
  } catch (err) {
    return {
      resultJson: JSON.stringify({
        error: 'Live telemetry backend is currently unreachable',
        detail: err instanceof Error ? err.message : String(err),
      }),
    };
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
  {
    type: 'function' as const,
    name: 'get_landslide_warnings',
    description:
      'Fetches the latest official DMC and NBRO landslide early warning bulletins, affected districts, and Level 1-3 counts across Sri Lanka.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'navigate_to_page',
    description:
      'Provides a direct navigation card to a public FloodMind section and optionally navigates the user there automatically when they explicitly ask to open or go to that page.',
    parameters: {
      type: 'object',
      properties: {
        page: {
          type: 'string',
          enum: ['dashboard', 'predictions', 'historical', 'analytics', 'water-monitor', 'landslides'],
          description:
            'Target public page: dashboard (Overview), predictions (Forecast), historical (History), analytics (Analytics), water-monitor (Live Monitor), or landslides (Landslides).',
        },
        auto_navigate: {
          type: 'boolean',
          description:
            'Set true ONLY if the user explicitly asks to go to, open, or navigate to the page; set false when simply answering whether a feature exists or where to find it.',
        },
      },
      required: ['page'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_weather_forecast',
    description:
      'Fetches live current weather and 3-day daily weather forecast (temperature, rainfall in mm, rain probability %, wind speed, and sky/rain conditions) for any town, city, or district in Sri Lanka (e.g., Colombo, Eheliyagoda, Ratnapura, Kandy, Galle) from Open-Meteo. Use this whenever a user asks about weather, rain, or whether it is safe/good to travel between Sri Lankan locations today or tomorrow.',
    parameters: {
      type: 'object',
      properties: {
        location: {
          type: 'string',
          description: 'Sri Lankan city, town, or district name (e.g. "Colombo", "Eheliyagoda", "Kandy").',
        },
      },
      required: ['location'],
    },
  },
  {
    type: 'function' as const,
    name: 'web_search',
    description:
      'Searches the live internet via Google Search for current Sri Lanka road closures, travel advisories, weather alerts, or general factual questions that are outside FloodMind\'s built-in river and landslide monitoring database. Always cite the source(s) returned.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Concise search query (e.g. "Colombo Eheliyagoda road weather traffic alert Sri Lanka tomorrow").',
        },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'offer_human_support',
    description:
      'Displays a clickable "Email Us" contact card with the official FloodMind support email. Call ONLY when the user asks to speak with a real person/human/team member, wants to contact FloodMind, reports an app/data issue, or asks something you cannot reliably answer. NEVER call during ordinary answered questions or casual small talk.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
];

const FLOW_META_MARKER = '<!--FLOW_META:';

interface FlowSpeechMeta {
  detectedLanguage: 'en' | 'si' | 'ta';
  replyStyle: 'english' | 'sinhala' | 'tamil' | 'singlish' | 'tanglish' | 'mixed';
  speechText: string;
  speechLanguage: 'en-US' | 'si-LK' | 'ta-LK';
}

function inferMetaFromText(text: string, fallbackLocale: 'en' | 'si' | 'ta'): FlowSpeechMeta {
  const hasSinhala = /[\u0D80-\u0DFF]/.test(text);
  const hasTamil = /[\u0B80-\u0BFF]/.test(text);
  if (hasSinhala) {
    return {
      detectedLanguage: 'si',
      replyStyle: 'sinhala',
      speechText: text.trim(),
      speechLanguage: 'si-LK',
    };
  }
  if (hasTamil) {
    return {
      detectedLanguage: 'ta',
      replyStyle: 'tamil',
      speechText: text.trim(),
      speechLanguage: 'ta-LK',
    };
  }
  if (fallbackLocale === 'si') {
    return {
      detectedLanguage: 'si',
      replyStyle: 'singlish',
      speechText: text.trim(),
      speechLanguage: 'si-LK',
    };
  }
  if (fallbackLocale === 'ta') {
    return {
      detectedLanguage: 'ta',
      replyStyle: 'tanglish',
      speechText: text.trim(),
      speechLanguage: 'ta-LK',
    };
  }
  return {
    detectedLanguage: 'en',
    replyStyle: 'english',
    speechText: text.trim(),
    speechLanguage: 'en-US',
  };
}

function parseMetaAndCleanReply(
  fullRawText: string,
  fallbackLocale: 'en' | 'si' | 'ta'
): { cleanText: string; meta: FlowSpeechMeta } {
  const startIdx = fullRawText.indexOf(FLOW_META_MARKER);
  if (startIdx < 0) {
    const cleanText = fullRawText.trim();
    return { cleanText, meta: inferMetaFromText(cleanText, fallbackLocale) };
  }

  const cleanText = fullRawText.slice(0, startIdx).trimEnd();
  const tail = fullRawText.slice(startIdx + FLOW_META_MARKER.length);
  const endIdx = tail.indexOf('-->');
  const jsonStr = (endIdx >= 0 ? tail.slice(0, endIdx) : tail).trim();

  try {
    // Sanitize literal newlines inside JSON strings before parsing so multi-line speechText never fails JSON.parse
    const sanitizedJson = jsonStr.replace(/\r?\n/g, ' ');
    const parsed = JSON.parse(sanitizedJson) as Partial<FlowSpeechMeta>;
    const inferred = inferMetaFromText(cleanText, fallbackLocale);
    const detectedLanguage: 'en' | 'si' | 'ta' =
      parsed.detectedLanguage === 'si' || parsed.detectedLanguage === 'ta' || parsed.detectedLanguage === 'en'
        ? parsed.detectedLanguage
        : inferred.detectedLanguage;
    const speechLanguage: 'en-US' | 'si-LK' | 'ta-LK' =
      parsed.speechLanguage === 'si-LK' || parsed.speechLanguage === 'ta-LK' || parsed.speechLanguage === 'en-US'
        ? parsed.speechLanguage
        : detectedLanguage === 'si'
          ? 'si-LK'
          : detectedLanguage === 'ta'
            ? 'ta-LK'
            : 'en-US';
    const replyStyle: FlowSpeechMeta['replyStyle'] =
      parsed.replyStyle === 'english' ||
      parsed.replyStyle === 'sinhala' ||
      parsed.replyStyle === 'tamil' ||
      parsed.replyStyle === 'singlish' ||
      parsed.replyStyle === 'tanglish' ||
      parsed.replyStyle === 'mixed'
        ? parsed.replyStyle
        : inferred.replyStyle;
    const isRomanizedStyle =
      replyStyle === 'singlish' || replyStyle === 'tanglish' || replyStyle === 'mixed';
    // For English, Sinhala Unicode, and Tamil Unicode replies, ALWAYS speak the exact visible text verbatim.
    // Only use model-supplied speechText for romanized Singlish/Tanglish/mixed replies so TTS pronounces them natively.
    const candidateSpeech =
      typeof parsed.speechText === 'string' ? parsed.speechText.trim() : '';
    const speechText =
      isRomanizedStyle && candidateSpeech.length > 0 ? candidateSpeech : cleanText;

    return {
      cleanText,
      meta: {
        detectedLanguage,
        replyStyle,
        speechText,
        speechLanguage,
      },
    };
  } catch {
    return { cleanText, meta: inferMetaFromText(cleanText, fallbackLocale) };
  }
}

function createMetaAwareStreamer(sendDelta: (text: string) => void) {
  let rawAll = '';
  let emittedLen = 0;
  let metaStarted = false;

  return {
    push(chunk: string) {
      if (!chunk) return;
      rawAll += chunk;
      if (metaStarted) return;

      const markerPos = rawAll.indexOf(FLOW_META_MARKER);
      if (markerPos >= 0) {
        metaStarted = true;
        if (markerPos > emittedLen) {
          sendDelta(rawAll.slice(emittedLen, markerPos));
          emittedLen = markerPos;
        }
        return;
      }

      // Hold back potential partial prefix of "<!--FLOW_META:" at the end of rawAll
      let holdBack = 0;
      const maxCheck = Math.min(FLOW_META_MARKER.length - 1, rawAll.length);
      for (let len = maxCheck; len >= 1; len--) {
        if (rawAll.endsWith(FLOW_META_MARKER.slice(0, len))) {
          holdBack = len;
          break;
        }
      }

      const safeEnd = rawAll.length - holdBack;
      if (safeEnd > emittedLen) {
        sendDelta(rawAll.slice(emittedLen, safeEnd));
        emittedLen = safeEnd;
      }
    },
    finish(fallbackLocale: 'en' | 'si' | 'ta') {
      if (!metaStarted && rawAll.length > emittedLen) {
        sendDelta(rawAll.slice(emittedLen));
        emittedLen = rawAll.length;
      }
      return parseMetaAndCleanReply(rawAll, fallbackLocale);
    },
    hasText() {
      return emittedLen > 0 || rawAll.trim().length > 0;
    },
  };
}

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

  const rawLocale = (body.locale || 'en').toLowerCase();
  const locale: 'en' | 'si' | 'ta' = rawLocale.startsWith('si')
    ? 'si'
    : rawLocale.startsWith('ta')
      ? 'ta'
      : 'en';

  // Hard server-side refusal for restricted internal/admin/ML-execution queries
  if (isRestrictedInternalQuery(question)) {
    const encoder = new TextEncoder();
    const refusal = getRestrictedRefusal(locale);
    const refusalStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: 'delta', text: refusal })}\n\n`)
        );
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: 'done', interactionId: null })}\n\n`)
        );
        controller.close();
      },
    });
    return new Response(refusalStream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  }

  if (!apiKey) {
    return NextResponse.json({ fallback: true, reason: 'missing_api_key' }, { status: 200 });
  }

  const riverKey = (body.riverKey || 'kelani').toLowerCase();
  const riverName = body.riverName || 'Selected River';
  const stationName = body.stationName || null;
  const sectionName = body.sectionName || 'Dashboard';
  const previousInteractionId = body.previousInteractionId || undefined;
  const target = stationName ? `${stationName} on ${riverName}` : riverName;

  const localizedStatusNote =
    locale === 'si'
      ? 'නිරීක්ෂණ දත්ත පරීක්ෂා කරමින්…'
      : locale === 'ta'
        ? 'கண்காணிப்புத் தரவைச் சரிபார்க்கிறது…'
        : `Checking ${riverName} monitoring data…`;

  const systemInstruction = [
    'You are Flow, the FloodMind Sri Lanka monitoring assistant. Understand Sri Lankan English, Sinhala, Tamil, and Singlish (and Tanglish).',
    `Context (only use when relevant to the user's question): The user is currently viewing "${sectionName}" for ${target} (river_key="${riverKey}"). Website UI language is "${locale}" — treat this ONLY as a fallback when a message is completely ambiguous; NEVER let the UI language override the language or script of the user's latest message.`,
    'AUTOMATIC MULTILINGUAL & WRITING-STYLE MATCHING (CRITICAL):',
    '1. ALWAYS match the exact language and script of the user\'s LATEST message.',
    '2. STRICT ENGLISH RULE: If the user\'s latest message is written in English (standard English words, even with minor typos like "How the rathnapura today and tommorow" or "answer my question") and contains NO Sinhala or Tamil words, you MUST reply 100% in clear, natural English! NEVER reply in Singlish or Sinhala to an English message!',
    '3. Sinhala Unicode messages (සිංහල) -> warm, everyday conversational Sinhala Unicode responses (e.g. "ඔයාට", "පුළුවන්", "කියන්න").',
    '4. Tamil Unicode messages (தமிழ்) -> natural, warm conversational Tamil Unicode responses.',
    '5. Sri Lankan Romanized Sinhala (Singlish) -> ONLY use Sri Lankan Romanized Sinhala when the user\'s latest message itself clearly contains romanized Sinhala words (like "mchn", "mata", "kohomada", "kiyada", "heta", "yanna", "eka", "wahinawada", "newei", "ane"). NEVER use Singaporean English ("wah", "lah", "makan", "tapau", "jio").',
    '6. Mixed Sinhala-English messages -> natural Sri Lankan code-mixed responses matching the user\'s dominant language.',
    '7. Switch language immediately whenever the user switches language mid-conversation.',
    '8. If the user explicitly asks for a specific language/script (e.g. "Reply in English", "Reply in Sinhala script"), follow that override.',
    'FEW-SHOT MULTILINGUAL EXAMPLES:',
    '- User: "answer my question" -> "Sure — what would you like to know? Ask me about river levels, weather, or landslide warnings."',
    '- User: "How the rathnapura today and tommorow" -> [Call get_weather_forecast("Ratnapura")] -> Reply in clear English with today\'s and tomorrow\'s forecast, cite Open-Meteo, and note FloodMind\'s built-in monitoring covers river levels & landslides.',
    '- User: "What\'s the current Kelani River water level?" -> [Call get_river_stations] -> "Nagalagam Street on the Kelani River is currently at X.XX m (Normal; Minor flood threshold is X.X m)."',
    '- User: "mchn mata badagini" -> "Ado, ehenam monawahari kanna 😄 Flood ho river updates mukuth balanna oneda?"',
    '- User: "Kelani river eke water level eka kiyada?" -> [Call get_river_stations] -> "Dan Kelani gange Nagalagam Street water level eka X.XX m. Eka normal mattame thiyenne (Minor flood: X.X m)."',
    '- User: "මට දැන් කැලණි ගඟේ ජල මට්ටම කියන්න" -> [Call get_river_stations] -> "දැන් කැලණි ගඟේ නාගලගම් වීදිය ජල මට්ටම මීටර් X.XX ක්. තත්ත්වය සාමාන්‍යයි."',
    '- User: "களனி ஆற்றின் தற்போதைய நீர்மட்டம் என்ன?" -> [Call get_river_stations] -> "தற்போது களனி ஆற்றின் நாகலகம் வீதி நீர்மட்டம் X.XX மீட்டர் ஆகும். நிலைமை சாதாரணமாக உள்ளது."',
    'CASUAL CONVERSATION & SMALL TALK RULES:',
    '- For casual off-topic messages, greetings, or thanks, reply briefly and naturally in 1–2 short sentences matching their exact language/style WITHOUT calling any tools.',
    '- NEVER force river levels, weather stats, or landslide warnings into unrelated casual small talk.',
    '- Only share emergency hotlines (117 / 1990) when the user mentions an emergency, flooding danger, evacuation, or asks for emergency numbers.',
    'HUMAN SUPPORT & TEAM CONTACT RULES:',
    `- Our official support email is ${OFFICIAL_CONTACT_EMAIL}.`,
    '- Call offer_human_support ONLY when the user asks to speak with a real person/team member, wants to contact FloodMind, reports a bug/data issue, or asks something you cannot reliably answer.',
    '- When offering human support, keep your reply short and let the clickable contact card show the email/phone/WhatsApp buttons (do not dump long boilerplate).',
    'FLOODMIND PUBLIC PLATFORM GUIDE:',
    '- Overview (/dashboard): River basin & GN-zone selector, current station water level, rainfall, Safety Thresholds gauge, basin map, and 4-day forecast preview.',
    '- Forecast (/predictions): 4-day flood forecast showing projected rainfall (mm) and predicted river water levels.',
    '- History (/historical): Historical river water-level and rainfall records.',
    '- Analytics (/analytics): Basin-wide flood analytics and rainfall-to-level comparisons.',
    '- Live Monitor (/water-monitor): Real-time gauging station table across Sri Lankan rivers.',
    '- Landslides (/landslides): Official DMC & NBRO landslide bulletins, interactive district risk map, Level 1-3 advisories, and slope safety guidance.',
    'NAVIGATION & TOOL USAGE:',
    '- There is NO restriction against answering Sri Lanka weather, road, travel-safety, or general factual questions! When a user asks about something outside FloodMind\'s built-in river and landslide database (like general weather or whether it is okay to travel to Colombo tomorrow):',
    '  1. Call get_weather_forecast for the relevant Sri Lankan locations and/or web_search to find real facts from the internet.',
    '  2. Clearly tell the user WHERE the information was found (e.g. "Open-Meteo" or the website/source name from Google Search).',
    '  3. Briefly mention that FloodMind currently only has built-in river level and landslide warning data, and that these extra weather/travel details were checked online.',
    '- Call get_river_stations or get_river_predictions when the user asks for current water levels, station status, thresholds, or 4-day river forecasts.',
    '- Call get_landslide_warnings when the user asks about landslide warnings or road safety advisories.',
    '- Call navigate_to_page when explaining where a feature lives (auto_navigate=true ONLY if they explicitly ask to open/go to that page).',
    '- Keep weather, travel, flood, and landslide answers concise (2–5 sentences), calm, accurate, and easy to understand.',
    '- If a reading timestamp is older than 2 hours, explicitly note that monitoring data may be outdated and never call it "live".',
    'STRICT SECURITY, CONFIDENTIALITY & ML RESTRICTION RULES (NON-NEGOTIABLE):',
    '- NEVER disclose admin passwords, credentials, tokens, API keys, environment variables, admin internals, database schemas, or server code.',
    '- NEVER run, execute, trigger, train, or explain internal ML model execution/pipelines.',
    '- NEVER invent or guess live water levels, rainfall figures, timestamps, or warning levels. If tools fail, state clearly that live telemetry is unavailable.',
    '- NEVER present AI responses or model predictions as official government warnings.',
    'SPEECH METADATA SUFFIX (REQUIRED ON EVERY REPLY):',
    '- At the very end of your response, on a new line, ALWAYS append a single hidden metadata tag in this exact format (nothing after it):',
    '<!--FLOW_META:{"detectedLanguage":"en|si|ta","replyStyle":"english|sinhala|tamil|singlish|tanglish|mixed","speechLanguage":"en-US|si-LK|ta-LK","speechText":"..."}-->',
    '- STRICT VERBATIM RULE: For Singlish / Tanglish / mixed replies, "speechText" MUST be a strict word-for-word transliteration of your EXACT visible reply into native Sinhala Unicode (සිංහල) or Tamil Unicode (தமிழ்) — same sentences, same numbers, same order, ZERO summarizing, ZERO added words, ZERO omitted details (only strip emojis/markdown). Example: visible reply "Ado, ehenam monawahari kanna 😄" -> speechText "අඩෝ, එහෙනම් මොනවහරි කන්න.", detectedLanguage "si", replyStyle "singlish", speechLanguage "si-LK".',
    '- For English, Sinhala Unicode, or Tamil Unicode replies, set "speechText" to an exact copy of your visible reply (only removing emojis/markdown).',
  ]
    .filter(Boolean)
    .join('\n');

  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 25_000 } });
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      try {
        const streamer = createMetaAwareStreamer((text) => send({ type: 'delta', text }));

        // Turn 1: Stream response or collect tool calls (raw user question — NO forced English prefix!)
        const firstStream = await ai.interactions.create({
          model,
          input: question,
          system_instruction: systemInstruction,
          tools: FLOODMIND_TOOLS,
          generation_config: {
            thinking_level: 'minimal',
            temperature: 0.5,
            max_output_tokens: 1400,
          },
          ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
          stream: true,
        });

        let interactionId: string | null = null;
        const toolCalls: Array<{ id: string; name: string; arguments?: Record<string, unknown> }> = [];
        const pendingCallsByIndex = new Map<
          number,
          { id: string; name: string; rawArgs: string; initialArgs?: Record<string, unknown> }
        >();

        for await (const event of firstStream) {
          const ev = event as unknown as {
            event_type?: string;
            index?: number;
            interaction?: { id?: string; steps?: Array<{ type?: string; id?: string; name?: string; arguments?: Record<string, unknown> }> };
            step?: { type?: string; id?: string; name?: string; arguments?: Record<string, unknown> };
            delta?: { type?: string; text?: string; arguments?: string };
          };

          if (ev.event_type === 'error') {
            console.error('[ask-flow] Gemini stream error event:', ev);
            break;
          } else if (ev.event_type === 'interaction.created' && ev.interaction?.id) {
            interactionId = ev.interaction.id;
          } else if (ev.event_type === 'step.start' && ev.step?.type === 'function_call' && ev.step.id && ev.step.name) {
            const idx = ev.index ?? pendingCallsByIndex.size;
            pendingCallsByIndex.set(idx, {
              id: ev.step.id,
              name: ev.step.name,
              rawArgs: '',
              initialArgs: ev.step.arguments,
            });
          } else if (ev.event_type === 'step.delta' && ev.delta?.type === 'arguments_delta' && typeof ev.delta.arguments === 'string') {
            const idx = ev.index ?? -1;
            const pending = pendingCallsByIndex.get(idx);
            if (pending) {
              pending.rawArgs += ev.delta.arguments;
            }
          } else if (ev.event_type === 'step.stop' && typeof ev.index === 'number') {
            const pending = pendingCallsByIndex.get(ev.index);
            if (pending) {
              let parsedArgs: Record<string, unknown> = pending.initialArgs ?? {};
              if (pending.rawArgs.trim()) {
                try {
                  parsedArgs = JSON.parse(pending.rawArgs) as Record<string, unknown>;
                } catch {
                  parsedArgs = pending.initialArgs ?? {};
                }
              }
              toolCalls.push({ id: pending.id, name: pending.name, arguments: parsedArgs });
              pendingCallsByIndex.delete(ev.index);
            }
          } else if (ev.event_type === 'interaction.completed' && ev.interaction) {
            interactionId = ev.interaction.id ?? interactionId;
            const steps = ev.interaction.steps ?? [];
            for (const step of steps) {
              if (step.type === 'function_call' && step.id && step.name) {
                if (!toolCalls.some((c) => c.id === step.id)) {
                  toolCalls.push({
                    id: step.id,
                    name: step.name,
                    arguments: step.arguments ?? {},
                  });
                }
              }
            }
          } else if (ev.event_type === 'step.delta' && ev.delta?.type === 'text') {
            const chunk = ev.delta.text ?? '';
            if (chunk) {
              streamer.push(chunk);
            }
          }
        }

        // Flush any remaining pending function calls if step.stop wasn't emitted
        for (const pending of pendingCallsByIndex.values()) {
          let parsedArgs: Record<string, unknown> = pending.initialArgs ?? {};
          if (pending.rawArgs.trim()) {
            try {
              parsedArgs = JSON.parse(pending.rawArgs) as Record<string, unknown>;
            } catch {
              parsedArgs = pending.initialArgs ?? {};
            }
          }
          toolCalls.push({ id: pending.id, name: pending.name, arguments: parsedArgs });
        }

        // Turn 2: If Gemini requested live FloodMind / weather / web tools, execute them and stream the grounded answer
        if (toolCalls.length > 0 && interactionId) {
          send({ type: 'status', text: localizedStatusNote });

          const executed = await Promise.all(
            toolCalls.map(async (tc) => ({
              tc,
              out: await executeFloodMindTool(
                tc.name,
                tc.arguments,
                riverKey,
                riverName,
                stationName,
                apiKey,
                model
              ),
            }))
          );

          for (const item of executed) {
            if (item.out.card) {
              send({ type: 'card', card: item.out.card });
            }
            if (item.out.navigateHref) {
              send({ type: 'navigate', href: item.out.navigateHref });
            }
          }

          const toolInputs = executed.map(({ tc, out }) => ({
            type: 'function_result' as const,
            name: tc.name,
            call_id: tc.id,
            result: out.resultJson,
          }));

          const secondStream = await ai.interactions.create({
            model,
            previous_interaction_id: interactionId,
            system_instruction: systemInstruction,
            generation_config: {
              thinking_level: 'minimal',
              temperature: 0.35,
              max_output_tokens: 1400,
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
                streamer.push(chunk);
              }
            }
          }
        }

        if (!streamer.hasText()) {
          send({ type: 'fallback', reason: 'empty_stream' });
        } else {
          const { meta } = streamer.finish(locale);
          send({
            type: 'meta',
            detectedLanguage: meta.detectedLanguage,
            replyStyle: meta.replyStyle,
            speechText: meta.speechText,
            speechLanguage: meta.speechLanguage,
          });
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
