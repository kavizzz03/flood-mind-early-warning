'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useTransition } from 'react';
import { useLocale } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';

export type Lang = 'en' | 'si' | 'ta';

const STORAGE_KEY = 'floodmind_lang';
const SCROLL_KEY = 'floodmind_switch_scroll_y';
export const MODAL_STATE_KEY = 'floodmind_switch_modal_state';

interface LanguageCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  isSwitchingLocale: boolean;
}

const Ctx = createContext<LanguageCtx>({
  lang: 'en',
  setLang: () => {},
  isSwitchingLocale: false,
});

export function LanguageProvider({
  initialLocale = 'en',
  children,
}: {
  initialLocale?: Lang;
  children: React.ReactNode;
}) {
  const activeLocale = useLocale() as Lang;
  const router = useRouter();
  const pathname = usePathname();
  const [lang, setLangState] = useState<Lang>(activeLocale || initialLocale);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const next = (activeLocale || initialLocale) as Lang;
    // Keep local lang state in sync with the active route locale.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLangState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
  }, [activeLocale, initialLocale]);

  // Restore scroll position after a locale switch if one was captured
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedY = window.sessionStorage.getItem(SCROLL_KEY);
      if (savedY !== null) {
        window.sessionStorage.removeItem(SCROLL_KEY);
        const y = Number(savedY);
        if (Number.isFinite(y) && y > 0) {
          window.requestAnimationFrame(() => {
            window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
          });
        }
      }
    } catch {
      /* ignore */
    }
  }, [activeLocale]);

  const setLang = useCallback(
    (l: Lang) => {
      if (l === lang) return;
      setLangState(l);
      try {
        localStorage.setItem(STORAGE_KEY, l);
        document.cookie = `NEXT_LOCALE=${l}; path=/; max-age=31536000; samesite=lax`;
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
        }
      } catch {
        /* ignore */
      }

      const qs = typeof window !== 'undefined' ? window.location.search : '';
      const target = `${pathname || '/'}${qs}`;
      startTransition(() => {
        router.replace(target, { locale: l, scroll: false });
      });
    },
    [lang, pathname, router]
  );

  const value = useMemo(
    () => ({ lang, setLang, isSwitchingLocale: isPending }),
    [lang, setLang, isPending]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLanguage(): LanguageCtx {
  return useContext(Ctx);
}
