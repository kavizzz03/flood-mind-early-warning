'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations, useLocale } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { getLocalizedRiverName } from '@/i18n/format';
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
  /** When true (e.g. Home hero), omit the layout spacer so the floating pill overlays the hero. */
  overlayHero?: boolean;
  /** Hide the notification bell (e.g. on the Home page before a river is loaded). */
  hideNotifications?: boolean;
  /** Disable and hide the floating chatbot launcher (e.g. on the Home page before river selection). */
  hideChatbot?: boolean;
  /** Gently fade out the header when scrolling down on the Home page. */
  fadeOnScroll?: boolean;
  /** Optional navigation interceptor (e.g. on Home page, guide user to select a river first). */
  onBeforeNavigate?: () => boolean | void;
}

type HeaderTier = 'xl' | 'lg' | 'md' | 'mobile';

const EMERGENCY_MODAL_KEY = 'floodmind_emergency_open';

// Tracks which routes have already played the one-time intro sweep in this page session.
// Resets on full page reload; plays once on initial load of Home ('/') and Dashboard ('/dashboard'),
// or whichever route the user opens first.
const HEADER_SWEEP_FIRST_LOAD_ROUTES = new Set(['/', '/dashboard']);
const playedHeaderSweepRoutes = new Set<string>();

