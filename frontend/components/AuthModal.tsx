'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { getLocalizedRiverName } from '@/i18n/format';
import {
  getLocalizedDistrictName,
  getLocalizedGnZoneName,
  getLocalizedLocalAuthorityName,
} from '@/i18n/zones';
import { api } from '@/lib/api';
import { isFirebaseAuthConfigured, signInWithEmail, signInWithGoogle } from '@/lib/firebase';
import type { Profile, Zone } from '@/lib/types';
import ZoneSelects, { type ZoneSelection } from './ZoneSelects';

const input =
  'w-full min-w-0 bg-white border border-[#D8D1C2] rounded-xl px-3.5 min-h-[44px] py-2.5 text-base sm:text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#0E5A64] focus:ring-2 focus:ring-[#0E5A64]/15 transition';
const readOnlyInput =
  'w-full min-w-0 bg-[#F5F2EB] border border-[#E6E1D6] rounded-xl px-3.5 min-h-[44px] py-2.5 text-base sm:text-xs text-[#4B5563] cursor-not-allowed';
const label = 'block text-xs font-semibold text-[#374151] mb-1.5 flex flex-wrap items-center gap-1.5';
const emptyZone: ZoneSelection = { district: '', local_authority: '', gn_zone: '' };

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path fill="#EA4335" d="M12 5c1.6 0 3.1.6 4.2 1.7l3.1-3.1C17.4 1.8 14.9 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z" />
    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z" />
    <path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.3 0 10.6 0 12s.6 3.7 1.6 5.6l3.7-2.8z" />
    <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z" />
  </svg>
);

interface Props {
  open: boolean;
  profile: Profile | null;
  locations: Zone[];
  onClose: () => void;
  onResult: (profile: Profile | null, message: string, type: 'success' | 'error' | '') => void;
}

