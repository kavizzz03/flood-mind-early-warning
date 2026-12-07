'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations, useLocale } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { getLocalizedGnZoneName } from '@/i18n/zones';
import { api } from '@/lib/api';
import { KELANI_ZONES } from '@/lib/kelaniZones';
import type { Profile, Zone } from '@/lib/types';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { FloodMindMark } from '@/components/FloodMindLogo';
import AskFlowLauncher from '@/components/AskFlowLauncher';
import GlobalNotificationCenter from '@/components/GlobalNotificationCenter';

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
}

const EMERGENCY_MODAL_KEY = 'floodmind_emergency_open';

function formatDisplayName(fullName: string, defaultName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || defaultName;
  return `${parts[0]} ${parts[1][0]?.toUpperCase() ?? ''}.`;
}

function getInitials(fullName: string): string {
  const first = fullName.trim()[0];
  return first ? first.toUpperCase() : 'U';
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
}: AppHeaderProps) {
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations('header');
  const tSub = useTranslations('subscriber');
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [selfProfile, setSelfProfile] = useState<Profile | null>(null);
  const [selfAuthOpen, setSelfAuthOpen] = useState(false);
  const [selfLocations, setSelfLocations] = useState<Zone[]>(KELANI_ZONES);
  const menuRef = useRef<HTMLDivElement | null>(null);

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
        // Restoring persisted modal state from sessionStorage after mount (client-only) is intentional.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setEmergencyOpen(true);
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

  useEffect(() => {
    if (!mobileNavOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    document.addEventListener('keydown', onEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onEsc);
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

  const emergencyNumbers = [
    { label: t('emergencyDmcLabel'), code: '117', note: t('emergencyDmcNote'), accent: 'bg-[#FDF2F2] border-[#E5989B] text-[#991B1B]' },
    { label: t('emergencyAmbulanceLabel'), code: '1990', note: t('emergencyAmbulanceNote'), accent: 'bg-[#F0F7F4] border-[#B7DEC9] text-[#14532D]' },
    { label: t('emergencyPoliceLabel'), code: '119', note: t('emergencyPoliceNote'), accent: 'bg-[#F5F2EB] border-[#DDD7C9] text-[#111827]' },
    { label: t('emergencyFireLabel'), code: '110', note: t('emergencyFireNote'), accent: 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]' },
  ];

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

  const navItems = [
    { label: t('overview'), href: overviewHref, match: '/dashboard', icon: 'fa-gauge-high' },
    { label: t('forecast'), href: rq ? `/predictions?${rq}` : '/predictions', match: '/predictions', icon: 'fa-chart-line' },
    { label: t('history'), href: rq ? `/historical?${rq}` : '/historical', match: '/historical', icon: 'fa-clock-rotate-left' },
    { label: t('analytics'), href: analyticsHref, match: '/analytics', icon: 'fa-chart-column' },
    { label: t('liveMonitor'), href: rq ? `/water-monitor?${rq}` : '/water-monitor', match: '/water-monitor', icon: 'fa-map-location-dot' },
    { label: t('landslides'), href: rq ? `/landslides?${rq}` : '/landslides', match: '/landslides', icon: 'fa-mountain' },
  ];

  const activeSectionLabel = navItems.find((item) => item.match === pathname)?.label ?? t('overview');
  const displayRiverName =
    riverName || (selectedRiverId ? `${selectedRiverId.charAt(0).toUpperCase()}${selectedRiverId.slice(1)} River` : 'River Basin');

  return (
    <>
      <header className="sticky top-0 z-50 bg-[#E6F4F7] border-b border-[#C5E2EA] shadow-[0_1px_3px_rgba(14,90,100,0.07)] pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 xl:px-7 min-h-[64px] lg:min-h-[74px] py-2 flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] gap-2 xl:gap-4">
          {/* LEFT: FloodMind Logo Icon Only (~44px, no visible wordmark) */}
          <div className="flex items-center shrink-0 lg:justify-self-start">
            <Link
              href={rq ? `/?${rq}` : '/'}
              locale={locale}
              aria-label={t('homeLogoAria')}
              title={t('homeLogoTooltip')}
              className="w-11 h-11 flex items-center justify-center shrink-0 rounded-xl hover:bg-[#D2ECF2]/70 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]"
            >
              <FloodMindMark variant="light" size={44} className="w-10 h-10 sm:w-11 sm:h-11" />
            </Link>
          </div>

          {/* CENTER: Six Navigation Links (independently centered in 3-column CSS Grid) */}
          <nav
            aria-label={t('primaryNavAria')}
            className="hidden lg:flex items-center justify-center lg:justify-self-center flex-nowrap gap-1 xl:gap-1.5 min-w-0"
          >
            {navItems.map((item) => {
              const active = pathname === item.match;
              return (
                <Link
                  key={item.match}
                  href={item.href}
                  locale={locale}
                  className={`h-11 px-3 xl:px-3.5 inline-flex items-center justify-center gap-2 rounded-full text-[13.5px] xl:text-[14px] font-bold leading-none transition whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${
                    active
                      ? 'bg-[#054E56] text-white shadow-xs'
                      : 'text-[#1E3A4C]/85 hover:text-[#054E56] hover:bg-[#D2ECF2]/80'
                  }`}
                >
                  <i
                    className={`fas ${item.icon} text-[15px] xl:text-[16px] w-4 text-center shrink-0 ${
                      active ? 'text-white' : 'text-[#054E56]/80'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* RIGHT: Notification Bell + Equal-Width Language Selector + Emergency 117 + Sign In + Mobile Drawer Trigger */}
          <div className="flex items-center justify-end lg:justify-self-end gap-2 xl:gap-2.5 shrink-0">
            <GlobalNotificationCenter />

            <div className="hidden md:flex shrink-0">
              <LanguageSwitcher />
            </div>

            {/* Mobile: direct tel:117 link; Tablet/Desktop: Emergency 117 modal trigger */}
            <a
              href="tel:117"
              aria-label={t('emergency')}
              className="sm:hidden h-10 px-3 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold shadow-sm transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]"
            >
              <i className="fas fa-phone-volume text-[13px]" aria-hidden="true" />
              <span>117</span>
            </a>
            <button
              type="button"
              onClick={() => setEmergencyModal(true)}
              aria-label={t('emergency')}
              className="hidden sm:inline-flex h-11 px-4 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[13.5px] xl:text-[14px] font-bold leading-none shadow-sm transition cursor-pointer items-center justify-center gap-2 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B] focus-visible:ring-offset-1"
            >
              <i className="fas fa-phone-volume text-[14px]" aria-hidden="true" />
              <span>{t('emergency')}</span>
            </button>

            {effectiveProfile ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  onMouseEnter={handlePrefetchAuth}
                  onFocus={handlePrefetchAuth}
                  aria-expanded={menuOpen}
                  aria-label={t('accountMenuAria')}
                  className="h-10 sm:h-11 pl-1.5 pr-2.5 sm:pr-3 rounded-full border border-[#9ACCD8] bg-white/90 hover:bg-white text-[#061527] text-xs sm:text-[13.5px] font-bold flex items-center gap-2 transition cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]"
                >
                  <span className="w-7 h-7 rounded-full bg-[#054E56] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {getInitials(effectiveProfile.full_name)}
                  </span>
                  <span className="hidden xl:inline max-w-[110px] truncate">
                    {formatDisplayName(effectiveProfile.full_name, tSub('defaultName'))}
                  </span>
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
                className="h-10 sm:h-11 px-3 sm:px-4 rounded-full border border-[#9ACCD8] bg-white/90 hover:bg-white text-[#1E3A4C] text-xs sm:text-[13.5px] font-bold leading-none transition inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56]"
              >
                <i className="fas fa-user-circle text-[15px] text-[#054E56]" aria-hidden="true" />
                <span className="hidden sm:inline">{t('signIn')}</span>
              </button>
            )}

            {/* Mobile / Tablet Navigation Drawer Button */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-expanded={mobileNavOpen}
              aria-label={t('toggleNavAria')}
              className={`lg:hidden w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${
                mobileNavOpen
                  ? 'bg-[#054E56] text-white border-[#054E56]'
                  : 'bg-white/90 hover:bg-white text-[#061527] border-[#9ACCD8]'
              }`}
            >
              <i className={`fas ${mobileNavOpen ? 'fa-times' : 'fa-bars'} text-[16px]`} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Responsive Mobile & Tablet Navigation Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-[85] lg:hidden bg-slate-950/45 backdrop-blur-xs flex justify-end"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('mobileNavAria')}
            className="w-[min(320px,88vw)] h-full bg-white shadow-2xl border-l border-[#C5E2EA] flex flex-col overflow-hidden text-[#0B2340]"
          >
            <div className="px-4 py-3.5 bg-[#E6F4F7] border-b border-[#C5E2EA] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <FloodMindMark variant="light" size={34} className="w-8 h-8" />
                <span className="text-sm font-extrabold text-[#0B2340]">{activeSectionLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label={t('toggleNavAria')}
                className="w-9 h-9 rounded-full bg-white/80 hover:bg-white border border-[#9ACCD8] text-[#061527] flex items-center justify-center cursor-pointer"
              >
                <i className="fas fa-times text-sm" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label={t('mobileNavAria')} className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {navItems.map((item) => {
                const active = pathname === item.match;
                return (
                  <Link
                    key={item.match}
                    href={item.href}
                    locale={locale}
                    onClick={() => setMobileNavOpen(false)}
                    className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-3 transition ${
                      active
                        ? 'bg-[#054E56] text-white shadow-xs'
                        : 'text-[#1E3A4C] hover:bg-[#E6F4F7]/80 hover:text-[#054E56]'
                    }`}
                  >
                    <i
                      className={`fas ${item.icon} text-[16px] w-5 text-center shrink-0 ${
                        active ? 'text-white' : 'text-[#054E56]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="p-4 border-t border-[#E2E8F0] bg-[#F7FAFB] space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#475569]">{t('language')}</span>
                <LanguageSwitcher compact />
              </div>

              <a
                href="tel:117"
                className="w-full h-11 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition"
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