function shouldPlayHeaderSweep(pathname: string): boolean {
  if (playedHeaderSweepRoutes.has(pathname)) return false;
  return HEADER_SWEEP_FIRST_LOAD_ROUTES.has(pathname) || playedHeaderSweepRoutes.size === 0;
}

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
  overlayHero = false,
  hideNotifications = false,
  hideChatbot = false,
  fadeOnScroll = false,
  onBeforeNavigate,
}: AppHeaderProps) {
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations('header');
  const tSub = useTranslations('subscriber');

  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [selfProfile, setSelfProfile] = useState<Profile | null>(null);
  const [selfAuthOpen, setSelfAuthOpen] = useState(false);
  const [selfLocations, setSelfLocations] = useState<Zone[]>(KELANI_ZONES);
  const headerLightGradId = useId();
  const [tier, setTier] = useState<HeaderTier>('xl');
  const [overflowCount, setOverflowCount] = useState(0);
  const [headerVisible, setHeaderVisible] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);
  const [pillSize, setPillSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [showIntroLight, setShowIntroLight] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const headerShellRef = useRef<HTMLElement | null>(null);
  const headerPillRef = useRef<HTMLDivElement | null>(null);
  const navContainerRef = useRef<HTMLElement | null>(null);
  const navItemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const hamburgerRef = useRef<HTMLButtonElement | null>(null);
  const lastScrollYRef = useRef(0);
  const scrollRafRef = useRef<number | null>(null);
  const sweepDelayRef = useRef<number | null>(null);

  const anyHeaderOverlayOpen =
    menuOpen || moreOpen || mobileNavOpen || drawerMounted || emergencyOpen || selfAuthOpen;

  // One-time header perimeter light sweep lifecycle (plays on first load of Home & Dashboard;
  // never replays on re-renders, dropdowns, language switches, or repeat visits)
  useEffect(() => {
    if (!showIntroLight || pillSize.w <= 0 || pillSize.h <= 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || !shouldPlayHeaderSweep(pathname)) {
      playedHeaderSweepRoutes.add(pathname);
      const id = window.setTimeout(() => setShowIntroLight(false), 0);
      return () => window.clearTimeout(id);
    }

    const startedAt = Date.now();
    const fallbackTimer = window.setTimeout(() => {
      playedHeaderSweepRoutes.add(pathname);
      setShowIntroLight(false);
    }, 3200);

    return () => {
      window.clearTimeout(fallbackTimer);
      // Mark completed if the user navigates away mid-sweep (ignore instant StrictMode remounts)
      if (Date.now() - startedAt > 250) {
        playedHeaderSweepRoutes.add(pathname);
      }
    };
  }, [showIntroLight, pillSize.w, pillSize.h, pathname]);

  // Morphing scroll state (rAF throttled with hysteresis to prevent flickering).
  // Dashboard header ALWAYS remains visible throughout scroll; morphs from expanded to floating pill.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const SCROLL_COLLAPSE_Y = 36;
    const SCROLL_EXPAND_Y = 12;

    const readScrollY = () =>
      Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);

    const syncScrollState = (fromUserScroll: boolean) => {
      const y = readScrollY();
      const delta = y - lastScrollYRef.current;
      lastScrollYRef.current = y;

      // Update morphing pill state with hysteresis so rapid scrolling never flickers
      setIsScrolled((prev) => {
        if (!prev && y > SCROLL_COLLAPSE_Y) {
          // Trigger one-time perimeter light sweep ONLY on actual user scroll into the floating pill
          if (fromUserScroll && !fadeOnScroll && shouldPlayHeaderSweep(pathname)) {
            if (sweepDelayRef.current !== null) window.clearTimeout(sweepDelayRef.current);
            sweepDelayRef.current = window.setTimeout(() => {
              sweepDelayRef.current = null;
              if (readScrollY() > SCROLL_EXPAND_Y && shouldPlayHeaderSweep(pathname)) {
                setShowIntroLight(true);
              }
            }, 340);
          }
          return true;
        }
        if (prev && y < SCROLL_EXPAND_Y) {
          if (sweepDelayRef.current !== null) {
            window.clearTimeout(sweepDelayRef.current);
            sweepDelayRef.current = null;
          }
          setShowIntroLight(false);
          return false;
        }
        return prev;
      });

      // Only the Home page mobile overlay uses fadeOnScroll; dashboard header never hides
      if (fadeOnScroll) {
        if (anyHeaderOverlayOpen || y <= 24 || headerShellRef.current?.contains(document.activeElement)) {
          setHeaderVisible(true);
        } else if (y > 24 && delta >= 0) {
          setHeaderVisible(false);
        } else if (delta < -6) {
          setHeaderVisible(true);
        }
      } else {
        setHeaderVisible(true);
      }
    };

    const handleScroll = () => {
      if (scrollRafRef.current !== null) return;
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        syncScrollState(true);
      });
    };

    // Sync initial position after mount via rAF (never triggers scroll light sweep on load)
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      lastScrollYRef.current = readScrollY();
      syncScrollState(false);
    });

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
      if (sweepDelayRef.current !== null) {
        window.clearTimeout(sweepDelayRef.current);
        sweepDelayRef.current = null;
      }
    };
  }, [anyHeaderOverlayOpen, fadeOnScroll, pathname]);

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
    api
      .locations()
      .then((locs) => {
        if (locs.length > 0) setSelfLocations(locs);
      })
      .catch(() => { });
  }, [onOpenAuth]);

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

  const openMobileNav = useCallback(() => {
    setDrawerMounted(true);
    setMobileNavOpen(true);
  }, []);

  const closeMobileNav = useCallback(() => {
    setDrawerVisible(false);
    setMobileNavOpen(false);
  }, []);

  const toggleMobileNav = useCallback(() => {
    if (mobileNavOpen) closeMobileNav();
    else openMobileNav();
  }, [mobileNavOpen, closeMobileNav, openMobileNav]);

  // Mobile/tablet drawer: smooth slide-in / slide-out mount lifecycle
  useEffect(() => {
    const mobile = tier === 'mobile';
    if (mobileNavOpen && mobile) {
      let raf2: number | null = null;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setDrawerVisible(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2 !== null) window.cancelAnimationFrame(raf2);
      };
    }

    if (!drawerMounted) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delay = !mobile || prefersReduced ? 0 : 260;
    const timer = window.setTimeout(() => {
      setDrawerVisible(false);
      setDrawerMounted(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [mobileNavOpen, tier, drawerMounted]);

  // Mobile/tablet drawer: body scroll lock, Esc close, focus trap, and restore focus
  useEffect(() => {
    if (!mobileNavOpen || !drawerMounted) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevActive = document.activeElement as HTMLElement | null;
    const triggerBtn = hamburgerRef.current;
    const drawerEl = drawerRef.current;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const focusFirst = window.setTimeout(() => {
      const firstFocusable = drawerRef.current?.querySelector<HTMLElement>(
        'a[href], button:not([disabled])'
      );
      firstFocusable?.focus();
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMobileNav();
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
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.removeEventListener('keydown', onKeyDown);
      if (
        !drawerEl ||
        drawerEl.contains(document.activeElement) ||
        document.activeElement === document.body
      ) {
        (prevActive ?? triggerBtn)?.focus?.();
      }
    };
  }, [mobileNavOpen, drawerMounted, closeMobileNav]);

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
      if (nextTier !== 'mobile') {
        setMobileNavOpen(false);
        setDrawerVisible(false);
        setDrawerMounted(false);
      }

      const pillEl = headerPillRef.current;
      if (pillEl) {
        const nextW = pillEl.offsetWidth;
        const nextH = pillEl.offsetHeight;
        setPillSize((prev) =>
          prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }
        );
      }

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
    if (headerPillRef.current) ro?.observe(headerPillRef.current);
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
    riverName || (selectedRiverId ? getLocalizedRiverName(selectedRiverId, locale) : t('riverBasinFallback'));

  const isMobileTier = tier === 'mobile';
  const isIconOnlyTier = tier === 'md';
  const landslidesInline = !isMobileTier && !hiddenMatches.has('/landslides');
  const isHeaderShown = !fadeOnScroll || headerVisible || anyHeaderOverlayOpen;
  const isMorphPill = !fadeOnScroll && isScrolled;
  const introSweepRadius = isMorphPill ? Math.max(1, (pillSize.h - 1) / 2) : 0;

  return (
    <>
      {/* Stable layout spacer so fixed morphing header never causes content jumps */}
      {!overlayHero && (
        <div
          aria-hidden="true"
          className="h-[58px] lg:h-[64px] pt-[env(safe-area-inset-top)] shrink-0"
        />
      )}

      {/* Fixed outer shell: flush/docked at top, floats with margins when scrolled */}
      <header
        ref={headerShellRef}
        className={`fixed top-0 left-0 right-0 z-50 pointer-events-none transition-[padding] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          isMorphPill
            ? 'px-4 sm:px-6 lg:px-8 pt-[calc(0.625rem+env(safe-area-inset-top))] sm:pt-[calc(0.75rem+env(safe-area-inset-top))]'
            : fadeOnScroll
              ? 'px-3 sm:px-5 xl:px-6 pt-[calc(0.625rem+env(safe-area-inset-top))] sm:pt-[calc(0.75rem+env(safe-area-inset-top))]'
              : 'px-0 pt-[env(safe-area-inset-top)]'
        }`}
      >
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
                className={`py-2 ${tier === 'lg' && showLabel ? 'px-2.5' : showLabel ? 'px-3.5' : 'px-2.5'
                  } inline-flex items-center gap-1.5 text-[13.5px] leading-[1.35] font-bold whitespace-nowrap flex-none`}
              >
                <i className={`fas ${item.icon} text-[15px] w-4 text-center shrink-0`} />
                {showLabel && <span>{item.label}</span>}
              </div>
            );
          })}
        </div>

        {/* Centered morphing container: full-width docked at top, contracts into floating pill on scroll */}
        <div
          className={`mx-auto w-full transition-[max-width] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            fadeOnScroll
              ? 'max-w-[1380px]'
              : isMorphPill
                ? 'max-w-[94%] sm:max-w-[680px] lg:max-w-[1160px] xl:max-w-[1240px]'
                : 'max-w-full'
          }`}
        >
          <div
            ref={headerPillRef}
            className={`relative w-full flex items-center justify-between gap-2 sm:gap-3 lg:gap-4 transition-[border-radius,box-shadow,background-color,border-color,height,padding,transform,opacity] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              fadeOnScroll
                ? 'px-2.5 sm:px-3.5 xl:px-4 h-[56px] lg:h-[62px] rounded-full bg-white/92 backdrop-blur-md border border-[#CBE3EA] shadow-[0_10px_28px_-10px_rgba(5,78,86,0.18),0_2px_8px_rgba(11,35,64,0.06)]'
                : isMorphPill
                  ? 'px-3 sm:px-4 h-[54px] lg:h-[58px] rounded-full bg-white/75 backdrop-blur-xl backdrop-saturate-150 border border-[#BBD9E2]/90 shadow-[0_14px_34px_-12px_rgba(5,78,86,0.24),0_4px_12px_rgba(11,35,64,0.08)]'
                  : 'px-4 sm:px-6 lg:px-8 h-[58px] lg:h-[64px] rounded-none bg-white/95 backdrop-blur-md border-b border-[#D8E7EC] shadow-[0_1px_6px_-2px_rgba(11,35,64,0.06)]'
            } ${
              isHeaderShown
                ? 'translate-y-0 opacity-100 pointer-events-auto'
                : '-translate-y-3 opacity-0 pointer-events-none'
            }`}
          >
            {/* One-time luminous teal perimeter light sweep when scrolled into floating pill */}
            {showIntroLight && isMorphPill && pillSize.w > 0 && pillSize.h > 0 && (
              <svg
                aria-hidden="true"
                width={pillSize.w}
                height={pillSize.h}
                viewBox={`0 0 ${pillSize.w} ${pillSize.h}`}
                fill="none"
                className="pointer-events-none absolute -inset-px w-[calc(100%+2px)] h-[calc(100%+2px)] z-0 overflow-visible motion-reduce:hidden [filter:drop-shadow(0_0_6px_rgba(14,165,198,0.55))]"
              >
                <defs>
                  <linearGradient id={headerLightGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#054E56" />
                    <stop offset="35%" stopColor="#0891B2" />
                    <stop offset="68%" stopColor="#18B6D2" />
                    <stop offset="100%" stopColor="#0E7490" />
                  </linearGradient>
                </defs>
                {/* Luminous teal outer glow */}
                <rect
                  x="0.5"
                  y="0.5"
                  width={Math.max(1, pillSize.w - 1)}
                  height={Math.max(1, pillSize.h - 1)}
                  rx={fadeOnScroll ? Math.max(1, (pillSize.h - 1) / 2) : introSweepRadius}
                  ry={fadeOnScroll ? Math.max(1, (pillSize.h - 1) / 2) : introSweepRadius}
                  pathLength={100}
                  stroke="#0EA5C6"
                  strokeOpacity="0.42"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray="16 84"
                  className="fm-header-light-once"
                />
                {/* Bright rich teal/turquoise core */}
                <rect
                  x="0.5"
                  y="0.5"
                  width={Math.max(1, pillSize.w - 1)}
                  height={Math.max(1, pillSize.h - 1)}
                  rx={fadeOnScroll ? Math.max(1, (pillSize.h - 1) / 2) : introSweepRadius}
                  ry={fadeOnScroll ? Math.max(1, (pillSize.h - 1) / 2) : introSweepRadius}
                  pathLength={100}
                  stroke={`url(#${headerLightGradId})`}
                  strokeOpacity="1"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeDasharray="14 86"
                  className="fm-header-light-once"
                  onAnimationEnd={() => {
                    playedHeaderSweepRoutes.add(pathname);
                    setShowIntroLight(false);
                  }}
                />
              </svg>
            )}

            {/* Group 1: Brand Logo (wordmark visible on mobile, icon-only on desktop) */}
            <div className="relative z-10 flex-none flex items-center min-w-0">
              <Link
                href={rq ? `/?${rq}` : '/'}
                locale={locale}
                aria-label={t('homeLogoAria')}
                title={t('homeLogoTooltip')}
                className="h-10 px-1 sm:px-1.5 flex items-center justify-center shrink-0 rounded-full hover:bg-[#E6F4F7]/90 active:scale-[0.97] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]"
              >
                <FloodMindLogo
                  variant="light"
                  size="sm"
                  showWordmark
                  wordmarkClassName="lg:hidden text-[15px] min-[375px]:text-[16px]"
                  className="shrink-0"
                />
              </Link>
            </div>

            {/* Group 2: Navigation (flex: 1, min-width: 0, centered, never extends under actions) */}
            <nav
              ref={navContainerRef}
              aria-label={t('primaryNavAria')}
              className={`relative z-10 ${isMobileTier ? 'hidden' : 'flex-1 min-w-0 flex items-center justify-center gap-1'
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
                    onClick={(e) => {
                      if (onBeforeNavigate && onBeforeNavigate() === false) {
                        e.preventDefault();
                      }
                    }}
                    title={!showLabel ? item.label : undefined}
                    aria-label={!showLabel ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={`py-2 ${tier === 'lg' && showLabel ? 'px-2.5' : showLabel ? 'px-3.5' : 'px-2.5'
                      } inline-flex items-center justify-center gap-[6px] rounded-full text-[13.5px] leading-[1.35] font-bold transition-all duration-150 whitespace-nowrap flex-none active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${active
                        ? 'bg-[#054E56] text-white shadow-[0_4px_12px_-2px_rgba(5,78,86,0.35)]'
                        : 'text-[#1E3A4C]/85 hover:text-[#054E56] hover:bg-[#E6F4F7]/90'
                      }`}
                  >
                    <i
                      className={`fas ${item.icon} text-[15px] w-4 text-center shrink-0 transition-colors ${active ? 'text-white' : 'text-[#087985]'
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
                    <span>{t('more')}</span>
                    <i className="fas fa-caret-down text-[12px]" aria-hidden="true" />
                  </button>

                  {moreOpen && (
                    <div
                      role="menu"
                      className="fm-dropdown-in absolute right-0 mt-2.5 w-52 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white border border-[#DCE6EC] shadow-xl py-1.5 z-[80]"
                    >
                      {overflowNavItems.map((item) => {
                        const active = pathname === item.match;
                        return (
                          <Link
                            key={item.match}
                            href={item.href}
                            locale={locale}
                            role="menuitem"
                            onClick={(e) => {
                              setMoreOpen(false);
                              if (onBeforeNavigate && onBeforeNavigate() === false) {
                                e.preventDefault();
                              }
                            }}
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

            {/* Group 3: Right-side Actions (mobile: bell, 117, menu; desktop: bell, lang, 117, account) */}
            <div className="relative z-10 flex-none flex items-center justify-end gap-1.5 min-[375px]:gap-2">
              {!hideNotifications && <GlobalNotificationCenter />}

              {!isMobileTier && (
                <LanguageSwitcher
                  ultraCompact={tier === 'md'}
                  compact={tier === 'lg'}
                  className="hidden lg:grid"
                />
              )}

              {/* Compact Emergency 117 pill (opens Emergency Details Card on both mobile & desktop) */}
              <button
                type="button"
                onClick={() => setEmergencyModal(true)}
                aria-label={t('emergency')}
                title={t('emergency')}
                className={`${
                  isMobileTier
                    ? 'h-9 min-[375px]:h-10 px-2.5 min-[375px]:px-3 active:scale-[0.97]'
                    : 'h-9 px-3'
                } rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[13px] leading-[1.35] font-bold shadow-xs transition cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap flex-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]`}
              >
                <i className="fas fa-phone-volume text-[13px] shrink-0" aria-hidden="true" />
                <span>117</span>
              </button>

              {/* Sign in / Profile (Desktop only; lives inside mobile navigation drawer on <1024px) */}
              {!isMobileTier && (
                effectiveProfile ? (
                  <div className="relative flex-none hidden lg:block" ref={menuRef}>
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
                      <div className="fm-dropdown-in absolute right-0 mt-2.5 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white border border-[#E6E1D6] shadow-xl py-2 z-50">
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
                    title={tier === 'md' ? t('signIn') : undefined}
                    className={`h-10 ${tier === 'md' ? 'w-10 px-0' : 'px-3.5'
                      } rounded-full border border-[#9ACCD8] bg-white/95 hover:bg-white text-[#1E3A4C] text-[14px] leading-[1.35] font-bold transition hidden lg:inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap flex-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]`}
                  >
                    <i className="fas fa-user-circle text-[16px] text-[#054E56] shrink-0" aria-hidden="true" />
                    {(tier === 'xl' || tier === 'lg') && <span>{t('signIn')}</span>}
                  </button>
                )
              )}

              {/* Hamburger Menu Button (<1024px) */}
              {isMobileTier && (
                <button
                  ref={hamburgerRef}
                  type="button"
                  onClick={toggleMobileNav}
                  aria-expanded={mobileNavOpen}
                  aria-controls="mobile-navigation-drawer"
                  aria-label={t('toggleNavAria')}
                  className={`w-9 h-9 min-[375px]:w-10 min-[375px]:h-10 rounded-full border flex items-center justify-center transition cursor-pointer flex-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${mobileNavOpen
                    ? 'bg-[#054E56] text-white border-[#054E56]'
                    : 'bg-white/95 hover:bg-white text-[#061527] border-[#9ACCD8]'
                    }`}
                >
                  <i className={`fas ${mobileNavOpen ? 'fa-times' : 'fa-bars'} text-[16px]`} aria-hidden="true" />
                </button>
              )}
            </div>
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
      {drawerMounted && isMobileTier && (
        <div
          className={`fixed inset-0 z-[85] flex justify-end transition-[opacity,background-color] duration-250 ease-out motion-reduce:transition-none ${drawerVisible
            ? 'bg-slate-950/45 backdrop-blur-xs opacity-100'
            : 'bg-slate-950/0 opacity-0 pointer-events-none'
            }`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeMobileNav();
          }}
        >
          <div
            id="mobile-navigation-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('mobileNavAria')}
            className={`w-[min(320px,86vw)] h-[100dvh] bg-white shadow-2xl border-l border-[#C5E2EA] flex flex-col overflow-hidden text-[#0B2340] transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${drawerVisible ? 'translate-x-0' : 'translate-x-full'
              }`}
          >
            {/* Drawer Header */}
            <div className="px-4 py-3.5 pt-[calc(0.875rem+env(safe-area-inset-top))] bg-[#F4FAFC] border-b border-[#DCE9EE] flex items-center justify-between gap-3 shrink-0">
              <FloodMindLogo variant="light" size="sm" showWordmark />
              <button
                type="button"
                onClick={closeMobileNav}
                aria-label={t('toggleNavAria')}
                className="w-10 h-10 rounded-full bg-white/95 hover:bg-white border border-[#9ACCD8] text-[#061527] flex items-center justify-center cursor-pointer transition active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]"
              >
                <i className="fas fa-times text-sm" aria-hidden="true" />
              </button>
            </div>

            {/* Main Navigation */}
            <nav aria-label={t('mobileNavAria')} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-1">
              {navItems.map((item) => {
                const active = pathname === item.match;
                return (
                  <Link
                    key={item.match}
                    href={item.href}
                    locale={locale}
                    aria-current={active ? 'page' : undefined}
                    onClick={(e) => {
                      closeMobileNav();
                      if (onBeforeNavigate && onBeforeNavigate() === false) {
                        e.preventDefault();
                      }
                    }}
                    className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl text-[14px] leading-[1.35] font-bold flex items-center gap-3 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${active
                      ? 'bg-[#054E56] text-white shadow-xs'
                      : 'text-[#1E3A4C] hover:bg-[#E6F4F7]/80 hover:text-[#054E56]'
                      }`}
                  >
                    <i
                      className={`fas ${item.icon} text-[16px] w-5 text-center shrink-0 ${active ? 'text-white' : 'text-[#054E56]'
                        }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Drawer Bottom Section: Account & Language (Emergency 117 stays in top header) */}
            <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-[#E2E8F0] bg-[#F7FAFB] space-y-3.5 shrink-0">
              {effectiveProfile ? (
                <div className="rounded-2xl bg-white border border-[#DCE9EE] p-3 space-y-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-[#054E56] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {getInitials(effectiveProfile.full_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#111827] truncate">
                        {effectiveProfile.full_name}
                      </p>
                      <p className="text-[11px] text-[#6B7280] truncate">
                        {getLocalizedGnZoneName(effectiveProfile.gn_zone, locale)}
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#EEF2F6] space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        closeMobileNav();
                        handleOpenAuth();
                      }}
                      onMouseEnter={handlePrefetchAuth}
                      onFocus={handlePrefetchAuth}
                      className="w-full px-2.5 min-h-[40px] rounded-xl text-left text-xs font-semibold text-[#1E3A4C] hover:bg-[#E6F4F7]/80 flex items-center gap-2.5 cursor-pointer transition"
                    >
                      <i className="fas fa-user-edit text-[#0E5A64] w-4 text-center shrink-0" aria-hidden="true" />
                      <span className="truncate">{t('profileSettings')}</span>
                    </button>
                    {onOpenZonePicker && (
                      <button
                        type="button"
                        onClick={() => {
                          closeMobileNav();
                          onOpenZonePicker();
                        }}
                        className="w-full px-2.5 min-h-[40px] rounded-xl text-left text-xs font-semibold text-[#1E3A4C] hover:bg-[#E6F4F7]/80 flex items-center gap-2.5 cursor-pointer transition"
                      >
                        <i className="fas fa-map-marker-alt text-[#0E5A64] w-4 text-center shrink-0" aria-hidden="true" />
                        <span className="truncate">{t('changeZone')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        closeMobileNav();
                        void handleLogout();
                      }}
                      className="w-full px-2.5 min-h-[40px] rounded-xl text-left text-xs font-semibold text-[#B91C1C] hover:bg-[#FDF2F2] flex items-center gap-2.5 cursor-pointer transition"
                    >
                      <i className="fas fa-sign-out-alt w-4 text-center shrink-0" aria-hidden="true" />
                      <span className="truncate">{t('signOut')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    closeMobileNav();
                    handleOpenAuth();
                  }}
                  onMouseEnter={handlePrefetchAuth}
                  onFocus={handlePrefetchAuth}
                  className="w-full h-11 rounded-full border border-[#9ACCD8] bg-white hover:bg-[#E6F4F7]/70 text-[#1E3A4C] text-[14px] leading-[1.35] font-bold flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]"
                >
                  <i className="fas fa-user-circle text-[16px] text-[#054E56] shrink-0" aria-hidden="true" />
                  <span>{t('signIn')}</span>
                </button>
              )}

              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] px-1">
                  {t('language')}
                </span>
                <LanguageSwitcher fullWidth showNativeNames />
              </div>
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

      {!hideChatbot && pathname !== '/' && (
        <AskFlowLauncher
          riverKey={selectedRiverId}
          riverName={displayRiverName}
          stationName={assignedStationName}
          sectionName={activeSectionLabel}
        />
      )}
    </>
  );
}
