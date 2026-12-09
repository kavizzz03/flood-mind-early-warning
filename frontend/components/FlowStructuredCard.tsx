'use client';

import { Link } from '@/i18n/navigation';
import { formatDecimal, formatShortDate, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';
import { getLocalizedDistrictName } from '@/i18n/zones';
import { buildSupportMailto, OFFICIAL_CONTACT_EMAIL } from '@/lib/contact';
import type { Lang } from '@/components/LanguageContext';

export type FlowCardSeverity = 'normal' | 'advisory' | 'warning' | 'critical' | 'unavailable';

export type FlowNavPage =
  | 'dashboard'
  | 'predictions'
  | 'historical'
  | 'analytics'
  | 'water-monitor'
  | 'landslides';

export type FlowCardData =
  | {
      kind: 'river_reading';
      riverKey: string;
      riverName: string;
      stationName: string;
      waterLevelM: number | null;
      minorM: number | null;
      majorM: number | null;
      criticalM: number | null;
      status: FlowCardSeverity;
      recordedAt: string | null;
      isStale: boolean;
      href: string;
    }
  | {
      kind: 'flood_forecast';
      riverKey: string;
      riverName: string;
      stationName: string;
      days: Array<{
        date: string;
        rainfallMm: number;
        predictedLevelM: number;
        status: string;
      }>;
      href: string;
    }
  | {
      kind: 'landslide_status';
      active24h: boolean;
      title: string;
      publishedAt: string | null;
      validityPeriod: string | null;
      redCount: number;
      amberCount: number;
      yellowCount: number;
      districts: string[];
      href: string;
    }
  | {
      kind: 'navigation';
      page: FlowNavPage;
      href: string;
    }
  | {
      kind: 'emergency';
    }
  | {
      kind: 'human_support';
    };

const CARD_COPY: Record<
  Lang,
  {
    waterLevel: string;
    minor: string;
    major: string;
    critical: string;
    measuredAt: string;
    staleNotice: string;
    viewMonitor: string;
    forecastHeading: string;
    viewForecast: string;
    landslideHeading: string;
    landslideActive: string;
    landslideClear: string;
    districts: string;
    viewLandslides: string;
    emergencyHeading: string;
    dmc: string;
    ambulance: string;
    police: string;
    fire: string;
    statusNormal: string;
    statusAdvisory: string;
    statusWarning: string;
    statusCritical: string;
    statusUnavailable: string;
    supportHeading: string;
    supportTeamLabel: string;
    emailUs: string;
  }
> = {
  en: {
    waterLevel: 'Water Level',
    minor: 'Minor',
    major: 'Major',
    critical: 'Critical',
    measuredAt: 'Recorded',
    staleNotice: 'Reading may be outdated — verify local conditions',
    viewMonitor: 'Open Live Monitor',
    forecastHeading: '4-Day Forecast',
    viewForecast: 'Open Forecast',
    landslideHeading: 'DMC / NBRO Landslide Bulletin',
    landslideActive: 'Active (24h)',
    landslideClear: 'No active 24h warning',
    districts: 'Districts',
    viewLandslides: 'Open Landslides',
    emergencyHeading: 'Sri Lanka Emergency Contacts',
    dmc: 'DMC Disaster Rescue',
    ambulance: 'Suwasariya Ambulance',
    police: 'Police Emergency',
    fire: 'Fire & Rescue',
    statusNormal: 'Normal',
    statusAdvisory: 'Advisory',
    statusWarning: 'Warning',
    statusCritical: 'Critical',
    statusUnavailable: 'Unavailable',
    supportHeading: 'Need help from a real person?',
    supportTeamLabel: 'Contact our team:',
    emailUs: 'Email Us',
  },
  si: {
    waterLevel: 'ජල මට්ටම',
    minor: 'සුළු',
    major: 'මහා',
    critical: 'අවදානම්',
    measuredAt: 'මැනූ වේලාව',
    staleNotice: 'දත්ත යල් පැන ගොස් තිබිය හැක — ප්‍රාදේශීය තත්ත්වය තහවුරු කරන්න',
    viewMonitor: 'සජීවී නිරීක්ෂණය බලන්න',
    forecastHeading: 'දින 4 අනාවැකිය',
    viewForecast: 'අනාවැකි පිටුව බලන්න',
    landslideHeading: 'DMC / NBRO නායයෑම් නිවේදනය',
    landslideActive: 'සක්‍රීයයි (පැය 24)',
    landslideClear: 'පැය 24 තුළ සක්‍රීය අනතුරු ඇඟවීම් නැත',
    districts: 'දිස්ත්‍රික්ක',
    viewLandslides: 'නායයෑම් පිටුව බලන්න',
    emergencyHeading: 'ශ්‍රී ලංකා හදිසි දුරකථන අංක',
    dmc: 'ආපදා කළමනාකරණ මධ්‍යස්ථානය',
    ambulance: 'සුවසැරිය ගිලන් රථ',
    police: 'පොලිස් හදිසි',
    fire: 'ගිනි නිවීමේ සේවාව',
    statusNormal: 'සාමාන්‍ය',
    statusAdvisory: 'විමසිලිමත්',
    statusWarning: 'අනතුරු ඇඟවීම',
    statusCritical: 'දැඩි අවදානම්',
    statusUnavailable: 'දත්ත නොමැත',
    supportHeading: 'අපේ කණ්ඩායමේ කෙනෙක්ගෙන් උදව් ඕනේද?',
    supportTeamLabel: 'අපේ කණ්ඩායම අමතන්න:',
    emailUs: 'ඊමේල් එවන්න',
  },
  ta: {
    waterLevel: 'நீர் மட்டம்',
    minor: 'சிறு',
    major: 'பெரு',
    critical: 'அபாயம்',
    measuredAt: 'பதிவான நேரம்',
    staleNotice: 'தரவு பழையதாக இருக்கலாம் — உள்ளூர் நிலையை உறுதிப்படுத்தவும்',
    viewMonitor: 'நேரலை கண்காணிப்பைத் திற',
    forecastHeading: '4-நாள் முன்னறிவிப்பு',
    viewForecast: 'முன்னறிவிப்பைத் திற',
    landslideHeading: 'DMC / NBRO நிலச்சரிவு அறிக்கை',
    landslideActive: 'செயலில் (24 மணி)',
    landslideClear: 'கடந்த 24 மணி நேரத்தில் எச்சரிக்கை இல்லை',
    districts: 'மாவட்டங்கள்',
    viewLandslides: 'நிலச்சரிவுப் பக்கத்தைத் திற',
    emergencyHeading: 'இலங்கை அவசர தொலைபேசி எண்கள்',
    dmc: 'அனர்த்த முகாமைத்துவம்',
    ambulance: 'சுவசெரிய அம்புலன்ஸ்',
    police: 'பொலிஸ் அவசரம்',
    fire: 'தீயணைப்பு & மீட்பு',
    statusNormal: 'சாதாரணம்',
    statusAdvisory: 'கவனம்',
    statusWarning: 'எச்சரிக்கை',
    statusCritical: 'அபாயம்',
    statusUnavailable: 'கிடைக்கவில்லை',
    supportHeading: 'எங்கள் குழுவினரிடம் நேரடி உதவி தேவையா?',
    supportTeamLabel: 'எங்கள் குழுவைத் தொடர்பு கொள்ள:',
    emailUs: 'மின்னஞ்சல் அனுப்பு',
  },
};

const SEVERITY_PILL: Record<FlowCardSeverity, string> = {
  normal: 'bg-[#F0F7F4] text-[#14532D] border-[#B7DEC9]',
  advisory: 'bg-[#FEFCE8] text-[#854D0E] border-[#FDE047]',
  warning: 'bg-[#FFF5EB] text-[#9A3412] border-[#FDBA74]',
  critical: 'bg-[#FDF2F2] text-[#991B1B] border-[#F8B4B4]',
  unavailable: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
};

function formatRecordedTime(raw: string | null, lang: Lang): string | null {
  if (!raw) return null;
  const iso = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? formatTimeHHMM(d, lang) : raw;
}

const NAV_META: Record<
  FlowNavPage,
  {
    icon: string;
    en: { title: string; desc: string; cta: string };
    si: { title: string; desc: string; cta: string };
    ta: { title: string; desc: string; cta: string };
  }
> = {
  dashboard: {
    icon: 'fa-gauge-high',
    en: {
      title: 'Overview Dashboard',
      desc: 'Live station telemetry, safety thresholds, zone selector & basin map',
      cta: 'Open Overview',
    },
    si: {
      title: 'සාරාංශ පුවරුව',
      desc: 'ජල මට්ටම්, ආරක්ෂණ සීමා, කලාප තේරීම සහ ගංගා සිතියම',
      cta: 'සාරාංශය විවෘත කරන්න',
    },
    ta: {
      title: 'மேலோட்டப் பலகை',
      desc: 'நீர் மட்டங்கள், பாதுகாப்பு வரம்புகள், பகுதி தேர்வு & ஆற்று வரைபடம்',
      cta: 'மேலோட்டத்தைத் திற',
    },
  },
  predictions: {
    icon: 'fa-cloud-rain',
    en: {
      title: '4-Day Flood Forecast',
      desc: 'Projected rainfall and predicted river water levels by station',
      cta: 'Open Forecast',
    },
    si: {
      title: 'දින 4 ගංවතුර අනාවැකිය',
      desc: 'ඉදිරි වර්ෂාපතනය සහ පුරෝකථනය කළ ජල මට්ටම්',
      cta: 'අනාවැකි පිටුවට යන්න',
    },
    ta: {
      title: '4-நாள் வெள்ள முன்னறிவிப்பு',
      desc: 'வரவிருக்கும் மழைவீழ்ச்சி மற்றும் நீர் மட்ட முன்னறிவிப்புகள்',
      cta: 'முன்னறிவிப்பைத் திற',
    },
  },
  historical: {
    icon: 'fa-clock-rotate-left',
    en: {
      title: 'Historical Records',
      desc: 'Past river water-level and rainfall records for trend analysis',
      cta: 'Open History',
    },
    si: {
      title: 'ඓතිහාසික දත්ත',
      desc: 'පෙර ජල මට්ටම් සහ වර්ෂාපතන වාර්තා',
      cta: 'ඉතිහාසය විවෘත කරන්න',
    },
    ta: {
      title: 'வரலாற்றுத் தரவுகள்',
      desc: 'கடந்தகால நீர் மட்டம் மற்றும் மழைவீழ்ச்சி பதிவுகள்',
      cta: 'வரலாற்றைத் திற',
    },
  },
  analytics: {
    icon: 'fa-chart-column',
    en: {
      title: 'Basin Analytics',
      desc: 'Risk summaries, rainfall correlations & multi-station comparisons',
      cta: 'Open Analytics',
    },
    si: {
      title: 'දත්ත විශ්ලේෂණය',
      desc: 'අවදානම් සාරාංශ සහ මධ්‍යස්ථාන සැසඳීම්',
      cta: 'විශ්ලේෂණය විවෘත කරන්න',
    },
    ta: {
      title: 'பகுப்பாய்வு',
      desc: 'அபாய சுருக்கங்கள் மற்றும் நிலைய ஒப்பீடுகள்',
      cta: 'பகுப்பாய்வைத் திற',
    },
  },
  'water-monitor': {
    icon: 'fa-water',
    en: {
      title: 'Live Water Monitor',
      desc: 'Real-time gauging station readings and flood thresholds across Sri Lanka',
      cta: 'Open Live Monitor',
    },
    si: {
      title: 'සජීවී ජල නිරීක්ෂණය',
      desc: 'සියලුම ගංගා මධ්‍යස්ථානවල ජල මට්ටම් සහ සීමා',
      cta: 'සජීවී නිරීක්ෂණයට යන්න',
    },
    ta: {
      title: 'நேரலை நீர் கண்காணிப்பு',
      desc: 'இலங்கை முழுவதும் உள்ள ஆற்று அளவீட்டு நிலையங்களின் நிலை',
      cta: 'நேரலை கண்காணிப்பைத் திற',
    },
  },
  landslides: {
    icon: 'fa-mountain',
    en: {
      title: 'Landslide Early Warnings',
      desc: 'Official DMC / NBRO bulletins, Level 1–3 alerts & district risk map',
      cta: 'Open Landslides',
    },
    si: {
      title: 'නායයෑම් පූර්ව අනතුරු ඇඟවීම්',
      desc: 'නිල DMC / NBRO නිවේදන, මට්ටම 1–3 අනතුරු සහ දිස්ත්‍රික් සිතියම',
      cta: 'නායයෑම් පිටුවට යන්න',
    },
    ta: {
      title: 'நிலச்சரிவு முன்னெச்சரிக்கைகள்',
      desc: 'அதிகாரப்பூர்வ DMC / NBRO அறிக்கைகள், நிலை 1–3 எச்சரிக்கைகள் & மாவட்ட வரைபடம்',
      cta: 'நிலச்சரிவுப் பக்கத்தைத் திற',
    },
  },
};

export default function FlowStructuredCard({
  card,
  lang,
  onNavigate,
}: {
  card: FlowCardData;
  lang: Lang;
  onNavigate?: () => void;
}) {
  const copy = CARD_COPY[lang];

  if (card.kind === 'navigation') {
    const meta = NAV_META[card.page];
    const t = meta[lang] ?? meta.en;
    return (
      <div className="w-full rounded-xl bg-white border border-[#DCE6EC] p-3 flex flex-wrap items-center justify-between gap-2.5 min-w-0">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <span className="w-7 h-7 rounded-lg bg-[#EAF5F6] text-[#087985] flex items-center justify-center text-xs shrink-0 mt-0.5">
            <i className={`fas ${meta.icon}`} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#0B2340] leading-snug break-words">{t.title}</div>
            <p className="text-[11px] text-[#5B7083] leading-snug mt-0.5 break-words">{t.desc}</p>
          </div>
        </div>
        <Link
          href={card.href}
          locale={lang}
          onClick={onNavigate}
          className="shrink-0 max-w-full px-2.5 py-1.5 rounded-lg bg-[#087985] hover:bg-[#054E56] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition leading-snug"
        >
          <span className="break-words">{t.cta}</span>
          <i className="fas fa-arrow-right text-[9px] shrink-0" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  if (card.kind === 'human_support') {
    const mailtoHref = buildSupportMailto(lang);
    return (
      <div className="w-full rounded-xl bg-white border border-[#CBE3EA] p-3.5 space-y-2.5 shadow-[0_2px_8px_rgba(8,121,133,0.08)]">
        <div className="flex items-start gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-[#E6F4F7] border border-[#CBE3EA] text-[#087985] flex items-center justify-center text-xs shrink-0 mt-0.5">
            <i className="fas fa-headset" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#0B2340] leading-snug">
              {copy.supportHeading}
            </div>
            <p className="text-[11px] text-[#5B7083] mt-0.5">{copy.supportTeamLabel}</p>
            <a
              href={mailtoHref}
              className="mt-1 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#054E56] hover:text-[#087985] underline decoration-current/30 underline-offset-2 break-all"
            >
              <i className="fas fa-envelope text-[10px] shrink-0" aria-hidden="true" />
              <span>{OFFICIAL_CONTACT_EMAIL}</span>
            </a>
          </div>
        </div>

        <a
          href={mailtoHref}
          className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-[#087985] hover:bg-[#054E56] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
        >
          <i className="fas fa-paper-plane text-[10px]" aria-hidden="true" />
          <span>{copy.emailUs}</span>
        </a>
      </div>
    );
  }

  if (card.kind === 'emergency') {
    const items = [
      { code: '117', label: copy.dmc, accent: 'bg-[#FDF2F2] border-[#F8B4B4] text-[#991B1B]' },
      { code: '1990', label: copy.ambulance, accent: 'bg-[#F0F7F4] border-[#B7DEC9] text-[#14532D]' },
      { code: '119', label: copy.police, accent: 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0B2340]' },
      { code: '110', label: copy.fire, accent: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]' },
    ];
    return (
      <div className="w-full rounded-xl bg-white border border-[#DCE6EC] p-3 space-y-2 shadow-[0_1px_3px_rgba(11,35,64,0.04)]">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
          <i className="fas fa-phone-volume text-[#B91C1C]" aria-hidden="true" />
          <span>{copy.emergencyHeading}</span>
        </div>
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-1.5">
          {items.map((it) => (
            <a
              key={it.code}
              href={`tel:${it.code}`}
              className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-1.5 text-[11px] font-bold transition hover:brightness-95 min-w-0 ${it.accent}`}
            >
              <span className="min-w-0 break-words leading-snug">{it.label}</span>
              <span className="font-mono text-xs font-extrabold shrink-0">{it.code}</span>
            </a>
          ))}
        </div>
      </div>
    );
  }

  if (card.kind === 'river_reading') {
    const stationLabel = getLocalizedStationName(card.stationName, lang);
    const statusLabel =
      card.status === 'critical'
        ? copy.statusCritical
        : card.status === 'warning'
          ? copy.statusWarning
          : card.status === 'advisory'
            ? copy.statusAdvisory
            : card.status === 'normal'
              ? copy.statusNormal
              : copy.statusUnavailable;
    const recTime = formatRecordedTime(card.recordedAt, lang);

    return (
      <div className="w-full rounded-xl bg-white border border-[#DCE6EC] p-3 space-y-2.5 shadow-[0_1px_3px_rgba(11,35,64,0.04)]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
              {copy.waterLevel}
            </div>
            <div className="text-xs font-extrabold text-[#0B2340] truncate">
              {stationLabel}
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${SEVERITY_PILL[card.status]}`}
          >
            {statusLabel}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <div className="text-xl font-black text-[#0B2340] tabular-nums">
            {card.waterLevelM !== null ? `${formatDecimal(card.waterLevelM, lang, 2)} m` : '-- m'}
          </div>
          {recTime && (
            <span className="text-[10.5px] text-[#64748B] tabular-nums">
              {copy.measuredAt}: {recTime}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-[10.5px]">
          <div className="rounded-lg bg-[#FEFCE8] border border-[#FEF08A] px-2 py-1 text-[#854D0E]">
            <div className="opacity-80">{copy.minor}</div>
            <div className="font-bold tabular-nums">
              {card.minorM !== null ? `${formatDecimal(card.minorM, lang, 1)} m` : '—'}
            </div>
          </div>
          <div className="rounded-lg bg-[#FFF5EB] border border-[#FED7AA] px-2 py-1 text-[#9A3412]">
            <div className="opacity-80">{copy.major}</div>
            <div className="font-bold tabular-nums">
              {card.majorM !== null ? `${formatDecimal(card.majorM, lang, 1)} m` : '—'}
            </div>
          </div>
          <div className="rounded-lg bg-[#FDF2F2] border border-[#FECACA] px-2 py-1 text-[#991B1B]">
            <div className="opacity-80">{copy.critical}</div>
            <div className="font-bold tabular-nums">
              {card.criticalM !== null ? `${formatDecimal(card.criticalM, lang, 1)} m` : '—'}
            </div>
          </div>
        </div>

        {card.isStale && (
          <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] px-2.5 py-1.5 text-[10.5px] text-[#92400E] flex items-center gap-1.5">
            <i className="fas fa-clock text-[10px] shrink-0" aria-hidden="true" />
            <span>{copy.staleNotice}</span>
          </div>
        )}

        <Link
          href={card.href}
          locale={lang}
          onClick={onNavigate}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#087985] hover:underline"
        >
          <span>{copy.viewMonitor}</span>
          <i className="fas fa-arrow-right text-[9px]" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  if (card.kind === 'flood_forecast') {
    return (
      <div className="w-full rounded-xl bg-white border border-[#DCE6EC] p-3 space-y-2 shadow-[0_1px_3px_rgba(11,35,64,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-extrabold text-[#0B2340] truncate">
            {copy.forecastHeading} · {getLocalizedStationName(card.stationName, lang)}
          </div>
        </div>

        <div className="divide-y divide-[#F1F5F9]">
          {card.days.slice(0, 4).map((d) => (
            <div
              key={d.date}
              className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
            >
              <span className="font-semibold text-[#334155] shrink-0">
                {formatShortDate(d.date, lang)}
              </span>
              <span className="text-[#087985] font-semibold tabular-nums">
                {formatDecimal(d.rainfallMm, lang, 1)} mm
              </span>
              <span className="font-bold text-[#0B2340] tabular-nums">
                {formatDecimal(d.predictedLevelM, lang, 2)} m
              </span>
            </div>
          ))}
        </div>

        <Link
          href={card.href}
          locale={lang}
          onClick={onNavigate}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#087985] hover:underline"
        >
          <span>{copy.viewForecast}</span>
          <i className="fas fa-arrow-right text-[9px]" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  // landslide_status
  return (
    <div className="w-full rounded-xl bg-white border border-[#DCE6EC] p-3 space-y-2 shadow-[0_1px_3px_rgba(11,35,64,0.04)]">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-extrabold text-[#0B2340] flex items-center gap-1.5">
          <i className="fas fa-mountain text-[#B45309]" aria-hidden="true" />
          <span>{copy.landslideHeading}</span>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${
            card.active24h
              ? card.redCount > 0
                ? SEVERITY_PILL.critical
                : SEVERITY_PILL.warning
              : SEVERITY_PILL.normal
          }`}
        >
          {card.active24h ? copy.landslideActive : copy.landslideClear}
        </span>
      </div>

      {card.active24h && (
        <>
          <div className="flex flex-wrap gap-1.5 text-[10.5px] font-bold">
            <span className="px-2 py-0.5 rounded bg-[#FDF2F2] text-[#991B1B] border border-[#FECACA]">
              L3: {card.redCount}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#FFF5EB] text-[#9A3412] border border-[#FED7AA]">
              L2: {card.amberCount}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#FEFCE8] text-[#854D0E] border border-[#FEF08A]">
              L1: {card.yellowCount}
            </span>
          </div>
          {card.districts.length > 0 && (
            <div className="text-[11px] text-[#475569] leading-snug break-words">
              <strong className="text-[#0B2340]">{copy.districts}:</strong>{' '}
              {card.districts.map((d) => getLocalizedDistrictName(d, lang)).join(', ')}
            </div>
          )}
        </>
      )}

      <Link
        href={card.href}
        locale={lang}
        onClick={onNavigate}
        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#087985] hover:underline"
      >
        <span>{copy.viewLandslides}</span>
        <i className="fas fa-arrow-right text-[9px]" aria-hidden="true" />
      </Link>
    </div>
  );
}
