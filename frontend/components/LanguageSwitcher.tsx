'use client';

import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useLanguage, type Lang } from '@/components/LanguageContext';

const OPTIONS: {
  code: Lang;
  shortLabel: string;
  ultraShortLabel: string;
  nativeName: string;
  fontFamily: string;
}[] = [
    {
      code: 'en',
      shortLabel: 'EN',
      ultraShortLabel: 'EN',
      nativeName: 'English',
      fontFamily: "var(--font-inter), 'Inter', sans-serif",
    },
    {
      code: 'si',
      shortLabel: 'සිං',
      ultraShortLabel: 'සි',
      nativeName: 'සිංහල',
      fontFamily: "var(--font-sinhala), 'Noto Sans Sinhala', var(--font-inter), sans-serif",
    },
    {
      code: 'ta',
      shortLabel: 'தமிழ்',
      ultraShortLabel: 'த',
      nativeName: 'தமிழ்',
      fontFamily: "var(--font-tamil), 'Noto Sans Tamil', var(--font-inter), sans-serif",
    },
  ];

export default function LanguageSwitcher({
  variant = 'light',
  compact = false,
  ultraCompact = false,
  fullWidth = false,
  showNativeNames = false,
  className = '',
}: {
  variant?: 'light' | 'dark';
  compact?: boolean;
  ultraCompact?: boolean;
  compactMobile?: boolean;
  fullWidth?: boolean;
  showNativeNames?: boolean;
  className?: string;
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
      className={`grid grid-cols-3 items-center p-0.5 rounded-full border shrink-0 ${
        fullWidth
          ? 'h-10 w-full'
          : ultraCompact
            ? 'h-10 w-[114px]'
            : compact
              ? 'h-10 w-[150px]'
              : 'h-10 w-[166px]'
      } ${
        isDark
          ? 'bg-[#0B2340]/65 backdrop-blur-md border-white/15'
          : 'bg-white/90 border-[#9ACCD8] shadow-[0_1px_2px_rgba(5,78,86,0.05)]'
        } ${className}`}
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
            style={{ fontFamily: o.fontFamily }}
            className={`w-full h-full px-1 rounded-full text-[12px] leading-[1.35] font-bold flex items-center justify-center text-center transition cursor-pointer whitespace-nowrap select-none focus:outline-none focus-visible:ring-2 ${isDark
              ? active
                ? 'bg-[#18B6D2] text-[#0B2340] shadow-xs focus-visible:ring-[#18B6D2]'
                : 'text-[#F7F8F5]/80 hover:text-white hover:bg-white/10 focus-visible:ring-[#18B6D2]'
              : active
                ? 'bg-[#054E56] text-white shadow-xs focus-visible:ring-[#054E56]'
                : 'text-[#1E3A4C]/80 hover:text-[#054E56] hover:bg-[#D2ECF2]/70 focus-visible:ring-[#054E56]'
              }`}
          >
            {showNativeNames ? o.nativeName : ultraCompact ? o.ultraShortLabel : o.shortLabel}
          </button>
        );
      })}
    </div>
  );
}
