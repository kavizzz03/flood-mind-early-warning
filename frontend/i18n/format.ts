import type { AppLocale } from './routing';

export const INTL_LOCALES: Record<AppLocale, string> = {
  en: 'en-LK',
  si: 'si-LK',
  ta: 'ta-LK',
};

export function toIntlLocale(locale: string): string {
  if (locale === 'si') return INTL_LOCALES.si;
  if (locale === 'ta') return INTL_LOCALES.ta;
  return INTL_LOCALES.en;
}

export function formatNumber(
  value: number,
  locale: string,
  opts?: Intl.NumberFormatOptions
): string {
  if (!Number.isFinite(value)) return '--';
  return new Intl.NumberFormat(toIntlLocale(locale), opts).format(value);
}

export function formatDecimal(value: number, locale: string, decimals = 2): string {
  return formatNumber(value, locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatTimeHHMM(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Colombo',
  }).format(date);
}

export function formatShortDate(dateInput: string | number | Date, locale: string): string {
  const d =
    dateInput instanceof Date
      ? dateInput
      : typeof dateInput === 'number'
        ? new Date(dateInput)
        : new Date(dateInput.includes('T') ? dateInput : dateInput.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Colombo',
  }).format(d);
}

export function formatFullDate(dateInput: string | number | Date, locale: string): string {
  const d =
    dateInput instanceof Date
      ? dateInput
      : typeof dateInput === 'number'
        ? new Date(dateInput)
        : new Date(dateInput.includes('T') ? dateInput : dateInput.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Colombo',
  }).format(d);
}

export function formatDateTime(
  dateInput: string | number | Date,
  locale: string,
  includeYear = false
): string {
  const d =
    dateInput instanceof Date
      ? dateInput
      : typeof dateInput === 'number'
        ? new Date(dateInput)
        : new Date(dateInput.includes('T') ? dateInput : dateInput.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    day: '2-digit',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Colombo',
  }).format(d);
}

export interface LocalizedName {
  en: string;
  si?: string | null;
  ta?: string | null;
}

export function pickLocalizedName(name: LocalizedName, locale: string): string {
  if (locale === 'si' && name.si) return name.si;
  if (locale === 'ta' && name.ta) return name.ta;
  return name.en;
}

export const RIVER_NAMES_I18N: Record<string, LocalizedName> = {
  mahaweli: { en: 'Mahaweli River', si: 'මහවැලි ගඟ', ta: 'மகாவலி கங்கை' },
  kelani: { en: 'Kelani River', si: 'කැලණි ගඟ', ta: 'களனி கங்கை' },
  kalu: { en: 'Kalu River', si: 'කළු ගඟ', ta: 'களு கங்கை' },
  nilwala: { en: 'Nilwala River', si: 'නිල්වලා ගඟ', ta: 'நில்வளா கங்கை' },
};

