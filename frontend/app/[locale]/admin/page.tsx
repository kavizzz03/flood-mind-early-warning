'use client';

import { useCallback, useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { KELANI_ZONES } from '@/lib/kelaniZones';
import type {
  AdminProfile,
  AdminStats,
  MLSchedulerStatus,
  PredictionAccuracyReport,
  Profile,
  RiverInfo,
  StationInfo,
  Zone,
} from '@/lib/types';
import ZoneSelects, { type ZoneSelection } from '@/components/ZoneSelects';
import TranslationFeedbackAdmin from '@/components/TranslationFeedbackAdmin';
import Footer from '@/components/Footer';

const emptyZone: ZoneSelection = { district: '', local_authority: '', gn_zone: '' };

const SCHEDULER_OPTIONS = [
  { key: '1h', label: '1 Hour' },
  { key: '2h', label: '2 Hours' },
  { key: '4h', label: '4 Hours' },
  { key: '6h', label: '6 Hours' },
  { key: '1d', label: '1 Day' },
  { key: '2d', label: '2 Days' },
  { key: '1w', label: '1 Week' },
] as const;

export default function AdminPortalPage() {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [tab, setTab] = useState<'overview' | 'ml' | 'rivers' | 'subscribers' | 'broadcast'>('overview');

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [rivers, setRivers] = useState<RiverInfo[]>([]);
  const [stations, setStations] = useState<StationInfo[]>([]);
  const [subscribers, setSubscribers] = useState<Profile[]>([]);
  const [locations, setLocations] = useState<Zone[]>([]);
  const [scheduler, setScheduler] = useState<MLSchedulerStatus | null>(null);
  const [accuracyReport, setAccuracyReport] = useState<PredictionAccuracyReport | null>(null);
  const [slClock, setSlClock] = useState('');

  // ML Runner & Scheduler form state
  const [mlRunRiver, setMlRunRiver] = useState('all');
  const [mlRunning, setMlRunning] = useState(false);
  const [schedEnabled, setSchedEnabled] = useState(false);
  const [schedInterval, setSchedInterval] = useState('6h');
  const [schedRiver, setSchedRiver] = useState('all');
  const [schedSaving, setSchedSaving] = useState(false);
  const [accRiverFilter, setAccRiverFilter] = useState('all');

  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);

  // Add/Edit Subscriber state
  const [editingPhone, setEditingPhone] = useState<string | null>(null);
  const [formPhone, setFormPhone] = useState('');
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formZone, setFormZone] = useState<ZoneSelection>(emptyZone);

  // Broadcast state
  const [bcDistrict, setBcDistrict] = useState('');
  const [bcSubject, setBcSubject] = useState('Official FloodMind Automated Flood Early Warning Advisory');
  const [bcBody, setBcBody] = useState('');
  const [sending, setSending] = useState(false);

  // New River state
  const [rvKey, setRvKey] = useState('');
  const [rvName, setRvName] = useState('');
  const [rvNameSi, setRvNameSi] = useState('');
  const [rvNameTa, setRvNameTa] = useState('');
  const [rvLat, setRvLat] = useState('6.9481');
  const [rvLon, setRvLon] = useState('79.9600');

  const refreshAdminData = useCallback(async () => {
    const [st, rvs, sta, subs, locs, sched, acc] = await Promise.all([
      api.adminStats(),
      api.rivers(),
      api.stations(),
      api.adminSubscribers(),
      api.locations().catch(() => KELANI_ZONES),
      api.adminGetScheduler(),
      api.predictionAccuracy('all'),
    ]);
    setStats(st);
    setRivers(rvs);
    setStations(sta);
    setSubscribers(subs);
    setLocations(locs.length > 0 ? locs : KELANI_ZONES);
    setScheduler(sched);
    setSchedEnabled(sched.enabled);
    setSchedInterval(sched.interval_key);
    setSchedRiver(sched.river_key || 'all');
    setAccuracyReport(acc);
  }, []);

  useEffect(() => {
    const tick = () => {
      setSlClock(
        new Date().toLocaleString('en-CA', {
          timeZone: 'Asia/Colombo',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    api
      .adminMe()
      .then(async (r) => {
        setAdmin(r.admin);
        if (r.admin) await refreshAdminData();
      })
      .catch(() => setAuthError('Cannot reach the Python FastAPI backend on port 8000.'))
      .finally(() => setLoading(false));
  }, [refreshAdminData]);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError('');
    const fd = new FormData(e.currentTarget);
    const username = String(fd.get('username') || '');
    const password = String(fd.get('password') || '');
    try {
      const res = await api.adminLogin(username, password);
      if (res.success && res.admin) {
        setAdmin(res.admin);
        await refreshAdminData();
      } else {
        setAuthError(res.message || 'Authentication failed.');
      }
    } catch {
      setAuthError('Python backend unreachable (port 8000).');
    }
  };

  const handleLogout = async () => {
    await api.adminLogout();
    setAdmin(null);
  };

  const resetSubForm = () => {
    setEditingPhone(null);
    setFormPhone('');
    setFormName('');
    setFormEmail('');
    setFormAddress('');
    setFormPassword('');
    setFormZone(emptyZone);
  };

  const startEdit = (u: Profile) => {
    setEditingPhone(u.phone_number);
    setFormPhone(u.phone_number);
    setFormName(u.full_name);
    setFormEmail(u.email);
    setFormAddress(u.address);
    setFormPassword('');
    setFormZone({ district: u.district, local_authority: u.local_authority, gn_zone: u.gn_zone });
    setTab('subscribers');
  };

  const saveSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const payload = {
      phone_number: formPhone,
      full_name: formName,
      email: formEmail,
      address: formAddress,
      district: formZone.district,
      local_authority: formZone.local_authority,
      gn_zone: formZone.gn_zone,
      password: formPassword,
    };
    const res = editingPhone
      ? await api.adminUpdateSubscriber(editingPhone, payload)
      : await api.adminAddSubscriber(payload);
    setNotice({ text: res.message, ok: res.success });
    if (res.success) {
      resetSubForm();
      await refreshAdminData();
    }
  };

  const removeSubscriber = async (phone: string) => {
    if (!confirm(`Delete subscriber ${phone}?`)) return;
    const res = await api.adminDeleteSubscriber(phone);
    setNotice({ text: res.message, ok: res.success });
    await refreshAdminData();
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const targets = subscribers
      .filter((s) => !bcDistrict || s.district === bcDistrict)
      .map((s) => ({ email: s.email, name: s.full_name }));
    if (!targets.length) {
      setNotice({ text: 'No subscribers match the selected district filter.', ok: false });
      return;
    }
    setSending(true);
    try {
      const res = await api.adminBroadcast(targets, bcSubject, bcBody);
      if (res.success) {
        setNotice({ text: `Broadcast sent to ${res.sent} subscriber(s).`, ok: true });
        setBcBody('');
      } else {
        setNotice({ text: res.message || res.last_error || 'Broadcast failed.', ok: false });
      }
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#090d16] text-slate-300 flex items-center justify-center font-mono text-xs">
        Checking administrator session...
      </div>
    );
  }

  if (!admin) {
    return (
      <main className="min-h-dvh bg-[#090d16] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-slate-900/80 border border-cyan-500/30 p-5 sm:p-7 shadow-2xl space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-xs font-mono uppercase tracking-widest text-cyan-400">FloodMind Sri Lanka EWS</span>
              <h1 className="text-xl sm:text-2xl font-black mt-0.5">Admin Command Center</h1>
            </div>
            <Link href="/dashboard" className="text-xs text-slate-400 hover:text-cyan-300 font-mono min-h-[44px] flex items-center shrink-0">
              ← Dashboard
            </Link>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs">
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1 font-medium">Administrator Username</label>
              <input
                name="username"
                defaultValue="admin"
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 min-h-[44px] py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1 font-medium">Password</label>
              <input
                name="password"
                type="password"
                required
                placeholder="••••••••"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 min-h-[44px] py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <button className="w-full min-h-[44px] py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-xs font-black uppercase tracking-wider cursor-pointer">
              Authenticate Command Session
            </button>
          </form>
        </div>
      </main>
    );
  }

  const filteredSubs = subscribers.filter((s) => {
    const q = search.toLowerCase();
    return (
      !q ||
      s.full_name.toLowerCase().includes(q) ||
      s.phone_number.includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.gn_zone.toLowerCase().includes(q)
    );
  });

  const districts = Array.from(new Set(locations.map((l) => l.district))).sort();
  const inputCls = 'w-full bg-slate-950 border border-slate-800 rounded-xl px-3 min-h-[44px] py-2 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-cyan-400';

  return (
    <div className="min-h-dvh bg-[#090d16] text-slate-100 flex flex-col overflow-x-hidden">
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40 pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
              <i className="fas fa-shield-halved text-cyan-400" />
              <span>FloodMind Command Center</span>
            </h1>
            <p className="text-[11px] font-mono text-slate-400">
              Signed in as {admin.full_name} ({admin.username}) &bull; Firebase Firestore Live &bull; SLT (Asia/Colombo):{' '}
              <span className="text-cyan-300">{slClock}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-mono">
            <Link href="/predictions" className="px-3.5 min-h-[44px] flex items-center rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-cyan-300">
              ML Predictions
            </Link>
            <Link href="/dashboard" className="px-3.5 min-h-[44px] flex items-center rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-200">
              Public Dashboard
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 min-h-[44px] rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-300 hover:bg-rose-950 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6 flex-1">
        {/* KPI Row */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 font-mono">
            {[
              ['Subscribers', stats.total_subscribers, 'text-cyan-400'],
              ['Stations', stats.total_stations, 'text-sky-400'],
              ['Active Alerts', stats.active_alerts, 'text-amber-400'],
              ['Critical Alerts', stats.critical_alerts, 'text-rose-400'],
              ['ML Accuracy', accuracyReport ? `${accuracyReport.overall_live_accuracy_pct.toFixed(1)}%` : '--', 'text-emerald-400'],
              ['Auto-Scheduler', scheduler?.enabled ? `ON (${scheduler.interval_key})` : 'PAUSED', scheduler?.enabled ? 'text-emerald-400' : 'text-slate-400'],
            ].map(([lbl, val, clr]) => (
              <div key={String(lbl)} className="bg-slate-900/70 border border-slate-800 p-4 rounded-2xl">
                <div className="text-[10px] uppercase text-slate-400">{lbl}</div>
                <div className={`text-2xl font-black mt-1 ${clr}`}>{val}</div>
              </div>
            ))}
          </div>
        )}

        {notice && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-mono ${notice.ok ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300' : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
              }`}
          >
            {notice.text}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3 text-xs font-bold">
          {[
            ['overview', 'Station Telemetry'],
            ['ml', 'ML Forecast & Auto-Scheduler'],
            ['rivers', `Rivers Table (${rivers.length})`],
            ['subscribers', `Subscriber Directory (${subscribers.length})`],
            ['broadcast', 'Emergency Email Broadcast'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key as typeof tab)}
              className={`px-4 py-2 rounded-xl cursor-pointer transition ${tab === key ? 'bg-cyan-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Tab: ML Forecast Runner, Auto-Scheduler & Prediction vs Actual Accuracy */}
        {tab === 'ml' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Manual River-Scoped ML Runner */}
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <i className="fas fa-robot text-cyan-400" />
                      Run 4-Day XGBoost Flood Forecast
                    </h3>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      Uses latest DB water levels &amp; Sri Lanka time (Asia/Colombo)
                    </p>
                  </div>
                  <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                    48 Station-Day Models
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-slate-400 mb-1.5">Select River Scope</label>
                  <select
                    value={mlRunRiver}
                    onChange={(e) => setMlRunRiver(e.target.value)}
                    className={inputCls}
                  >
                    <option value="all">All Rivers (Kelani River &amp; Kalu Ganga)</option>
                    <option value="kelani">Kelani River (7 Gauging Stations)</option>
                    <option value="kalu">Kalu Ganga (5 Gauging Stations)</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={mlRunning}
                  onClick={async () => {
                    setMlRunning(true);
                    setNotice(null);
                    try {
                      const res = await api.runPredictions(mlRunRiver);
                      if (res.success) {
                        setNotice({
                          text: `ML Forecast complete (${res.river_key.toUpperCase()}): ${res.predictions_generated} predictions generated across ${res.stations_processed} stations at ${res.generated_at} (${res.timezone}).`,
                          ok: true,
                        });
                        await refreshAdminData();
                      } else {
                        setNotice({ text: 'ML forecast failed to generate predictions.', ok: false });
                      }
                    } catch {
                      setNotice({ text: 'Error triggering ML forecast on Python backend.', ok: false });
                    } finally {
                      setMlRunning(false);
                    }
                  }}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-600 hover:from-emerald-400 hover:to-cyan-500 text-xs font-black uppercase tracking-wider text-white cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <i className={`fas ${mlRunning ? 'fa-spinner fa-spin' : 'fa-play'}`} />
                  <span>{mlRunning ? 'Running XGBoost Pipeline...' : 'Run 4-Day Forecast Now'}</span>
                </button>

                {scheduler && scheduler.history.length > 0 && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Recent Forecast Runs (SLT)</div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {scheduler.history.slice(0, 5).map((h, idx) => (
                        <div
                          key={`${h.executed_at}-${idx}`}
                          className="flex items-center justify-between text-[11px] font-mono bg-slate-950/60 border border-slate-800/70 px-3 py-1.5 rounded-lg"
                        >
                          <span className="text-slate-300">{h.executed_at}</span>
                          <span className="text-cyan-300 uppercase">{h.river_key}</span>
                          <span className="text-slate-400">{h.trigger}</span>
                          <span className="text-emerald-400 font-bold">{h.predictions_generated} preds</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Automated Scheduler */}
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <i className="fas fa-clock text-amber-400" />
                      Automated ML Model Scheduler
                    </h3>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      Runs automatically in Sri Lanka Time (Asia/Colombo)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSchedEnabled((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold border cursor-pointer transition ${
                      schedEnabled
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    {schedEnabled ? 'AUTO-RUN ENABLED' : 'AUTO-RUN PAUSED'}
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-slate-400 mb-1.5">Scheduled River Basin</label>
                  <select
                    value={schedRiver}
                    onChange={(e) => setSchedRiver(e.target.value)}
                    className={inputCls}
                  >
                    <option value="all">All Rivers (Kelani &amp; Kalu Ganga)</option>
                    <option value="kelani">Kelani River Only</option>
                    <option value="kalu">Kalu Ganga Only</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-slate-400 mb-1.5">Run Interval</label>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 font-mono">
                    {SCHEDULER_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setSchedInterval(opt.key)}
                        className={`py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                          schedInterval === opt.key
                            ? 'bg-cyan-600 border-cyan-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-[11px] font-mono bg-slate-950/60 border border-slate-800/80 p-3 rounded-xl">
                  <div>
                    <div className="text-slate-500 uppercase text-[9px]">Last Executed (SLT)</div>
                    <div className="text-slate-200 mt-0.5">{scheduler?.last_run_at || 'Not run yet'}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 uppercase text-[9px]">Next Scheduled Run (SLT)</div>
                    <div className="text-cyan-300 mt-0.5">{scheduler?.next_run_at || 'Paused'}</div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={schedSaving}
                  onClick={async () => {
                    setSchedSaving(true);
                    setNotice(null);
                    try {
                      const updated = await api.adminUpdateScheduler({
                        enabled: schedEnabled,
                        interval_key: schedInterval,
                        river_key: schedRiver,
                      });
                      setScheduler(updated);
                      setNotice({
                        text: `Scheduler saved: ${updated.enabled ? 'ENABLED' : 'PAUSED'} (${updated.interval_label}, ${updated.river_key.toUpperCase()}) in ${updated.timezone}.`,
                        ok: true,
                      });
                    } catch {
                      setNotice({ text: 'Failed to update ML scheduler.', ok: false });
                    } finally {
                      setSchedSaving(false);
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs font-bold uppercase text-white cursor-pointer disabled:opacity-60"
                >
                  {schedSaving ? 'Saving Schedule...' : 'Save Automated Schedule'}
                </button>
              </div>
            </div>

            {/* Prediction vs Current Actual Water Level Accuracy */}
            {accuracyReport && (
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <i className="fas fa-bullseye text-emerald-400" />
                      Prediction vs Current Actual Water Level Accuracy
                    </h3>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      Evaluated at {accuracyReport.evaluated_at} (Asia/Colombo) &bull; Models trained:{' '}
                      {accuracyReport.model_trained_at || 'Latest'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                    {[
                      ['all', 'All Rivers'],
                      ['kelani', 'Kelani River'],
                      ['kalu', 'Kalu Ganga'],
                    ].map(([rk, lbl]) => (
                      <button
                        key={rk}
                        type="button"
                        onClick={() => setAccRiverFilter(rk)}
                        className={`px-3 py-1.5 rounded-xl border cursor-pointer ${
                          accRiverFilter === rk
                            ? 'bg-cyan-600 border-cyan-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono">
                  <div className="bg-slate-950/70 border border-slate-800 p-3.5 rounded-xl">
                    <div className="text-[10px] text-slate-400 uppercase">Live Prediction Accuracy</div>
                    <div className="text-2xl font-black text-emerald-400 mt-1">
                      {accuracyReport.overall_live_accuracy_pct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800 p-3.5 rounded-xl">
                    <div className="text-[10px] text-slate-400 uppercase">Holdout Validation Accuracy</div>
                    <div className="text-2xl font-black text-cyan-400 mt-1">
                      {accuracyReport.overall_validation_accuracy_pct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800 p-3.5 rounded-xl">
                    <div className="text-[10px] text-slate-400 uppercase">Kelani Basin Accuracy</div>
                    <div className="text-2xl font-black text-sky-400 mt-1">
                      {accuracyReport.kelani_accuracy_pct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800 p-3.5 rounded-xl">
                    <div className="text-[10px] text-slate-400 uppercase">Kalu Ganga Accuracy</div>
                    <div className="text-2xl font-black text-indigo-400 mt-1">
                      {accuracyReport.kalu_accuracy_pct.toFixed(1)}%
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                        <th className="py-2.5 px-3">Station</th>
                        <th className="py-2.5 px-3">River</th>
                        <th className="py-2.5 px-3">Current Actual (DB)</th>
                        <th className="py-2.5 px-3">ML Predicted</th>
                        <th className="py-2.5 px-3">Variance (|Δ|)</th>
                        <th className="py-2.5 px-3">Live Accuracy %</th>
                        <th className="py-2.5 px-3">Model Validation %</th>
                        <th className="py-2.5 px-3">Status Match</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {accuracyReport.stations
                        .filter((s) => accRiverFilter === 'all' || s.river_key === accRiverFilter)
                        .map((s) => (
                          <tr key={s.station_id} className="hover:bg-slate-800/30">
                            <td className="py-2.5 px-3 font-sans font-semibold text-white">
                              <div>{s.station_name}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                DB Sync: {s.actual_recorded_at || 'N/A'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 uppercase text-cyan-300">{s.river_key}</td>
                            <td className="py-2.5 px-3 font-bold text-white">{s.actual_level_m.toFixed(2)} m</td>
                            <td className="py-2.5 px-3 font-bold text-cyan-300">
                              {s.predicted_level_m.toFixed(2)} m
                              <span className="text-[10px] text-slate-500 ml-1">(D+{s.prediction_day})</span>
                            </td>
                            <td className="py-2.5 px-3 text-amber-300">{s.abs_error_m.toFixed(2)} m</td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full ${
                                      s.live_accuracy_pct >= 90
                                        ? 'bg-emerald-400'
                                        : s.live_accuracy_pct >= 75
                                        ? 'bg-cyan-400'
                                        : 'bg-amber-400'
                                    }`}
                                    style={{ width: `${Math.min(100, s.live_accuracy_pct)}%` }}
                                  />
                                </div>
                                <span className="font-bold text-emerald-300">{s.live_accuracy_pct.toFixed(1)}%</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-300">
                              {s.validation_accuracy_pct.toFixed(1)}%
                              <span className="text-[10px] text-slate-500 ml-1">(MAE {s.mae_m.toFixed(2)}m)</span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] border ${
                                  s.status_match
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                    : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                }`}
                              >
                                {s.status_match ? `MATCH (${s.actual_status})` : `${s.actual_status} vs ${s.predicted_status}`}
                              </span>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab: Rivers Table */}
        {tab === 'rivers' && (
          <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 items-start">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setNotice(null);
                try {
                  await api.adminCreateRiver({
                    key: rvKey,
                    name: rvName,
                    name_si: rvNameSi,
                    name_ta: rvNameTa,
                    latitude: parseFloat(rvLat) || 6.9481,
                    longitude: parseFloat(rvLon) || 79.96,
                  });
                  setNotice({ text: `River "${rvName}" added to Firestore rivers collection.`, ok: true });
                  setRvKey('');
                  setRvName('');
                  setRvNameSi('');
                  setRvNameTa('');
                  await refreshAdminData();
                } catch {
                  setNotice({ text: 'Failed to create river.', ok: false });
                }
              }}
              className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-white">Add River to Firestore</h3>
              <input value={rvKey} onChange={(e) => setRvKey(e.target.value)} placeholder="River Key (e.g. kalu)" required className={`${inputCls} font-mono`} />
              <input value={rvName} onChange={(e) => setRvName(e.target.value)} placeholder="English Name (e.g. Kalu River)" required className={inputCls} />
              <input value={rvNameSi} onChange={(e) => setRvNameSi(e.target.value)} placeholder="Sinhala Name (optional)" className={inputCls} />
              <input value={rvNameTa} onChange={(e) => setRvNameTa(e.target.value)} placeholder="Tamil Name (optional)" className={inputCls} />
              <div className="grid grid-cols-2 gap-2">
                <input value={rvLat} onChange={(e) => setRvLat(e.target.value)} placeholder="Latitude" required className={`${inputCls} font-mono`} />
                <input value={rvLon} onChange={(e) => setRvLon(e.target.value)} placeholder="Longitude" required className={`${inputCls} font-mono`} />
              </div>
              <button className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs font-bold uppercase cursor-pointer">
                Add River
              </button>
            </form>

            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                    <th className="py-2.5 px-3">ID</th>
                    <th className="py-2.5 px-3">Key</th>
                    <th className="py-2.5 px-3">River Name</th>
                    <th className="py-2.5 px-3">Coordinates</th>
                    <th className="py-2.5 px-3">Stations Linked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {rivers.map((r) => (
                    <tr key={r.key}>
                      <td className="py-2.5 px-3 text-slate-400">{r.id}</td>
                      <td className="py-2.5 px-3 text-cyan-300">{r.key}</td>
                      <td className="py-2.5 px-3 font-sans font-semibold text-white">{r.name}</td>
                      <td className="py-2.5 px-3 text-slate-400">
                        {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-3 text-emerald-400">
                        {stations.filter((s) => (s.river_key || 'kelani') === r.key).length} stations
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 1: Overview */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 font-mono">
            {stations.map((s) => (
              <div key={s.id} className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-2">
                <div className="flex justify-between items-start">
                  <h3 className="text-sm font-bold text-white">{s.name}</h3>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                    {s.alert_status || 'NORMAL'}
                  </span>
                </div>
                <div className="text-3xl font-black text-cyan-400">{parseFloat(s.current_water_level).toFixed(2)} m</div>
                <div className="text-[11px] text-slate-400">
                  {s.alert_flood_m ? `Alert: ${s.alert_flood_m}m | ` : ''}Minor: {s.minor_flood_m}m | Major: {s.major_flood_m}m | Critical: {s.critical_flood_m}m
                </div>
                <div className="text-[10px] text-slate-500">Last sync: {s.recorded_at || 'N/A'}</div>
              </div>
            ))}
          </div>
        )}

        {/* Tab 2: Subscribers CRUD */}
        {tab === 'subscribers' && (
          <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 items-start">
            <form onSubmit={saveSubscriber} className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-bold text-white">
                  {editingPhone ? `Edit Subscriber (${editingPhone})` : 'Add New Subscriber'}
                </h3>
                {editingPhone && (
                  <button type="button" onClick={resetSubForm} className="text-[11px] text-slate-400 hover:text-white cursor-pointer">
                    Cancel
                  </button>
                )}
              </div>
              <input
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                disabled={Boolean(editingPhone)}
                placeholder="Phone (947XXXXXXXX)"
                required
                className={`${inputCls} font-mono disabled:opacity-50`}
              />
              <input value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="Full Name" required className={inputCls} />
              <input value={formEmail} onChange={(e) => setFormEmail(e.target.value)} type="email" placeholder="Email Address" required className={inputCls} />
              <input value={formAddress} onChange={(e) => setFormAddress(e.target.value)} placeholder="Postal Address" required className={inputCls} />
              <div className="space-y-2 pt-1">
                <ZoneSelects locations={locations} value={formZone} onChange={setFormZone} selectClass={inputCls} required />
              </div>
              <input
                value={formPassword}
                onChange={(e) => setFormPassword(e.target.value)}
                type="password"
                placeholder={editingPhone ? 'New Password (optional)' : 'Password'}
                required={!editingPhone}
                className={inputCls}
              />
              <button className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-xs font-bold uppercase cursor-pointer">
                {editingPhone ? 'Update Subscriber' : 'Create Subscriber'}
              </button>
            </form>

            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 overflow-x-auto">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, phone, email, or GN zone..."
                className={inputCls}
              />

              {/* Mobile stacked subscriber cards */}
              <div className="md:hidden space-y-3">
                {filteredSubs.map((u) => (
                  <div key={u.phone_number} className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-white break-words">{u.full_name}</div>
                        <div className="font-mono text-cyan-300">+{u.phone_number}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button type="button" onClick={() => startEdit(u)} className="px-3 min-h-[44px] rounded-lg bg-slate-900 border border-slate-700 text-cyan-400 cursor-pointer">
                          Edit
                        </button>
                        <button type="button" onClick={() => removeSubscriber(u.phone_number)} className="px-3 min-h-[44px] rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-400 cursor-pointer">
                          Delete
                        </button>
                      </div>
                    </div>
                    <div className="text-slate-400 break-all">{u.email}</div>
                    <div className="text-slate-300 break-words">{u.district} &bull; {u.gn_zone}</div>
                  </div>
                ))}
              </div>

              {/* Desktop subscriber table */}
              <table className="hidden md:table w-full text-left text-xs font-mono border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                    <th className="py-2.5 px-3">Phone</th>
                    <th className="py-2.5 px-3">Name &amp; Email</th>
                    <th className="py-2.5 px-3">Target Zone</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredSubs.map((u) => (
                    <tr key={u.phone_number} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-3 text-cyan-300">+{u.phone_number}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-sans font-semibold text-white">{u.full_name}</div>
                        <div className="text-[11px] text-slate-400">{u.email}</div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-300">
                        {u.district} &bull; {u.gn_zone}
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-2">
                        <button type="button" onClick={() => startEdit(u)} className="text-cyan-400 hover:underline cursor-pointer">
                          Edit
                        </button>
                        <button type="button" onClick={() => removeSubscriber(u.phone_number)} className="text-rose-400 hover:underline cursor-pointer">
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Email Broadcast */}
        {tab === 'broadcast' && (
          <form onSubmit={sendBroadcast} className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 max-w-2xl space-y-4">
            <h3 className="text-sm font-bold text-white">Dispatch Emergency Email Advisory</h3>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Target District</label>
              <select value={bcDistrict} onChange={(e) => setBcDistrict(e.target.value)} className={inputCls}>
                <option value="">All Registered Subscribers ({subscribers.length})</option>
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Subject</label>
              <input value={bcSubject} onChange={(e) => setBcSubject(e.target.value)} required className={inputCls} />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Advisory Message Body</label>
              <textarea
                value={bcBody}
                onChange={(e) => setBcBody(e.target.value)}
                rows={6}
                required
                placeholder="Enter official flood warning details and evacuation instructions..."
                className={inputCls}
              />
            </div>
            <button
              disabled={sending}
              className="w-full sm:w-auto px-6 min-h-[44px] rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 text-white text-xs font-bold uppercase cursor-pointer disabled:opacity-60"
            >
              {sending ? 'Dispatching...' : 'Send Broadcast Alert'}
            </button>
          </form>
        )}
        {/* Translation Feedback Review Queue */}
        <TranslationFeedbackAdmin />
      </main>

      <Footer variant="dark" />
    </div>
  );
}
