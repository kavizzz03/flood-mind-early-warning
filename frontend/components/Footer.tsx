'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import FloodMindLogo from '@/components/FloodMindLogo';
import { buildSupportMailto, OFFICIAL_CONTACT_EMAIL } from '@/lib/contact';

export default function Footer({
  label,
}: {
  label?: string;
  /** Retained for backwards compatibility; FloodMind uses a clean light footer. */
  variant?: 'light' | 'dark';
}) {
  const locale = useLocale();
  const t = useTranslations('footer');
  const tHeader = useTranslations('header');
  const displayLabel = label ?? t('copyright');
  const mailtoHref = buildSupportMailto(locale);

  const quickLinks = [
    { href: '/dashboard', label: tHeader('overview') },
    { href: '/predictions', label: tHeader('forecast') },
    { href: '/historical', label: tHeader('history') },
    { href: '/analytics', label: tHeader('analytics') },
    { href: '/water-monitor', label: tHeader('liveMonitor') },
    { href: '/landslides', label: tHeader('landslides') },
    { href: '/about', label: t('aboutLink') },
  ];

  return (
    <footer className="mt-10 relative z-10 bg-white text-[#475569] border-t border-[#DCE9EE]">
      {/* Centered container with bottom clearance so floating Back-to-Top and Flow chatbot buttons never overlap footer content */}
      <div className="max-w-[1160px] mx-auto px-5 sm:px-6 lg:px-8 pt-8 sm:pt-10 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-20">
        {/* Main 3-column desktop grid / tailored mobile vertical sections */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 lg:gap-12 items-start pb-6 sm:pb-8 border-b border-[#E6EEF2]">
          {/* Column 1: FloodMind Branding */}
          <div className="md:col-span-4 space-y-2.5 pb-6 border-b border-[#EEF3F6] md:pb-0 md:border-b-0">
            <Link
              href="/"
              locale={locale}
              className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985] rounded-lg"
            >
              <FloodMindLogo variant="light" size="sm" showWordmark />
            </Link>
            <p className="text-[13px] sm:text-[13.5px] leading-relaxed text-[#64748B] max-w-[300px]">
              {t('brandDescription')}
            </p>
          </div>

          {/* Column 2: Quick Links */}
          <div className="md:col-span-4 space-y-3 pb-6 border-b border-[#EEF3F6] md:pb-0 md:border-b-0">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0B2340]">
              {t('quickLinksTitle')}
            </h3>
            <ul className="grid grid-cols-2 gap-x-5 gap-y-2 text-[13px] sm:text-[13.5px] font-medium">
              {quickLinks.map((item) => (
                <li key={item.href} className="min-w-0">
                  <Link
                    href={item.href}
                    locale={locale}
                    className="inline-block py-0.5 text-[#334155] hover:text-[#087985] transition-colors duration-150 leading-snug focus:outline-none focus-visible:text-[#087985] focus-visible:underline"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Contact Us */}
          <div className="md:col-span-4 space-y-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0B2340]">
              {t('contactUsTitle')}
            </h3>
            <p className="text-[13px] leading-relaxed text-[#64748B] max-w-[310px]">
              {t('contactSubtitle')}
            </p>

            <div className="pt-1 space-y-3">
              <a
                href={mailtoHref}
                className="inline-flex items-center gap-2 text-[13px] sm:text-[13.5px] font-semibold text-[#054E56] hover:text-[#087985] transition-colors duration-150 break-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985] rounded"
              >
                <i
                  className="fas fa-envelope text-[13px] text-[#087985] shrink-0"
                  aria-hidden="true"
                />
                <span className="underline decoration-[#087985]/35 underline-offset-4 hover:decoration-[#087985]">
                  {OFFICIAL_CONTACT_EMAIL}
                </span>
              </a>

              <div>
                <a
                  href={mailtoHref}
                  className="inline-flex items-center justify-center gap-2 px-4 min-h-[38px] py-2 rounded-lg bg-[#054E56] hover:bg-[#087985] text-white text-xs font-semibold tracking-wide transition-colors duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                >
                  <i className="fas fa-envelope text-[11px]" aria-hidden="true" />
                  <span>{t('emailUs')}</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Attribution Section */}
        <div className="pt-4 sm:pt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-6 text-xs">
          <p className="text-[#64748B] leading-relaxed">
            &copy; {new Date().getFullYear()} {displayLabel}
          </p>
          <p className="text-[11.5px] text-[#64748B] leading-relaxed sm:text-right">
            <span className="font-semibold tracking-wider uppercase text-[#0B2340]">
              {t('teamName')}
            </span>
            <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#475569]">{t('eventName')}</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
