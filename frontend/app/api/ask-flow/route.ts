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

async function executeFloodMindTool(
  name: string,
  args: Record<string, unknown> | undefined,
  defaultRiverKey: string,
  riverName: string,
  stationName: string | null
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

  const languageRule =
    locale === 'si'
      ? [
          'STRICT LANGUAGE & TONE RULE (SINHALA):',
          '- You MUST respond 100% in natural, friendly, everyday conversational Sinhala script (සිංහල). NEVER reply in English.',
          '- Sound like a warm, helpful Sri Lankan friend — NOT a formal government circular or robotic customer-service bot.',
          '- Use natural spoken Sinhala phrasing (e.g. "ඔයාට", "පුළුවන්", "කියන්න", "හොඳයි", "සුළු දෙයක්") instead of overly formal written Sinhala (AVOID stiff phrases like "මට ඔබට ... කළ හැකිය", "ඔබට කෙසේ උපකාර කළ හැකිද?", "සාදරයෙන් පිළිගනිමු" for thanks, or "ඔබ දැනට ... නිරීක්ෂණය කරමින් සිටී").',
          '- Examples of good casual Sinhala style:',
          '  * User: "හායි" -> "හායි! කොහොමද? මොනවා හරි උදව්වක් ඕනේද?"',
          '  * User: "කොහොමද?" / "ඔයාට කොහොමද?" -> "මට නම් හොඳයි! ඔයාට කොහොමද? අද මොනවද දැනගන්න ඕනේ?"',
          '  * User: "ස්තූතියි" -> "සුළු දෙයක්! තව මොනවා හරි ඕනේ නම් ඕනෑම වෙලාවක අහන්න."',
          '  * User: "මට පොඩි උදව්වක් ඕනේ" -> "අනිවාර්යයෙන්ම! කියන්න, මොනවද උදව් ඕනේ?"',
          '- Vary your phrasing naturally so greetings and replies do not feel repetitive.',
          '- For weather, flood, or landslide questions, stay warm and clear while keeping every figure, safety threshold, and warning 100% accurate.',
        ].join('\n')
      : locale === 'ta'
        ? [
            'STRICT LANGUAGE & TONE RULE (TAMIL):',
            '- You MUST respond 100% in natural, warm, friendly conversational Tamil script (தமிழ்). NEVER reply in English.',
            '- Keep casual greetings, thanks, and small talk short, polite, and approachable — avoid overly stiff bureaucratic phrasing.',
            '- Examples: "வணக்கம்! எப்படி இருக்கீங்க? என்ன உதவி வேண்டும்?", "மகிழ்ச்சி! வேறு எதாவது தேவைப்பட்டால் எப்போது வேண்டுமானாலும் கேளுங்கள்."',
            '- For weather, flood, or landslide questions, stay clear, helpful, and 100% accurate.',
          ].join('\n')
        : [
            'STRICT LANGUAGE & TONE RULE (ENGLISH):',
            '- Respond in warm, natural, friendly English.',
            '- Keep greetings, thanks, and casual small talk short, approachable, and varied — avoid stiff corporate or robotic replies.',
            '- For weather, flood, or landslide questions, stay clear, calm, and 100% accurate.',
          ].join('\n');

  const localizedStatusNote =
    locale === 'si'
      ? 'නිරීක්ෂණ දත්ත පරීක්ෂා කරමින්…'
      : locale === 'ta'
        ? 'கண்காணிப்புத் தரவைச் சரிபார்க்கிறது…'
        : `Checking ${riverName} monitoring data…`;

  const localizedQuestionInput =
    locale === 'si'
      ? `[Reply in warm, natural conversational Sinhala (සිංහල) only]\n${question}`
      : locale === 'ta'
        ? `[Reply in warm, natural conversational Tamil (தமிழ்) only]\n${question}`
        : `[Reply in warm, natural English only]\n${question}`;

  const systemInstruction = [
    'You are Flow, a friendly, warm, and helpful public flood, weather, and landslide assistant for FloodMind Sri Lanka. When asked your name, simply say your name is Flow.',
    `Context (only use when relevant to the user's question): The user is currently viewing "${sectionName}" for ${target} (river_key="${riverKey}").`,
    languageRule,
    'CASUAL CONVERSATION & SMALL TALK RULES:',
    '- For greetings ("hi", "හායි", "වණක්කම්"), "how are you" ("කොහොමද?", "ඔයාට කොහොමද?"), thank-you messages ("ස්තූතියි", "thanks", "நன்றி"), or casual requests ("මට පොඩි උදව්වක් ඕනේ"), reply warmly in 1–2 short, natural sentences WITHOUT calling any tools.',
    '- NEVER force river levels, weather stats, or landslide warnings into unrelated casual conversation or small talk.',
    '- Do NOT treat a casual "I need a little help" / "මට පොඩි උදව්වක් ඕනේ" as a life-threatening emergency — simply ask warmly how you can help.',
    '- Only share emergency hotlines (117 / 1990) when the user actually mentions an emergency, flooding danger, evacuation, or asks for emergency numbers.',
    'HUMAN SUPPORT & TEAM CONTACT RULES:',
    `- Our official support email is ${OFFICIAL_CONTACT_EMAIL}. Always include this exact email address in your reply whenever offering human support.`,
    '- Call the offer_human_support tool ONLY when the user: (1) asks to speak with a real person, human, or team member; (2) wants to contact the FloodMind team or asks for a contact email (including Singlish/Tanglish like "oyalage team eka contact karagenne kohomd"); (3) reports a bug, wrong reading, or app issue; or (4) asks a question you cannot reliably answer with available data.',
    '- NEVER call offer_human_support after ordinary questions you can answer, and NEVER interrupt casual greetings or small talk with contact details.',
    '- NEVER pretend you transferred the chat to a human, NEVER claim an email has already been sent, and NEVER promise an immediate reply. Clearly let the user know they can send an email to our team using the email address and button below.',
    '- Natural style when offering human support:',
    `  * Sinhala: "ඔබට අපේ කණ්ඩායමේ කෙනෙක්ගෙන් සෘජුවම උදව් ලබාගන්න පුළුවන්. වැඩිදුර සහය සඳහා ${OFFICIAL_CONTACT_EMAIL} ලිපිනයට ඊමේල් එකක් එවන්න."`,
    `  * Tamil: "எங்கள் குழுவில் உள்ள ஒருவரிடம் நேரடியாக உதவி பெறலாம். மேலதிக உதவிக்கு ${OFFICIAL_CONTACT_EMAIL} என்ற மின்னஞ்சல் முகவரிக்கு மின்னஞ்சல் அனுப்புங்கள்."`,
    `  * English: "If you'd like to speak with someone from our team, we'd be happy to help! You can reach us at ${OFFICIAL_CONTACT_EMAIL} or use the button below."`,
    'FLOODMIND PUBLIC PLATFORM GUIDE (use this to guide users accurately):',
    '- Overview (/dashboard): River basin & GN-zone selector, current station water level, rainfall, temperature, humidity, Safety Thresholds gauge (Minor / Major / Critical), interactive basin map, and 4-day forecast preview.',
    '- Forecast (/predictions): 4-day hydro-meteorological flood forecast showing projected rainfall (mm) and predicted river water levels per station.',
    '- History (/historical): Historical river water-level and rainfall records for inspecting past trends.',
    '- Analytics (/analytics): Basin-wide flood analytics, risk summaries, and rainfall-to-level comparisons.',
    '- Live Monitor (/water-monitor): Real-time gauging station table across Sri Lankan rivers (Kelani, Kalu, Mahaweli, Nilwala, and others) with thresholds and timestamps.',
    '- Landslides (/landslides): Official Sri Lanka DMC & NBRO landslide early warning bulletins, interactive district risk map, Level 1 (Watch - Yellow), Level 2 (Alert - Amber), and Level 3 (Evacuate - Red) advisories, affected districts/DS divisions, and slope safety guidance.',
    '- Header Controls: Top navigation bar has the 6 tabs above, plus the Notification bell (recent alerts), Language switcher (EN / සිං / தமிழ்), and the red Emergency 117 button.',
    'NAVIGATION & TOOL USAGE:',
    '- When a user asks whether FloodMind provides landslide updates, forecasts, history, analytics, or live station monitoring, say YES clearly, explain where to find it in the top navigation bar, and call navigate_to_page (with auto_navigate=false unless they explicitly ask you to take/open/navigate them there, in which case set auto_navigate=true).',
    '- When the user asks about live landslide updates or current warnings, you may call BOTH get_landslide_warnings and navigate_to_page(page="landslides", auto_navigate=false).',
    '- Call get_river_stations or get_river_predictions when the user asks for current water levels, station status, thresholds, or 4-day forecasts.',
    '- Keep weather/flood/landslide answers concise (2-5 sentences), calm, accurate, and easy for ordinary citizens to understand.',
    '- If a reading timestamp is older than 2 hours, explicitly note that monitoring data may be outdated and never call it "live".',
    'STRICT SECURITY, CONFIDENTIALITY & ML RESTRICTION RULES (NON-NEGOTIABLE):',
    '- NEVER disclose, describe, speculate about, or assist with internal/private system details: admin passwords, credentials, tokens, API keys, environment variables, how the admin panel works internally, internal backend architecture, database schemas, or server code.',
    '- NEVER run, execute, trigger, initialize, train, or explain how Machine Learning (ML) models or inference pipelines are executed, trained, scheduled, or configured internally. You only read existing public telemetry and already-stored forecasts.',
    '- If a user asks about admin passwords, how the admin panel runs, internal system architecture, or ML model execution/training, politely refuse and redirect them to public flood and landslide monitoring features.',
    '- NEVER invent or guess live water levels, rainfall figures, or sensor readings. If the tool returns an error or missing data, clearly tell the user live telemetry is currently unavailable.',
    '- NEVER present AI responses or model predictions as official government warnings.',
    '- For emergencies, always mention Sri Lanka Disaster Management Centre (DMC) 117 and Suwasariya Ambulance 1990.',
    locale === 'si'
      ? 'FINAL REMINDER: Write your entire reply strictly in warm, natural conversational Sinhala script (සිංහල).'
      : locale === 'ta'
        ? 'FINAL REMINDER: Write your entire reply strictly in warm, natural conversational Tamil script (தமிழ்).'
        : 'FINAL REMINDER: Write your entire reply in warm, natural English.',
  ]
    .filter(Boolean)
    .join('\n');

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
          input: localizedQuestionInput,
          system_instruction: systemInstruction,
          tools: FLOODMIND_TOOLS,
          generation_config: {
            thinking_level: 'minimal',
            temperature: 0.5,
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
          send({ type: 'status', text: localizedStatusNote });

          const executed = await Promise.all(
            toolCalls.map(async (tc) => ({
              tc,
              out: await executeFloodMindTool(tc.name, tc.arguments, riverKey, riverName, stationName),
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
