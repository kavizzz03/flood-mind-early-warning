'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import BasinAlertBanner from '@/components/BasinAlertBanner';
import SafetyThresholdsCard from '@/components/SafetyThresholdsCard';
import TelemetryCardBackdrop from '@/components/TelemetryCardBackdrop';
import Footer from '@/components/Footer';
import LazySection, { LazyCardSkeleton, PageShellSkeleton } from '@/components/LazySection';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import { type ZoneSelection } from '@/components/ZoneSelects';
import AlertModal, { evaluateAlert, type FloodAlert } from '@/components/AlertModal';
import { MODAL_STATE_KEY } from '@/components/LanguageContext';
import { api } from '@/lib/api';
import { KELANI_ZONES } from '@/lib/kelaniZones';
import { formatDecimal, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';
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
  const locale = useLocale();
  const tRead = useTranslations('readings');
  const tKit = useTranslations('emergencyKit');
  const tErr = useTranslations('errors');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();

  const pageShellRef = useRef<HTMLDivElement | null>(null);
  const prefetchedAuthRef = useRef(false);

  const [locations, setLocations] = useState<Zone[]>(KELANI_ZONES);
  const [basinStations, setBasinStations] = useState<StationInfo[]>([]);
  const [stationsLoadedKey, setStationsLoadedKey] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sel, setSel] = useState<ZoneSelection>({ district: '', local_authority: '', gn_zone: '' });
  const [zoneData, setZoneData] = useState<ZoneData | null>(null);
  const [alertState, setAlertState] = useState<{ queue: FloodAlert[]; total: number }>({ queue: [], total: 0 });
  const enqueueAlert = useCallback((next: FloodAlert) => {
    setAlertState((prev) => {
      if (prev.queue.some((a) => a.stationName === next.stationName && a.severity === next.severity)) return prev;
      const queue = [...prev.queue, next];
      return { queue, total: Math.max(prev.total, queue.length) };
    });
  }, []);
  const clearAlerts = useCallback(() => setAlertState({ queue: [], total: 0 }), []);
  const dismissCurrentAlert = useCallback(() => {
    setAlertState((prev) => {
      const rest = prev.queue.slice(1);
      return rest.length === 0 ? { queue: [], total: 0 } : { queue: rest, total: prev.total };
    });
  }, []);
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [autoLoaded, setAutoLoaded] = useState(false);
  const [error, setError] = useState('');
  const [zonePickerOpen, setZonePickerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const tErrRef = useRef(tErr);
  useEffect(() => {
    tErrRef.current = tErr;
  }, [tErr]);
  const lastUpdatedLabel = useMemo(
    () => (lastUpdatedAt ? formatTimeHHMM(lastUpdatedAt, locale) : ''),
    [lastUpdatedAt, locale]
  );
  const [chartModal, setChartModal] = useState<{
    mode: 'trend' | 'basin';
    history: HistoryPoint[];
    stations: StationInfo[];
  } | null>(null);
  const [stationHistoryMap, setStationHistoryMap] = useState<Record<number, HistoryPoint[]>>({});

  const handleHistoryLoaded = useCallback((stId: number, rows: HistoryPoint[]) => {
    setStationHistoryMap((prev) => ({ ...prev, [stId]: rows }));
  }, []);

  const anyModalOpen = authModalOpen || Boolean(chartModal) || alertState.queue.length > 0;

  // Restore open modal state across locale switches
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(MODAL_STATE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { authModalOpen?: boolean; chartMode?: 'trend' | 'basin' | null; zonePickerOpen?: boolean };
      // Restoring persisted modal state after a locale switch is an intentional one-time sync from sessionStorage.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved.authModalOpen) setAuthModalOpen(true);
      if (saved.zonePickerOpen) setZonePickerOpen(true);
      if (saved.chartMode === 'trend' || saved.chartMode === 'basin') {
        setChartModal({ mode: saved.chartMode, history: [], stations: [] });
      }
    } catch {
      /* ignore */
    }
  }, [enqueueAlert]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        MODAL_STATE_KEY,
        JSON.stringify({
          authModalOpen,
          zonePickerOpen,
          chartMode: chartModal?.mode ?? null,
        })
      );
    } catch {
      /* ignore */
    }
  }, [authModalOpen, zonePickerOpen, chartModal?.mode]);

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
      setLastUpdatedAt(new Date());
      setRefreshFailed(false);
      if (data.current) {
        const a = evaluateAlert(data.current, rKey);
        if (a) enqueueAlert(a);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('Backend 503:')) {
        setError(msg.replace('Backend 503: ', ''));
      } else {
        setError(tErrRef.current('zoneTelemetryFailed'));
      }
    }
  }, [enqueueAlert]);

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
        setLastUpdatedAt(new Date());
        setRefreshFailed(false);

        // Preserve user's previously chosen zone for this river across locale switches
        try {
          const savedZoneRaw = window.sessionStorage.getItem(`floodmind_zone_${rKey}`);
          if (savedZoneRaw) {
            const savedZone = JSON.parse(savedZoneRaw) as ZoneSelection;
            if (savedZone.gn_zone && locs.some((z) => z.gn_zone === savedZone.gn_zone)) {
              setSel(savedZone);
              setAutoLoaded(false);
              loadZone(savedZone.gn_zone, rKey, savedZone.district, savedZone.local_authority);
              return;
            }
          }
        } catch {
          /* ignore */
        }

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
            const a = evaluateAlert(fallbackData.current, rKey);
            if (a) enqueueAlert(a);
          }
        } else {
          setZoneData(null);
        }
      })
      .catch(() => {
        if (active) {
          setStationsLoadedKey(rKey);
          setError(tErrRef.current('backendUnreachable'));
        }
      });

    return () => {
      active = false;
    };
  }, [selectedRiverId, loadZone, enqueueAlert]);

  // Live 30-second refresh for basin stations and active zone (preserves existing values during fetch)
  useEffect(() => {
    const rKey = selectedRiverId;
    if (!rKey) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      if (cancelled) return;
      setIsRefreshing(true);
      try {
        const [stationsRes, zoneRes] = await Promise.all([
          api.stations(rKey),
          sel.gn_zone ? api.zoneData(sel.gn_zone, rKey, sel.district, sel.local_authority) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setBasinStations(stationsRes);
        if (zoneRes) setZoneData(zoneRes);
        setLastUpdatedAt(new Date());
        setRefreshFailed(false);
      } catch {
        if (!cancelled) setRefreshFailed(true);
      } finally {
        if (!cancelled) setIsRefreshing(false);
      }
    }, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selectedRiverId, sel.gn_zone, sel.district, sel.local_authority]);

  const onSelect = (v: ZoneSelection) => {
    setSel(v);
    setAutoLoaded(false);
    clearAlerts();
    if (selectedRiverId) {
      try {
        if (v.gn_zone) {
          window.sessionStorage.setItem(`floodmind_zone_${selectedRiverId}`, JSON.stringify(v));
        } else {
          window.sessionStorage.removeItem(`floodmind_zone_${selectedRiverId}`);
        }
      } catch {
        /* ignore */
      }
    }
    if (v.gn_zone && selectedRiverId) {
      loadZone(v.gn_zone, selectedRiverId, v.district, v.local_authority);
    } else if (basinStations.length > 0) {
      setZoneData(buildStationFallbackZoneData(basinStations[0], []));
    } else {
      setZoneData(null);
    }
  };

  const handleSelectStation = useCallback(
    (station: StationInfo) => {
      clearAlerts();
      const matchingZone = locations.find((z) => z.station_id === station.id);
      if (matchingZone && selectedRiverId) {
        const nextSel = {
          district: matchingZone.district,
          local_authority: matchingZone.local_authority,
          gn_zone: matchingZone.gn_zone,
        };
        setSel(nextSel);
        try {
          window.sessionStorage.setItem(`floodmind_zone_${selectedRiverId}`, JSON.stringify(nextSel));
        } catch {
          /* ignore */
        }
        setAutoLoaded(false);
        loadZone(matchingZone.gn_zone, selectedRiverId, matchingZone.district, matchingZone.local_authority);
      } else {
        setSel({ district: '', local_authority: '', gn_zone: '' });
        setAutoLoaded(false);
        setZoneData(buildStationFallbackZoneData(station, []));
      }
    },
    [locations, loadZone, selectedRiverId, clearAlerts]
  );

  const onAuthResult = (p: Profile | null, message: string, type: 'success' | 'error' | '') => {
    setProfile(p);
    setNotice(message && type ? { text: message, type } : null);
    if (p && selectedRiverId && locations.some((z) => z.gn_zone === p.gn_zone)) {
      setSel({ district: p.district, local_authority: p.local_authority, gn_zone: p.gn_zone });
      setAutoLoaded(true);
      clearAlerts();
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
      clearAlerts();
      setError('');
      setSel({ district: '', local_authority: '', gn_zone: '' });
      setZoneData(null);
      setBasinStations([]);
      setAutoLoaded(false);
      setZonePickerOpen(false);
      setSelectedRiverId(nextId);
    },
    [selectedRiverId, setSelectedRiverId, clearAlerts]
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

  const [windSpeedVal, setWindSpeedVal] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const lat = activeRiver.latitude;
    const lon = activeRiver.longitude;
    if (typeof lat !== 'number' || typeof lon !== 'number') return;

    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=wind_speed_10m`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const v = data?.current?.wind_speed_10m;
        setWindSpeedVal(typeof v === 'number' && Number.isFinite(v) ? v : null);
      })
      .catch(() => {
        if (active) setWindSpeedVal(null);
      });

    return () => {
      active = false;
    };
  }, [activeRiver.latitude, activeRiver.longitude]);

  const minorM = cur ? parseFloat(cur.minor_flood_m) || 0 : 0;
  const majorM = cur ? parseFloat(cur.major_flood_m) || 0 : 0;
  const criticalM = cur ? parseFloat(cur.critical_flood_m) || 8 : 8;

  const waterTrend = useMemo(() => {
    if (!assignedStationId || waterLevel === null) return null;
    const pts = stationHistoryMap[assignedStationId];
    if (!pts || pts.length < 2) return null;

    const parsed = pts
      .map((p) => {
        const iso = p.recorded_at.includes('T') ? p.recorded_at : p.recorded_at.replace(' ', 'T');
        return { ms: new Date(iso).getTime(), level: parseFloat(p.scaled_depth_meters) };
      })
      .filter((p) => Number.isFinite(p.ms) && Number.isFinite(p.level))
      .sort((a, b) => a.ms - b.ms);

    if (parsed.length < 2) return null;
    const latest = parsed[parsed.length - 1];
    // Find a reference point ~1 to 6 hours before the latest reading
    const targetMs = latest.ms - 60 * 60 * 1000;
    let ref = parsed[parsed.length - 2];
    for (let i = parsed.length - 2; i >= 0; i--) {
      if (parsed[i].ms <= targetMs) {
        ref = parsed[i];
        break;
      }
    }
    if (latest.ms - ref.ms > 12 * 60 * 60 * 1000) return null;
    const delta = waterLevel - ref.level;
    if (Math.abs(delta) < 0.03) {
      return { direction: 'stable' as const, delta: 0 };
    }
    return {
      direction: delta > 0 ? ('rising' as const) : ('falling' as const),
      delta: Math.abs(delta),
    };
  }, [assignedStationId, stationHistoryMap, waterLevel]);

  const recordedTimeLabel = (() => {
    if (!cur?.recorded_at) return null;
    const iso = cur.recorded_at.includes('T') ? cur.recorded_at : cur.recorded_at.replace(' ', 'T');
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) ? formatTimeHHMM(d, locale) : null;
  })();

  const statusMeta = (() => {
    if (!hasTelemetry || waterLevel === null || !cur) {
      return {
        text: activeStations.length === 0 && !riverLoading ? tRead('statusNoStations') : tRead('statusAwaiting'),
        pill: 'bg-[#F5F2EB] text-[#6B7280] border-[#E6E1D6]',
        bar: 'bg-[#9CA3AF]',
      };
    }
    if (criticalM > 0 && waterLevel >= criticalM) {
      return { text: tRead('statusCritical'), pill: 'bg-[#FDF2F2] text-[#991B1B] border-[#E5989B]', bar: 'bg-[#C82333]' };
    }
    if (majorM > 0 && waterLevel >= majorM) {
      return { text: tRead('statusMajor'), pill: 'bg-[#FFF5EB] text-[#9A3412] border-[#F5B076]', bar: 'bg-[#EA580C]' };
    }
    if (minorM > 0 && waterLevel >= minorM) {
      return { text: tRead('statusMinor'), pill: 'bg-[#FFFBEB] text-[#92400E] border-[#FCD34D]', bar: 'bg-[#D97706]' };
    }
    return { text: tRead('statusNormal'), pill: 'bg-[#F0F7F4] text-[#14532D] border-[#B7DEC9]', bar: 'bg-[#0E5A64]' };
  })();

  const localizedStationName = cur?.station_name ? getLocalizedStationName(cur.station_name, locale) : null;
  const unitM = tCommon('unitMeters');
  const unitMm = tCommon('unitMillimeters');
  const unitC = tCommon('unitCelsius');
  const unitPct = tCommon('unitPercent');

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

  // Real measured water-level sparkline points (from stationHistoryMap — never fabricated)
  const waterSparkPath = useMemo(() => {
    const rawHist = assignedStationId ? (stationHistoryMap[assignedStationId] ?? []) : [];
    const pts = rawHist
      .map((h) => parseFloat(h.scaled_depth_meters))
      .filter((v) => Number.isFinite(v))
      .slice(-14);
    if (pts.length < 2) return null;
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const span = max - min || 1;
    const w = 120;
    const h = 24;
    const coords = pts.map((v, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M ${coords.join(' L ')}`;
  }, [assignedStationId, stationHistoryMap]);

  const openMetricHistory = useCallback(
    (metric: 'water' | 'rainfall' | 'temperature' | 'humidity') => {
      if (metric === 'water') {
        const rawHist = assignedStationId ? (stationHistoryMap[assignedStationId] ?? []) : [];
        if (rawHist.length > 0) {
          setChartModal({ mode: 'trend', history: rawHist, stations: [] });
          return;
        }
      }
      const params = new URLSearchParams();
      if (selectedRiverId) params.set('river', selectedRiverId);
      params.set('metric', metric);
      router.push(`/historical?${params.toString()}`);
    },
    [assignedStationId, router, selectedRiverId, stationHistoryMap]
  );

  return (
    <>
      <div
        ref={pageShellRef}
        aria-hidden={anyModalOpen || undefined}
        className="min-h-dvh bg-[#F7F8F5] text-[#0B2340] flex flex-col overflow-x-hidden"
      >
        {/* Subtle top progress indicator for river switches & live refreshes */}
        {(riverLoading || isRefreshing) && (
          <div
            aria-hidden="true"
            className="fixed top-0 inset-x-0 h-[2.5px] z-[70] bg-[#087985]/15 overflow-hidden pointer-events-none"
          >
            <div className="h-full w-2/5 bg-gradient-to-r from-[#087985] via-[#18B6D2] to-[#087985] fm-top-progress" />
          </div>
        )}

        {/* Tier 1: Primary Navigation Bar (Admin Hub removed) */}
        <AppHeader
          selectedRiverId={selectedRiverId}
          riverName={activeRiver.name}
          assignedStationId={assignedStationId}
          assignedStationName={localizedStationName}
          profile={profile}
          onOpenAuth={openAuthModal}
          onPrefetchAuth={prefetchAuthBundle}
          onLogout={logout}
          onOpenZonePicker={() => setZonePickerOpen(true)}
          suppressDiscovery={anyModalOpen}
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
          isRefreshing={isRefreshing || riverLoading}
          refreshFailed={refreshFailed}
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
            refreshFailed={refreshFailed}
            lastUpdatedLabel={lastUpdatedLabel}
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

          {/* Row 1: Four Interactive Live Telemetry KPI Cards (2-col on mobile, 4-col on desktop) */}
          <section aria-label={tRead('liveMetricsAria')} className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* 1. Station Water Level (Prioritized — Clickable to expand historical trend) */}
            <button
              type="button"
              onClick={() => openMetricHistory('water')}
              className="group relative overflow-hidden fm-card-interactive text-left rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-3.5 sm:p-4 flex flex-col justify-between gap-2 h-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985]"
            >
              <TelemetryCardBackdrop kind="water" status={statusMeta.text} trend={waterTrend?.direction ?? null} />
              <div className="relative z-10 flex items-start justify-between gap-2 w-full">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                  <span>{tRead('waterLevel')}</span>
                  <i className="fas fa-arrow-up-right-from-square text-[9px] text-[#94A3B8] opacity-0 group-hover:opacity-100 transition" aria-hidden="true" />
                </span>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${statusMeta.pill}`}>
                  {statusMeta.text}
                </span>
              </div>

              <div className="relative z-10 flex items-end justify-between gap-2 w-full">
                <div className="relative z-10 text-2xl sm:text-3xl font-extrabold text-[#0B2340] leading-tight tabular-nums">
                  {riverLoading ? (
                    <span className="inline-block h-7 w-24 rounded-lg bg-[#E2E8F0] animate-pulse align-middle" aria-hidden="true" />
                  ) : waterLevel !== null ? (
                    <>
                      {formatDecimal(waterLevel, locale, 2)}{' '}
                      <span className="text-sm sm:text-base font-semibold text-[#64748B]">{unitM}</span>
                    </>
                  ) : (
                    <span className="text-[#94A3B8] text-xl">-- {unitM}</span>
                  )}
                </div>
                {waterSparkPath && !riverLoading && (
                  <svg viewBox="0 0 120 24" className="w-16 sm:w-20 h-6 shrink-0 overflow-visible" aria-hidden="true">
                    <path
                      d={waterSparkPath}
                      fill="none"
                      stroke="#087985"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>

              <div className="relative z-10 flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[#64748B] w-full">
                {waterTrend ? (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      waterTrend.direction === 'rising'
                        ? 'text-[#B45309]'
                        : waterTrend.direction === 'falling'
                          ? 'text-[#087985]'
                          : 'text-[#475569]'
                    }`}
                  >
                    <i
                      className={`fas ${
                        waterTrend.direction === 'rising'
                          ? 'fa-arrow-trend-up'
                          : waterTrend.direction === 'falling'
                            ? 'fa-arrow-trend-down'
                            : 'fa-minus'
                      } text-[10px]`}
                      aria-hidden="true"
                    />
                    <span>
                      {waterTrend.direction === 'rising'
                        ? tRead('trendRising', { delta: formatDecimal(waterTrend.delta, locale, 2) })
                        : waterTrend.direction === 'falling'
                          ? tRead('trendFalling', { delta: formatDecimal(waterTrend.delta, locale, 2) })
                          : tRead('trendStable')}
                    </span>
                  </span>
                ) : (
                  <span className="truncate">{localizedStationName ?? activeRiver.name}</span>
                )}
                {recordedTimeLabel && (
                  <span className="text-[10px] text-[#94A3B8] whitespace-nowrap">
                    {tRead('recordedAt', { time: recordedTimeLabel })}
                  </span>
                )}
              </div>
            </button>

            {/* 2. Station Rainfall (Clickable -> Rainfall History) */}
            <button
              type="button"
              onClick={() => openMetricHistory('rainfall')}
              className="group relative overflow-hidden fm-card-interactive text-left rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-3.5 sm:p-4 flex flex-col justify-between gap-2 h-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985]"
            >
              <TelemetryCardBackdrop kind="rainfall" value={rainfallVal} />
              <div className="relative z-10 flex items-start justify-between gap-2 w-full">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                  <span>{tRead('stationRainfall')}</span>
                  <i className="fas fa-arrow-up-right-from-square text-[9px] text-[#94A3B8] opacity-0 group-hover:opacity-100 transition" aria-hidden="true" />
                </span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#E6F4F7] border border-[#CBE3EA] text-[#087985] flex items-center justify-center shrink-0">
                  <i className="fas fa-cloud-rain text-xs sm:text-sm" aria-hidden="true" />
                </div>
              </div>

              <div className="relative z-10 text-2xl sm:text-3xl font-extrabold text-[#087985] leading-tight tabular-nums">
                {riverLoading ? (
                  <span className="inline-block h-7 w-24 rounded-lg bg-[#E6F4F7] animate-pulse align-middle" aria-hidden="true" />
                ) : rainfallVal !== null ? (
                  <>
                    {formatDecimal(rainfallVal, locale, 1)}{' '}
                    <span className="text-sm sm:text-base font-semibold text-[#64748B]">{unitMm}</span>
                  </>
                ) : (
                  <span className="text-[#94A3B8] text-xl">-- {unitMm}</span>
                )}
              </div>

              <div className="relative z-10 w-full border-b border-[#E2E8F0] flex items-end gap-1 h-5 px-0.5" aria-hidden="true">
                {rainfallSparkBars.map((h, i) => (
                  <div
                    key={i}
                    className={`flex-1 rounded-t-sm transition-all duration-500 ${
                      i === 0 ? 'bg-[#087985]' : 'bg-[#7CB3BC] group-hover:bg-[#18B6D2]'
                    }`}
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </button>

            {/* 3. Station Temperature (Clickable -> Temperature History) */}
            <button
              type="button"
              onClick={() => openMetricHistory('temperature')}
              className="group relative overflow-hidden fm-card-interactive text-left rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-3.5 sm:p-4 flex flex-col justify-between gap-2 h-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985]"
            >
              <TelemetryCardBackdrop kind="temperature" value={tempVal} />
              <div className="relative z-10 flex items-start justify-between gap-2 w-full">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                  <span>{tRead('temperature')}</span>
                  <i className="fas fa-arrow-up-right-from-square text-[9px] text-[#94A3B8] opacity-0 group-hover:opacity-100 transition" aria-hidden="true" />
                </span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center shrink-0">
                  <i className="fas fa-temperature-half text-xs sm:text-sm text-[#D97706]" aria-hidden="true" />
                </div>
              </div>

              <div className="relative z-10 text-2xl sm:text-3xl font-extrabold text-[#0B2340] leading-tight tabular-nums">
                {riverLoading ? (
                  <span className="inline-block h-7 w-20 rounded-lg bg-[#E2E8F0] animate-pulse align-middle" aria-hidden="true" />
                ) : tempVal !== null ? (
                  <>
                    {formatDecimal(tempVal, locale, 1)}{' '}
                    <span className="text-sm sm:text-base font-semibold text-[#64748B]">{unitC}</span>
                  </>
                ) : (
                  <span className="text-[#94A3B8] text-xl">-- {unitC}</span>
                )}
              </div>

              <div className="relative z-10 flex items-center justify-between gap-2 w-full text-[11px] text-[#64748B]">
                <span className="truncate">{tRead('surfaceWeather')}</span>
                {recordedTimeLabel && (
                  <span className="text-[10px] text-[#94A3B8] whitespace-nowrap">{recordedTimeLabel}</span>
                )}
              </div>
            </button>

            {/* 4. Wind Speed (Live Open-Meteo wind_speed_10m in km/h) */}
            <div
              className="group relative overflow-hidden rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-3.5 sm:p-4 flex flex-col justify-between gap-2 h-full"
            >
              <TelemetryCardBackdrop kind="wind" value={windSpeedVal} />
              <div className="relative z-10 flex items-start justify-between gap-2 w-full">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                  <span>Wind Speed</span>
                </span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#E6F4F7] border border-[#CBE3EA] flex items-center justify-center shrink-0">
                  <i className="fas fa-wind text-xs sm:text-sm text-[#087985]" aria-hidden="true" />
                </div>
              </div>

              <div className="relative z-10 text-2xl sm:text-3xl font-extrabold text-[#0B2340] leading-tight tabular-nums">
                {riverLoading && windSpeedVal === null ? (
                  <span className="inline-block h-7 w-20 rounded-lg bg-[#E2E8F0] animate-pulse align-middle" aria-hidden="true" />
                ) : windSpeedVal !== null ? (
                  <>
                    {formatDecimal(windSpeedVal, locale, 1)}{' '}
                    <span className="text-sm sm:text-base font-semibold text-[#64748B]">km/h</span>
                  </>
                ) : (
                  <span className="text-[#94A3B8] text-xl">-- km/h</span>
                )}
              </div>

              <div className="relative z-10 w-full space-y-1">
                <div className="h-1.5 w-full rounded-full bg-[#EDF2F7] overflow-hidden" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-[#087985] transition-all duration-500"
                    style={{ width: `${windSpeedVal !== null ? Math.min(100, Math.max(4, Math.round((windSpeedVal / 60) * 100))) : 0}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span className="truncate">{tRead('surfaceWeather')}</span>
                  {recordedTimeLabel && (
                    <span className="text-[10px] text-[#94A3B8] whitespace-nowrap">{recordedTimeLabel}</span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Row 2: Mobile order: Thresholds -> Map -> Forecast | Desktop: Thresholds + Forecast (Left) | Map (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-5 items-stretch">
            <div className="order-1 lg:col-start-1 lg:row-start-1 min-w-0">
              <SafetyThresholdsCard
                targetLabel={localizedStationName ?? activeRiver.name}
                riverName={activeRiver.name}
                hasStationData={Boolean(cur)}
                hasStations={activeStations.length > 0}
                riverLoading={riverLoading}
                waterLevel={waterLevel}
                minorM={minorM}
                majorM={majorM}
                criticalM={criticalM}
                statusBarClass={statusMeta.bar}
              />
            </div>

            <div className="order-2 lg:col-start-2 lg:row-start-1 lg:row-span-2 min-w-0 h-full">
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

            <div className="order-3 lg:col-start-1 lg:row-start-2 min-w-0">
              <LazySection minHeight={172}>
                <PredictiveModelsCard
                  key={`forecast-${selectedRiverId}`}
                  titleLabel={localizedStationName ?? activeRiver.name}
                  forecast={activeForecast}
                />
              </LazySection>
            </div>
          </div>

          {/* Row 3: Water Level Trends | Basin Critical Threshold Mapping */}
          <div id="basin-mapping" className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch scroll-mt-20 min-w-0">
            <LazySection minHeight={240} className="h-full min-w-0 w-full">
              <PastTrendCard
                key={`trend-${selectedRiverId}-${assignedStationId ?? 'none'}`}
                riverName={activeRiver.name}
                stationId={assignedStationId}
                stationName={cur?.station_name ?? null}
                minorFloodM={cur ? minorM : null}
                majorFloodM={cur ? majorM : null}
                criticalFloodM={cur ? criticalM : null}
                onHistoryLoaded={handleHistoryLoaded}
                onExpand={(loadedHistory) =>
                  setChartModal({ mode: 'trend', history: loadedHistory, stations: [] })
                }
              />
            </LazySection>

            <LazySection minHeight={240} className="h-full min-w-0 w-full">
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
              <i className="fas fa-first-aid text-[#C82333]" /> {tKit('title')}
            </h3>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#4B5563]">
              {[
                tKit('itemContacts'),
                tKit('itemSandbags'),
                tKit('itemCharge'),
                tKit('itemWater'),
                tKit('itemEvacuation'),
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <i className="fas fa-check-circle text-[#0E5A64] shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </main>

        <Footer />
      </div>

      {/* Flood Alert Dialog / Bottom Sheet */}
      {alertState.queue.length > 0 && (
        <AlertModal
          alert={alertState.queue[0]}
          queueIndex={alertState.total - alertState.queue.length + 1}
          queueTotal={alertState.total}
          onClose={dismissCurrentAlert}
          onViewStation={(a) => {
            clearAlerts();
            const targetRiver = a.riverId || selectedRiverId;
            router.push(targetRiver ? `/water-monitor?river=${encodeURIComponent(targetRiver)}` : '/water-monitor');
          }}
        />
      )}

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
    <Suspense fallback={<PageShellSkeleton />}>
      <RiverProvider>
        <DashboardContent />
      </RiverProvider>
    </Suspense>
  );
}
