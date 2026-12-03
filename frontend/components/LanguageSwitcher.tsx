'use client';

import type { Lang } from '@/components/LanguageContext';

const OPTIONS: { code: Lang; label: string; title: string }[] = [
  { code: 'en', label: 'EN', title: 'English' },
  { code: 'si', label: 'සිං', title: 'සිංහල' },
  { code: 'ta', label: 'த', title: 'தமிழ்' },
];

export default function LanguageSwitcher() {
  // English-only for now: other languages are placeholders and do nothing yet.
  const lang: Lang = 'en';

  return (
    <div
      role="group"
      aria-label="Language"
      className="flex items-center gap-0.5 p-1 rounded-full bg-[#F5F2EB] border border-[#E6E1D6]"
    >
      {OPTIONS.map((o) => {
        const active = lang === o.code;
        return (
          <button
            key={o.code}
            type="button"
            title={o.code === 'en' ? o.title : `${o.title} (coming soon)`}
            aria-label={o.title}
            aria-pressed={active}
            onClick={() => {}}
            className={`w-9 h-8 rounded-full text-xs leading-none font-bold transition cursor-pointer ${
              active
                ? 'bg-[#0E5A64] text-white shadow-sm'
                : 'text-[#6B7280] hover:text-[#111827] hover:bg-white/70'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
