'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Profile } from '@/lib/types';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { HEADER_COPY } from '@/components/LanguageContext';

interface AppHeaderProps {
  selectedRiverId: string;
  assignedStationId?: number | null;
  profile?: Profile | null;
  onOpenAuth?: () => void;
  onPrefetchAuth?: () => void;
  onLogout?: () => void;
  onOpenZonePicker?: () => void;
}

const EMERGENCY_NUMBERS = [
  { label: 'Disaster Management Centre', code: '117', note: '24/7 flood rescue & evacuation', accent: 'bg-[#FDF2F2] border-[#E5989B] text-[#991B1B]' },
  { label: 'Suwasariya Ambulance', code: '1990', note: 'Free national emergency ambulance', accent: 'bg-[#F0F7F4] border-[#B7DEC9] text-[#14532D]' },
  { label: 'Police Emergency', code: '119', note: 'Road closures & local assistance', accent: 'bg-[#F5F2EB] border-[#DDD7C9] text-[#111827]' },
  { label: 'Fire & Rescue', code: '110', note: 'Swift-water & structural rescue', accent: 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]' },
];

function formatDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || 'Subscriber';
  return `${parts[0]} ${parts[1][0]?.toUpperCase() ?? ''}.`;
}

function getInitials(fullName: string): string {
  const first = fullName.trim()[0];
  return first ? first.toUpperCase() : 'U';
}

