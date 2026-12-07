'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations, useLocale } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { getLocalizedGnZoneName } from '@/i18n/zones';
import { api } from '@/lib/api';
import { KELANI_ZONES } from '@/lib/kelaniZones';
import type { Profile, Zone } from '@/lib/types';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import FloodMindLogo from '@/components/FloodMindLogo';
import AskFlowLauncher from '@/components/AskFlowLauncher';
import GlobalNotificationCenter from '@/components/GlobalNotificationCenter';
import LandslideDiscoveryCard from '@/components/LandslideDiscoveryCard';

const AuthModal = dynamic(() => import('@/components/AuthModal'), {
  ssr: false,
});

interface AppHeaderProps {
  selectedRiverId: string;
  riverName?: string;
  assignedStationId?: number | null;
  assignedStationName?: string | null;
  profile?: Profile | null;
  onOpenAuth?: () => void;
  onPrefetchAuth?: () => void;
  onLogout?: () => void;
  onOpenZonePicker?: () => void;
  suppressDiscovery?: boolean;
}

type HeaderTier = 'xl' | 'lg' | 'md' | 'mobile';

const EMERGENCY_MODAL_KEY = 'floodmind_emergency_open';

// Lowest-priority items moved into "More" first if nav ever overflows available space
const OVERFLOW_PRIORITY: string[] = ['/landslides', '/water-monitor', '/analytics'];

function formatDisplayName(fullName: string, defaultName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || defaultName;
  return `${parts[0]} ${parts[1][0]?.toUpperCase() ?? ''}.`;
}

function getInitials(fullName: string): string {
  const first = fullName.trim()[0];
  return first ? first.toUpperCase() : 'U';
}

function resolveTier(width: number): HeaderTier {
  if (width >= 1440) return 'xl';
  if (width >= 1180) return 'lg';
  if (width >= 1024) return 'md';
  return 'mobile';
}