export default function AuthModal({ open, profile, locations, onClose, onResult }: Props) {
  const locale = useLocale() as 'en' | 'si' | 'ta';
  const t = useTranslations('auth');
  const tSub = useTranslations('subscriber');
  const tZone = useTranslations('stationTargeting');
  const tErr = useTranslations('errors');

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [modalError, setModalError] = useState('');
  const [language, setLanguage] = useState<'en' | 'si' | 'ta'>(profile?.language || locale || 'en');
  const [allLocations, setAllLocations] = useState<Zone[] | null>(null);
  const [selectedRiver, setSelectedRiver] = useState<string>(profile?.river_key || '');
  const [zone, setZone] = useState<ZoneSelection>(() =>
    profile
      ? {
        district: profile.district,
        local_authority: profile.local_authority,
        gn_zone: profile.gn_zone,
      }
      : emptyZone
  );
  const [googleToken, setGoogleToken] = useState('');
  const [googlePrefill, setGooglePrefill] = useState<{ full_name: string; email: string } | null>(null);

  // Load locations across ALL river basins so users can register for any river/district/zone
  useEffect(() => {
    if (!open) return;
    let active = true;
    api
      .locations()
      .then((locs) => {
        if (active && locs.length > 0) setAllLocations(locs);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [open]);

  const effectiveLocations = useMemo(
    () => (allLocations && allLocations.length > 0 ? allLocations : locations),
    [allLocations, locations]
  );

  const availableRivers = useMemo(() => {
    const keys = new Set<string>();
    for (const loc of effectiveLocations) {
      const rk = (loc.river_key || 'kelani').trim().toLowerCase();
      if (rk) keys.add(rk);
    }
    return Array.from(keys);
  }, [effectiveLocations]);

  const filteredLocations = useMemo(() => {
    if (!selectedRiver) return effectiveLocations;
    return effectiveLocations.filter(
      (loc) => (loc.river_key || 'kelani').trim().toLowerCase() === selectedRiver
    );
  }, [effectiveLocations, selectedRiver]);

  useEffect(() => {
    // Reset the language & location selection whenever the profile, locale or modal visibility changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLanguage(profile?.language || locale || 'en');
    if (open) {
      setSelectedRiver(profile?.river_key || '');
      setZone(
        profile
          ? {
            district: profile.district,
            local_authority: profile.local_authority,
            gn_zone: profile.gn_zone,
          }
          : emptyZone
      );
    }
  }, [profile, locale, open]);

  useEffect(() => {
    if (!open) return;
    triggerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const container = dialogRef.current;
      if (!container) return;
      const firstFocusable = container.querySelector<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      triggerRef.current?.focus();
    };
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;

      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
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
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const langDisplay = (code?: string) => {
    if (code === 'si') return tSub('langSi');
    if (code === 'ta') return tSub('langTa');
    return tSub('langEn');
  };

  const handleGoogleSignIn = async () => {
    setModalError('');
    setGoogleBusy(true);
    try {
      const idToken = await signInWithGoogle();
      const r = await api.auth('google_login', { google_id_token: idToken });
      if (r.success && r.profile) {
        setGoogleToken('');
        setGooglePrefill(null);
        onResult(r.profile, r.message, 'success');
        onClose();
      } else if (r.needs_registration) {
        setGoogleToken(idToken);
        setGooglePrefill({
          full_name: r.google_prefill?.full_name || '',
          email: r.google_prefill?.email || '',
        });
        setTab('register');
      } else {
        setModalError(r.message || tErr('googleSignInFailed'));
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : tErr('googleSignInFailed'));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError('');
    const fields: Record<string, string> = {};
    new FormData(e.currentTarget).forEach((v, k) => {
      fields[k] = String(v);
    });

    setBusy(true);
    try {
      const r = await api.auth('login', fields);
      if (r.success) {
        onResult(r.profile, r.message, 'success');
        onClose();
      } else {
        // Fallback: if the user signed in with an email registered in Firebase Authentication, verify via Firebase Auth
        const identifier = (fields.phone_number || '').trim();
        const password = fields.password || '';
        if (identifier.includes('@') && password && isFirebaseAuthConfigured()) {
          try {
            const idToken = await signInWithEmail(identifier, password);
            const fbRes = await api.auth('google_login', { google_id_token: idToken });
            if (fbRes.success && fbRes.profile) {
              setGoogleToken('');
              setGooglePrefill(null);
              onResult(fbRes.profile, fbRes.message, 'success');
              onClose();
              return;
            }
            if (fbRes.needs_registration) {
              setGoogleToken(idToken);
              setGooglePrefill({
                full_name: fbRes.google_prefill?.full_name || '',
                email: fbRes.google_prefill?.email || identifier,
              });
              setTab('register');
              setModalError(fbRes.message || '');
              return;
            }
          } catch {
            // Fall through to standard error message
          }
        }
        setModalError(r.message || tErr('invalidCredentials'));
      }
    } catch (err) {
      setModalError(err instanceof Error && err.message ? err.message : tErr('serverUnreachable'));
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError('');
    const matchedZone = effectiveLocations.find(
      (loc) =>
        loc.district === zone.district &&
        loc.local_authority === zone.local_authority &&
        loc.gn_zone === zone.gn_zone &&
        (!selectedRiver || (loc.river_key || 'kelani').toLowerCase() === selectedRiver)
    );
    const resolvedRiverKey =
      selectedRiver ||
      (matchedZone?.river_key ? matchedZone.river_key.toLowerCase() : '') ||
      profile?.river_key ||
      '';

    const fields: Record<string, string> = {
      river_key: resolvedRiverKey,
      district: zone.district,
      local_authority: zone.local_authority,
      gn_zone: zone.gn_zone,
      language,
    };
    new FormData(e.currentTarget).forEach((v, k) => {
      fields[k] = String(v);
    });

    const action = profile ? 'update' : 'register';
    if (!profile && googleToken) {
      fields.google_id_token = googleToken;
    }

    setBusy(true);
    try {
      const r = await api.auth(action, fields);
      if (r.success) {
        setGoogleToken('');
        setGooglePrefill(null);
        onResult(r.profile, r.message, 'success');
        onClose();
      } else {
        setModalError(r.message || tErr('saveFailed'));
      }
    } catch (err) {
      setModalError(err instanceof Error && err.message ? err.message : tErr('serverUnreachable'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(tSub('confirmTerminate'))) return;
    setModalError('');
    setBusy(true);
    try {
      const r = await api.auth('delete');
      if (r.success) {
        setGoogleToken('');
        setGooglePrefill(null);
        onResult(null, r.message, 'success');
        onClose();
      } else {
        setModalError(r.message || tErr('terminateFailed'));
      }
    } catch {
      setModalError(tErr('serverUnreachable'));
    } finally {
      setBusy(false);
    }
  };

  const headingText = profile
    ? t('headingProfile')
    : googleToken
      ? t('headingComplete')
      : tab === 'register'
        ? t('headingRegister')
        : t('headingSignInRegister');

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className={`w-full ${profile || tab === 'register' ? 'max-w-2xl' : 'max-w-md'} max-h-[85dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl bg-white border border-[#E6E1D6] shadow-2xl text-[#111827]`}
      >
        {/* Modal Header */}
        <div className="shrink-0 bg-white flex items-center justify-between gap-3 border-b border-[#EFECE4] px-4 py-3 sm:px-6 sm:py-4">
          <h2 id="auth-modal-title" className="text-base font-extrabold tracking-tight text-[#111827] flex items-center gap-2 min-w-0">
            <i className="fas fa-shield-alt text-[#0E5A64] shrink-0" />
            <span className="truncate">{headingText}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeModalAria')}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#FAF8F4] border border-[#DDD7C9] text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F2EB] transition flex items-center justify-center cursor-pointer text-lg shrink-0"
          >
            ×
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-3.5">
          {modalError && (
            <div className="p-3 rounded-xl border bg-[#FDF2F2] border-[#E5989B] text-[#7F1D1D] text-xs flex items-start gap-2">
              <i className="fas fa-exclamation-circle mt-0.5 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          {/* Logged-out Tabs */}
          {!profile && (
            <div className="flex bg-[#F5F2EB] p-1 rounded-xl border border-[#E6E1D6]">
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setTab('login');
                }}
                className={`flex-1 min-h-[44px] text-center text-xs font-bold py-2 px-3 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${tab === 'login' ? 'bg-[#0E5A64] text-white shadow-xs' : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
              >
                <i className="far fa-user" /> {t('tabSignIn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setTab('register');
                }}
                className={`flex-1 min-h-[44px] text-center text-xs font-bold py-2 px-3 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${tab === 'register' ? 'bg-[#0E5A64] text-white shadow-xs' : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
              >
                <i className="fas fa-user-plus" /> {t('tabRegister')}
              </button>
            </div>
          )}

          {/* Sign In Tab */}
          {!profile && tab === 'login' && (
            <div className="space-y-3.5">
              <p className="text-xs text-[#4B5563] leading-relaxed">{t('signInIntro')}</p>
              <form onSubmit={handleLogin} className="space-y-3">
                <div>
                  <label className={label}>
                    <i className="fas fa-phone text-[#0E5A64] text-xs" /> {t('phoneNumber')}
                  </label>
                  <input name="phone_number" type="text" autoComplete="username" placeholder={t('phonePlaceholder')} className={`${input} font-mono`} required />
                </div>
                <div>
                  <label className={label}>
                    <i className="fas fa-lock text-[#0E5A64] text-xs" /> {t('password')}
                  </label>
                  <div className="relative">
                    <input
                      name="password"
                      type={showPw ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="••••••••••"
                      className={`${input} pr-11`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={t('togglePasswordAria')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-[#6B7280] hover:text-[#0E5A64] text-xs cursor-pointer"
                    >
                      <i className={`far ${showPw ? 'fa-eye-slash' : 'fa-eye'}`} />
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy || googleBusy}
                  className="w-full min-h-[44px] bg-[#0E5A64] hover:bg-[#0B4A53] disabled:opacity-60 text-xs font-bold py-2.5 px-4 rounded-xl text-white shadow-sm transition-all uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2"
                >
                  {busy ? (
                    <>
                      <i className="fas fa-spinner fa-spin" />
                      <span>{t('signingIn')}</span>
                    </>
                  ) : (
                    <>
                      <i className="fas fa-key" />
                      <span>{t('tabSignIn')}</span>
                    </>
                  )}
                </button>
              </form>

              <div className="flex items-center gap-3 py-0.5">
                <span className="h-px flex-1 bg-[#E6E1D6]" />
                <span className="text-xs text-[#6B7280]">{t('or')}</span>
                <span className="h-px flex-1 bg-[#E6E1D6]" />
              </div>

              <button
                type="button"
                disabled={busy || googleBusy}
                onClick={handleGoogleSignIn}
                className="w-full min-h-[44px] bg-[#FAF8F4] hover:bg-[#F5F2EB] border border-[#D8D1C2] disabled:opacity-60 text-[#111827] text-xs font-bold py-2.5 px-4 rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2.5"
              >
                {googleBusy ? (
                  <>
                    <i className="fas fa-spinner fa-spin text-[#0E5A64]" />
                    <span>{t('connectingGoogle')}</span>
                  </>
                ) : (
                  <>
                    <GoogleIcon />
                    <span>{t('signInGoogle')}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Register Tab OR Logged-in Profile Mode */}
          {(profile || tab === 'register') && (
            <div className="space-y-4">
              {!profile &&
                (!googleToken ? (
                  <button
                    type="button"
                    disabled={busy || googleBusy}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[44px] bg-[#FAF8F4] hover:bg-[#F5F2EB] border border-[#D8D1C2] disabled:opacity-60 text-[#111827] text-xs font-bold py-2.5 px-4 rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2.5"
                  >
                    {googleBusy ? (
                      <>
                        <i className="fas fa-spinner fa-spin text-[#0E5A64]" />
                        <span>{t('connectingGoogle')}</span>
                      </>
                    ) : (
                      <>
                        <GoogleIcon />
                        <span>{t('continueGoogle')}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 bg-[#F0F7F4] border border-[#B7DEC9] rounded-xl px-3 py-2 text-xs text-[#14532D]">
                    <span className="min-w-0 break-words">
                      <i className="fas fa-check-circle mr-1.5" />
                      {t('googleVerified', { email: googlePrefill?.email || '' })}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setGoogleToken('');
                        setGooglePrefill(null);
                      }}
                      className="text-[#0E5A64] hover:underline font-semibold shrink-0 cursor-pointer min-h-[36px] px-2"
                    >
                      {t('clear')}
                    </button>
                  </div>
                ))}

              {profile && (
                <div className="p-3.5 bg-[#FAF8F4] border border-[#E6E1D6] rounded-xl text-xs space-y-2 font-mono">
                  <div className="text-[#0E5A64] uppercase text-xs tracking-wider font-bold">
                    <i className="fas fa-address-card mr-1" /> {tSub('registeredZone')}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                    <div className="text-[#111827] break-words"><span className="text-[#6B7280]">{tSub('labelPhone')}</span> +{profile.phone_number}</div>
                    {profile.river_key && (
                      <div className="text-[#111827] break-words"><span className="text-[#6B7280]">{tSub('labelRiver')}</span> {getLocalizedRiverName(profile.river_key, locale)}</div>
                    )}
                    <div className="text-[#111827] break-words"><span className="text-[#6B7280]">{tSub('labelDistrict')}</span> {getLocalizedDistrictName(profile.district, locale)}</div>
                    <div className="text-[#111827] break-words"><span className="text-[#6B7280]">{tSub('labelLocalAuth')}</span> {getLocalizedLocalAuthorityName(profile.local_authority, locale)}</div>
                    <div className="text-[#111827] break-words"><span className="text-[#6B7280]">{tSub('labelGnZone')}</span> {getLocalizedGnZoneName(profile.gn_zone, locale)}</div>
                    <div className="text-[#111827] break-words"><span className="text-[#6B7280]">{tSub('labelLanguage')}</span> {langDisplay(profile.language)}</div>
                  </div>
                </div>
              )}

              <form
                key={profile ? profile.phone_number : googleToken ? `google-${googlePrefill?.email || ''}` : 'standard-register'}
                onSubmit={handleSave}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                {!profile && (
                  <div>
                    <label className={label}>
                      <i className="fas fa-phone text-[#0E5A64] text-xs" /> {t('phoneNumber')}{' '}
                      <span className="text-[#6B7280] font-mono font-normal">{t('phoneFormat')}</span>
                    </label>
                    <input name="phone_number" type="tel" inputMode="tel" autoComplete="tel" placeholder={t('phoneExample')} className={`${input} font-mono`} required />
                  </div>
                )}

                <div>
                  <label className={label}>
                    <i className="fas fa-user text-[#0E5A64] text-xs" /> {t('fullName')}
                  </label>
                  <input
                    name="full_name"
                    autoComplete="name"
                    defaultValue={profile ? profile.full_name : googlePrefill?.full_name || ''}
                    placeholder={t('namePlaceholder')}
                    readOnly={Boolean(profile || (googleToken && googlePrefill?.full_name))}
                    className={profile || (googleToken && googlePrefill?.full_name) ? readOnlyInput : input}
                    required
                  />
                </div>

                <div className={profile || googleToken ? 'sm:col-span-2' : ''}>
                  <label className={label}>
                    <i className="fas fa-envelope text-[#0E5A64] text-xs" /> {t('email')}
                  </label>
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    defaultValue={profile ? profile.email : googlePrefill?.email || ''}
                    placeholder={t('emailPlaceholder')}
                    readOnly={Boolean(profile || (googleToken && googlePrefill?.email))}
                    className={profile || (googleToken && googlePrefill?.email) ? readOnlyInput : input}
                    required
                  />
                </div>

                {!profile && !googleToken && (
                  <div>
                    <label className={label}>
                      <i className="fas fa-lock text-[#0E5A64] text-xs" /> {t('password')}
                    </label>
                    <input name="password" type="password" autoComplete="new-password" placeholder="••••••••" className={input} required />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className={label}>
                    <i className="fas fa-language text-[#0E5A64] text-xs" /> {t('alertLanguage')}
                  </label>
                  <select
                    name="language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as 'en' | 'si' | 'ta')}
                    className={input}
                  >
                    <option value="en">{tSub('langEn')}</option>
                    <option value="si">{tSub('langSi')}</option>
                    <option value="ta">{tSub('langTa')}</option>
                  </select>
                  <p className="text-[11px] text-[#6B7280] mt-1">{t('alertLanguageHint')}</p>
                </div>

                <div className="sm:col-span-2">
                  <label className={label}>
                    <i className="fas fa-map-pin text-[#0E5A64] text-xs" /> {t('postalAddress')}
                  </label>
                  <textarea
                    name="address"
                    rows={2}
                    autoComplete="street-address"
                    defaultValue={profile?.address || ''}
                    placeholder={t('addressPlaceholder')}
                    className={input}
                    required
                  />
                </div>

                <div className="sm:col-span-2 bg-[#FAF8F4] p-4 rounded-xl border border-[#E6E1D6] space-y-3">
                  <div className="flex items-center gap-2 pb-2 border-b border-[#E6E1D6]/80">
                    <i className="fas fa-globe-asia text-[#0E5A64] text-xs" aria-hidden="true" />
                    <p className="text-xs font-bold text-[#0E5A64] uppercase font-mono tracking-wider">
                      {t('geoTargeting')}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {availableRivers.length > 1 && (
                      <div>
                        <label
                          htmlFor="auth-river-basin-select"
                          className="block text-xs font-semibold text-[#374151] mb-1"
                        >
                          {t('riverBasin')}
                        </label>
                        <select
                          id="auth-river-basin-select"
                          aria-label={t('riverBasin')}
                          value={selectedRiver}
                          onChange={(e) => {
                            const nextRiver = e.target.value;
                            setSelectedRiver(nextRiver);
                            if (nextRiver) {
                              const stillValid = effectiveLocations.some(
                                (loc) =>
                                  (loc.river_key || 'kelani').toLowerCase() === nextRiver &&
                                  loc.district === zone.district &&
                                  loc.local_authority === zone.local_authority &&
                                  loc.gn_zone === zone.gn_zone
                              );
                              if (!stillValid) setZone(emptyZone);
                            }
                          }}
                          className={input}
                        >
                          <option value="">{t('allRivers')}</option>
                          {availableRivers.map((rk) => (
                            <option key={rk} value={rk}>
                              {getLocalizedRiverName(rk, locale)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <ZoneSelects
                      locations={filteredLocations}
                      value={zone}
                      onChange={setZone}
                      required={!profile}
                      selectClass={input}
                      fieldLabels={[
                        tZone('districtLabel'),
                        tZone('localAuthorityLabel'),
                        tZone('gnZoneLabel'),
                      ]}
                      placeholders={
                        profile
                          ? [tZone('updateDistrict'), tZone('updateLocalAuthority'), tZone('updateGnZone')]
                          : [tZone('selectDistrict'), tZone('selectLocalAuthority'), tZone('selectGnZone')]
                      }
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy || googleBusy}
                  className="sm:col-span-2 w-full min-h-[44px] bg-[#0E5A64] hover:bg-[#0B4A53] disabled:opacity-60 text-xs font-bold py-2.5 px-4 rounded-xl text-white shadow-sm transition-all uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {busy ? (
                    <>
                      <i className="fas fa-spinner fa-spin" />
                      <span>{t('saving')}</span>
                    </>
                  ) : (
                    <>
                      <i className="fas fa-check-circle" />
                      <span>{profile ? t('saveChanges') : t('activateProfile')}</span>
                    </>
                  )}
                </button>
              </form>

              {profile && (
                <div className="pt-2 border-t border-[#EFECE4]">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDelete}
                    className="w-full min-h-[44px] bg-[#FDF2F2] hover:bg-[#FCE4E4] border border-[#E5989B] text-xs font-mono tracking-wider font-bold py-2 px-3 rounded-xl text-[#991B1B] transition-all cursor-pointer uppercase disabled:opacity-60"
                  >
                    <i className="fas fa-trash-alt mr-1" /> {tSub('terminateSubscription')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
