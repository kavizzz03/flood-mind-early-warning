'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import BasinAlertBanner from '@/components/BasinAlertBanner';
import Footer from '@/components/Footer';
import LazySection, { LazyCardSkeleton } from '@/components/LazySection';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import { type ZoneSelection } from '@/components/ZoneSelects';
import AlertModal, { evaluateAlert, type FloodAlert } from '@/components/AlertModal';
import { api } from '@/lib/api';
import { KELANI_ZONES } from '@/lib/kelaniZones';
import type {
  ForecastDay,
  HistoryPoint,
  Profile,
  StationInfo,
  StationPredictionNode,
  Zone,
  ZoneCurrent,
  ZoneData,
} from '@/lib/types';

const StationMapCard = dynamic(() => import('@/components/StationMapCard'), {
  ssr: false,
  loading: () => <LazyCardSkeleton minHeight={360} />,
});

const PredictiveModelsCard = dynamic(() => import('@/components/PredictiveModelsCard'), {
  ssr: false,
  loading: () => <LazyCardSkeleton minHeight={172} />,
});

const PastTrendCard = dynamic(() => import('@/components/PastTrendCard'), {
  ssr: false,
  loading: () => <LazyCardSkeleton minHeight={380} />,
});

const BasinMappingCard = dynamic(() => import('@/components/BasinMappingCard'), {
  ssr: false,
  loading: () => <LazyCardSkeleton minHeight={380} />,
});

const ChartExpandModal = dynamic(() => import('@/components/ChartExpandModal'), {
  ssr: false,
});

const AuthModal = dynamic(() => import('@/components/AuthModal'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E1D6] p-6 space-y-4 animate-pulse">
        <div className="h-5 w-40 rounded bg-[#E9E4D8]" />
        <div className="h-3 w-64 rounded bg-[#F1EDE4]" />
        <div className="h-10 w-full rounded-xl bg-[#FAF8F4]" />
      </div>
    </div>
  ),
});

function formatTimeHHMM(date: Date): string {
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Colombo',
  });
}

function buildStationFallbackZoneData(
  station: StationInfo,
  preds: StationPredictionNode[]
): ZoneData {
  const predNode = preds.find((p) => p.id === station.id);
  const current: ZoneCurrent = {
    district: '',
    local_authority: '',
    gn_zone: '',
    station_id: station.id,
    station_name: station.name,
    scaled_depth_meters: station.current_water_level ?? null,
    rainfall: predNode ? predNode.current.rainfall.toFixed(2) : null,
    humidity: predNode?.current.humidity ?? null,
    temperature:
      predNode?.current.temperature !== null && predNode?.current.temperature !== undefined
        ? predNode.current.temperature.toFixed(1)
        : null,
    recorded_at: station.recorded_at ?? predNode?.current.recorded_at ?? null,
    minor_flood_m: station.minor_flood_m,
    major_flood_m: station.major_flood_m,
    critical_flood_m: station.critical_flood_m,
  };

  const forecast: ForecastDay[] = (predNode?.predictions ?? []).slice(0, 4).map((p) => ({
    forecast_date: p.prediction_date,
    expected_rainfall_mm: p.predicted_rainfall,
    expected_temp_c: predNode?.current.temperature ?? 28.0,
    expected_humidity: predNode?.current.humidity ?? 82,
    is_predicted_fallback: true,
  }));

  return { current, forecast };
}