export const STATION_NAMES_I18N: Record<string, LocalizedName> = {
  'nagalagam street': { en: 'Nagalagam Street', si: 'නාගලගම් වීදිය', ta: 'நாகலகம் வீதி' },
  'hanwella': { en: 'Hanwella', si: 'හංවැල්ල', ta: 'அவிசாவளை (ஹன்வெல்ல)' },
  'glencourse': { en: 'Glencourse', si: 'ග්ලෙන්කෝස්', ta: 'கிளென்கோர்ஸ்' },
  'kitulgala': { en: 'Kitulgala', si: 'කිතුල්ගල', ta: 'கித்துல்கலை' },
  'kithulgala': { en: 'Kitulgala', si: 'කිතුල්ගල', ta: 'கித்துல்கலை' },
  'holombuwa': { en: 'Holombuwa', si: 'හොලොම්බුව', ta: 'ஹொலொம்புவ' },
  'deraniyagala': { en: 'Deraniyagala', si: 'දැරණියගල', ta: 'தெரணியகலை' },
  'norwood': { en: 'Norwood', si: 'නෝර්වුඩ්', ta: 'நோர்வூட்' },
  'ratnapura': { en: 'Ratnapura', si: 'රත්නපුර', ta: 'இரத்தினபுரி' },
  'rathnapura': { en: 'Rathnapura', si: 'රත්නපුර', ta: 'இரத்தினபுரி' },
  'ellagawa': { en: 'Ellagawa', si: 'ඇල්ලගාව', ta: 'எல்லகாவ' },
  'putupaula': { en: 'Putupaula', si: 'පුටුපාවුල', ta: 'புட்டுபவுல' },
  'magura': { en: 'Magura', si: 'මගුර', ta: 'மகுர' },
  'kalawellawa': { en: 'Kalawellawa (Millakanda)', si: 'කළවැල්ලාව (මිල්ලකන්ද)', ta: 'களவெல்லாவ (மில்லக்கந்த)' },
  'millakanda': { en: 'Kalawellawa (Millakanda)', si: 'කළවැල්ලාව (මිල්ලකන්ද)', ta: 'களவெல்லாவ (மில்லக்கந்த)' },
  'peradeniya': { en: 'Peradeniya', si: 'පේරාදෙණිය', ta: 'பேராதனை' },
  'nawalapitiya': { en: 'Nawalapitiya', si: 'නාවලපිටිය', ta: 'நாவலப்பிட்டி' },
  'manampitiya': { en: 'Manampitiya', si: 'මනම්පිටිය', ta: 'மணம்பிட்டி' },
  'weraganthota': { en: 'Weraganthota', si: 'වේරගන්තොට', ta: 'வேரகந்தொட்ட' },
  'weragantota': { en: 'Weraganthota', si: 'වේරගන්තොට', ta: 'வேரகந்தொட்ட' },
  'thaldena': { en: 'Thaldena', si: 'තල්දෙන', ta: 'தல்தென' },
  'thalgahagoda': { en: 'Thalgahagoda', si: 'තල්ගහගොඩ', ta: 'தல்கஹகொட' },
  'panadugama': { en: 'Panadugama', si: 'පනාදුගම', ta: 'பனாதுகம' },
  'pitabeddara': { en: 'Pitabeddara', si: 'පිටබැද්දර', ta: 'பிட்டபெத்தர' },
  'urawa': { en: 'Urawa', si: 'ඌරාව', ta: 'ஊராவ' },
  'calidonia': { en: 'Calidonia', si: 'කැලිඩෝනියා', ta: 'கலிடோனியா' },
};

export function cleanStationName(name: string): string {
  return name.replace(/^Station\s+\d+\s*[-–·]\s*/i, '').trim() || name;
}

function stripEnglishParens(value?: string | null): string | null | undefined {
  if (!value) return value;
  const cleaned = value.replace(/\s*\([A-Za-z][A-Za-z0-9\s.,'&/-]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || value;
}

export function getLocalizedRiverName(
  riverKey: string,
  locale: string,
  fallbackEn?: string,
  explicitSi?: string | null,
  explicitTa?: string | null
): string {
  const key = riverKey.toLowerCase();
  const known = RIVER_NAMES_I18N[key];
  const merged: LocalizedName = {
    en: fallbackEn || known?.en || riverKey,
    si: stripEnglishParens(explicitSi) || known?.si,
    ta: stripEnglishParens(explicitTa) || known?.ta,
  };
  return pickLocalizedName(merged, locale);
}

export function getLocalizedStationName(rawName: string, locale: string): string {
  const cleaned = cleanStationName(rawName);
  const low = cleaned.toLowerCase();
  for (const [key, entry] of Object.entries(STATION_NAMES_I18N)) {
    if (low === key || low.includes(key)) {
      return pickLocalizedName(entry, locale);
    }
  }
  if (locale === 'si' || locale === 'ta') {
    return stripEnglishParens(cleaned) || cleaned;
  }
  return cleaned;
}
