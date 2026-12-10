'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import AppHeader from '@/components/AppHeader';
import Footer from '@/components/Footer';
import { buildSupportMailto, OFFICIAL_CONTACT_EMAIL } from '@/lib/contact';

export default function AboutPage() {
  const locale = useLocale();
  const t = useTranslations('about');
  const mailtoHref = buildSupportMailto(locale);

  const sources = [
    {
      icon: 'fa-water',
      title: t('source1Title'),
      desc: t('source1Desc'),
    },
    {
      icon: 'fa-cloud-rain',
      title: t('source2Title'),
      desc: t('source2Desc'),
    },
    {
      icon: 'fa-mountain',
      title: t('source3Title'),
      desc: t('source3Desc'),
    },
    {
      icon: 'fa-brain',
      title: t('source4Title'),
      desc: t('source4Desc'),
    },
  ];

  return (
    <div className="min-h-screen bg-[#F5F9FB] text-[#0B2340]">
      <AppHeader selectedRiverId="kelani" />

      <main className="max-w-[960px] mx-auto px-5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {/* Header */}
        <div className="space-y-3">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E0F2F4] text-[#054E56] text-xs font-semibold uppercase tracking-wider">
            <i className="fas fa-shield-halved text-[11px]" aria-hidden="true" />
            {t('badge')}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2340]">
            {t('title')}
          </h1>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-2xl">
            {t('subtitle')}
          </p>
        </div>

        {/* Official Alert Disclaimer */}
        <section
          aria-labelledby="about-disclaimer-heading"
          className="rounded-xl bg-amber-50 border border-amber-200 p-5 sm:p-6 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <i
              className="fas fa-triangle-exclamation text-amber-600 text-lg mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-1.5">
              <h2
                id="about-disclaimer-heading"
                className="text-sm sm:text-base font-bold text-amber-950"
              >
                {t('disclaimerTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                {t('disclaimerBody')}
              </p>
            </div>
          </div>
        </section>

        {/* Mission */}
        <section className="rounded-xl bg-white border border-[#DCE9EE] p-5 sm:p-6 shadow-sm space-y-2">
          <h2 className="text-base sm:text-lg font-bold text-[#0B2340]">
            {t('missionTitle')}
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            {t('missionBody')}
          </p>
        </section>

        {/* Data Sources */}
        <section className="space-y-4">
          <h2 className="text-base sm:text-lg font-bold text-[#0B2340]">
            {t('sourcesTitle')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {sources.map((src) => (
              <div
                key={src.title}
                className="rounded-xl bg-white border border-[#DCE9EE] p-5 shadow-sm space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#E0F2F4] text-[#054E56]">
                    <i className={`fas ${src.icon} text-sm`} aria-hidden="true" />
                  </span>
                  <h3 className="text-sm font-bold text-[#0B2340]">{src.title}</h3>
                </div>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  {src.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Contact */}
        <section className="rounded-xl bg-white border border-[#DCE9EE] p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0B2340]">{t('contactTitle')}</h2>
            <p className="text-xs sm:text-sm text-[#475569]">{t('contactBody')}</p>
            <a
              href={mailtoHref}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#054E56] hover:text-[#087985] pt-1"
            >
              <i className="fas fa-envelope text-xs" aria-hidden="true" />
              <span>{OFFICIAL_CONTACT_EMAIL}</span>
            </a>
          </div>
          <Link
            href="/dashboard"
            locale={locale}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#054E56] hover:bg-[#087985] text-white text-xs font-semibold tracking-wide transition-colors shrink-0"
          >
            <i className="fas fa-arrow-left text-[11px]" aria-hidden="true" />
            <span>{t('backToDashboard')}</span>
          </Link>
        </section>
      </main>
      <Footer />
    </div>
  );
}
