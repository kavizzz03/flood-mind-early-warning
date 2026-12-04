'use client';

import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useLanguage, type Lang } from '@/components/LanguageContext';

const OPTIONS: { code: Lang; label: string; shortLabel: string; nativeName: string }[] = [
  { code: 'en', label: 'English', shortLabel: 'EN', nativeName: 'English' },
  { code: 'si', label: 'සිංහල', shortLabel: 'සිං', nativeName: 'සිංහල' },
  { code: 'ta', label: 'தமிழ்', shortLabel: 'தமி', nativeName: 'தமிழ்' },
];

export default function LanguageSwitcher({
  variant = 'light',
  compactMobile = false,
}: {
  variant?: 'light' | 'dark';
  compactMobile?: boolean;
} = {}) {
  const { lang, setLang } = useLanguage();
  const t = useTranslations('header');
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const isDark = variant === 'dark';

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (idx + 1) % OPTIONS.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (idx - 1 + OPTIONS.length) % OPTIONS.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = OPTIONS.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      btnRefs.current[nextIdx]?.focus();
      setLang(OPTIONS[nextIdx].code);
    }
  };

  return (
    <div
      role="group"
      aria-label={t('language')}
      className={`flex items-center gap-0.5 p-1 rounded-full border ${
        isDark
          ? 'bg-[#0B2340]/65 backdrop-blur-md border-white/15'
          : 'bg-white/80 border-[#BFE0E8]'
      }`}
    >
      {OPTIONS.map((o, idx) => {
        const active = lang === o.code;
        return (
          <button
            key={o.code}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            lang={o.code}
            title={o.nativeName}
            aria-label={o.nativeName}
            aria-current={active ? 'true' : undefined}
            aria-pressed={active}
            onClick={() => setLang(o.code)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`${
              compactMobile ? 'px-2 min-[420px]:px-2.5 sm:px-3' : 'px-2 xl:px-3'
            } min-h-[32px] py-1 rounded-full text-xs leading-4 font-semibold transition cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 ${
              isDark
                ? active
                  ? 'bg-[#18B6D2] text-[#0B2340] shadow-sm focus-visible:ring-[#18B6D2]'
                  : 'text-[#F7F8F5]/80 hover:text-white hover:bg-white/10 focus-visible:ring-[#18B6D2]'
                : active
                  ? 'bg-[#0E5A64] text-white shadow-sm focus-visible:ring-[#0E5A64]'
                  : 'text-[#6B7280] hover:text-[#111827] hover:bg-white/70 focus-visible:ring-[#0E5A64]'
            }`}
          >
            {compactMobile ? (
              <>
                <span className="min-[420px]:hidden">{o.shortLabel}</span>
                <span className="hidden min-[420px]:inline">{o.label}</span>
              </>
            ) : (
              o.label
            )}
          </button>
        );
      })}
    </div>
  );
}
