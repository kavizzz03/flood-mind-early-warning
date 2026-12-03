'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Chart, Line } from 'react-chartjs-2';
import '@/lib/chart';
import { api } from '@/lib/api';
import type {
  HistoryPoint,
  LandingData,
  Profile,
  RiverInfo,
  StationInfo,
  Zone,
  ZoneData,
} from '@/lib/types';
import Footer from '@/components/Footer';
import AuthPanel from '@/components/AuthPanel';
import ZoneSelects, { type ZoneSelection } from '@/components/ZoneSelects';
import AlertModal, { evaluateAlert, type FloodAlert } from '@/components/AlertModal';
import splashBg from '@/image/splash_bg.png';
import riverIsland from '@/image/river_island.jpg';

const DEFAULT_RIVER: RiverInfo = {
  id: 1,
  key: 'kelani',
  name: 'Kelani River',
  latitude: 6.9481,
  longitude: 79.96,
  is_active: true,
};

const FORECAST_BARS = [10, 14, 18, 24, 30, 38, 48, 60, 76, 98];

const glassCard: React.CSSProperties = {
  background: 'rgba(4, 20, 50, 0.7)',
  border: '1px solid rgba(34, 211, 238, 0.55)',
  boxShadow: '0 0 26px rgba(34, 211, 238, 0.22), inset 0 0 20px rgba(56, 189, 248, 0.1)',
  backdropFilter: 'blur(14px)',
};

function WaveBadgeIcon({ size = 36 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className="shrink-0 drop-shadow-[0_0_10px_rgba(34,211,238,0.65)]" fill="none">
      <defs>
        <linearGradient id="dashWave" x1="24" y1="6" x2="24" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="20" fill="url(#dashWave)" fillOpacity="0.22" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.45" />
      <path
        d="M11 26c3-7 9-12 16-11 2.5.4 4.5 1.8 5.2 3.5-2.6-1-5.8-.4-7.2 1.8-1.1 1.7-.4 4 1.6 4.7 2.8 1 6.4-.4 9.4-2.5 1.4 3.4 1.2 7.2-.8 10-3 4.2-8.2 6-14 5.2-6-.8-10.6-5.2-10.2-12.7z"
        fill="url(#dashWave)"
      />
      <path d="M12 31c3.5-2.2 7-2.2 10.5 0s7 2.2 10.5 0" stroke="#e0f2fe" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M15 36c3-1.8 6-1.8 9 0s6 1.8 9 0" stroke="#7dd3fc" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
    </svg>
  );
}