function DashboardContent() {
  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();

  const pageShellRef = useRef<HTMLDivElement | null>(null);
  const prefetchedAuthRef = useRef(false);

  const [locations, setLocations] = useState<Zone[]>(KELANI_ZONES);
  const [basinStations, setBasinStations] = useState<StationInfo[]>([]);
  const [stationsLoadedKey, setStationsLoadedKey] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sel, setSel] = useState<ZoneSelection>({ district: '', local_authority: '', gn_zone: '' });
  const [zoneData, setZoneData] = useState<ZoneData | null>(null);
  const [alert, setAlert] = useState<FloodAlert | null>(null);
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [autoLoaded, setAutoLoaded] = useState(false);
  const [error, setError] = useState('');
  const [zonePickerOpen, setZonePickerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('');
  const [chartModal, setChartModal] = useState<{
    mode: 'trend' | 'basin';
    history: HistoryPoint[];
    stations: StationInfo[];
  } | null>(null);

  const anyModalOpen = authModalOpen || Boolean(chartModal);

  const prefetchAuthBundle = useCallback(() => {
    if (prefetchedAuthRef.current) return;
    prefetchedAuthRef.current = true;
    void import('@/components/AuthModal');
    void import('@/lib/firebase');
  }, []);

  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => prefetchAuthBundle());
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetchAuthBundle, 2000);
    return () => window.clearTimeout(timer);
  }, [prefetchAuthBundle]);

  useEffect(() => {
    const el = pageShellRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (!el) return;
    el.inert = anyModalOpen;
  }, [anyModalOpen]);

  const loadZone = useCallback(async (gn: string, rKey: string, district = '', localAuthority = '') => {
    try {
      const data = await api.zoneData(gn, rKey, district, localAuthority);
      setZoneData(data);
      setLastUpdatedLabel(formatTimeHHMM(new Date()));
      if (data.current) {
        const a = evaluateAlert(data.current);
        if (a) setAlert((prev) => prev ?? a);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('Backend 503:')) {
        setError(msg.replace('Backend 503: ', ''));
      } else {
        setError('Could not load zone telemetry.');
      }
    }
  }, []);

  // Load all data for the newly selected river (locations, stations, profile, predictions fallback)
  useEffect(() => {
    const rKey = selectedRiverId;
    if (!rKey) return;
    let active = true;
    let locsError: unknown = null;

    Promise.all([
      api.locations(rKey).catch((err: unknown) => {
        locsError = err;
        return [] as Zone[];
      }),
      api.stations(rKey),
      api.me(),
      api.predictions(rKey).catch(() => [] as StationPredictionNode[]),
    ])
      .then(([fetchedLocs, stationsList, me, predsList]) => {
        if (!active) return;
        const locs = fetchedLocs.length > 0 ? fetchedLocs : rKey === 'kelani' ? KELANI_ZONES : [];
        if (locsError) {
          const msg = locsError instanceof Error ? locsError.message : '';
          if (msg.startsWith('Backend 503:')) {
            setError(msg.replace('Backend 503: ', ''));
          } else {
            setError('');
          }
        } else {
          setError('');
        }
        setLocations(locs);
        setBasinStations(stationsList);
        setStationsLoadedKey(rKey);
        setProfile(me.profile);
        setLastUpdatedLabel(formatTimeHHMM(new Date()));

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

        // Automatically bind the first zone of the selected river so the full dashboard switches immediately
        if (locs.length > 0) {
          const first = locs[0];
          setSel({
            district: first.district,
            local_authority: first.local_authority,
            gn_zone: first.gn_zone,
          });
          setAutoLoaded(false);
          loadZone(first.gn_zone, rKey);
          return;
        }

        // If stations exist for this river without GN zones configured yet, synthesize station-level view
        setSel({ district: '', local_authority: '', gn_zone: '' });
        setAutoLoaded(false);
        if (stationsList.length > 0) {
          const fallbackData = buildStationFallbackZoneData(stationsList[0], predsList);
          setZoneData(fallbackData);
          if (fallbackData.current) {
            const a = evaluateAlert(fallbackData.current);
            if (a) setAlert(a);
          }
        } else {
          setZoneData(null);
        }
      })
      .catch(() => {
        if (active) {
          setStationsLoadedKey(rKey);
          setError('Cannot reach the Python FastAPI backend (port 8000). Start the backend and refresh.');
        }
      });

    return () => {
      active = false;
    };
  }, [selectedRiverId, loadZone]);

  // Live 30-second refresh for basin stations and active zone
  useEffect(() => {
    const rKey = selectedRiverId;
    if (!rKey) return;
    const timer = window.setInterval(() => {
      api
        .stations(rKey)
        .then((rows) => {
          setBasinStations(rows);
          setLastUpdatedLabel(formatTimeHHMM(new Date()));
        })
        .catch(() => { });

      if (sel.gn_zone) {
        api
          .zoneData(sel.gn_zone, rKey)
          .then((data) => setZoneData(data))
          .catch(() => { });
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [selectedRiverId, sel.gn_zone]);

  const onSelect = (v: ZoneSelection) => {
    setSel(v);
    setAutoLoaded(false);
    setAlert(null);
    if (v.gn_zone && selectedRiverId) {
      loadZone(v.gn_zone, selectedRiverId);
    } else if (basinStations.length > 0) {
      setZoneData(buildStationFallbackZoneData(basinStations[0], []));
    } else {
      setZoneData(null);
    }
  };

  const handleSelectStation = useCallback(
    (station: StationInfo) => {
      setAlert(null);
      const matchingZone = locations.find((z) => z.station_id === station.id);
      if (matchingZone && selectedRiverId) {
        setSel({
          district: matchingZone.district,
          local_authority: matchingZone.local_authority,
          gn_zone: matchingZone.gn_zone,
        });
        setAutoLoaded(false);
        loadZone(matchingZone.gn_zone, selectedRiverId);
      } else {
        setSel({ district: '', local_authority: '', gn_zone: '' });
        setAutoLoaded(false);
        setZoneData(buildStationFallbackZoneData(station, []));
      }
    },
    [locations, loadZone, selectedRiverId]
  );

  const onAuthResult = (p: Profile | null, message: string, type: 'success' | 'error' | '') => {
    setProfile(p);
    setNotice(message && type ? { text: message, type } : null);
    if (p && selectedRiverId && locations.some((z) => z.gn_zone === p.gn_zone)) {
      setSel({ district: p.district, local_authority: p.local_authority, gn_zone: p.gn_zone });
      setAutoLoaded(true);
      setAlert(null);
      loadZone(p.gn_zone, selectedRiverId);
    }
  };

  const logout = async () => {
    const r = await api.auth('logout');
    onAuthResult(r.profile, '', '');
  };

  const handleRiverSelect = useCallback(
    (nextId: string) => {
      if (!nextId || nextId === selectedRiverId) return;
      setAlert(null);
      setError('');
      setSel({ district: '', local_authority: '', gn_zone: '' });
      setZoneData(null);
      setBasinStations([]);
      setAutoLoaded(false);
      setZonePickerOpen(false);
      setSelectedRiverId(nextId);
    },
    [selectedRiverId, setSelectedRiverId]
  );

  const openAuthModal = () => {
    prefetchAuthBundle();
    setAuthModalOpen(true);
  };

  const scrollToBasin = () => {
    document.getElementById('basin-mapping')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const riverLoading = stationsLoadedKey !== selectedRiverId;
  const activeStations = riverLoading ? [] : basinStations;
  const cur = riverLoading ? null : zoneData?.current ?? null;
  const activeForecast = useMemo(
    () => (riverLoading ? [] : zoneData?.forecast ?? []),
    [riverLoading, zoneData?.forecast]
  );
  const assignedStationId = cur?.station_id ?? null;
  const hasTelemetry = Boolean(cur && cur.station_id !== null);

  const waterLevel =
    hasTelemetry && cur?.scaled_depth_meters !== null && cur?.scaled_depth_meters !== undefined
      ? parseFloat(cur.scaled_depth_meters)
      : null;

  const rainfallVal = hasTelemetry
    ? cur?.rainfall !== null && cur?.rainfall !== undefined
      ? parseFloat(cur.rainfall)
      : activeForecast[0]
        ? Number(activeForecast[0].expected_rainfall_mm)
        : 0
    : null;

  const tempVal =
    hasTelemetry && cur?.temperature !== null && cur?.temperature !== undefined
      ? parseFloat(cur.temperature)
      : null;

  const humidityVal =
    hasTelemetry && cur?.humidity !== null && cur?.humidity !== undefined
      ? cur.humidity
      : null;

  const minorM = cur ? parseFloat(cur.minor_flood_m) || 0 : 0;
  const majorM = cur ? parseFloat(cur.major_flood_m) || 0 : 0;
  const criticalM = cur ? parseFloat(cur.critical_flood_m) || 8 : 8;
  const fillPct = waterLevel !== null ? Math.min(Math.max((waterLevel / (criticalM || 8)) * 100, 10), 100) : 10;

  const statusMeta = (() => {
    if (!hasTelemetry || waterLevel === null || !cur) {
      return {
        text: activeStations.length === 0 && !riverLoading ? 'No stations active' : 'Awaiting station data',
        pill: 'bg-[#F5F2EB] text-[#6B7280] border-[#E6E1D6]',
        bar: 'bg-[#9CA3AF]',
      };
    }
    if (criticalM > 0 && waterLevel >= criticalM) {
      return { text: 'Critical Flood', pill: 'bg-[#FDF2F2] text-[#991B1B] border-[#E5989B]', bar: 'bg-[#C82333]' };
    }
    if (majorM > 0 && waterLevel >= majorM) {
      return { text: 'Major Flood', pill: 'bg-[#FFF5EB] text-[#9A3412] border-[#F5B076]', bar: 'bg-[#EA580C]' };
    }
    if (minorM > 0 && waterLevel >= minorM) {
      return { text: 'Minor Flood', pill: 'bg-[#FFFBEB] text-[#92400E] border-[#FCD34D]', bar: 'bg-[#D97706]' };
    }
    return { text: 'Normal Level', pill: 'bg-[#F0F7F4] text-[#14532D] border-[#B7DEC9]', bar: 'bg-[#0E5A64]' };
  })();

  // Dynamic rainfall sparkline bars derived from current + forecast rainfall
  const rainfallSparkBars = useMemo(() => {
    const raw = [
      rainfallVal ?? 0,
      ...activeForecast.map((f) => Number(f.expected_rainfall_mm) || 0),
    ];
    if (raw.every((v) => v <= 0)) return [16, 16, 16, 16, 16];
    const maxVal = Math.max(...raw, 1);
    return raw.map((v) => Math.max(18, Math.round((v / maxVal) * 100)));
  }, [activeForecast, rainfallVal]);

  return (
    <>
      <div
        ref={pageShellRef}
        aria-hidden={anyModalOpen || undefined}
        className="min-h-dvh bg-[#FAF8F4] text-[#111827] flex flex-col overflow-x-hidden"
      >
        {alert && <AlertModal alert={alert} onClose={() => setAlert(null)} />}

        {/* Tier 1: Primary Navigation Bar (Admin Hub removed) */}
        <AppHeader
          selectedRiverId={selectedRiverId}
          assignedStationId={assignedStationId}
          profile={profile}
          onOpenAuth={openAuthModal}
          onPrefetchAuth={prefetchAuthBundle}
          onLogout={logout}
          onOpenZonePicker={() => setZonePickerOpen(true)}
        />

        {/* Tier 2: MY ZONE + River Switcher + Live Status Strip */}
        <ZoneContextBar
          rivers={rivers}
          selectedRiverId={selectedRiverId}
          activeRiver={activeRiver}
          onRiverChange={handleRiverSelect}
          sel={sel}
          locations={locations}
          onZoneChange={onSelect}
          assignedStationId={assignedStationId}
          assignedStationName={cur?.station_name ?? null}
          autoLoaded={autoLoaded}
          lastUpdatedLabel={lastUpdatedLabel}
          zonePickerOpen={zonePickerOpen}
          onToggleZonePicker={(open) => setZonePickerOpen((prev) => (open !== undefined ? open : !prev))}
        />

        {/* Main Workspace */}
        <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
          {/* Tier 3: Contextual Basin Alert Banner */}
          <BasinAlertBanner
            riverName={activeRiver.name}
            stations={activeStations}
            assignedStationId={assignedStationId}
            loading={riverLoading}
            onSeeBasin={scrollToBasin}
          />

          {error && (
            <div className="p-3.5 rounded-2xl border bg-[#FDF2F2] border-[#E5989B] text-[#7F1D1D] text-xs font-medium flex items-center gap-2">
              <i className="fas fa-exclamation-circle" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              className={`p-3.5 rounded-2xl border flex items-center gap-3 text-xs font-medium ${notice.type === 'success'
                ? 'bg-[#F0F7F4] border-[#B7DEC9] text-[#14532D]'
                : 'bg-[#FDF2F2] border-[#E5989B] text-[#7F1D1D]'
                }`}
            >
              <i className={`fas ${notice.type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'} text-base`} />
              <p>{notice.text}</p>
            </div>
          )}

          {/* Row 1: Four Live Telemetry KPI Cards */}
          <section aria-label="Live station metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Station Water Level */}
            <div className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 flex items-center gap-4">
              <div className="relative w-4 h-16 rounded-full border border-[#D8D1C2] bg-[#FAF8F4] overflow-hidden shrink-0">
                <div
                  className={`absolute bottom-0 left-0 right-0 transition-all duration-700 ${statusMeta.bar}`}
                  style={{ height: `${fillPct}%` }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Water Level
                  </span>
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusMeta.pill}`}>
                    {statusMeta.text}
                  </span>
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#111827] leading-tight mt-1 tabular-nums">
                  {waterLevel !== null ? (
                    <>
                      {waterLevel.toFixed(2)} <span className="text-base font-semibold text-[#6B7280]">m</span>
                    </>
                  ) : (
                    <span className="text-[#9CA3AF] text-xl">-- m</span>
                  )}
                </div>
                <div className="text-[11px] text-[#6B7280] mt-0.5 truncate">
                  {cur?.station_name ?? activeRiver.name}
                </div>
              </div>
            </div>

            {/* 2. Station Rainfall */}
            <div className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Station Rainfall
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#0E5A64] leading-tight mt-1 tabular-nums">
                    {rainfallVal !== null ? (
                      <>
                        {rainfallVal.toFixed(1)} <span className="text-base font-semibold text-[#6B7280]">mm</span>
                      </>
                    ) : (
                      <span className="text-[#9CA3AF] text-xl">-- mm</span>
                    )}
                  </div>
                </div>
                <div className="w-9 h-9 rounded-xl bg-[#E8F2F3] text-[#0E5A64] flex items-center justify-center shrink-0">
                  <i className="fas fa-cloud-rain text-base" />
                </div>
              </div>
              <div className="border-b border-[#E6E1D6] flex items-end gap-1.5 h-6 px-0.5" aria-hidden="true">
                {rainfallSparkBars.map((h, i) => (
                  <div
                    key={i}
                    className={`flex-1 rounded-t-sm transition-all duration-500 ${i === 0 ? 'bg-[#0E5A64]' : 'bg-[#7CB3BC]'
                      }`}
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </div>

            {/* 3. Station Temperature */}
            <div className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center shrink-0">
                <i className="fas fa-temperature-half text-xl text-[#D97706]" />
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Temperature
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#111827] leading-tight mt-0.5 tabular-nums">
                  {tempVal !== null ? (
                    <>
                      {tempVal.toFixed(1)} <span className="text-base font-semibold text-[#6B7280]">°C</span>
                    </>
                  ) : (
                    <span className="text-[#9CA3AF] text-xl">-- °C</span>
                  )}
                </div>
                <div className="text-[11px] text-[#6B7280] mt-0.5">Surface weather</div>
              </div>
            </div>

            {/* 4. Station Humidity */}
            <div className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#E8F2F3] border border-[#BFE0E4] flex items-center justify-center shrink-0">
                <i className="fas fa-droplet text-xl text-[#0E5A64]" />
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Relative Humidity
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#111827] leading-tight mt-0.5 tabular-nums">
                  {humidityVal !== null ? (
                    <>
                      {Math.round(humidityVal)}
                      <span className="text-base font-semibold text-[#6B7280] ml-0.5">%</span>
                    </>
                  ) : (
                    <span className="text-[#9CA3AF] text-xl">-- %</span>
                  )}
                </div>
                <div className="text-[11px] text-[#6B7280] mt-0.5">Station sensor</div>
              </div>
            </div>
          </section>

          {/* Row 2: Thresholds + Forecast (Left) | Interactive Station/River Map (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-5 items-stretch">
            <div className="space-y-5 flex flex-col justify-between min-w-0">
              {/* Safety Thresholds Card */}
              <section className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="text-sm font-bold text-[#111827] flex items-center gap-2 min-w-0 break-words">
                    <i className="fas fa-sliders-h text-[#0E5A64] shrink-0" />
                    <span className="break-words">
                      {cur?.station_name ? `${cur.station_name} — Safety Thresholds` : `${activeRiver.name} — Safety Thresholds`}
                    </span>
                  </h2>
                  {waterLevel !== null && (
                    <span className="text-xs font-mono font-bold text-[#0E5A64] tabular-nums">
                      Current: {waterLevel.toFixed(2)} m
                    </span>
                  )}
                </div>

                {cur ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 font-mono text-xs">
                      <div className="bg-[#FFFBEB] border border-[#FCD34D] rounded-xl p-2.5 sm:p-3 text-center">
                        <div className="text-xs sm:text-[10px] font-bold text-[#92400E] uppercase">Minor Flood</div>
                        <div className="text-sm sm:text-base font-extrabold text-[#B45309] mt-0.5 tabular-nums">
                          {minorM.toFixed(2)} m
                        </div>
                      </div>
                      <div className="bg-[#FFF5EB] border border-[#F5B076] rounded-xl p-2.5 sm:p-3 text-center">
                        <div className="text-xs sm:text-[10px] font-bold text-[#9A3412] uppercase">Major Flood</div>
                        <div className="text-sm sm:text-base font-extrabold text-[#C2410C] mt-0.5 tabular-nums">
                          {majorM.toFixed(2)} m
                        </div>
                      </div>
                      <div className="bg-[#FDF2F2] border border-[#E5989B] rounded-xl p-2.5 sm:p-3 text-center">
                        <div className="text-xs sm:text-[10px] font-bold text-[#7F1D1D] uppercase">Critical Level</div>
                        <div className="text-sm sm:text-base font-extrabold text-[#B91C1C] mt-0.5 tabular-nums">
                          {criticalM.toFixed(2)} m
                        </div>
                      </div>
                    </div>

                    {/* Visual Level Progress Bar */}
                    <div className="space-y-1">
                      <div className="w-full h-2.5 rounded-full bg-[#F5F2EB] border border-[#E6E1D6] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-700 ${statusMeta.bar}`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] font-mono text-[#6B7280]">
                        <span>0.00 m baseline</span>
                        <span>Critical cap {criticalM.toFixed(2)} m</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 text-xs text-[#6B7280]">
                    {activeStations.length === 0 && !riverLoading
                      ? `No gauging stations configured for ${activeRiver.name} yet.`
                      : `Use "Change zone" above to select your Grama Niladhari zone in ${activeRiver.name}.`}
                  </div>
                )}
              </section>

              {/* 4-Day Hydro-Meteorological Forecast */}
              <LazySection minHeight={172}>
                <PredictiveModelsCard
                  key={`forecast-${selectedRiverId}`}
                  titleLabel={cur?.station_name ?? activeRiver.name}
                  forecast={activeForecast}
                />
              </LazySection>
            </div>

            {/* Right Panel: Interactive River / Station Map */}
            <LazySection minHeight={360} className="h-full">
              <StationMapCard
                riverKey={selectedRiverId}
                riverName={activeRiver.name}
                riverLat={activeRiver.latitude}
                riverLon={activeRiver.longitude}
                stationId={assignedStationId}
                onSelectStation={handleSelectStation}
              />
            </LazySection>
          </div>

          {/* Row 3: Water Level Trends | Basin Critical Threshold Mapping */}
          <div id="basin-mapping" className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch scroll-mt-20">
            <LazySection minHeight={380} className="h-full">
              <PastTrendCard
                key={`trend-${selectedRiverId}-${assignedStationId ?? 'none'}`}
                riverName={activeRiver.name}
                stationId={assignedStationId}
                stationName={cur?.station_name ?? null}
                minorFloodM={cur ? minorM : null}
                majorFloodM={cur ? majorM : null}
                criticalFloodM={cur ? criticalM : null}
                onExpand={(loadedHistory) =>
                  setChartModal({ mode: 'trend', history: loadedHistory, stations: [] })
                }
              />
            </LazySection>

            <LazySection minHeight={380} className="h-full">
              <BasinMappingCard
                key={`basin-${selectedRiverId}`}
                riverKey={selectedRiverId}
                riverName={activeRiver.name}
                assignedStationId={assignedStationId}
                onExpand={(loadedStations) =>
                  setChartModal({ mode: 'basin', history: [], stations: loadedStations })
                }
              />
            </LazySection>
          </div>

          {/* Row 4: Emergency Preparedness Kit */}
          <section className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#111827] flex items-center gap-2">
              <i className="fas fa-first-aid text-[#C82333]" /> Emergency Preparedness Checklist
            </h3>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#4B5563]">
              {[
                'Keep emergency contacts handy (1990 / 117)',
                'Prepare sandbags for low-lying entrances',
                'Charge mobile phones and power banks',
                'Store drinking water and dry rations',
                'Know your nearest evacuation centre',
              ].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <i className="fas fa-check-circle text-[#0E5A64] shrink-0" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </section>
        </main>

        <Footer />
      </div>

      {/* Subscriber Auth / Profile Modal */}
      {authModalOpen && (
        <AuthModal
          open={authModalOpen}
          profile={profile}
          locations={locations}
          onClose={() => setAuthModalOpen(false)}
          onResult={onAuthResult}
        />
      )}

      {/* Expanded Chart + Data Table Modal */}
      {chartModal && (
        <ChartExpandModal
          mode={chartModal.mode}
          riverKey={selectedRiverId}
          riverName={activeRiver.name}
          stationId={assignedStationId}
          stationName={cur?.station_name ?? null}
          minorFloodM={cur ? minorM : null}
          majorFloodM={cur ? majorM : null}
          criticalFloodM={cur ? criticalM : null}
          initialHistory={chartModal.history}
          initialStations={chartModal.stations}
          onClose={() => setChartModal(null)}
        />
      )}
    </>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F4]" />}>
      <RiverProvider>
        <DashboardContent />
      </RiverProvider>
    </Suspense>
  );
}
