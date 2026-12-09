'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { signInWithGoogle } from '@/lib/firebase';
import type { Profile, Zone } from '@/lib/types';
import ZoneSelects, { type ZoneSelection } from './ZoneSelects';

const input =
  'w-full bg-[#030e24]/85 border border-cyan-400/40 rounded-xl px-3.5 min-h-[44px] py-2.5 text-base sm:text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-300 focus:ring-1 focus:ring-cyan-400/50 transition';
const label = 'block text-xs font-medium text-slate-300 mb-1.5 flex items-center gap-1.5';
const empty: ZoneSelection = { district: '', local_authority: '', gn_zone: '' };

interface Props {
  profile: Profile | null;
  locations: Zone[];
  onResult: (profile: Profile | null, message: string, type: 'success' | 'error' | '') => void;
}

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
    <path fill="#EA4335" d="M12 5c1.6 0 3.1.6 4.2 1.7l3.1-3.1C17.4 1.8 14.9 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z" />
    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z" />
    <path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.3 0 10.6 0 12s.6 3.7 1.6 5.6l3.7-2.8z" />
    <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z" />
  </svg>
);

export default function AuthPanel({ profile, locations, onResult }: Props) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [zone, setZone] = useState<ZoneSelection>(empty);
  const [googleToken, setGoogleToken] = useState('');
  const [googlePrefill, setGooglePrefill] = useState<{ full_name: string; email: string } | null>(null);

  const run = async (
    action: Parameters<typeof api.auth>[0],
    form?: HTMLFormElement,
    extra: Record<string, string> = {}
  ) => {
    const fields: Record<string, string> = { ...extra };
    if (form) new FormData(form).forEach((v, k) => { fields[k] = String(v); });
    setBusy(true);
    try {
      const r = await api.auth(action, fields);
      onResult(r.profile, r.message, r.message ? r.type : '');
      if (r.success) {
        setZone(empty);
        if (action === 'register') {
          setGoogleToken('');
          setGooglePrefill(null);
        }
        form?.reset();
      }
    } catch {
      onResult(profile, 'Server unreachable. Make sure the Python backend (port 8000) is running.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleAuth = async () => {
    setBusy(true);
    try {
      const idToken = await signInWithGoogle();
      const r = await api.auth('google_login', { google_id_token: idToken });
      if (r.success && r.profile) {
        setGoogleToken('');
        setGooglePrefill(null);
        onResult(r.profile, r.message, 'success');
      } else if (r.needs_registration) {
        setGoogleToken(idToken);
        setGooglePrefill({
          full_name: r.google_prefill?.full_name || '',
          email: r.google_prefill?.email || '',
        });
        setTab('register');
        onResult(null, r.message, 'success');
      } else {
        onResult(null, r.message || 'Google Sign-In failed.', 'error');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      onResult(profile, msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const submit =
    (action: 'login' | 'register' | 'update', extra?: Record<string, string>) =>
      (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        run(action, e.currentTarget, extra);
      };

  const zoneFields: Record<string, string> = {
    district: zone.district,
    local_authority: zone.local_authority,
    gn_zone: zone.gn_zone,
  };

  const registerExtra: Record<string, string> = {
    ...zoneFields,
    ...(googleToken ? { google_id_token: googleToken } : {}),
  };

  return (
    <div
      className="rounded-2xl p-5 space-y-4"
      style={{
        background: 'rgba(4, 20, 50, 0.72)',
        border: '1px solid rgba(34, 211, 238, 0.55)',
        boxShadow: '0 0 26px rgba(34, 211, 238, 0.22), inset 0 0 20px rgba(56, 189, 248, 0.1)',
        backdropFilter: 'blur(14px)',
      }}
    >
      {/* Tabs */}
      <div className="flex bg-[#030d21]/90 p-1 rounded-xl border border-cyan-400/30">
        {!profile ? (
          <>
            <button
              type="button"
              onClick={() => setTab('login')}
              className={`flex-1 text-center text-xs font-bold py-2 px-3 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${tab === 'login'
                ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-[0_0_14px_rgba(34,211,238,0.45)]'
                : 'text-slate-300 hover:text-white'
                }`}
            >
              <i className="far fa-user" /> Sign In
            </button>
            <button
              type="button"
              onClick={() => setTab('register')}
              className={`flex-1 text-center text-xs font-bold py-2 px-3 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${tab === 'register'
                ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-[0_0_14px_rgba(34,211,238,0.45)]'
                : 'text-slate-300 hover:text-white'
                }`}
            >
              <i className="fas fa-user-plus" /> Register
            </button>
          </>
        ) : (
          <div className="flex-1 text-center text-xs font-bold py-2 px-3 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 font-mono tracking-wide">
            <i className="fas fa-id-card mr-1.5" /> SUBSCRIBER INDEX
          </div>
        )}
      </div>

      {!profile && tab === 'login' && (
        <div className="space-y-3.5">
          <div>
            <h3 className="text-base font-bold text-white tracking-tight">Access Subscriber Account</h3>
            <p className="text-[11px] text-slate-300/90 mt-0.5">Synchronize regional environmental alerts instantly.</p>
          </div>
          <form onSubmit={submit('login')} className="space-y-3">
            <div>
              <label className={label}><i className="fas fa-phone text-cyan-400 text-[10px]" /> Phone Number</label>
              <input name="phone_number" placeholder="947XXXXXXXX" className={`${input} font-mono`} required />
            </div>
            <div>
              <label className={label}><i className="fas fa-lock text-cyan-400 text-[10px]" /> Password</label>
              <div className="relative">
                <input
                  name="password"
                  type={showPw ? 'text' : 'password'}
                  placeholder="••••••••••"
                  className={`${input} pr-9`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-300 text-xs cursor-pointer"
                >
                  <i className={`far ${showPw ? 'fa-eye-slash' : 'fa-eye'}`} />
                </button>
              </div>
            </div>
            <button
              disabled={busy}
              className="w-full bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 disabled:opacity-60 text-xs font-extrabold py-3 px-4 rounded-xl text-white shadow-[0_0_20px_rgba(34,211,238,0.35)] transition-all cursor-pointer tracking-wider uppercase flex items-center justify-center gap-2"
            >
              <i className="fas fa-key" /> AUTHENTICATE
            </button>
          </form>

          <div className="flex items-center gap-3 py-0.5">
            <span className="h-px flex-1 bg-cyan-400/25" />
            <span className="text-[11px] text-slate-300">or</span>
            <span className="h-px flex-1 bg-cyan-400/25" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleAuth}
            className="w-full bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-800 text-xs font-bold py-2.5 px-4 rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2.5"
          >
            <GoogleIcon />
            Sign in with Google
          </button>
        </div>
      )}

      {!profile && tab === 'register' && (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-bold text-white tracking-wide">Register Live Alert Profile</h3>
            <p className="text-[11px] text-slate-300">Filter emergency flood alerts down to your specific ward.</p>
          </div>

          {!googleToken ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleAuth}
              className="w-full bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-800 text-xs font-bold py-2.5 px-4 rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2.5"
            >
              <GoogleIcon />
              Continue with Google
            </button>
          ) : (
            <div className="flex items-center justify-between bg-emerald-500/15 border border-emerald-400/40 rounded-xl px-3 py-2 text-[11px] text-emerald-200">
              <span><i className="fas fa-check-circle mr-1.5" />Google account verified ({googlePrefill?.email})</span>
              <button
                type="button"
                onClick={() => { setGoogleToken(''); setGooglePrefill(null); }}
                className="text-slate-300 hover:text-white underline text-[10px] cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          <form
            key={googleToken ? `google-${googlePrefill?.email || ''}` : 'standard-register'}
            onSubmit={submit('register', registerExtra)}
            className="space-y-2.5"
          >
            <div>
              <label className={label}><i className="fas fa-phone text-cyan-400 text-[10px]" /> Phone Number</label>
              <input name="phone_number" placeholder="94771234567" className={`${input} font-mono`} required />
              <span className="text-[9px] text-slate-400 font-mono mt-0.5 block">Format: 947XXXXXXXX</span>
            </div>
            <div>
              <label className={label}><i className="fas fa-user text-cyan-400 text-[10px]" /> Full Name</label>
              <input
                name="full_name"
                defaultValue={googlePrefill?.full_name || ''}
                placeholder="A.B. Perera"
                className={input}
                required
              />
            </div>
            <div>
              <label className={label}><i className="fas fa-envelope text-cyan-400 text-[10px]" /> Email</label>
              <input
                name="email"
                type="email"
                defaultValue={googlePrefill?.email || ''}
                placeholder="perera@domain.lk"
                className={input}
                required
              />
            </div>
            <div><label className={label}><i className="fas fa-map-pin text-cyan-400 text-[10px]" /> Postal Address</label><textarea name="address" rows={1} placeholder="Street Address, City" className={input} required /></div>
            <div className="bg-[#030d21]/85 p-3 rounded-xl border border-cyan-400/30 space-y-2">
              <p className="text-[10px] font-bold text-cyan-300 uppercase font-mono tracking-wider"><i className="fas fa-globe-asia mr-1" /> Geographic Targeting</p>
              <ZoneSelects locations={locations} value={zone} onChange={setZone} required />
            </div>
            {!googleToken && (
              <div>
                <label className={label}><i className="fas fa-lock text-cyan-400 text-[10px]" /> Password</label>
                <input name="password" type="password" placeholder="••••••••" className={input} required />
              </div>
            )}
            <button disabled={busy} className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 disabled:opacity-60 text-xs font-bold py-2.5 px-4 rounded-xl text-white shadow-md transition-all uppercase tracking-wider cursor-pointer">
              <i className="fas fa-check-circle mr-1" /> Activate Profile
            </button>
          </form>
        </div>
      )}

      {profile && (
        <div className="space-y-4">
          <div className="p-3 bg-[#030d21]/80 border border-cyan-400/30 rounded-xl text-xs space-y-1 font-mono">
            <div className="text-cyan-300 uppercase text-[9px] tracking-wider mb-1 font-bold"><i className="fas fa-address-card mr-1" /> Current Target Signature</div>
            <div className="text-slate-200"><span className="text-slate-400">PHONE:</span> +{profile.phone_number}</div>
            <div className="text-slate-200"><span className="text-slate-400">DISTRICT:</span> {profile.district}</div>
            <div className="text-slate-200"><span className="text-slate-400">LOCAL AUTH:</span> {profile.local_authority}</div>
            <div className="text-slate-200"><span className="text-slate-400">GN BOUNDARY:</span> {profile.gn_zone}</div>
          </div>

          <form
            key={profile.phone_number + profile.full_name + profile.email + profile.address}
            onSubmit={submit('update', zoneFields)}
            className="space-y-3"
          >
            <div><label className={label}><i className="fas fa-user text-cyan-400 text-[10px]" /> Full Name</label><input name="full_name" defaultValue={profile.full_name} className={input} required /></div>
            <div><label className={label}><i className="fas fa-envelope text-cyan-400 text-[10px]" /> Email</label><input name="email" type="email" defaultValue={profile.email} className={input} required /></div>
            <div><label className={label}><i className="fas fa-map-pin text-cyan-400 text-[10px]" /> Postal Address</label><textarea name="address" rows={1} defaultValue={profile.address} className={input} required /></div>
            <div className="bg-[#030d21]/85 p-3 rounded-xl border border-cyan-400/30 space-y-2">
              <p className="text-[10px] font-bold text-emerald-400 uppercase font-mono tracking-wider"><i className="fas fa-edit mr-1" /> Modify Geographic Targeting</p>
              <p className="text-[9px] text-slate-400 italic">Leave untouched to keep your current location.</p>
              <ZoneSelects locations={locations} value={zone} onChange={setZone} placeholders={['Update District', 'Update Local Authority', 'Update GN Zone']} />
            </div>
            <button disabled={busy} className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 text-xs font-bold py-2.5 px-4 rounded-xl text-white shadow-md transition-all uppercase tracking-wider cursor-pointer">
              <i className="fas fa-sync-alt mr-1" /> Save Changes
            </button>
          </form>

          <div className="pt-2 border-t border-cyan-400/20">
            <button
              type="button"
              disabled={busy}
              onClick={() => { if (confirm('This permanently removes your registration and stops all flood alerts. Proceed?')) run('delete'); }}
              className="w-full bg-rose-950/35 hover:bg-rose-950/60 border border-rose-500/40 text-[10px] font-mono tracking-wider font-bold py-2 px-3 rounded-xl text-rose-300 transition-all cursor-pointer uppercase"
            >
              <i className="fas fa-trash-alt mr-1" /> Terminate Alerts Subscription
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
