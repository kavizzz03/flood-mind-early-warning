'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';

const DISCOVERY_DISMISSED_KEY = 'floodmind_landslide_discovery_dismissed_v1';

interface LandslideDiscoveryCardProps {
  selectedRiverId?: string;
  /** Hide while any alert/auth/chart modal is open so it never competes with critical UI. */
  suppressed?: boolean;
  /** 'header-tab' anchors directly beneath the Landslides nav tab; 'mobile-top' floats below the mobile header. */
  placement?: 'header-tab' | 'mobile-top';
}

export default function LandslideDiscoveryCard({
  selectedRiverId = '',
  suppressed = false,
  placement = 'header-tab',
}: LandslideDiscoveryCardProps) {
  const t = useTranslations('landslides');
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(DISCOVERY_DISMISSED_KEY) === '1') {
        return;
      }
    } catch {
      /* ignore */
    }

    const mountTimer = window.setTimeout(() => {
      setMounted(true);
      window.requestAnimationFrame(() => setVisible(true));
    }, 900);

    return () => window.clearTimeout(mountTimer);
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      window.sessionStorage.setItem(DISCOVERY_DISMISSED_KEY, '1');
    } catch {
      /* ignore */
    }
    window.setTimeout(() => setMounted(false), 220);
  };

  const handleExplore = () => {
    try {
      window.sessionStorage.setItem(DISCOVERY_DISMISSED_KEY, '1');
    } catch {
      /* ignore */
    }
    setVisible(false);
    const target = selectedRiverId
      ? `/landslides?river=${encodeURIComponent(selectedRiverId)}`
      : '/landslides';
    router.push(target);
  };

  if (!mounted || suppressed) return null;

  const positionClass =
    placement === 'header-tab'
      ? 'hidden lg:block absolute top-full right-0 mt-2.5 z-[75] w-[328px]'
      : 'fixed top-[calc(3.85rem+env(safe-area-inset-top))] right-3 z-[65] w-[calc(100vw-1.5rem)] max-w-[336px]';

  const motionClass = visible
    ? 'opacity-100 translate-y-0 scale-100'
    : 'opacity-0 -translate-y-2 scale-95 pointer-events-none';

  return (
    <aside
      aria-label={t('discoveryTitle')}
      className={`${positionClass} transition-all duration-200 ease-out ${motionClass}`}
    >
      {placement === 'header-tab' && (
        <div
          aria-hidden="true"
          className="absolute -top-1.5 right-10 w-3 h-3 rotate-45 bg-[#F4FAFC] border-l border-t border-[#BFE0E8] z-10"
        />
      )}
      <div className="relative rounded-2xl bg-white border border-[#BFE0E8] shadow-[0_14px_38px_rgba(11,35,64,0.14)] text-[#0B2340] overflow-hidden">
        {/* Subtle top FloodMind teal-cyan accent line */}
        <div
          className="h-1 w-full bg-gradient-to-r from-[#054E56] via-[#087985] to-[#18B6D2]"
          aria-hidden="true"
        />

        <div className="p-4 space-y-3">
          <div className="flex items-start gap-3">
            {/* Compact Mountain Illustration Badge */}
            <div
              className="w-10 h-10 rounded-xl bg-[#E6F4F7] border border-[#BFE0E8] flex items-center justify-center shrink-0 mt-0.5"
              aria-hidden="true"
            >
              <svg viewBox="0 0 36 36" width="24" height="24" fill="none">
                <path
                  d="M4 28L14.5 11L21.5 21L25.5 15.5L32 28H4Z"
                  fill="#054E56"
                  fillOpacity="0.9"
                />
                <path
                  d="M14.5 11L18.2 16.8L15.4 18L12.6 15.6L14.5 11Z"
                  fill="#E6F4F7"
                  fillOpacity="0.95"
                />
                <circle cx="25.5" cy="23.5" r="2.2" fill="#D97706" />
                <circle cx="28.5" cy="26.5" r="1.5" fill="#F59E0B" />
              </svg>
            </div>

            <div className="flex-1 min-w-0 pr-1">
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#087985]" aria-hidden="true" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#087985]">
                  {t('discoveryTitle')}
                </span>
              </div>
              <p className="text-sm font-extrabold text-[#0B2340] leading-snug mt-0.5 break-words">
                {t('discoveryHeadline')}
              </p>
              <p className="text-xs text-[#475569] leading-relaxed mt-1 break-words">
                {t('discoveryBody')}
              </p>
            </div>

            <button
              type="button"
              onClick={dismiss}
              aria-label={t('discoveryDismissAria')}
              className="w-7 h-7 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#475569] hover:text-[#0B2340] flex items-center justify-center shrink-0 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985]"
            >
              <i className="fas fa-times text-[11px]" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleExplore}
              className="w-full min-h-[38px] px-3.5 py-2 rounded-xl bg-[#087985] hover:bg-[#054E56] text-white text-xs font-bold shadow-xs transition flex items-center justify-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985]"
            >
              <i className="fas fa-mountain text-[11px]" aria-hidden="true" />
              <span>{t('discoveryCta')}</span>
              <i className="fas fa-arrow-right text-[10px]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
