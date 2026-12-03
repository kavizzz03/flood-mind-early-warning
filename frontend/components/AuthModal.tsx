'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { signInWithGoogle } from '@/lib/firebase';
import type { Profile, Zone } from '@/lib/types';
import ZoneSelects, { type ZoneSelection } from './ZoneSelects';

const input =
  'w-full bg-white border border-[#D8D1C2] rounded-xl px-3.5 min-h-[44px] py-2.5 text-base sm:text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#0E5A64] focus:ring-2 focus:ring-[#0E5A64]/15 transition';
const readOnlyInput =
  'w-full bg-[#F5F2EB] border border-[#E6E1D6] rounded-xl px-3.5 min-h-[44px] py-2.5 text-base sm:text-xs text-[#4B5563] cursor-not-allowed';
const label = 'block text-xs font-semibold text-[#374151] mb-1.5 flex items-center gap-1.5';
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
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [modalError, setModalError] = useState('');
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
        setModalError(r.message || 'Google Sign-In failed.');
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Google Sign-In failed.');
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
        setModalError(r.message || 'Invalid phone number or password.');
      }
    } catch {
      setModalError('Server unreachable. Make sure the Python backend (port 8000) is running.');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setModalError('');
    const fields: Record<string, string> = {
      district: zone.district,
      local_authority: zone.local_authority,
      gn_zone: zone.gn_zone,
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
        setModalError(r.message || 'Could not save changes.');
      }
    } catch {
      setModalError('Server unreachable. Make sure the Python backend (port 8000) is running.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('This permanently removes your registration and stops all flood alerts. Proceed?')) return;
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
        setModalError(r.message || 'Failed to terminate subscription.');
      }
    } catch {
      setModalError('Server unreachable. Make sure the Python backend (port 8000) is running.');
    } finally {
      setBusy(false);
    }
  };

  const headingText = profile
    ? 'Subscriber Profile'
    : googleToken
      ? 'Complete Alert Subscription'
      : tab === 'register'
        ? 'Register Alert Profile'
        : 'Sign in / Register';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/45 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className={`w-full ${profile || tab === 'register' ? 'max-w-2xl' : 'max-w-md'} max-h-[100dvh] sm:max-h-[95dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white border border-[#E6E1D6] shadow-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3.5 text-[#111827]`}
      >
        {/* Modal Header */}
        <div className="sticky top-0 z-10 bg-white flex items-center justify-between gap-3 border-b border-[#EFECE4] pb-3 -mx-5 px-5 sm:mx-0 sm:px-0">
          <h2 id="auth-modal-title" className="text-base font-extrabold tracking-tight text-[#111827] flex items-center gap-2">
            <i className="fas fa-shield-alt text-[#0E5A64]" />
            <span>{headingText}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-11 h-11 rounded-full bg-[#FAF8F4] border border-[#DDD7C9] text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F2EB] transition flex items-center justify-center cursor-pointer text-lg shrink-0"
          >
            ×
          </button>
        </div>

        {modalError && (
          <div className="p-3 rounded-xl border bg-[#FDF2F2] border-[#E5989B] text-[#7F1D1D] text-xs flex items-start gap-2">
            <i className="fas fa-exclamation-circle mt-0.5 shrink-0" />
            <span>{modalError}</span>
          </div>
        )}

        {/* Logged-out Tabs (Sign In | Register) */}
        {!profile && (
          <div className="flex bg-[#F5F2EB] p-1 rounded-xl border border-[#E6E1D6]">
            <button
              type="button"
              onClick={() => {
                setModalError('');
                setTab('login');
              }}
              className={`flex-1 min-h-[44px] text-center text-xs font-bold py-2 px-3 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${tab === 'login'
                ? 'bg-[#0E5A64] text-white shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
                }`}
            >
              <i className="far fa-user" /> Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setModalError('');
                setTab('register');
              }}
              className={`flex-1 min-h-[44px] text-center text-xs font-bold py-2 px-3 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${tab === 'register'
                ? 'bg-[#0E5A64] text-white shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
                }`}
            >
              <i className="fas fa-user-plus" /> Register
            </button>
          </div>
        )}

        {/* Logged-out: Sign In Tab */}
        {!profile && tab === 'login' && (
          <div className="space-y-3.5">
            <p className="text-xs text-[#4B5563] leading-relaxed">
              Sign in with your registered phone number and password, or continue with Google.
            </p>
            <form onSubmit={handleLogin} className="space-y-3">
              <div>
                <label className={label}>
                  <i className="fas fa-phone text-[#0E5A64] text-xs" /> Phone Number
                </label>
                <input name="phone_number" placeholder="947XXXXXXXX" className={`${input} font-mono`} required />
              </div>
              <div>
                <label className={label}>
                  <i className="fas fa-lock text-[#0E5A64] text-xs" /> Password
                </label>
                <div className="relative">
                  <input
                    name="password"
                    type={showPw ? 'text' : 'password'}
                    placeholder="••••••••••"
                    className={`${input} pr-11`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label="Toggle password visibility"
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
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <i className="fas fa-key" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center gap-3 py-0.5">
              <span className="h-px flex-1 bg-[#E6E1D6]" />
              <span className="text-xs text-[#6B7280]">or</span>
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
                  <span>Connecting to Google...</span>
                </>
              ) : (
                <>
                  <GoogleIcon />
                  <span>Sign in with Google</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Register Tab OR Logged-in Profile Mode */}
        {(profile || tab === 'register') && (
          <div className="space-y-4">
            {!profile && (
              !googleToken ? (
                <button
                  type="button"
                  disabled={busy || googleBusy}
                  onClick={handleGoogleSignIn}
                  className="w-full min-h-[44px] bg-[#FAF8F4] hover:bg-[#F5F2EB] border border-[#D8D1C2] disabled:opacity-60 text-[#111827] text-xs font-bold py-2.5 px-4 rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2.5"
                >
                  {googleBusy ? (
                    <>
                      <i className="fas fa-spinner fa-spin text-[#0E5A64]" />
                      <span>Connecting to Google...</span>
                    </>
                  ) : (
                    <>
                      <GoogleIcon />
                      <span>Continue with Google</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 bg-[#F0F7F4] border border-[#B7DEC9] rounded-xl px-3 py-2 text-xs text-[#14532D]">
                  <span className="break-all">
                    <i className="fas fa-check-circle mr-1.5" />
                    Google account verified ({googlePrefill?.email})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setGoogleToken('');
                      setGooglePrefill(null);
                    }}
                    className="text-[#0E5A64] hover:underline font-semibold shrink-0 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )
            )}

            {profile && (
              <div className="p-3.5 bg-[#FAF8F4] border border-[#E6E1D6] rounded-xl text-xs space-y-1 font-mono">
                <div className="text-[#0E5A64] uppercase text-xs tracking-wider mb-1 font-bold">
                  <i className="fas fa-address-card mr-1" /> Registered Alert Zone
                </div>
                <div className="text-[#111827]"><span className="text-[#6B7280]">PHONE:</span> +{profile.phone_number}</div>
                <div className="text-[#111827]"><span className="text-[#6B7280]">DISTRICT:</span> {profile.district}</div>
                <div className="text-[#111827]"><span className="text-[#6B7280]">LOCAL AUTH:</span> {profile.local_authority}</div>
                <div className="text-[#111827]"><span className="text-[#6B7280]">GN ZONE:</span> {profile.gn_zone}</div>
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
                    <i className="fas fa-phone text-[#0E5A64] text-xs" /> Phone Number <span className="text-[#6B7280] font-mono font-normal">(947XXXXXXXX)</span>
                  </label>
                  <input name="phone_number" placeholder="94771234567" className={`${input} font-mono`} required />
                </div>
              )}

              <div>
                <label className={label}>
                  <i className="fas fa-user text-[#0E5A64] text-xs" /> Full Name
                </label>
                <input
                  name="full_name"
                  defaultValue={profile ? profile.full_name : googlePrefill?.full_name || ''}
                  placeholder="A.B. Perera"
                  readOnly={Boolean(profile || googleToken)}
                  className={profile || googleToken ? readOnlyInput : input}
                  required
                />
              </div>

              <div className={profile || googleToken ? 'sm:col-span-2' : ''}>
                <label className={label}>
                  <i className="fas fa-envelope text-[#0E5A64] text-xs" /> Email
                </label>
                <input
                  name="email"
                  type="email"
                  defaultValue={profile ? profile.email : googlePrefill?.email || ''}
                  placeholder="perera@domain.lk"
                  readOnly={Boolean(profile || googleToken)}
                  className={profile || googleToken ? readOnlyInput : input}
                  required
                />
              </div>

              {!profile && !googleToken && (
                <div>
                  <label className={label}>
                    <i className="fas fa-lock text-[#0E5A64] text-xs" /> Password
                  </label>
                  <input name="password" type="password" placeholder="••••••••" className={input} required />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className={label}>
                  <i className="fas fa-map-pin text-[#0E5A64] text-xs" /> Postal Address
                </label>
                <textarea
                  name="address"
                  rows={1}
                  defaultValue={profile?.address || ''}
                  placeholder="Street Address, City"
                  className={input}
                  required
                />
              </div>

              <div className="sm:col-span-2 bg-[#FAF8F4] p-3 rounded-xl border border-[#E6E1D6] space-y-2">
                <p className="text-xs font-bold text-[#0E5A64] uppercase font-mono tracking-wider">
                  <i className="fas fa-globe-asia mr-1" /> Geographic Targeting
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <ZoneSelects
                    locations={locations}
                    value={zone}
                    onChange={setZone}
                    required={!profile}
                    selectClass={input}
                    placeholders={
                      profile
                        ? ['Update District', 'Update Local Authority', 'Update GN Zone']
                        : ['Select District', 'Select Local Authority', 'Select GN Zone']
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
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <i className="fas fa-check-circle" />
                    <span>{profile ? 'Save Changes' : 'Activate Profile'}</span>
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
                  <i className="fas fa-trash-alt mr-1" /> Terminate Alerts Subscription
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
