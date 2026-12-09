'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getLocalizedRiverName } from '@/i18n/format';
import type { RiverInfo, StationInfo } from '@/lib/types';
import { RIVERS } from '@/components/RiverContext';
import AppHeader from '@/components/AppHeader';
import FloodMindLogo from '@/components/FloodMindLogo';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import SriLankaRiverMap from '@/components/SriLankaRiverMap';
import WeatherAtmosphere from '@/components/WeatherAtmosphere';
import AmbientStormAudio from '@/components/AmbientStormAudio';
import heroRiverImg from '@/image/hero-river.jpg';

const STORAGE_KEY = 'floodmind_selected_river';
const CATALOG_UPDATED_STORAGE_KEY = 'floodmind_catalog_updated_at';
const CATALOG_BROADCAST_CHANNEL = 'floodmind_catalog_updates';
const OVERVIEW_POLL_INTERVAL_MS = 15_000;

const BASE_RIVERS: RiverInfo[] = RIVERS.map((r, idx) => ({
  id: idx + 1,
  key: r.id,
  name: r.nameEn,
  name_si: r.nameSi,
  name_ta: r.nameTa,
  latitude: r.latitude,
  longitude: r.longitude,
  is_active: r.isActive,
}));

const BASE_RIVERS_BY_KEY = new Map(BASE_RIVERS.map((r) => [r.key.toLowerCase(), r]));

/**
 * Normalize backend rivers as the source of truth while enriching with fallback
 * Sinhala/Tamil names when the backend document does not supply them.
 */
