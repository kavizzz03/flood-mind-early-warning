'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getLocalizedRiverName } from '@/i18n/format';
import type { RiverInfo, StationInfo } from '@/lib/types';
import { RIVERS } from '@/components/RiverContext';
import FloodMindLogo from '@/components/FloodMindLogo';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import SriLankaRiverMap from '@/components/SriLankaRiverMap';
import WeatherAtmosphere from '@/components/WeatherAtmosphere';
import AmbientStormAudio from '@/components/AmbientStormAudio';
import heroRiverImg from '@/image/hero-river.jpg';

const STORAGE_KEY = 'floodmind_selected_river';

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

function mergeRivers(apiRows: RiverInfo[]): RiverInfo[] {
  const merged = BASE_RIVERS.map((r) => ({ ...r }));
  for (const row of apiRows) {
    const key = row.key.toLowerCase();
    const idx = merged.findIndex((item) => item.key.toLowerCase() === key);
    if (idx >= 0) {
      merged[idx] = {
        ...merged[idx],
        ...row,
        key,
        name_si: row.name_si || merged[idx].name_si,
        name_ta: row.name_ta || merged[idx].name_ta,
      };
    } else {
      merged.push({ ...row, key });
    }
  }
  return merged;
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
  const [riversLoaded, setRiversLoaded] = useState(false);
  const [lightningSignal, setLightningSignal] = useState(0);

  useEffect(() => {
    let active = true;

    const loadOverview = (isInitial: boolean) => {
      api
        .rivers()
        .then((rows) => {
          if (!active) return;
          const list = rows.length > 0 ? mergeRivers(rows) : BASE_RIVERS;
          setRivers(list);
          setRiversLoaded(true);

          if (isInitial) {
            const saved =
              typeof window !== 'undefined'
                ? (window.localStorage.getItem(STORAGE_KEY) || '').toLowerCase()
                : '';
            if (saved && list.some((r) => r.key.toLowerCase() === saved)) {
              setRiver(saved);
            } else if (list.some((r) => r.key.toLowerCase() === 'kelani')) {
              setRiver('kelani');
            } else if (list.length > 0) {
              setRiver(list[0].key);
            }
          }
        })
        .catch(() => {
          if (!active || !isInitial) return;
          setRivers(BASE_RIVERS);
          setRiver('kelani');
          setRiversLoaded(true);
        });

      // Fetch all stations across all rivers (no river filter) so newly added rivers' stations are counted live
      api
        .stations()
        .then((rows) => {
          if (active && Array.isArray(rows)) setStations(rows);
        })
        .catch(() => {
          if (active && isInitial) setStations(null);
        });
    };

    loadOverview(true);

    // Keep monitored rivers and active station count synced with backend updates
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadOverview(false);
      }
    }, 30_000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        loadOverview(false);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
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

  const activeRiversCount = rivers.filter((r) => r.is_active !== false).length;
  const activeStationsCount = useMemo(() => {
    if (!stations) return null;
    const uniqueIds = new Set(stations.map((s) => s.id));
    return uniqueIds.size;
  }, [stations]);

  return (
    <div className="min-h-dvh flex flex-col bg-[#F7F8F5] text-[#0B2340] overflow-x-hidden">
      {/* Full-width Hero Section with Subtle Rain & Thunderstorm Atmosphere */}
      <section className="relative flex-1 flex flex-col justify-between overflow-hidden bg-[#0B2340]">
        {/* High-resolution Sri Lankan River Landscape */}
        <Image
          src={heroRiverImg}
          alt={tHero('riverBgAlt')}
          fill
          priority
          sizes="100vw"
          className="object-cover object-center scale-[1.01]"
        />

        {/* Refined dark navy overlay for crisp readability */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(106deg, rgba(11,35,64,0.92) 0%, rgba(11,35,64,0.78) 48%, rgba(11,35,64,0.56) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-44 pointer-events-none"
          style={{
            background:
              'linear-gradient(to top, rgba(11,35,64,0.96) 0%, rgba(11,35,64,0.45) 55%, transparent 100%)',
          }}
        />

        {/* Subtle Rain Particles & Occasional Atmospheric Lightning */}
        <WeatherAtmosphere onLightningFlash={handleLightningFlash} />

        {/* Minimal Top Navigation Bar — Single Responsive Logo + Audio Toggle + Language Switcher */}
        <header className="relative z-30 w-full border-b border-white/10 bg-[#0B2340]/45 backdrop-blur-md pt-[env(safe-area-inset-top)]">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-16 sm:min-h-[72px] py-1 flex items-center justify-between gap-2 sm:gap-4">
            <Link
              href="/"
              locale={locale}
              className="inline-flex items-center min-h-[44px] shrink-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
            >
              <FloodMindLogo variant="dark" size="responsive" />
            </Link>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <AmbientStormAudio lightningSignal={lightningSignal} />
              <LanguageSwitcher variant="dark" compactMobile />
            </div>
          </div>
        </header>

        {/* Main Hero Grid: Left Editorial Content & Unified River Control + Desktop-Only Sri Lanka Map */}
        <main className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8 sm:pt-12 sm:pb-12 lg:pt-12 lg:pb-14 flex-1 flex items-start lg:items-center">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left Column: Headline, Supporting Copy, Unified River Selector + Single Primary CTA */}
            <div className="lg:col-span-7 text-left space-y-5 sm:space-y-6 min-w-0">
              {/* Live status eyebrow */}
              <div className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-[#087985]/30 border border-[#18B6D2]/35 backdrop-blur-sm max-w-full">
                <span className="w-2 h-2 rounded-full bg-[#18B6D2] animate-pulse shrink-0" />
                <span className="text-xs leading-5 font-semibold tracking-wide text-[#E2F7FA]">
                  {tHero('liveBadge')}
                </span>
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
                aria-label={tRiver('selectRiverAria')}
                className="w-full max-w-xl rounded-2xl bg-[#0B2340]/72 backdrop-blur-md border border-white/15 shadow-[0_20px_50px_rgba(4,12,28,0.42)] p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 min-h-[26px]">
                  <span className="text-xs leading-5 font-bold uppercase tracking-wider text-[#94A3B8]">
                    {tHero('riverSelectorHeading')}
                  </span>
                  {selectedRiverObj && (
                    <span className="inline-flex items-center gap-1.5 text-xs leading-5 font-semibold text-[#E2F7FA] bg-[#087985]/35 border border-[#18B6D2]/40 px-2.5 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#18B6D2] shrink-0" />
                      <span>{riverLabel(selectedRiverObj)}</span>
                    </span>
                  )}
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
                      ? `${tHero('primaryCta')} — ${riverLabel(selectedRiverObj)}`
                      : tHero('primaryCta')}
                  </span>
                  <span aria-hidden="true" className="text-base leading-none shrink-0">→</span>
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

      {/* Bottom Monitoring Information Strip — Ultra-Compact 2x2 Grid on Mobile, 4-Item Horizontal Strip on Desktop */}
      <footer className="bg-[#F7F8F5] border-t border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 lg:py-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 lg:gap-0 lg:divide-x lg:divide-[#E2E8F0]">
            {/* 1. Monitoring Status */}
            <div className="h-full min-w-0 flex flex-col justify-start lg:flex-row lg:items-center lg:gap-3 px-2.5 py-2 lg:p-0 lg:pr-5 rounded-lg lg:rounded-none bg-white lg:bg-transparent border border-[#E2E8F0] lg:border-0">
              <span className="hidden lg:flex w-9 h-9 rounded-lg bg-[#E6F4F7] border border-[#C5E2EA] text-[#087985] items-center justify-center shrink-0">
                <span className="w-2 h-2 rounded-full bg-[#087985]" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 min-w-0">
                  <span aria-hidden="true" className="lg:hidden w-1.5 h-1.5 rounded-full bg-[#087985] shrink-0" />
                  <div className="text-[10px] lg:text-[11px] leading-3.5 lg:leading-4 font-semibold uppercase tracking-wide text-[#64748B] break-words min-w-0">
                    {tHero('stripStatusLabel')}
                  </div>
                </div>
                <div className="text-xs sm:text-[13px] lg:text-sm leading-4 lg:leading-5 font-bold text-[#0B2340] mt-0.5 break-words">
                  {tHero('stripStatusValue')}
                </div>
              </div>
            </div>

            {/* 2. Monitored River Basins (real dynamic count from API) */}
            <div className="h-full min-w-0 flex flex-col justify-start lg:flex-row lg:items-center lg:gap-3 px-2.5 py-2 lg:p-0 lg:px-5 rounded-lg lg:rounded-none bg-white lg:bg-transparent border border-[#E2E8F0] lg:border-0">
              <span className="hidden lg:flex w-9 h-9 rounded-lg bg-[#E6F4F7] border border-[#C5E2EA] text-[#087985] items-center justify-center shrink-0">
                <svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true">
                  <path
                    d="M3 7.5c2-1.8 4-1.8 6 0s4 1.8 6 0 2.5-1.2 2.5-1.2M3 13c2-1.8 4-1.8 6 0s4 1.8 6 0 2.5-1.2 2.5-1.2"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 min-w-0">
                  <svg viewBox="0 0 20 20" width="12" height="12" fill="none" aria-hidden="true" className="lg:hidden text-[#087985] shrink-0">
                    <path
                      d="M3 7.5c2-1.8 4-1.8 6 0s4 1.8 6 0 2.5-1.2 2.5-1.2M3 13c2-1.8 4-1.8 6 0s4 1.8 6 0 2.5-1.2 2.5-1.2"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="text-[10px] lg:text-[11px] leading-3.5 lg:leading-4 font-semibold uppercase tracking-wide text-[#64748B] break-words min-w-0">
                    {tHero('stripRiversLabel')}
                  </div>
                </div>
                <div className="text-xs sm:text-[13px] lg:text-sm leading-4 lg:leading-5 font-bold text-[#0B2340] mt-0.5 tabular-nums break-words">
                  {riversLoaded
                    ? tHero('stripRiversValue', { count: activeRiversCount })
                    : '—'}
                </div>
              </div>
            </div>

            {/* 3. Active Gauging Stations (real dynamic count across all rivers) */}
            <div className="h-full min-w-0 flex flex-col justify-start lg:flex-row lg:items-center lg:gap-3 px-2.5 py-2 lg:p-0 lg:px-5 rounded-lg lg:rounded-none bg-white lg:bg-transparent border border-[#E2E8F0] lg:border-0">
              <span className="hidden lg:flex w-9 h-9 rounded-lg bg-[#E6F4F7] border border-[#C5E2EA] text-[#087985] items-center justify-center shrink-0">
                <svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true">
                  <path
                    d="M10 3v14M6 7h8M7 11h6M8 15h4"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 min-w-0">
                  <svg viewBox="0 0 20 20" width="12" height="12" fill="none" aria-hidden="true" className="lg:hidden text-[#087985] shrink-0">
                    <path
                      d="M10 3v14M6 7h8M7 11h6M8 15h4"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="text-[10px] lg:text-[11px] leading-3.5 lg:leading-4 font-semibold uppercase tracking-wide text-[#64748B] break-words min-w-0">
                    {activeStationsCount !== null
                      ? tHero('stripStationsLabel')
                      : tHero('stripForecastLabel')}
                  </div>
                </div>
                <div className="text-xs sm:text-[13px] lg:text-sm leading-4 lg:leading-5 font-bold text-[#0B2340] mt-0.5 tabular-nums break-words">
                  {activeStationsCount !== null
                    ? tHero('stripStationsValue', { count: activeStationsCount })
                    : tHero('stripForecastValue')}
                </div>
              </div>
            </div>

            {/* 4. Early Warning Coverage / Languages */}
            <div className="h-full min-w-0 flex flex-col justify-start lg:flex-row lg:items-center lg:gap-3 px-2.5 py-2 lg:p-0 lg:pl-5 rounded-lg lg:rounded-none bg-white lg:bg-transparent border border-[#E2E8F0] lg:border-0">
              <span className="hidden lg:flex w-9 h-9 rounded-lg bg-[#E6F4F7] border border-[#C5E2EA] text-[#087985] items-center justify-center shrink-0">
                <svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true">
                  <path
                    d="M10 2.75l6 2.5v4.5c0 3.7-2.55 6.85-6 7.75-3.45-.9-6-4.05-6-7.75v-4.5l6-2.5z"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 min-w-0">
                  <svg viewBox="0 0 20 20" width="12" height="12" fill="none" aria-hidden="true" className="lg:hidden text-[#087985] shrink-0">
                    <path
                      d="M10 2.75l6 2.5v4.5c0 3.7-2.55 6.85-6 7.75-3.45-.9-6-4.05-6-7.75v-4.5l6-2.5z"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div className="text-[10px] lg:text-[11px] leading-3.5 lg:leading-4 font-semibold uppercase tracking-wide text-[#64748B] break-words min-w-0">
                    {tHero('stripCoverageLabel')}
                  </div>
                </div>
                <div className="text-xs sm:text-[13px] lg:text-sm leading-4 lg:leading-5 font-bold text-[#0B2340] mt-0.5 break-words">
                  {tHero('stripCoverageValue')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
