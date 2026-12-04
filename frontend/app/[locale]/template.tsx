'use client';

import type { ReactNode } from 'react';
import { usePathname } from '@/i18n/navigation';
import { useLanguage } from '@/components/LanguageContext';

export default function LocaleTemplate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isSwitchingLocale } = useLanguage();

  return (
    <div
      key={pathname}
      className={`page-content-enter min-h-dvh transition-opacity duration-150 ease-out ${
        isSwitchingLocale ? 'opacity-80' : 'opacity-100'
      }`}
    >
      {children}
    </div>
  );
}