function normalizeBackendRivers(apiRows: RiverInfo[]): RiverInfo[] {
  const seen = new Set<string>();
  const normalized: RiverInfo[] = [];
  for (const row of apiRows) {
    const key = (row.key || '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const fallback = BASE_RIVERS_BY_KEY.get(key);
    normalized.push({
      ...row,
      key,
      name: fallback?.nameEn ?? row.name.replace(/\bGanga\b/i, 'River'),
      name_si: row.name_si || fallback?.name_si,
      name_ta: row.name_ta || fallback?.name_ta,
    });
  }
  return normalized;
}

export default function HomePage() {
  const router = useRouter();
  const locale = useLocale();
  const tHero = useTranslations('hero');
  const tRiver = useTranslations('riverSelect');

  const [rivers, setRivers] = useState<RiverInfo[]>(BASE_RIVERS);
  const [stations, setStations] = useState<StationInfo[] | null>(null);
  const [river, setRiver] = useState('kelani');
  const [showError, setShowError] = useState(false);
  const [showNavHint, setShowNavHint] = useState(false);
  const [highlightSelector, setHighlightSelector] = useState(false);
  const [chatbotGuideOpen, setChatbotGuideOpen] = useState(false);
  const [riversLoaded, setRiversLoaded] = useState(false);
  const [lightningSignal, setLightningSignal] = useState(0);
  const selectorCardRef = useRef<HTMLDivElement | null>(null);
  const chatbotGuideRef = useRef<HTMLDivElement | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    let inFlight = false;

    const loadOverview = async (isInitial: boolean) => {
      if (inFlight) return;
      inFlight = true;
      try {
        // Fetch rivers and all stations across all rivers together so footer counts stay synced with backend
        const [riversResult, stationsResult] = await Promise.allSettled([
          api.rivers(),
          api.stations(),
        ]);

        if (!active) return;

        if (riversResult.status === 'fulfilled') {
          const list = normalizeBackendRivers(riversResult.value);
          setRivers(list);
          setRiversLoaded(true);

          setRiver((current) => {
            if (isInitial) {
              const saved =
                typeof window !== 'undefined'
                  ? (window.localStorage.getItem(STORAGE_KEY) || '').toLowerCase()
                  : '';
              if (saved && list.some((r) => r.key === saved)) return saved;
              if (list.some((r) => r.key === 'kelani')) return 'kelani';
              return list[0]?.key || '';
            }
            if (current && list.some((r) => r.key === current)) return current;
            if (list.some((r) => r.key === 'kelani')) return 'kelani';
            return list[0]?.key || '';
          });
        } else if (isInitial) {
          setRivers(BASE_RIVERS);
          setRiver('kelani');
          setRiversLoaded(true);
        }

        if (stationsResult.status === 'fulfilled' && Array.isArray(stationsResult.value)) {
          setStations(stationsResult.value);
        } else if (isInitial) {
          setStations(null);
        }
      } finally {
        inFlight = false;
      }
    };

    void loadOverview(true);

    // Keep monitored rivers and active station count automatically synced with backend updates
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadOverview(false);
      }
    }, OVERVIEW_POLL_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void loadOverview(false);
      }
    };
    const handleOnline = () => {
      void loadOverview(false);
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === CATALOG_UPDATED_STORAGE_KEY) {
        void loadOverview(false);
      }
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(CATALOG_BROADCAST_CHANNEL);
        channel.onmessage = () => {
          void loadOverview(false);
        };
      } catch {
        channel = null;
      }
    }

    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      channel?.close();
    };
  }, []);

  const riverLabel = (r: RiverInfo) =>
    getLocalizedRiverName(r.key, locale, r.name, r.name_si, r.name_ta);

  const selectedRiverObj = useMemo(
    () => rivers.find((r) => r.key === river) ?? null,
    [rivers, river]
  );

  const handleSelectRiver = (nextKey: string) => {
    setRiver(nextKey);
    setShowError(false);
    if (typeof window !== 'undefined' && nextKey) {
      try {
        window.localStorage.setItem(STORAGE_KEY, nextKey.toLowerCase());
      } catch {
        /* ignore */
      }
    }
  };

  const handleExploreClick = () => {
    const key = river || rivers[0]?.key || '';
    if (!key) {
      setShowError(true);
      return;
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, key.toLowerCase());
      } catch {
        /* ignore */
      }
    }
    router.push(`/splash?river=${encodeURIComponent(key)}`);
  };

  const handleLightningFlash = useCallback(() => {
    setLightningSignal((n) => n + 1);
  }, []);

  const handleInterceptHeaderNav = useCallback(() => {
    setShowNavHint(true);
    setHighlightSelector(true);
    selectorCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => {
      setHighlightSelector(false);
    }, 2400);
    return false;
  }, []);

  useEffect(() => {
    return () => {
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  // Close chatbot guidance popover on outside click or Escape
  useEffect(() => {
    if (!chatbotGuideOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (chatbotGuideRef.current && !chatbotGuideRef.current.contains(e.target as Node)) {
        setChatbotGuideOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChatbotGuideOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [chatbotGuideOpen]);

  const activeRiversCount = rivers.filter((r) => r.is_active !== false).length;
  const activeStationsCount = useMemo(() => {
    if (!stations) return null;
    const uniqueIds = new Set(stations.map((s) => s.id));
    return uniqueIds.size;
  }, [stations]);

  return (
    <div className="h-dvh overflow-hidden flex flex-col bg-[#06131E] text-[#0B2340]">
      {/* Mobile-only (<1024px): New Floating Rounded Navigation Header + Drawer */}
      <div className="lg:hidden">
        <AppHeader
          selectedRiverId={river}
          riverName={selectedRiverObj ? riverLabel(selectedRiverObj) : undefined}
          overlayHero
          suppressDiscovery
          hideNotifications
          hideChatbot
          fadeOnScroll
          onBeforeNavigate={handleInterceptHeaderNav}
        />
      </div>

      {/* Full-width Hero Section with Clean Self-Contained River Background & Unified Dark Navy Overlay */}
      <section className="relative isolate flex-1 flex flex-col justify-between overflow-hidden bg-[#0B2340]">
        {/* Dedicated clipped background image layer */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none" aria-hidden="true">
          <Image
            src={heroRiverImg}
            alt={tHero('riverBgAlt')}
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
        </div>

        {/* Single unified dark navy gradient overlay covering all edges & blending cleanly at the bottom */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[1] pointer-events-none"
          style={{
            background:
              'linear-gradient(108deg, rgba(7,22,42,0.92) 0%, rgba(11,35,64,0.78) 50%, rgba(11,35,64,0.58) 100%), linear-gradient(180deg, rgba(7,22,42,0.45) 0%, rgba(11,35,64,0.12) 45%, rgba(11,35,64,0.82) 86%, #0B2340 100%)',
          }}
        />

        {/* Subtle Rain Particles & Occasional Atmospheric Lightning */}
        <div className="absolute inset-0 z-[2] pointer-events-none overflow-hidden" aria-hidden="true">
          <WeatherAtmosphere onLightningFlash={handleLightningFlash} />
        </div>

        {/* Desktop-only (>=1024px): Rounded Minimal Top Navigation Bar */}
        <header className="hidden lg:block relative z-30 w-full pt-[calc(1rem+env(safe-area-inset-top))] px-6 lg:px-8">
          <div className="max-w-7xl mx-auto px-5 lg:px-6 min-h-[64px] py-1.5 rounded-full border border-white/15 bg-[#0B2340]/55 backdrop-blur-md shadow-[0_12px_32px_-12px_rgba(4,12,28,0.55)] flex items-center justify-between gap-4">
            <Link
              href="/"
              locale={locale}
              className="inline-flex items-center min-h-[44px] shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
            >
              <FloodMindLogo variant="dark" size="responsive" />
            </Link>

            <div className="flex items-center gap-2.5 shrink-0">
              <AmbientStormAudio lightningSignal={lightningSignal} />
              <LanguageSwitcher variant="dark" compactMobile />
            </div>
          </div>
        </header>

        {/* Main Hero Grid: Left Editorial Content & Unified River Control + Desktop-Only Sri Lanka Map */}
        <main className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-10 sm:pt-28 sm:pb-12 lg:pt-12 lg:pb-14 flex-1 flex items-start lg:items-center">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left Column: Headline, Supporting Copy, Unified River Selector + Single Primary CTA */}
            <div className="lg:col-span-7 text-left space-y-5 sm:space-y-6 min-w-0">
              {/* Live status eyebrow + mobile ambient rain audio toggle */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-[#087985]/30 border border-[#18B6D2]/35 backdrop-blur-sm max-w-full">
                  <span className="w-2 h-2 rounded-full bg-[#18B6D2] animate-pulse shrink-0" />
                  <span className="text-xs leading-5 font-semibold tracking-wide text-[#E2F7FA]">
                    {tHero('liveBadge')}
                  </span>
                </div>
                <div className="lg:hidden">
                  <AmbientStormAudio lightningSignal={lightningSignal} />
                </div>
              </div>

              {/* Headline & Supporting Copy with stable cross-locale typography and spacing */}
              <div className="space-y-4 lg:min-h-[196px]">
                <h1 className="pt-0.5 text-[28px] min-[375px]:text-[32px] sm:text-[42px] lg:text-[46px] font-extrabold tracking-[-0.025em] leading-[1.24] lg:leading-[1.18] text-[#F7F8F5] drop-shadow-[0_2px_16px_rgba(6,18,36,0.45)] break-words">
                  <span className="block">{tHero('headlineLine1')}</span>
                  <span className="block text-[#18B6D2] mt-1">{tHero('headlineLine2')}</span>
                </h1>

                <p className="text-[15px] sm:text-[17px] leading-[1.55] text-[#D5E1EE] max-w-xl font-normal drop-shadow-[0_1px_10px_rgba(6,18,36,0.4)]">
                  {tHero('supportingText')}
                </p>
              </div>

              {/* Subtle mobile-only river contour accent (replaces oversized floating map on small screens) */}
              <div aria-hidden="true" className="lg:hidden flex items-center gap-3 py-0.5 opacity-80">
                <svg viewBox="0 0 220 14" className="w-40 h-3.5 shrink-0" fill="none">
                  <path
                    d="M2 8 C 28 2, 54 13, 82 7 C 110 1, 138 12, 166 6 C 186 2, 202 5, 218 7"
                    stroke="#18B6D2"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeOpacity="0.85"
                  />
                  <path
                    d="M12 11.5 C 44 7, 74 13.5, 110 9.5 C 142 6, 174 12, 208 9.5"
                    stroke="#087985"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                    strokeOpacity="0.7"
                  />
                </svg>
                <span className="h-px flex-1 bg-gradient-to-r from-[#18B6D2]/35 to-transparent" />
              </div>

              {/* Single Consolidated River Selector + Primary Dashboard Access Card */}
              <div
                ref={selectorCardRef}
                id="river-selector-card"
                aria-label={tRiver('selectRiverAria')}
                className={`w-full max-w-xl rounded-2xl bg-[#0B2340]/72 backdrop-blur-md border shadow-[0_20px_50px_rgba(4,12,28,0.42)] p-4 sm:p-5 space-y-4 transition-all duration-300 ${
                  highlightSelector
                    ? 'border-[#18B6D2] ring-2 ring-[#18B6D2]/60 shadow-[0_0_32px_rgba(24,182,210,0.35)]'
                    : 'border-white/15'
                }`}
              >
                {showNavHint && (
                  <div
                    role="status"
                    className="fm-dropdown-in flex items-center gap-2 rounded-xl bg-[#087985]/35 border border-[#18B6D2]/50 px-3 py-2 text-xs font-semibold text-[#E2F7FA]"
                  >
                    <i className="fas fa-circle-info text-[#18B6D2] shrink-0" aria-hidden="true" />
                    <span>{tHero('selectRiverFirstHint')}</span>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 min-h-[26px]">
                  <span className="text-xs leading-5 font-bold uppercase tracking-wider text-[#94A3B8]">
                    {tHero('riverSelectorHeading')}
                  </span>
                </div>

                {rivers.length > 0 && (
                  <div
                    role="radiogroup"
                    aria-label={tRiver('selectRiverAria')}
                    className="grid grid-cols-2 gap-2.5"
                  >
                    {rivers.map((r) => {
                      const isSelected = r.key === river;
                      return (
                        <button
                          key={r.key}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => handleSelectRiver(r.key)}
                          className={`inline-flex items-center justify-start gap-2 px-3 sm:px-3.5 min-h-[46px] py-2 rounded-xl text-[13px] leading-5 font-semibold transition cursor-pointer border text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2] ${
                            isSelected
                              ? 'bg-[#F7F8F5] text-[#0B2340] border-[#F7F8F5] shadow-sm'
                              : 'bg-white/[0.06] text-[#E2E8F0] border-white/15 hover:bg-white/[0.12] hover:border-[#18B6D2]/50 hover:text-white'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                              isSelected ? 'bg-[#087985]' : 'bg-[#94A3B8]/60'
                            }`}
                          />
                          <span className="truncate">{riverLabel(r)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {showError && (
                  <p role="alert" className="text-xs leading-5 font-semibold text-rose-300">
                    {tRiver('selectError')}
                  </p>
                )}

                {/* Single Primary Dashboard CTA */}
                <button
                  type="button"
                  onClick={handleExploreClick}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 sm:px-6 min-h-[52px] py-3 rounded-xl bg-[#18B6D2] hover:bg-[#14A3BD] active:scale-[0.99] text-[#0B2340] font-bold text-sm sm:text-[15px] leading-5 shadow-[0_12px_30px_rgba(24,182,210,0.28)] transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B2340]"
                >
                  <span className="text-center">
                    {selectedRiverObj
                      ? `Explore Live conditions of ${riverLabel(selectedRiverObj)}`
                      : tHero('primaryCta')}
                  </span>
                  <svg
                    viewBox="0 0 20 20"
                    width="16"
                    height="16"
                    fill="none"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <path
                      d="M4.167 10h11.666m0 0L10.833 5m5 5-5 5"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
            </div>

            {/* Right Column (Desktop Only): Sri Lanka River Network Illustration */}
            <div className="hidden lg:flex lg:col-span-5 justify-end lg:pt-2">
              <SriLankaRiverMap
                rivers={rivers}
                selectedRiverKey={river}
                getRiverLabel={riverLabel}
                ariaLabel={tHero('sriLankaMapAlt')}
                activeLabel={tHero('selectedBasinLabel')}
                countryLabel={tHero('countryName')}
              />
            </div>
          </div>
        </main>
      </section>

    </div>
  );
}