export default function AppHeader({
  selectedRiverId,
  assignedStationId = null,
  profile = null,
  onOpenAuth,
  onPrefetchAuth,
  onLogout,
  onOpenZonePicker,
}: AppHeaderProps) {
  const pathname = usePathname();
  // Header is English-only for now (language switching to be enabled later)
  const tx = HEADER_COPY.en;
  const [menuOpen, setMenuOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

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
    if (!emergencyOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEmergencyOpen(false);
    };
    document.addEventListener('keydown', onEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onEsc);
    };
  }, [emergencyOpen]);

  const rq = selectedRiverId ? `river=${encodeURIComponent(selectedRiverId)}` : '';
  const analyticsHref = assignedStationId
    ? `/analytics?${rq}${rq ? '&' : ''}station_id=${assignedStationId}`
    : rq
      ? `/analytics?${rq}`
      : '/analytics';

  const navItems = [
    { label: tx.overview, href: rq ? `/dashboard?${rq}` : '/dashboard', match: '/dashboard' },
    { label: tx.forecast, href: rq ? `/predictions?${rq}` : '/predictions', match: '/predictions' },
    { label: tx.history, href: rq ? `/historical?${rq}` : '/historical', match: '/historical' },
    { label: tx.analytics, href: analyticsHref, match: '/analytics' },
    { label: tx.liveMonitor, href: rq ? `/water-monitor?${rq}` : '/water-monitor', match: '/water-monitor' },
  ];

  return (
    <>
      <header className="sticky top-0 z-50 bg-white border-b border-[#E6E1D6] shadow-[0_1px_2px_rgba(15,23,42,0.04)] pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1380px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand */}
          <div className="md:flex-1 flex items-center min-w-0">
            <Link href={rq ? `/dashboard?${rq}` : '/dashboard'} className="flex items-center gap-2 sm:gap-2.5 shrink-0 group min-h-[44px]">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#0E5A64] flex items-center justify-center shadow-sm group-hover:bg-[#0B4A53] transition">
                <svg viewBox="0 0 28 28" width={20} height={20} fill="none" aria-hidden="true">
                  <path
                    d="M14 3.5C14 3.5 6.5 11.7 6.5 16.5C6.5 20.6 9.8 24 14 24C18.2 24 21.5 20.6 21.5 16.5C21.5 11.7 14 3.5 14 3.5Z"
                    fill="#7DD3FC"
                    fillOpacity="0.95"
                  />
                  <path
                    d="M8.5 18.2C10.5 16.7 12.2 16.7 14 18.2C15.8 19.7 17.5 19.7 19.5 18.2"
                    stroke="#0E5A64"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <span className="text-base sm:text-[18px] font-extrabold tracking-tight text-[#111827]">
                FloodMind
              </span>
            </Link>
          </div>

          {/* Center: Primary Nav */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center justify-center gap-1">
            {navItems.map((item) => {
              const active = pathname === item.match;
              return (
                <Link
                  key={item.match}
                  href={item.href}
                  className={`w-[92px] px-2 h-9 inline-flex items-center justify-center rounded-full text-[13px] leading-none transition whitespace-nowrap ${active
                    ? 'bg-[#0E5A64] text-white font-semibold shadow-sm'
                    : 'text-[#374151] font-medium hover:text-[#111827] hover:bg-[#F5F2EB]'
                    }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Emergency 117 + User Menu (Admin Hub intentionally removed) */}
          <div className="md:flex-1 flex items-center justify-end gap-2 shrink-0">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => setEmergencyOpen(true)}
              className="px-2.5 sm:px-3.5 min-h-[44px] min-w-[104px] sm:min-w-[124px] justify-center leading-none rounded-full bg-[#C82333] hover:bg-[#AD1D2B] text-white text-xs sm:text-[13px] font-semibold shadow-sm transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{tx.emergency}</span>
            </button>

            {onOpenAuth && (
              profile ? (
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    onMouseEnter={onPrefetchAuth}
                    onFocus={onPrefetchAuth}
                    aria-expanded={menuOpen}
                    className="pl-1.5 pr-2.5 sm:pr-3 min-h-[44px] rounded-full border border-[#DDD7C9] bg-[#FAF8F4] hover:bg-[#F3EFE6] text-[#111827] text-xs sm:text-[13px] font-medium flex items-center gap-1.5 sm:gap-2 transition cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-full bg-[#0E5A64] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {getInitials(profile.full_name)}
                    </span>
                    <span className="hidden sm:inline max-w-[120px] truncate">
                      {formatDisplayName(profile.full_name)}
                    </span>
                    <i className="fas fa-caret-down text-[11px] text-[#6B7280]" />
                  </button>

                  {menuOpen && (
                    <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-[#E6E1D6] shadow-lg py-2 z-50">
                      <div className="px-4 py-2 border-b border-[#F1EDE4]">
                        <p className="text-xs font-bold text-[#111827] truncate">{profile.full_name}</p>
                        <p className="text-[11px] text-[#6B7280] truncate">{profile.gn_zone}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenAuth();
                        }}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-[#374151] hover:bg-[#F5F2EB] flex items-center gap-2 cursor-pointer"
                      >
                        <i className="fas fa-user-edit text-[#0E5A64] w-3.5" />
                        <span>Profile &amp; Alert Settings</span>
                      </button>
                      {onOpenZonePicker && (
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            onOpenZonePicker();
                          }}
                          className="w-full px-4 py-2 text-left text-xs font-medium text-[#374151] hover:bg-[#F5F2EB] flex items-center gap-2 cursor-pointer"
                        >
                          <i className="fas fa-map-marker-alt text-[#0E5A64] w-3.5" />
                          <span>Change Monitoring Zone</span>
                        </button>
                      )}
                      {onLogout && (
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            onLogout();
                          }}
                          className="w-full px-4 py-2 text-left text-xs font-medium text-[#B91C1C] hover:bg-[#FDF2F2] flex items-center gap-2 cursor-pointer border-t border-[#F1EDE4] mt-1 pt-2"
                        >
                          <i className="fas fa-sign-out-alt w-3.5" />
                          <span>Sign out</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  onMouseEnter={onPrefetchAuth}
                  onFocus={onPrefetchAuth}
                  className="px-2.5 sm:px-3.5 min-h-[44px] min-w-[92px] justify-center leading-none rounded-full border border-[#DDD7C9] bg-[#FAF8F4] hover:bg-[#F3EFE6] text-[#111827] text-xs sm:text-[13px] font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <i className="fas fa-user-circle text-[#0E5A64]" />
                  <span>{tx.signIn}</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden w-11 h-11 rounded-full border border-[#DDD7C9] bg-[#FAF8F4] text-[#374151] flex items-center justify-center cursor-pointer shrink-0"
            >
              <i className={`fas ${mobileNavOpen ? 'fa-times' : 'fa-bars'} text-sm`} />
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileNavOpen && (
          <nav aria-label="Mobile navigation" className="md:hidden border-t border-[#E6E1D6] bg-white px-3 py-3 grid grid-cols-2 gap-2">
            {navItems.map((item) => {
              const active = pathname === item.match;
              return (
                <Link
                  key={item.match}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={`px-3.5 min-h-[44px] flex items-center justify-center rounded-xl text-xs leading-none text-center transition ${active
                    ? 'bg-[#0E5A64] text-white font-semibold'
                    : 'bg-[#F5F2EB] text-[#374151] font-medium'
                    }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      {/* Emergency 117 Modal */}
      {emergencyOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/45 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEmergencyOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="emergency-modal-title"
            className="w-full max-w-md max-h-[100dvh] sm:max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white border border-[#E6E1D6] shadow-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 text-[#111827]"
          >
            <div className="sticky top-0 z-10 bg-white flex items-start justify-between gap-3 border-b border-[#EFECE4] pb-3 -mx-5 px-5 sm:mx-0 sm:px-0">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#C82333]">
                  <span className="w-2 h-2 rounded-full bg-[#C82333]" /> Sri Lanka Emergency Hotlines
                </span>
                <h2 id="emergency-modal-title" className="text-lg font-extrabold text-[#111827] mt-0.5">
                  Immediate Flood Assistance
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEmergencyOpen(false)}
                aria-label="Close emergency dialog"
                className="w-11 h-11 rounded-full border border-[#E6E1D6] text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F2EB] flex items-center justify-center cursor-pointer shrink-0 text-lg"
              >
                ×
              </button>
            </div>

            <div className="space-y-2.5">
              {EMERGENCY_NUMBERS.map((item) => (
                <a
                  key={item.code}
                  href={`tel:${item.code}`}
                  className={`flex items-center justify-between p-3 rounded-xl border transition hover:brightness-95 ${item.accent}`}
                >
                  <div>
                    <div className="text-xs font-bold">{item.label}</div>
                    <div className="text-[11px] opacity-80">{item.note}</div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-white/90 text-[#111827] font-mono text-sm font-extrabold border border-black/10">
                    {item.code}
                  </span>
                </a>
              ))}
            </div>

            <div className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-3 text-xs text-[#4B5563] leading-relaxed">
              Move to higher ground immediately if water reaches Minor or Major thresholds in low-lying roads. Disconnect main electrical breakers before evacuating.
            </div>
          </div>
        </div>
      )}
    </>
  );
}
