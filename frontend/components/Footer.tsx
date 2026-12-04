'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import TranslationFeedbackModal from './TranslationFeedbackModal';

export default function Footer({
  label,
  variant = 'light',
}: {
  label?: string;
  variant?: 'light' | 'dark';
}) {
  const t = useTranslations('footer');
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const displayLabel = label ?? t('copyright');

  return (
    <>
      {variant === 'dark' ? (
        <footer className="bg-slate-950 border-t border-slate-900 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] mt-8 relative z-10">
          <div className="max-w-7xl mx-auto px-2.5 sm:px-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-mono text-slate-400 text-center sm:text-left">
            <p className="whitespace-nowrap text-[clamp(7px,2.15vw,11.5px)] sm:text-xs tracking-[-0.01em] sm:tracking-normal">&copy; {new Date().getFullYear()} {displayLabel}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                className="underline underline-offset-2 text-slate-300 hover:text-cyan-400 transition cursor-pointer"
              >
                {t('reportTranslation')}
              </button>
              <div className="flex flex-wrap items-center justify-center gap-2 bg-slate-900 border border-slate-800 px-4 py-1.5 rounded-xl text-slate-400">
                <i className="fas fa-microchip text-cyan-400" />
                <span className="text-cyan-400 font-bold tracking-wide uppercase">{t('teamName')}</span>
                <span className="text-slate-700">|</span>
                <span className="text-slate-300">{t('eventName')}</span>
              </div>
            </div>
          </div>
        </footer>
      ) : (
        <footer className="bg-white border-t border-[#E6E1D6] pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] mt-8 relative z-10">
          <div className="max-w-[1380px] mx-auto px-2.5 sm:px-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-[#6B7280] text-center sm:text-left">
            <p className="whitespace-nowrap text-[clamp(7px,2.15vw,11.5px)] sm:text-xs tracking-[-0.01em] sm:tracking-normal">&copy; {new Date().getFullYear()} {displayLabel}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                className="underline underline-offset-2 text-[#0E5A64] hover:text-[#0B4A53] font-medium transition cursor-pointer"
              >
                {t('reportTranslation')}
              </button>
              <div className="flex flex-wrap items-center justify-center gap-2 bg-[#FAF8F4] border border-[#E6E1D6] px-3.5 py-1.5 rounded-full text-[#4B5563]">
                <i className="fas fa-microchip text-[#0E5A64]" />
                <span className="text-[#0E5A64] font-bold tracking-wide uppercase text-xs">{t('teamName')}</span>
                <span className="text-[#D1CBC0]">|</span>
                <span className="text-[#374151] text-xs font-medium">{t('eventName')}</span>
              </div>
            </div>
          </div>
        </footer>
      )}

      <TranslationFeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </>
  );
}