export default function AppHeader({
  selectedRiverId,
  riverName,
  assignedStationId = null,
  assignedStationName = null,
  profile = null,
  onOpenAuth,
  onPrefetchAuth,
  onLogout,
  onOpenZonePicker,
  suppressDiscovery = false,
}: AppHeaderProps) {
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations('header');
  const tSub = useTranslations('subscriber');

  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [selfProfile, setSelfProfile] = useState<Profile | null>(null);
  const [selfAuthOpen, setSelfAuthOpen] = useState(false);
  const [selfLocations, setSelfLocations] = useState<Zone[]>(KELANI_ZONES);
  const [tier, setTier] = useState<HeaderTier>('xl');
  const [overflowCount, setOverflowCount] = useState(0);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const navContainerRef = useRef<HTMLElement | null>(null);
  const navItemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const hamburgerRef = useRef<HTMLButtonElement | null>(null);

  const isControlledAuth = Boolean(onOpenAuth);
  const effectiveProfile = isControlledAuth ? profile : selfProfile;

  useEffect(() => {
    if (isControlledAuth) return;
    let active = true;
    api
      .me()
      .then((res) => {
        if (active) setSelfProfile(res.profile);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [isControlledAuth]);

  const handlePrefetchAuth = useCallback(() => {
    if (onPrefetchAuth) {
      onPrefetchAuth();
      return;
    }
    void import('@/components/AuthModal');
    void import('@/lib/firebase');
  }, [onPrefetchAuth]);

  const handleOpenAuth = useCallback(() => {
    if (onOpenAuth) {
      onOpenAuth();
      return;
    }
    setSelfAuthOpen(true);
    const rKey = selectedRiverId || 'kelani';
    api
      .locations(rKey)
      .then((locs) => {
        if (locs.length > 0) setSelfLocations(locs);
      })
      .catch(() => { });
  }, [onOpenAuth, selectedRiverId]);

  const handleLogout = useCallback(async () => {
    if (onLogout) {
      onLogout();
      return;
    }
    try {
      const r = await api.auth('logout');
      setSelfProfile(r.profile);
    } catch {
      setSelfProfile(null);
    }
  }, [onLogout]);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(EMERGENCY_MODAL_KEY) === '1') {
        const id = window.setTimeout(() => setEmergencyOpen(true), 0);
        return () => window.clearTimeout(id);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const setEmergencyModal = (open: boolean) => {
    setEmergencyOpen(open);
    try {
      if (open) window.sessionStorage.setItem(EMERGENCY_MODAL_KEY, '1');
      else window.sessionStorage.removeItem(EMERGENCY_MODAL_KEY);
    } catch {
      /* ignore */
    }
  };

  // Account dropdown close on outside click / Esc
  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [menuOpen]);

  // "More" overflow dropdown close on outside click / Esc
  useEffect(() => {
    if (!moreOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [moreOpen]);

  // Mobile/tablet drawer: body scroll lock, Esc close, focus trap, and restore focus
  useEffect(() => {
    if (!mobileNavOpen) return;
    const prevOverflow = document.body.style.overflow;
    const prevActive = document.activeElement as HTMLElement | null;
    const triggerBtn = hamburgerRef.current;
    document.body.style.overflow = 'hidden';

    const focusFirst = window.setTimeout(() => {
      const firstFocusable = drawerRef.current?.querySelector<HTMLElement>(
        'a[href], button:not([disabled])'
      );
      firstFocusable?.focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileNavOpen(false);
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusFirst);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
      (prevActive ?? triggerBtn)?.focus?.();
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    if (!emergencyOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEmergencyModal(false);
    };
    document.addEventListener('keydown', onEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onEsc);
    };
  }, [emergencyOpen]);

  const rq = selectedRiverId ? `river=${encodeURIComponent(selectedRiverId)}` : '';
  const overviewParams = new URLSearchParams();
  if (selectedRiverId) overviewParams.set('river', selectedRiverId);
  if (assignedStationId) overviewParams.set('station_id', String(assignedStationId));
  const overviewQuery = overviewParams.toString();
  const overviewHref = overviewQuery ? `/dashboard?${overviewQuery}` : '/dashboard';

  const analyticsHref = assignedStationId
    ? `/analytics?${rq}${rq ? '&' : ''}station_id=${assignedStationId}`
    : rq
      ? `/analytics?${rq}`
      : '/analytics';

  const navItems = useMemo(
    () => [
      { label: t('overview'), href: overviewHref, match: '/dashboard', icon: 'fa-gauge-high' },
      { label: t('forecast'), href: rq ? `/predictions?${rq}` : '/predictions', match: '/predictions', icon: 'fa-chart-line' },
      { label: t('history'), href: rq ? `/historical?${rq}` : '/historical', match: '/historical', icon: 'fa-clock-rotate-left' },
      { label: t('analytics'), href: analyticsHref, match: '/analytics', icon: 'fa-chart-column' },
      { label: t('liveMonitor'), href: rq ? `/water-monitor?${rq}` : '/water-monitor', match: '/water-monitor', icon: 'fa-map-location-dot' },
      { label: t('landslides'), href: rq ? `/landslides?${rq}` : '/landslides', match: '/landslides', icon: 'fa-mountain' },
    ],
    [t, overviewHref, rq, analyticsHref]
  );

  // Track responsive tier + wait for fonts before measuring nav overflow with ResizeObserver
  useEffect(() => {
    let cancelled = false;

    const updateLayout = () => {
      if (cancelled) return;
      const vw = window.innerWidth;
      const nextTier = resolveTier(vw);
      setTier(nextTier);

      if (nextTier === 'mobile') {
        setOverflowCount(0);
        return;
      }

      const navEl = navContainerRef.current;
      if (!navEl) return;

      const availW = navEl.clientWidth;
      if (availW <= 0) return;

      // Measure natural width of each nav item from the offscreen measurement probe or current items
      const itemWidths = navItems.map((item) => {
        const el = navItemRefs.current[item.match];
        return el ? el.offsetWidth : 100;
      });
      const gapPx = 4;
      const moreBtnWidth = 84;

      const totalAll =
        itemWidths.reduce((sum, w) => sum + w, 0) +
        Math.max(0, itemWidths.length - 1) * gapPx;

      if (totalAll <= availW) {
        setOverflowCount(0);
        return;
      }

      // Progressively move lowest-priority items (Landslides -> Live monitor -> Analytics) into "More"
      let hiddenCount = 0;
      for (let count = 1; count <= OVERFLOW_PRIORITY.length; count++) {
        const hiddenSet = new Set(OVERFLOW_PRIORITY.slice(0, count));
        const visibleIndices = navItems
          .map((item, idx) => (hiddenSet.has(item.match) ? -1 : idx))
          .filter((idx) => idx >= 0);
        const visibleSum = visibleIndices.reduce((s, idx) => s + itemWidths[idx], 0);
        const gaps = visibleIndices.length * gapPx;
        if (visibleSum + gaps + moreBtnWidth <= availW) {
          hiddenCount = count;
          break;
        }
        hiddenCount = count;
      }
      setOverflowCount(hiddenCount);
    };

    const runAfterFonts = () => {
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        void document.fonts.ready.then(() => {
          if (!cancelled) updateLayout();
        });
      }
      updateLayout();
    };

    runAfterFonts();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateLayout) : null;
    if (navContainerRef.current) ro?.observe(navContainerRef.current);
    window.addEventListener('resize', updateLayout, { passive: true });
    return () => {
      cancelled = true;
      ro?.disconnect();
      window.removeEventListener('resize', updateLayout);
    };
  }, [locale, pathname, navItems]);

  const hiddenMatches = useMemo(
    () => new Set(OVERFLOW_PRIORITY.slice(0, overflowCount)),
    [overflowCount]
  );

  const visibleNavItems = useMemo(
    () => navItems.filter((item) => !hiddenMatches.has(item.match)),
    [navItems, hiddenMatches]
  );

  const overflowNavItems = useMemo(
    () => navItems.filter((item) => hiddenMatches.has(item.match)),
    [navItems, hiddenMatches]
  );

  const emergencyNumbers = [
    { label: t('emergencyDmcLabel'), code: '117', note: t('emergencyDmcNote'), accent: 'bg-[#FDF2F2] border-[#E5989B] text-[#991B1B]' },
    { label: t('emergencyAmbulanceLabel'), code: '1990', note: t('emergencyAmbulanceNote'), accent: 'bg-[#F0F7F4] border-[#B7DEC9] text-[#14532D]' },
    { label: t('emergencyPoliceLabel'), code: '119', note: t('emergencyPoliceNote'), accent: 'bg-[#F5F2EB] border-[#DDD7C9] text-[#111827]' },
    { label: t('emergencyFireLabel'), code: '110', note: t('emergencyFireNote'), accent: 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]' },
  ];

  const activeSectionLabel = navItems.find((item) => item.match === pathname)?.label ?? t('overview');
  const displayRiverName =
    riverName || (selectedRiverId ? `${selectedRiverId.charAt(0).toUpperCase()}${selectedRiverId.slice(1)} River` : 'River Basin');

  const isMobileTier = tier === 'mobile';
  const isIconOnlyTier = tier === 'md';
  const landslidesInline = !isMobileTier && !hiddenMatches.has('/landslides');

  return (
    <>
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-[#DCE9EE] shadow-[0_1px_3px_rgba(11,35,64,0.06)] pt-[env(safe-area-inset-top)]">
        {/* Hidden measurement strip matching exact nav pill styling for ResizeObserver */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed -top-[9999px] left-0 opacity-0 flex items-center gap-1"
        >
          {navItems.map((item) => {
            const active = pathname === item.match;
            const showLabel = !isIconOnlyTier || active;
            return (
              <div
                key={`measure-${item.match}`}
                ref={(el) => {
                  navItemRefs.current[item.match] = el;
                }}
                className={`py-2 ${tier === 'lg' && showLabel ? 'px-2.5' : showLabel ? 'px-3' : 'px-2.5'
                  } inline-flex items-center gap-1.5 text-[14px] leading-[1.35] font-bold whitespace-nowrap flex-none`}
              >
                <i className={`fas ${item.icon} text-[16px] w-4 text-center shrink-0`} />
                {showLabel && <span>{item.label}</span>}
              </div>
            );
          })}
        </div>

        {/* 3-group flex row: [logo (flex-none)] [nav (flex-1 min-w-0)] [actions (flex-none)] with clear breathing space */}
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 xl:px-6 h-[56px] lg:h-[64px] flex items-center justify-between gap-3 sm:gap-4 lg:gap-6">
          {/* Group 1: Logo Icon Only (flex: none, never shrinks) */}
          <div className="flex-none flex items-center">
            <Link
              href={rq ? `/?${rq}` : '/'}
              locale={locale}
              aria-label={t('homeLogoAria')}
              title={t('homeLogoTooltip')}
              className="h-10 px-1 flex items-center justify-center shrink-0 rounded-xl hover:bg-[#D2ECF2]/70 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]"
            >
              <FloodMindLogo
                variant="light"
                size="sm"
                showWordmark={false}
                className="shrink-0"
              />
            </Link>
          </div>

          {/* Group 2: Navigation (flex: 1, min-width: 0, centered, never extends under actions) */}
          <nav
            ref={navContainerRef}
            aria-label={t('primaryNavAria')}
            className={`${isMobileTier ? 'hidden' : 'flex-1 min-w-0 flex items-center justify-center gap-1'
              }`}
          >
            {visibleNavItems.map((item) => {
              const active = pathname === item.match;
              const showLabel = !isIconOnlyTier || active;
              const isLandslidesTab = item.match === '/landslides';

              const linkEl = (
                <Link
                  key={item.match}
                  href={item.href}
                  locale={locale}
                  title={!showLabel ? item.label : undefined}
                  aria-label={!showLabel ? item.label : undefined}
                  className={`py-2 ${tier === 'lg' && showLabel ? 'px-2.5' : showLabel ? 'px-3' : 'px-2.5'
                    } inline-flex items-center justify-center gap-[6px] rounded-full text-[14px] leading-[1.35] font-bold transition whitespace-nowrap flex-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${active
                      ? 'bg-[#054E56] text-white'
                      : 'text-[#1E3A4C]/85 hover:text-[#054E56] hover:bg-[#D2ECF2]/80'
                    }`}
                >
                  <i
                    className={`fas ${item.icon} text-[16px] w-4 text-center shrink-0 ${active ? 'text-white' : 'text-[#054E56]/80'
                      }`}
                    aria-hidden="true"
                  />
                  {showLabel && <span>{item.label}</span>}
                </Link>
              );

              if (!isLandslidesTab) return linkEl;

              return (
                <div key={item.match} className="relative flex-none">
                  {linkEl}
                  {pathname !== '/landslides' && landslidesInline && (
                    <LandslideDiscoveryCard
                      placement="header-tab"
                      selectedRiverId={selectedRiverId}
                      suppressed={suppressDiscovery || emergencyOpen || mobileNavOpen}
                    />
                  )}
                </div>
              );
            })}

            {/* Overflow safety-net "More ▾" menu when available nav width is constrained */}
            {overflowNavItems.length > 0 && (
              <div className="relative flex-none" ref={moreRef}>
                <button
                  type="button"
                  onClick={() => setMoreOpen((v) => !v)}
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                  className={`py-2 px-3 inline-flex items-center gap-[6px] rounded-full text-[14px] leading-[1.35] font-bold transition whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${overflowNavItems.some((i) => i.match === pathname)
                    ? 'bg-[#054E56] text-white'
                    : 'text-[#1E3A4C]/85 hover:text-[#054E56] hover:bg-[#D2ECF2]/80'
                    }`}
                >
                  <span>More</span>
                  <i className="fas fa-caret-down text-[12px]" aria-hidden="true" />
                </button>

                {moreOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-52 rounded-2xl bg-white border border-[#DCE6EC] shadow-xl py-1.5 z-[80]"
                  >
                    {overflowNavItems.map((item) => {
                      const active = pathname === item.match;
                      return (
                        <Link
                          key={item.match}
                          href={item.href}
                          locale={locale}
                          role="menuitem"
                          onClick={() => setMoreOpen(false)}
                          className={`px-3.5 py-2.5 text-[14px] leading-[1.35] font-bold flex items-center gap-2.5 transition ${active
                            ? 'bg-[#054E56] text-white'
                            : 'text-[#1E3A4C] hover:bg-[#E6F4F7]'
                            }`}
                        >
                          <i
                            className={`fas ${item.icon} text-[16px] w-4 text-center shrink-0 ${active ? 'text-white' : 'text-[#054E56]'
                              }`}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </nav>

          {/* Group 3: Right-side Actions (flex: none, height 40px, gap 8px) */}
          <div className="flex-none flex items-center justify-end gap-2">
            <GlobalNotificationCenter />

            <LanguageSwitcher
              ultraCompact={tier === 'md' || tier === 'mobile'}
              compact={tier === 'lg'}
            />

            {/* Compact Emergency 117 pill */}
            {tier === 'mobile' ? (
              <a
                href="tel:117"
                aria-label={t('emergency')}
                title={t('emergency')}
                className="h-9 px-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[13px] leading-[1.35] font-bold shadow-xs transition inline-flex items-center justify-center gap-1 whitespace-nowrap flex-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]"
              >
                <i className="fas fa-phone-volume text-[13px]" aria-hidden="true" />
                <span>117</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setEmergencyModal(true)}
                aria-label={t('emergency')}
                title={t('emergency')}
                className="h-9 px-3 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[13px] leading-[1.35] font-bold shadow-xs transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap flex-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]"
              >
                <i className="fas fa-phone-volume text-[13px] shrink-0" aria-hidden="true" />
                <span>117</span>
              </button>
            )}

            {/* Sign in / Profile */}
            {effectiveProfile ? (
              <div className="relative flex-none" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  onMouseEnter={handlePrefetchAuth}
                  onFocus={handlePrefetchAuth}
                  aria-expanded={menuOpen}
                  aria-label={t('accountMenuAria')}
                  className="h-10 pl-1.5 pr-2.5 rounded-full border border-[#9ACCD8] bg-white/95 hover:bg-white text-[#061527] text-[14px] leading-[1.35] font-bold flex items-center gap-1.5 transition cursor-pointer flex-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]"
                >
                  <span className="w-7 h-7 rounded-full bg-[#054E56] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {getInitials(effectiveProfile.full_name)}
                  </span>
                  {(tier === 'xl' || tier === 'lg') && (
                    <span className="max-w-[96px] truncate">
                      {formatDisplayName(effectiveProfile.full_name, tSub('defaultName'))}
                    </span>
                  )}
                  <i className="fas fa-caret-down text-[11px] text-[#4B6B73]" aria-hidden="true" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white border border-[#E6E1D6] shadow-lg py-2 z-50">
                    <div className="px-4 py-2.5 border-b border-[#F1EDE4]">
                      <p className="text-xs font-bold text-[#111827] truncate">{effectiveProfile.full_name}</p>
                      <p className="text-[11px] text-[#6B7280] truncate">{getLocalizedGnZoneName(effectiveProfile.gn_zone, locale)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        handleOpenAuth();
                      }}
                      className="w-full px-4 min-h-[44px] py-2 text-left text-xs font-medium text-[#374151] hover:bg-[#F5F2EB] flex items-center gap-2.5 cursor-pointer"
                    >
                      <i className="fas fa-user-edit text-[#0E5A64] w-3.5 shrink-0" />
                      <span className="break-words">{t('profileSettings')}</span>
                    </button>
                    {onOpenZonePicker && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenZonePicker();
                        }}
                        className="w-full px-4 min-h-[44px] py-2 text-left text-xs font-medium text-[#374151] hover:bg-[#F5F2EB] flex items-center gap-2.5 cursor-pointer"
                      >
                        <i className="fas fa-map-marker-alt text-[#0E5A64] w-3.5 shrink-0" />
                        <span className="break-words">{t('changeZone')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        void handleLogout();
                      }}
                      className="w-full px-4 min-h-[44px] py-2 text-left text-xs font-medium text-[#B91C1C] hover:bg-[#FDF2F2] flex items-center gap-2.5 cursor-pointer border-t border-[#F1EDE4] mt-1 pt-1"
                    >
                      <i className="fas fa-sign-out-alt w-3.5 shrink-0" />
                      <span>{t('signOut')}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleOpenAuth}
                onMouseEnter={handlePrefetchAuth}
                onFocus={handlePrefetchAuth}
                aria-label={t('signIn')}
                title={tier === 'md' || tier === 'mobile' ? t('signIn') : undefined}
                className={`h-10 ${tier === 'md' || tier === 'mobile' ? 'w-10 px-0' : 'px-3.5'
                  } rounded-full border border-[#9ACCD8] bg-white/95 hover:bg-white text-[#1E3A4C] text-[14px] leading-[1.35] font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap flex-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${isMobileTier ? 'hidden sm:inline-flex' : ''
                  }`}
              >
                <i className="fas fa-user-circle text-[16px] text-[#054E56] shrink-0" aria-hidden="true" />
                {(tier === 'xl' || tier === 'lg') && <span>{t('signIn')}</span>}
              </button>
            )}

            {/* Hamburger Menu Button (<1024px) */}
            {isMobileTier && (
              <button
                ref={hamburgerRef}
                type="button"
                onClick={() => setMobileNavOpen((v) => !v)}
                aria-expanded={mobileNavOpen}
                aria-label={t('toggleNavAria')}
                className={`w-10 h-10 rounded-full border flex items-center justify-center transition cursor-pointer flex-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${mobileNavOpen
                  ? 'bg-[#054E56] text-white border-[#054E56]'
                  : 'bg-white/95 hover:bg-white text-[#061527] border-[#9ACCD8]'
                  }`}
              >
                <i className={`fas ${mobileNavOpen ? 'fa-times' : 'fa-bars'} text-[16px]`} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile/Tablet Landslide Discovery Callout anchored below header when Landslides tab isn't inline */}
      {pathname !== '/landslides' && !landslidesInline && (
        <LandslideDiscoveryCard
          placement="mobile-top"
          selectedRiverId={selectedRiverId}
          suppressed={suppressDiscovery || emergencyOpen || mobileNavOpen}
        />
      )}

      {/* Accessible Focus-Trapped Mobile Navigation Drawer (<1024px) */}
      {mobileNavOpen && isMobileTier && (
        <div
          className="fixed inset-0 z-[85] bg-slate-950/45 backdrop-blur-xs flex justify-end"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('mobileNavAria')}
            className="w-[min(320px,88vw)] h-full bg-white shadow-2xl border-l border-[#C5E2EA] flex flex-col overflow-hidden text-[#0B2340]"
          >
            <div className="px-4 py-3 bg-[#F4FAFC] border-b border-[#DCE9EE] flex items-center justify-between gap-3 shrink-0">
              <FloodMindLogo variant="light" size="sm" showWordmark />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label={t('toggleNavAria')}
                className="w-10 h-10 rounded-full bg-white/90 hover:bg-white border border-[#9ACCD8] text-[#061527] flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]"
              >
                <i className="fas fa-times text-sm" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label={t('mobileNavAria')} className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const active = pathname === item.match;
                return (
                  <Link
                    key={item.match}
                    href={item.href}
                    locale={locale}
                    onClick={() => setMobileNavOpen(false)}
                    className={`w-full min-h-[48px] px-4 py-2 rounded-xl text-[14px] leading-[1.35] font-bold flex items-center gap-3 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${active
                      ? 'bg-[#054E56] text-white shadow-xs'
                      : 'text-[#1E3A4C] hover:bg-[#E6F4F7]/80 hover:text-[#054E56]'
                      }`}
                  >
                    <i
                      className={`fas ${item.icon} text-[16px] w-5 text-center shrink-0 ${active ? 'text-white' : 'text-[#054E56]'
                        }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="p-4 border-t border-[#E2E8F0] bg-[#F7FAFB] space-y-3 shrink-0">
              {!effectiveProfile && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    handleOpenAuth();
                  }}
                  className="w-full h-11 rounded-full border border-[#9ACCD8] bg-white hover:bg-[#F1F5F9] text-[#1E3A4C] text-[14px] leading-[1.35] font-bold flex items-center justify-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]"
                >
                  <i className="fas fa-user-circle text-[16px] text-[#054E56]" aria-hidden="true" />
                  <span>{t('signIn')}</span>
                </button>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#475569]">{t('language')}</span>
                <LanguageSwitcher compact />
              </div>

              <a
                href="tel:117"
                className="w-full h-11 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[14px] leading-[1.35] font-bold flex items-center justify-center gap-2 shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]"
              >
                <i className="fas fa-phone-volume text-sm" aria-hidden="true" />
                <span>{t('emergency')}</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Emergency 117 Modal */}
      {emergencyOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEmergencyModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="emergency-modal-title"
            className="w-full max-w-md max-h-[85dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl bg-white border border-[#E6E1D6] shadow-2xl text-[#111827]"
          >
            <div className="shrink-0 bg-white flex items-start justify-between gap-3 border-b border-[#EFECE4] px-4 py-3 sm:px-6 sm:py-4">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#C82333]">
                  <span className="w-2 h-2 rounded-full bg-[#C82333]" /> {t('emergencyModalBadge')}
                </span>
                <h2 id="emergency-modal-title" className="text-lg font-extrabold text-[#111827] mt-0.5">
                  {t('emergencyModalTitle')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEmergencyModal(false)}
                aria-label={t('closeEmergencyAria')}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#E6E1D6] text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F2EB] flex items-center justify-center cursor-pointer shrink-0 text-lg"
              >
                ×
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
              <div className="space-y-2.5">
                {emergencyNumbers.map((item) => (
                  <a
                    key={item.code}
                    href={`tel:${item.code}`}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition hover:brightness-95 ${item.accent}`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold break-words">{item.label}</div>
                      <div className="text-[11px] opacity-80 break-words">{item.note}</div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-white/90 text-[#111827] font-mono text-sm font-extrabold border border-black/10 shrink-0">
                      {item.code}
                    </span>
                  </a>
                ))}
              </div>

              <div className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-3 text-xs text-[#4B5563] leading-relaxed">
                {t('emergencyAdvice')}
              </div>
            </div>
          </div>
        </div>
      )}
      {!isControlledAuth && selfAuthOpen && (
        <AuthModal
          open={selfAuthOpen}
          profile={effectiveProfile}
          locations={selfLocations}
          onClose={() => setSelfAuthOpen(false)}
          onResult={(p) => setSelfProfile(p)}
        />
      )}

      <AskFlowLauncher
        riverKey={selectedRiverId}
        riverName={displayRiverName}
        stationName={assignedStationName}
        sectionName={activeSectionLabel}
      />
    </>
  );
}
