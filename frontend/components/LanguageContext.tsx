'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Lang = 'en' | 'si' | 'ta';

const STORAGE_KEY = 'floodmind_lang';

interface LanguageCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
}

const Ctx = createContext<LanguageCtx>({ lang: 'en', setLang: () => {} });

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');

  // Restore saved choice after mount (avoids SSR hydration mismatch)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'si' || saved === 'ta') setLangState(saved);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLanguage(): LanguageCtx {
  return useContext(Ctx);
}

/** Header strings (nav + actions) in each language. */
export const HEADER_COPY: Record<
  Lang,
  {
    overview: string;
    forecast: string;
    history: string;
    analytics: string;
    liveMonitor: string;
    emergency: string;
    signIn: string;
  }
> = {
  en: {
    overview: 'Overview',
    forecast: 'Forecast',
    history: 'History',
    analytics: 'Analytics',
    liveMonitor: 'Live monitor',
    emergency: 'Emergency 117',
    signIn: 'Sign in',
  },
  si: {
    overview: 'දළ බැල්ම',
    forecast: 'අනාවැකිය',
    history: 'ඉතිහාසය',
    analytics: 'විශ්ලේෂණ',
    liveMonitor: 'සජීවී',
    emergency: 'හදිසි 117',
    signIn: 'පිවිසෙන්න',
  },
  ta: {
    overview: 'கண்ணோட்டம்',
    forecast: 'முன்னறிவிப்பு',
    history: 'வரலாறு',
    analytics: 'பகுப்பாய்வு',
    liveMonitor: 'நேரலை',
    emergency: 'அவசரம் 117',
    signIn: 'உள்நுழை',
  },
};
