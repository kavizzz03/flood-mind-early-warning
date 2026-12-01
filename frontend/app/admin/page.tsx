'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import type { AdminProfile, AdminStats, Profile, RiverInfo, StationInfo, Zone } from '@/lib/types';
import ZoneSelects, { type ZoneSelection } from '@/components/ZoneSelects';
import Footer from '@/components/Footer';

const emptyZone: ZoneSelection = { district: '', local_authority: '', gn_zone: '' };

export default function AdminPortalPage() {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [tab, setTab] = useState<'overview' | 'rivers' | 'subscribers' | 'broadcast'>('overview');

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [rivers, setRivers] = useState<RiverInfo[]>([]);
  const [stations, setStations] = useState<StationInfo[]>([]);
  const [subscribers, setSubscribers] = useState<Profile[]>([]);
  const [locations, setLocations] = useState<Zone[]>([]);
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
    const [st, rvs, sta, subs, locs] = await Promise.all([
      api.adminStats(),
      api.rivers(),
      api.stations(),
      api.adminSubscribers(),
      api.locations(),
    ]);
    setStats(st);
    setRivers(rvs);
    setStations(sta);
    setSubscribers(subs);
    setLocations(locs);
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
      <div className="min-h-screen bg-[#090d16] text-slate-300 flex items-center justify-center font-mono text-xs">
        Checking administrator session...
      </div>
    );
  }

  if (!admin) {
    return (
      <main className="min-h-screen bg-[#090d16] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-slate-900/80 border border-cyan-500/30 p-7 shadow-2xl space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-cyan-400">FloodMind Sri Lanka EWS</span>
              <h1 className="text-2xl font-black mt-0.5">Admin Command Center</h1>
            </div>
            <Link href="/dashboard" className="text-xs text-slate-400 hover:text-cyan-300 font-mono">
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
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1 font-medium">Password</label>
              <input
                name="password"
                type="password"
                required
                placeholder="••••••••"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <button className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-xs font-black uppercase tracking-wider cursor-pointer">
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
  const inputCls = 'w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400';

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
              <i className="fas fa-shield-halved text-cyan-400" />
              <span>FloodMind Command Center</span>
            </h1>
            <p className="text-[11px] font-mono text-slate-400">
              Signed in as {admin.full_name} ({admin.username}) &bull; Firebase Firestore Live
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <Link href="/predictions" className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-cyan-300">
              ML Predictions
            </Link>
            <Link href="/dashboard" className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-200">
              Public Dashboard
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-300 hover:bg-rose-950 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-6 py-6 space-y-6 flex-1">
        {/* KPI Row */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-6 gap-4 font-mono">
            {[
              ['Subscribers', stats.total_subscribers, 'text-cyan-400'],
              ['Stations', stats.total_stations, 'text-sky-400'],
              ['Active Alerts', stats.active_alerts, 'text-amber-400'],
              ['Critical Alerts', stats.critical_alerts, 'text-rose-400'],
              ['Telemetry Logs', stats.total_logs, 'text-emerald-400'],
              ['ML Forecasts', stats.total_predictions, 'text-indigo-400'],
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
            className={`p-3.5 rounded-xl border text-xs font-mono ${
              notice.ok ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300' : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3 text-xs font-bold">
          {[
            ['overview', 'Station Telemetry'],
            ['rivers', `Rivers Table (${rivers.length})`],
            ['subscribers', `Subscriber Directory (${subscribers.length})`],
            ['broadcast', 'Emergency Email Broadcast'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key as typeof tab)}
              className={`px-4 py-2 rounded-xl cursor-pointer transition ${
                tab === key ? 'bg-cyan-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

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
                  Minor: {s.minor_flood_m}m | Major: {s.major_flood_m}m | Critical: {s.critical_flood_m}m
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

            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4 overflow-x-auto">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, phone, email, or GN zone..."
                className={inputCls}
              />
              <table className="w-full text-left text-xs font-mono border-collapse min-w-[640px]">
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
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 text-white text-xs font-bold uppercase cursor-pointer disabled:opacity-60"
            >
              {sending ? 'Dispatching...' : 'Send Broadcast Alert'}
            </button>
          </form>
        )}
      </main>

      <Footer label="FloodMind Administrative Command Subsystem" />
    </div>
  );
}