function DarkFloodMindLogo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 select-none group">
      <svg viewBox="0 0 64 74" width={40} height={46} className="drop-shadow-[0_0_14px_rgba(34,211,238,0.55)]" fill="none">
        <defs>
          <linearGradient id="dashDrop" x1="32" y1="4" x2="32" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="60%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#0369a1" />
          </linearGradient>
        </defs>
        <path
          d="M32 4C32 4 6 33.5 6 48.5C6 62.6 17.6 71 32 71C46.4 71 58 62.6 58 48.5C58 33.5 32 4 32 4Z"
          fill="url(#dashDrop)"
          fillOpacity="0.28"
          stroke="#38bdf8"
          strokeWidth="3"
        />
        <path d="M17 44V35.5L25 29L33 35.5V44H27.5V38.5H22.5V44H17Z" fill="#ffffff" />
        <path d="M43 26L52 43H34L43 26Z" fill="#ef4444" stroke="#fbbf24" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M43 32V37" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="43" cy="40" r="1.2" fill="#ffffff" />
        <path d="M13 52c4-2.8 8-2.8 12 0s8 2.8 12 0 8-2.8 14 0" stroke="#7dd3fc" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
      <div className="flex flex-col items-center">
        <div className="text-xl sm:text-2xl font-black tracking-tight leading-none">
          <span className="text-white">Flood</span>
          <span className="text-cyan-400">Mind</span>
        </div>
        <svg viewBox="0 0 210 22" width={120} height={12} className="mt-0.5" fill="none">
          <path d="M2 11 H86 L92 11 L97 3 L103 19 L109 5 L114 15 L119 11 H208" stroke="#22d3ee" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </Link>
  );
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const riverParam = (searchParams.get('river') || '').toLowerCase();

  const [rivers, setRivers] = useState<RiverInfo[]>([]);
  const [locations, setLocations] = useState<Zone[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stations, setStations] = useState<StationInfo[]>([]);
  const [landing, setLanding] = useState<LandingData | null>(null);
  const [sel, setSel] = useState<ZoneSelection>({ district: '', local_authority: '', gn_zone: '' });
  const [zoneData, setZoneData] = useState<ZoneData | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [alert, setAlert] = useState<FloodAlert | null>(null);
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [autoLoaded, setAutoLoaded] = useState(false);
  const [error, setError] = useState('');
  const [mapMode, setMapMode] = useState<'m' | 'k'>('k');
  const [mapZoom, setMapZoom] = useState(11);
  const [riverMenuOpen, setRiverMenuOpen] = useState(true);

  const activeRiver =
    rivers.find((r) => r.key === riverParam) ??
    rivers[0] ??
    DEFAULT_RIVER;

  const loadZone = useCallback(async (gn: string, rKey: string, district = '', localAuthority = '') => {
    try {
      const data = await api.zoneData(gn, rKey, district, localAuthority);
      setZoneData(data);
      if (data.current) {
        const a = evaluateAlert(data.current);
        if (a) setAlert((prev) => prev ?? a);
        if (data.current.station_id) setHistory(await api.stationHistory(data.current.station_id));
        else setHistory([]);
      } else {
        setHistory([]);
      }
    } catch {
      setError('Could not load zone telemetry.');
    }
  }, []);

  useEffect(() => {
    api
      .rivers()
      .then((rows) => {
        setRivers(rows.length ? rows : [DEFAULT_RIVER]);
      })
      .catch(() => setRivers([DEFAULT_RIVER]));
  }, []);

  useEffect(() => {
    const rKey = activeRiver.key;
    setError('');
    Promise.all([
      api.locations(rKey),
      api.me(),
      api.stations(rKey),
      api.landing(rKey).catch(() => null),
    ])
      .then(([locs, me, st, land]) => {
        setLocations(locs);
        setProfile(me.profile);
        setStations(st);
        if (land) setLanding(land);

        if (me.profile?.gn_zone) {
          const p = me.profile;
          const matchesRiver = locs.some((z) => z.gn_zone === p.gn_zone && (!p.local_authority || z.local_authority === p.local_authority));
          if (matchesRiver) {
            setSel({ district: p.district, local_authority: p.local_authority, gn_zone: p.gn_zone });
            setAutoLoaded(true);
            loadZone(p.gn_zone, rKey, p.district, p.local_authority);
            return;
          }
        }
        setSel({ district: '', local_authority: '', gn_zone: '' });
        setZoneData(null);
        setHistory([]);
      })
      .catch(() =>
        setError('Cannot reach the Python FastAPI backend (port 8000). Start backend with npm run dev and refresh.'),
      );
  }, [activeRiver.key, loadZone]);

  const onSelect = (v: ZoneSelection) => {
    setSel(v);
    setAutoLoaded(false);
    setAlert(null);
    if (v.gn_zone) {
      loadZone(v.gn_zone, activeRiver.key, v.district, v.local_authority);
      setMapZoom(13);
    } else {
      setZoneData(null);
      setHistory([]);
      setMapZoom(11);
    }
  };

  const onAuthResult = (p: Profile | null, message: string, type: 'success' | 'error' | '') => {
    setProfile(p);
    setNotice(message && type ? { text: message, type } : null);
    if (p && locations.some((z) => z.gn_zone === p.gn_zone)) {
      setSel({ district: p.district, local_authority: p.local_authority, gn_zone: p.gn_zone });
      setAutoLoaded(true);
      loadZone(p.gn_zone, activeRiver.key, p.district, p.local_authority);
    }
  };

  const logout = async () => {
    const r = await api.auth('logout');
    onAuthResult(r.profile, '', '');
  };

  const switchRiver = (key: string) => {
    if (!key) return;
    setSel({ district: '', local_authority: '', gn_zone: '' });
    setZoneData(null);
    setHistory([]);
    router.push(`/dashboard?river=${encodeURIComponent(key)}`, { scroll: false });
  };

  // Resolve the selected GN zone's assigned station (from the 7 stations of the selected river)
  const cur = zoneData?.current ?? null;
  const assignedStation = cur?.station_id ? stations.find((s) => s.id === cur.station_id) ?? null : null;
  const hasZoneSelected = Boolean(sel.gn_zone && cur);

  const waterLevel = hasZoneSelected && cur?.scaled_depth_meters !== null && cur?.scaled_depth_meters !== undefined
    ? parseFloat(cur.scaled_depth_meters)
    : null;

  const rainfallVal = hasZoneSelected
    ? cur?.rainfall !== null && cur?.rainfall !== undefined
      ? parseFloat(cur.rainfall)
      : zoneData?.forecast?.[0]
        ? Number(zoneData.forecast[0].expected_rainfall_mm)
        : 0
    : landing
      ? Number(landing.forecast.expected_rainfall_mm)
      : null;

  const tempVal = hasZoneSelected && cur?.temperature !== null && cur?.temperature !== undefined
    ? parseFloat(cur.temperature)
    : null;

  const humidityVal = hasZoneSelected && cur?.humidity !== null && cur?.humidity !== undefined
    ? cur.humidity
    : null;

  const criticalCap = cur ? parseFloat(cur.critical_flood_m) || 8 : 8;
  const fillPct = waterLevel !== null ? Math.min(Math.max((waterLevel / criticalCap) * 100, 14), 100) : 14;

  const statusBadge = (() => {
    if (!hasZoneSelected || waterLevel === null || !cur) {
      return { text: 'Select GN Zone below', color: 'text-cyan-300' };
    }
    const alertLvl = cur.alert_flood_m ? parseFloat(cur.alert_flood_m) : Infinity;
    const minor = parseFloat(cur.minor_flood_m);
    const major = parseFloat(cur.major_flood_m);
    const crit = parseFloat(cur.critical_flood_m);
    if (waterLevel >= crit) return { text: '🚨 CRITICAL FLOOD', color: 'text-rose-400' };
    if (waterLevel >= major) return { text: '⚠️ MAJOR FLOOD', color: 'text-orange-400' };
    if (waterLevel >= minor) return { text: '⚠️ MINOR FLOOD', color: 'text-amber-300' };
    if (waterLevel >= alertLvl) return { text: `⚡ ${cur.alert_status || 'ALERT LEVEL'}`, color: 'text-yellow-300' };
    return { text: '✅ NORMAL LEVEL', color: 'text-emerald-400' };
  })();

  const selClass =
    'w-full bg-[#030e24]/85 border border-cyan-400/40 rounded-xl px-3 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-300 transition cursor-pointer disabled:opacity-50';

  const mapLat = assignedStation ? parseFloat(assignedStation.latitude) : activeRiver.latitude;
  const mapLon = assignedStation ? parseFloat(assignedStation.longitude) : activeRiver.longitude;
  const mapTitle = assignedStation ? assignedStation.name : activeRiver.name;
  const mapsEmbedUrl = `https://maps.google.com/maps?q=${mapLat},${mapLon}&z=${mapZoom}&t=${mapMode}&output=embed`;
  const mapsExternalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${mapLat},${mapLon}`)}`;

  const riverQuery = `river=${encodeURIComponent(activeRiver.key)}`;
  const analyticsHref = assignedStation
    ? `/analytics?${riverQuery}&station_id=${assignedStation.id}`
    : `/analytics?${riverQuery}`;

  return (
    <div className="relative min-h-screen text-white overflow-x-hidden flex flex-col">
      <Image src={splashBg} alt="" fill priority className="object-cover object-center fixed inset-0 -z-20" />
      <div
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(2,10,28,0.68) 0%, rgba(4,16,42,0.52) 45%, rgba(2,10,28,0.82) 100%)',
        }}
      />

      {alert && <AlertModal alert={alert} onClose={() => setAlert(null)} />}

      {/* ====== TOP HEADER BAR ====== */}
      <header className="sticky top-0 z-50 border-b border-cyan-400/30 bg-[#04112b]/80 backdrop-blur-md shadow-[0_4px_24px_rgba(0,0,0,0.5)]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <DarkFloodMindLogo />
            <span className="hidden sm:block h-8 w-px bg-cyan-400/35" />
            <div className="hidden sm:block">
              <div className="flex items-center gap-2 text-lg font-extrabold text-cyan-300 leading-tight">
                <span>{activeRiver.name}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200">
                  {stations.length} Stations
                </span>
              </div>
              <p className="text-[11px] text-slate-300">EWS Broadcast Hub &amp; Telemetry Node</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="px-3.5 py-1.5 rounded-full border border-cyan-400/40 bg-slate-900/70 hover:bg-cyan-500/15 text-xs font-semibold text-cyan-300 transition flex items-center gap-1.5"
            >
              <i className="fas fa-user-shield" /> Admin Hub
            </Link>
            {profile ? (
              <>
                <div className="px-3.5 py-1.5 rounded-full border border-emerald-400/50 bg-emerald-950/50 flex items-center gap-2 text-xs">
                  <span className="live-dot" />
                  <span className="text-emerald-300 font-semibold">{profile.full_name}</span>
                </div>
                <button
                  onClick={logout}
                  className="px-3.5 py-1.5 rounded-full border border-cyan-400/40 bg-slate-900/70 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition cursor-pointer flex items-center gap-1.5"
                >
                  <i className="fas fa-sign-out-alt" /> Disconnect
                </button>
              </>
            ) : (
              <div className="px-4 py-1.5 rounded-full border border-amber-400/60 bg-amber-500/10 text-amber-300 text-xs font-semibold flex items-center gap-2 shadow-[0_0_16px_rgba(251,191,36,0.2)]">
                <i className="fas fa-tower-broadcast text-amber-400 animate-pulse" />
                <span>Public Broadcast Flow Only</span>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ====== HERO ROW: FLOOD DETECTION CARD | 3D RIVER ISLAND | DB RIVER SELECTOR CARD ====== */}
      <section className="max-w-[1400px] w-full mx-auto px-4 sm:px-6 pt-4 pb-2 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1.1fr_280px] items-center gap-4">
          <div className="rounded-2xl p-5 sm:p-6 relative overflow-hidden" style={glassCard}>
            <div className="flex items-start gap-4">
              <WaveBadgeIcon size={50} />
              <div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                  <span className="text-white">Flood </span>
                  <span className="text-cyan-400">Detection</span>
                  <span className="text-slate-400 font-light mx-2">|</span>
                  <span className="text-slate-200 font-medium text-xl sm:text-2xl">Real-time</span>
                </h2>
                <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed flex items-start gap-2">
                  <i className="fas fa-shield-alt text-cyan-400 mt-0.5" />
                  <span>
                    Proactive water level monitoring and predictive analytics across {stations.length} gauging stations in the {activeRiver.name} basin.
                  </span>
                </p>
                <div className="flex flex-wrap gap-2 mt-4">
                  {[
                    ['fa-bolt text-amber-400', 'Live Alerts'],
                    ['fa-chart-line text-cyan-400', '4-Day ML Forecast'],
                    ['fa-users text-emerald-400', 'Community Safety'],
                  ].map(([ic, label]) => (
                    <span
                      key={label}
                      className="px-3 py-1 rounded-full bg-[#031029]/80 border border-cyan-400/35 text-[11px] font-medium text-slate-200 flex items-center gap-1.5"
                    >
                      <i className={`fas ${ic}`} /> {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="relative flex items-center justify-center">
            <div className="relative w-full max-w-[520px] h-[230px] sm:h-[260px] float-island flex items-center justify-center">
              <Image
                src={riverIsland}
                alt={`${activeRiver.name} 3D River Basin`}
                fill
                priority
                sizes="(max-width: 1024px) 95vw, 40vw"
                className="object-contain select-none pointer-events-none"
                style={{
                  mixBlendMode: 'lighten',
                  maskImage: 'radial-gradient(ellipse 47% 49% at 50% 50%, #000 62%, transparent 95%)',
                  WebkitMaskImage: 'radial-gradient(ellipse 47% 49% at 50% 50%, #000 62%, transparent 95%)',
                }}
              />
            </div>
          </div>

          {/* Right River Selector Card (driven dynamically by Firestore `rivers` collection) */}
          <div className="rounded-2xl p-4" style={glassCard}>
            <button
              type="button"
              onClick={() => setRiverMenuOpen((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-bold text-slate-200 mb-2.5 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <i className="fas fa-layer-group text-cyan-400" /> Select River
              </span>
              <i className={`fas fa-chevron-${riverMenuOpen ? 'up' : 'down'} text-[10px] text-cyan-400`} />
            </button>

            <div className="px-3 py-2 rounded-xl bg-[#030e24]/85 border border-cyan-400/50 flex items-center justify-between text-xs font-bold text-white mb-2">
              <span className="flex items-center gap-2">
                <i className="fas fa-water text-cyan-400" /> {activeRiver.name}
              </span>
              <span className="text-[10px] font-mono text-cyan-300">{rivers.length} active</span>
            </div>

            {riverMenuOpen && (
              <div className="space-y-1 bg-[#030e24]/75 rounded-xl p-1.5 border border-cyan-400/25">
                {rivers.map((r) => {
                  const active = r.key === activeRiver.key;
                  return (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => switchRiver(r.key)}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 transition cursor-pointer ${
                        active
                          ? 'bg-cyan-500/20 border border-cyan-400/60 text-white font-bold shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span className={`w-3 h-3 rounded-full border flex items-center justify-center ${active ? 'border-cyan-300' : 'border-slate-500'}`}>
                        {active && <span className="w-1.5 h-1.5 rounded-full bg-cyan-300" />}
                      </span>
                      <i className="fas fa-water text-[10px] text-cyan-400/80" />
                      <span>{r.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ====== MAIN WORKSPACE ====== */}
      <main className="max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-4 space-y-6 relative z-10 flex-1">
        {error && (
          <div className="p-3.5 rounded-2xl border bg-rose-950/60 border-rose-500/40 text-rose-300 text-xs font-medium">
            <i className="fas fa-exclamation-circle mr-2" />
            {error}
          </div>
        )}
        {notice && (
          <div
            className={`p-3.5 rounded-2xl border ${
              notice.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-400/45 text-emerald-300'
                : 'bg-rose-950/60 border-rose-400/45 text-rose-300'
            } flex items-center gap-3 text-xs font-medium`}
          >
            <i className={`fas ${notice.type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'} text-base`} />
            <p>{notice.text}</p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-5 items-start">
          {/* LEFT: Auth Panel + Emergency Kit */}
          <div className="space-y-5">
            <AuthPanel profile={profile} locations={locations} onResult={onAuthResult} />

            <div className="rounded-2xl p-4" style={glassCard}>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                <i className="fas fa-first-aid text-rose-400" /> Emergency Preparedness Kit
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-[11px] text-slate-300">
                {[
                  'Keep emergency contacts handy (1990 / 117)',
                  'Prepare sandbags for low-lying entrances',
                  'Charge mobile phones and power banks',
                  'Store drinking water and dry rations',
                  'Know your nearest evacuation centre',
                ].map((t) => (
                  <li key={t} className="flex items-start gap-2">
                    <i className="fas fa-check-circle text-emerald-400 mt-0.5 shrink-0" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* RIGHT: Selector Hierarchy + Station-Specific KPIs + Tools & Map */}
          <div className="space-y-5 min-w-0">
            {/* Step-by-Step Hierarchy: River -> District -> Local Authority -> GN Zone */}
            <section className="rounded-2xl p-5" style={glassCard}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                <div>
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <i className="fas fa-crosshairs text-cyan-400" /> Regional Station Targeting (River → District → Local Authority → GN Zone)
                  </h2>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Select your administrative zone to view water levels from the specific gauging station serving your region.
                  </p>
                </div>
                {cur?.station_name && (
                  <span className="text-[11px] font-mono text-cyan-200 bg-cyan-500/20 border border-cyan-400/50 px-3 py-1 rounded-full font-bold">
                    <i className="fas fa-broadcast-tower text-cyan-300 mr-1.5" />
                    {cur.station_name}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                <select
                  aria-label="Select River"
                  value={activeRiver.key}
                  onChange={(e) => switchRiver(e.target.value)}
                  className={selClass}
                >
                  {rivers.map((r) => (
                    <option key={r.key} value={r.key}>
                      River: {r.name}
                    </option>
                  ))}
                </select>

                <ZoneSelects
                  locations={locations}
                  value={sel}
                  onChange={onSelect}
                  selectClass={selClass}
                  placeholders={['Select District', 'Select Local Authority', 'Select GN Zone']}
                />
              </div>

              {autoLoaded && cur?.station_name && (
                <div className="mt-2.5 text-[10px] font-mono text-emerald-300 bg-emerald-950/40 border border-emerald-500/35 px-3 py-1 rounded-lg w-max">
                  <i className="fas fa-sync-alt mr-1" /> Auto-loaded your registered location ({sel.gn_zone} → {cur.station_name}).
                </div>
              )}
            </section>

            {/* Top 4 Metric Cards — Strictly Scoped to Selected Region's Station */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
              {/* 1. Station Water Level */}
              <div className="rounded-2xl p-4 flex items-center gap-3.5" style={glassCard}>
                <div className="relative w-5 h-16 rounded-b-lg rounded-t-sm border border-cyan-300/75 bg-slate-950/75 overflow-hidden shrink-0 shadow-[0_0_12px_rgba(34,211,238,0.28)]">
                  <div
                    className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-sky-600 via-cyan-400 to-cyan-200 transition-all duration-1000"
                    style={{ height: `${fillPct}%` }}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-300 truncate">
                    {cur?.station_name ?? 'Station Water Level'}
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-white leading-tight mt-0.5">
                    {waterLevel !== null ? (
                      <>
                        {waterLevel.toFixed(2)} <span className="text-lg font-bold">m</span>
                      </>
                    ) : (
                      <span className="text-slate-400 text-xl">-- m</span>
                    )}
                  </div>
                  <div className={`text-[10px] font-semibold mt-1 truncate ${statusBadge.color}`}>
                    {statusBadge.text}
                  </div>
                </div>
              </div>

              {/* 2. Rainfall / 24h Forecast */}
              <div className="rounded-2xl p-4 flex flex-col justify-between" style={glassCard}>
                <div className="flex items-center gap-2.5">
                  <i className="fas fa-cloud-rain text-2xl text-cyan-400 drop-shadow-[0_0_10px_rgba(34,211,238,0.55)]" />
                  <div>
                    <div className="text-[11px] font-medium text-slate-300">
                      {hasZoneSelected ? 'Station Rainfall' : 'Basin 24h Forecast'}
                    </div>
                    <div className="text-2xl font-extrabold text-cyan-300 leading-tight">
                      {rainfallVal !== null ? `${rainfallVal.toFixed(1)} mm` : '-- mm'}
                    </div>
                  </div>
                </div>
                <div className="mt-2 border-b border-cyan-400/40 flex items-end gap-1 h-7 px-0.5">
                  {FORECAST_BARS.map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t-sm bg-gradient-to-t from-sky-600 to-cyan-300"
                      style={{ height: `${h}%`, opacity: 0.5 + i * 0.05 }}
                    />
                  ))}
                </div>
              </div>

              {/* 3. Temperature */}
              <div className="rounded-2xl p-4 flex items-center gap-3.5" style={glassCard}>
                <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
                  <i className="fas fa-temperature-half text-2xl text-cyan-300 drop-shadow-[0_0_8px_rgba(34,211,238,0.65)]" />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-300">Station Temperature</div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-white leading-tight mt-0.5">
                    {tempVal !== null ? (
                      <>
                        {tempVal.toFixed(1)} <span className="text-lg font-normal text-cyan-300">°C</span>
                      </>
                    ) : (
                      <span className="text-slate-400 text-xl">-- °C</span>
                    )}
                  </div>
                </div>
              </div>

              {/* 4. Humidity */}
              <div className="rounded-2xl p-4 flex items-center gap-3.5" style={glassCard}>
                <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
                  <i className="fas fa-droplet text-2xl text-sky-400 drop-shadow-[0_0_8px_rgba(56,189,248,0.65)]" />
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-300">Station Humidity</div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-white leading-tight mt-0.5">
                    {humidityVal !== null ? (
                      <>
                        {Math.round(humidityVal)}
                        <span className="text-xl font-bold text-cyan-300">%</span>
                      </>
                    ) : (
                      <span className="text-slate-400 text-xl">-- %</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom 2-Column Split: [Selected Station Summary + Analysis Tools] | [Google Maps] */}
            <div className="grid grid-cols-1 xl:grid-cols-[1.15fr_1fr] gap-5 items-stretch">
              <div className="space-y-5 flex flex-col justify-between">
                {/* Selected Station Threshold Card */}
                <section className="rounded-2xl p-5" style={glassCard}>
                  <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-2.5">
                    <i className="fas fa-water text-cyan-400" />
                    <span>
                      {cur?.station_name ? `${cur.station_name} — Safety Thresholds` : `${activeRiver.name} — Regional Station Thresholds`}
                    </span>
                  </h2>
                  {cur ? (
                    <div className={`grid ${cur.alert_flood_m ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-3 font-mono text-xs`}>
                      {cur.alert_flood_m && (
                        <div className="bg-[#030e24]/85 border border-sky-400/35 rounded-xl p-3 text-center">
                          <div className="text-[10px] text-slate-400 uppercase">Alert Level</div>
                          <div className="text-base font-black text-sky-300 mt-0.5">{parseFloat(cur.alert_flood_m).toFixed(2)} m</div>
                        </div>
                      )}
                      <div className="bg-[#030e24]/85 border border-yellow-400/35 rounded-xl p-3 text-center">
                        <div className="text-[10px] text-slate-400 uppercase">Minor Flood</div>
                        <div className="text-base font-black text-yellow-300 mt-0.5">{parseFloat(cur.minor_flood_m).toFixed(2)} m</div>
                      </div>
                      <div className="bg-[#030e24]/85 border border-orange-400/35 rounded-xl p-3 text-center">
                        <div className="text-[10px] text-slate-400 uppercase">Major Flood</div>
                        <div className="text-base font-black text-orange-300 mt-0.5">{parseFloat(cur.major_flood_m).toFixed(2)} m</div>
                      </div>
                      <div className="bg-[#030e24]/85 border border-rose-400/35 rounded-xl p-3 text-center">
                        <div className="text-[10px] text-slate-400 uppercase">Critical Level</div>
                        <div className="text-base font-black text-rose-400 mt-0.5">{parseFloat(cur.critical_flood_m).toFixed(2)} m</div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Choose your <strong>District</strong>, <strong>Local Authority</strong>, and <strong>GN Zone</strong> above to display the exact flood thresholds and live gauge reading for your local {activeRiver.name} station.
                    </p>
                  )}
                </section>

                {/* Data Analysis Tools (4 Square Glass Tiles) */}
                <section className="rounded-2xl p-5" style={glassCard}>
                  <h2 className="text-sm font-bold text-white flex items-center gap-2 mb-3.5">
                    <i className="fas fa-chart-simple text-cyan-400" /> Data Analysis Tools
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <Link
                      href={`/historical?${riverQuery}`}
                      className="rounded-xl p-3.5 bg-[#031029]/75 border border-cyan-400/40 hover:border-cyan-300 hover:bg-cyan-500/15 transition flex flex-col items-center text-center gap-2.5 hover-lift"
                    >
                      <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 text-lg">
                        <i className="fas fa-layer-group" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-100 leading-snug">Past Water Level Analysis</span>
                    </Link>

                    <Link
                      href={`/predictions?${riverQuery}`}
                      className="rounded-xl p-3.5 bg-[#031029]/75 border border-cyan-400/40 hover:border-cyan-300 hover:bg-cyan-500/15 transition flex flex-col items-center text-center gap-2.5 hover-lift"
                    >
                      <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 text-lg">
                        <i className="fas fa-cloud-arrow-up" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-100 leading-snug">Future Water Level Prediction</span>
                    </Link>

                    <Link
                      href={analyticsHref}
                      className="rounded-xl p-3.5 bg-[#031029]/75 border border-cyan-400/40 hover:border-cyan-300 hover:bg-cyan-500/15 transition flex flex-col items-center text-center gap-2.5 hover-lift"
                    >
                      <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 text-lg">
                        <i className="fas fa-chart-column" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-100 leading-snug">Station Analytics &amp; Forecast</span>
                    </Link>

                    <Link
                      href={`/water-monitor?${riverQuery}`}
                      className="rounded-xl p-3.5 bg-[#031029]/75 border border-cyan-400/40 hover:border-cyan-300 hover:bg-cyan-500/15 transition flex flex-col items-center text-center gap-2.5 hover-lift"
                    >
                      <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 text-lg">
                        <i className="fas fa-broadcast-tower" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-100 leading-snug">Live Water Monitor</span>
                    </Link>
                  </div>
                </section>
              </div>

              {/* Right Panel: River / Station Google Maps */}
              <section className="rounded-2xl p-4 flex flex-col" style={glassCard}>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <i className="fas fa-location-dot text-rose-400" />
                    <span>{mapTitle} – Google Maps</span>
                  </h2>
                  <a
                    href={mapsExternalUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Open in Google Maps"
                    className="w-7 h-7 rounded-lg bg-slate-900/70 border border-cyan-400/35 flex items-center justify-center text-cyan-300 hover:bg-cyan-500/20 transition text-xs"
                  >
                    <i className="fas fa-arrow-up-right-from-square" />
                  </a>
                </div>

                <div className="relative flex-1 min-h-[250px] rounded-xl overflow-hidden border border-cyan-400/40 bg-slate-950">
                  <iframe
                    title={`${mapTitle} Map`}
                    src={mapsEmbedUrl}
                    className="w-full h-full min-h-[250px] border-0"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />

                  <div className="absolute top-2.5 left-2.5 z-10 flex bg-white/95 rounded-lg p-0.5 shadow-lg text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setMapMode('m')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                        mapMode === 'm' ? 'bg-[#0b76ef] text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Map
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapMode('k')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                        mapMode === 'k' ? 'bg-[#0b76ef] text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Satellite
                    </button>
                  </div>

                  <div className="absolute bottom-2.5 right-2.5 z-10 flex flex-col bg-white/95 rounded-lg overflow-hidden shadow-lg text-slate-800 font-bold text-sm">
                    <button
                      type="button"
                      onClick={() => setMapZoom((z) => Math.min(z + 1, 16))}
                      className="w-7 h-7 hover:bg-slate-100 border-b border-slate-200 cursor-pointer"
                      aria-label="Zoom in"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapZoom((z) => Math.max(z - 1, 7))}
                      className="w-7 h-7 hover:bg-slate-100 cursor-pointer"
                      aria-label="Zoom out"
                    >
                      −
                    </button>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>

        {/* ====== DETAILED 4-DAY FORECAST & 7-DAY TREND (for selected GN zone's station) ====== */}
        {zoneData && zoneData.forecast.length > 0 && (
          <section className="rounded-2xl p-5 space-y-4" style={glassCard}>
            <div className="flex items-center gap-2">
              <i className="fas fa-chart-line text-cyan-400 text-sm" />
              <h2 className="text-xs font-bold font-mono uppercase tracking-wider text-slate-200">
                Hydro-Meteorological Predictive Models ({cur?.station_name ?? activeRiver.name})
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {zoneData.forecast.map((d) => (
                <div key={d.forecast_date} className="bg-[#030e24]/80 border border-cyan-400/30 p-3.5 rounded-xl text-center">
                  <div className="text-[10px] font-mono text-cyan-300 mb-1">{d.forecast_date}</div>
                  <div className="text-[9px] uppercase font-mono tracking-wider text-slate-400">Rainfall Vol</div>
                  <div className="text-lg font-black text-teal-300 font-mono">{Number(d.expected_rainfall_mm).toFixed(1)} mm</div>
                  <div className="text-[10px] text-slate-300 mt-1 font-mono">
                    H: {d.expected_humidity}% | T: {d.expected_temp_c}°C
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {history.length > 0 && (
          <section className="rounded-2xl p-5 space-y-4" style={glassCard}>
            <div className="flex items-center gap-2">
              <i className="fas fa-chart-bar text-cyan-400 text-sm" />
              <h2 className="text-xs font-bold font-mono uppercase tracking-wider text-slate-200">
                Past 7 Days Water Level Trends ({cur?.station_name})
              </h2>
            </div>
            <div className="relative w-full overflow-hidden h-[190px]">
              <Line
                data={{
                  labels: history.map((d) =>
                    new Date(d.recorded_at.replace(' ', 'T')).toLocaleString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                  ),
                  datasets: [
                    {
                      label: 'Water Level (m)',
                      data: history.map((d) => parseFloat(d.scaled_depth_meters)),
                      borderColor: '#22d3ee',
                      backgroundColor: 'rgba(34,211,238,0.15)',
                      fill: true,
                      tension: 0.3,
                      pointRadius: 2,
                      borderWidth: 2,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: {
                    y: { beginAtZero: true, grid: { color: '#1e293b' }, ticks: { color: '#94a3b8', font: { size: 9 } } },
                    x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 8 }, maxTicksLimit: 8 } },
                  },
                  plugins: { legend: { display: false } },
                }}
              />
            </div>
          </section>
        )}

        {/* ====== BASIN CRITICAL THRESHOLD MAPPING CHART (Scoped to Selected River's Stations) ====== */}
        <section className="rounded-2xl p-5 space-y-2" style={glassCard}>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <i className="fas fa-chart-pie text-cyan-400 text-sm" />
              <h2 className="text-sm font-bold font-mono uppercase tracking-wider text-white">
                {activeRiver.name} — Basin Critical Threshold Mapping ({stations.length} Stations)
              </h2>
            </div>
            {assignedStation && (
              <span className="text-[10px] font-mono text-emerald-300">
                Highlighted station: {assignedStation.name}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-300">
            Live monitoring channels comparing {activeRiver.name} gauging stations against safety tolerance configurations.
          </p>
          <div className="relative w-full overflow-hidden h-[320px] pt-3">
            <Chart
              type="bar"
              data={{
                labels: stations.map((s) => s.name),
                datasets: [
                  {
                    type: 'bar',
                    label: 'Current Gauge Level (m)',
                    data: stations.map((s) => parseFloat(s.current_water_level)),
                    backgroundColor: stations.map((s) =>
                      assignedStation && s.id === assignedStation.id ? '#22d3ee' : '#0ea5e9',
                    ),
                    order: 1,
                    borderRadius: 6,
                  },
                  {
                    type: 'line',
                    label: 'Minor Threat (m)',
                    data: stations.map((s) => parseFloat(s.minor_flood_m)),
                    borderColor: '#eab308',
                    pointRadius: 4,
                    borderWidth: 2,
                  },
                  {
                    type: 'line',
                    label: 'Major Threat (m)',
                    data: stations.map((s) => parseFloat(s.major_flood_m)),
                    borderColor: '#f97316',
                    pointRadius: 4,
                    borderWidth: 2,
                  },
                  {
                    type: 'line',
                    label: 'Critical Threshold (m)',
                    data: stations.map((s) => parseFloat(s.critical_flood_m)),
                    borderColor: '#ef4444',
                    pointRadius: 4,
                    borderWidth: 2,
                  },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  y: { beginAtZero: true, grid: { color: 'rgba(30,41,59,0.5)' }, ticks: { color: '#94a3b8', font: { family: 'monospace' } } },
                  x: { grid: { display: false }, ticks: { color: '#cbd5e1' } },
                },
                plugins: { legend: { labels: { color: '#e2e8f0', font: { size: 11 } } } },
              }}
            />
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#020818]" />}>
      <DashboardContent />
    </Suspense>
  );
}
