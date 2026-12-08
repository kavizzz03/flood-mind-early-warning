import type { AppLocale } from '@/i18n/routing';

/**
 * Official FloodMind support/contact email address.
 * Defaults to the project's configured official email (from backend/.env)
 * and can be overridden via NEXT_PUBLIC_CONTACT_EMAIL without code changes.
 */
export const OFFICIAL_CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || 'hello.floodmindsrilanka@gmail.com';

const MAIL_TEMPLATES: Record<AppLocale, { subject: string; body: string }> = {
  en: {
    subject: 'FloodMind – Support Request',
    body: 'Hello FloodMind Team,\n\nI would like assistance with:\n\nLocation / River (optional):\n',
  },
  si: {
    subject: 'FloodMind – සහය ඉල්ලීම (Support Request)',
    body: 'ආයුබෝවන් FloodMind කණ්ඩායම,\n\nමට පහත කරුණ සම්බන්ධයෙන් සහය අවශ්‍යයි:\n\nප්‍රදේශය / ගංගාව (අත්‍යවශ්‍ය නොවේ):\n',
  },
  ta: {
    subject: 'FloodMind – உதவி கோரிக்கை (Support Request)',
    body: 'வணக்கம் FloodMind குழுவினரே,\n\nஎனக்கு கீழ்க்கண்ட விடயத்தில் உதவி தேவை:\n\nஇடம் / ஆறு (விருப்பத்திற்குரியது):\n',
  },
};

export function buildSupportMailto(locale: string = 'en'): string {
  const safeLocale: AppLocale =
    locale === 'si' ? 'si' : locale === 'ta' ? 'ta' : 'en';
  const tpl = MAIL_TEMPLATES[safeLocale];
  const params = new URLSearchParams({
    subject: tpl.subject,
    body: tpl.body,
  });
  // URLSearchParams encodes spaces as '+'; mail clients prefer '%20'
  const query = params.toString().replace(/\+/g, '%20');
  return `mailto:${OFFICIAL_CONTACT_EMAIL}?${query}`;
}
