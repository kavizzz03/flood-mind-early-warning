'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { KELANI_ZONES } from '@/lib/kelaniZones';
import type { StationInfo, Zone } from '@/lib/types';
import {
  evaluateStationFloodAlert,
  getDistrictHighestLevel,
  isLandslideWithin24Hours,
  matchLandslideForLocation,
  type LandslideDistrictEntry,
  type LandslideLevel,
  type LocationWarningCheckResult,
  type PublicLandslideItem,
} from '@/lib/warnings';
import { formatDateTime, formatTimeHHMM } from '@/i18n/format';
import { getLocalizedDistrictName, getLocalizedGnZoneName } from '@/i18n/zones';
import AppHeader from '@/components/AppHeader';
import Footer from '@/components/Footer';
import { useRiver } from '@/components/RiverContext';
import WarningSeverityBadge from '@/components/WarningSeverityBadge';
import LocationWarningModal from '@/components/LocationWarningModal';
import LandslideRiskMap from '@/components/LandslideRiskMap';
import { evaluateAlert, type FloodAlert } from '@/components/AlertModal';

interface AreaOption {
  value: string;
  label: string;
  zone?: Zone;
}

// Session-level cache so returning to the Landslides page displays immediately without loading skeletons
interface LandslideSessionCache {
  reports: PublicLandslideItem[];
  locations: Zone[];
  stations: StationInfo[];
  syncedAtMs: number;
}

const CACHE_TTL_MS = 2 * 60 * 1000;
const SKELETON_DELAY_MS = 150;
let sessionCache: LandslideSessionCache | null = null;

function getFreshCache(): LandslideSessionCache | null {
  if (!sessionCache) return null;
  if (Date.now() - sessionCache.syncedAtMs > CACHE_TTL_MS) return null;
  return sessionCache;
}

export default function LandslidesPageView() {
  const locale = useLocale();
  const t = useTranslations('landslides');
  const tHeader = useTranslations('header');
  const router = useRouter();
  const { selectedRiverId, activeRiver } = useRiver();

  const initialCache = getFreshCache();

  // Data state (hydrates immediately from session cache when available)
  const [reports, setReports] = useState<PublicLandslideItem[]>(() => initialCache?.reports ?? []);
  const [locations, setLocations] = useState<Zone[]>(() => initialCache?.locations ?? KELANI_ZONES);
  const [stations, setStations] = useState<StationInfo[]>(() => initialCache?.stations ?? []);
  const [loading, setLoading] = useState<boolean>(() => !initialCache);
  const [skeletonDelayElapsed, setSkeletonDelayElapsed] = useState<boolean>(false);
  const showSkeleton = loading && skeletonDelayElapsed;
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [landslideFetchError, setLandslideFetchError] = useState(false);
  const [floodFetchError, setFloodFetchError] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(() =>
    initialCache ? new Date(initialCache.syncedAtMs) : null,
  );

  // Past bulletins UI state
  const [showPast, setShowPast] = useState(false);
  const [expandedPastId, setExpandedPastId] = useState<string | null>(null);

  // Location selection state (completely decoupled from scroll!)
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedArea, setSelectedArea] = useState('');
  const [checkingLocation, setCheckingLocation] = useState(false);
  const [locationResult, setLocationResult] = useState<LocationWarningCheckResult | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const dismissedKeyRef = useRef<string | null>(null);

  // Delay skeleton visibility slightly so fast loads never flash placeholders
  useEffect(() => {
    if (!loading) return;
    const timer = window.setTimeout(() => {
      setSkeletonDelayElapsed(true);
    }, SKELETON_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [loading]);

  const loadData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else if (!getFreshCache()) {
      setLoading(true);
    }

    let lsErr = false;
    let flErr = false;

    const [lsRes, locRes, stRes] = await Promise.all([
      api.publicLandslides(1, 20).catch(() => {
        lsErr = true;
        return null;
      }),
      api.locations().catch(() => null),
      api.stations().catch(() => {
        flErr = true;
        return null;
      }),
    ]);

    const now = new Date();
    setLandslideFetchError(lsErr);
    setFloodFetchError(flErr);

    const nextReports = lsRes ? lsRes.items || [] : null;
    const nextLocations = locRes && locRes.length > 0 ? locRes : null;
    const nextStations = stRes ?? null;

    if (nextReports !== null) setReports(nextReports);
    if (nextLocations !== null) setLocations(nextLocations);
    if (nextStations !== null) setStations(nextStations);

    if (!lsErr) {
      sessionCache = {
        reports: nextReports ?? [],
        locations: nextLocations ?? sessionCache?.locations ?? KELANI_ZONES,
        stations: nextStations ?? sessionCache?.stations ?? [],
        syncedAtMs: now.getTime(),
      };
    }

    setLastSyncedAt(now);
    setLoading(false);
    setSkeletonDelayElapsed(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    // If fresh cache exists, display immediately and do not block or show loading
    if (getFreshCache()) return;
    const timer = window.setTimeout(() => {
      void loadData(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const referenceNowMs = lastSyncedAt?.getTime() ?? 0;
  const { activeBulletin, pastReports } = useMemo(() => {
    const recent: PublicLandslideItem[] = [];
    const past: PublicLandslideItem[] = [];
    for (const r of reports) {
      if (referenceNowMs > 0 && isLandslideWithin24Hours(r, referenceNowMs)) recent.push(r);
      else past.push(r);
    }
    return { activeBulletin: recent[0] ?? null, pastReports: past };
  }, [reports, referenceNowMs]);

  const latestPastBulletin = pastReports[0] ?? null;

  // Derived real metrics for the Hero status panel (single source of truth)
  const activeDistrictCount = activeBulletin?.districts?.length ?? 0;
  const activeTotalAreas = useMemo(() => {
    if (!activeBulletin) return 0;
    if (typeof activeBulletin.summary?.total_affected_dsds === 'number') {
      return activeBulletin.summary.total_affected_dsds;
    }
    return (activeBulletin.districts ?? []).reduce(
      (sum, d) =>
        sum +
        (d.level_3_red?.length ?? 0) +
        (d.level_2_amber?.length ?? 0) +
        (d.level_1_yellow?.length ?? 0),
      0,
    );
  }, [activeBulletin]);

  const activeHighestLevel: LandslideLevel | null = useMemo(() => {
    if (!activeBulletin) return null;
    if ((activeBulletin.summary?.level_3_red_count ?? 0) > 0) return 'red';
    if ((activeBulletin.summary?.level_2_amber_count ?? 0) > 0) return 'amber';
    if ((activeBulletin.summary?.level_1_yellow_count ?? 0) > 0) return 'yellow';
    for (const d of activeBulletin.districts ?? []) {
      const lvl = getDistrictHighestLevel(d);
      if (lvl === 'red') return 'red';
    }
    for (const d of activeBulletin.districts ?? []) {
      const lvl = getDistrictHighestLevel(d);
      if (lvl === 'amber') return 'amber';
    }
    for (const d of activeBulletin.districts ?? []) {
      const lvl = getDistrictHighestLevel(d);
      if (lvl === 'yellow') return 'yellow';
    }
    return null;
  }, [activeBulletin]);

  const latestBulletinTimestamp = useMemo(() => {
    const target = activeBulletin ?? latestPastBulletin;
    if (!target) return null;
    return target.published_iso
      ? formatDateTime(target.published_iso, locale, true)
      : target.analyzed_at || null;
  }, [activeBulletin, latestPastBulletin, locale]);

  // Build unified district list from both administrative zones and active landslide bulletin
  const districtOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const z of locations) {
      if (z.district) map.set(z.district.trim().toLowerCase(), z.district.trim());
    }
    for (const d of activeBulletin?.districts ?? []) {
      if (d.district) map.set(d.district.trim().toLowerCase(), d.district.trim());
    }
    return Array.from(map.values()).sort((a, b) =>
      getLocalizedDistrictName(a, locale).localeCompare(getLocalizedDistrictName(b, locale)),
    );
  }, [locations, activeBulletin, locale]);

  // Build dependent GN Division / GA Area options for the selected district
  const areaOptions = useMemo<AreaOption[]>(() => {
    if (!selectedDistrict) return [];
    const targetDist = selectedDistrict.trim().toLowerCase();
    const byKey = new Map<string, AreaOption>();

    for (const z of locations) {
      if (z.district.trim().toLowerCase() !== targetDist) continue;
      const key = z.gn_zone.trim().toLowerCase();
      if (!byKey.has(key)) {
        byKey.set(key, {
          value: z.gn_zone,
          label: getLocalizedGnZoneName(z.gn_zone, locale),
          zone: z,
        });
      }
    }

    const bulletinDist = (activeBulletin?.districts ?? []).find(
      (d) => d.district.trim().toLowerCase() === targetDist,
    );
    if (bulletinDist) {
      const allDsds = [
        ...(bulletinDist.level_3_red ?? []),
        ...(bulletinDist.level_2_amber ?? []),
        ...(bulletinDist.level_1_yellow ?? []),
      ];
      for (const entry of allDsds) {
        const clean = entry.dsd.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!byKey.has(key)) {
          byKey.set(key, {
            value: clean,
            label: getLocalizedGnZoneName(clean, locale),
          });
        }
      }
    }

    return Array.from(byKey.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [selectedDistrict, locations, activeBulletin, locale]);

  // Triggered explicitly when the user selects a GN Division / GA Area (NEVER on scroll!)
  const runLocationWarningLookup = useCallback(
    async (district: string, areaValue: string, matchedZone?: Zone) => {
      setCheckingLocation(true);
      let floodAlert: FloodAlert | null = null;
      let floodLookupFailed = floodFetchError;

      const landslideMatch = matchLandslideForLocation(activeBulletin, district, areaValue);

      if (matchedZone) {
        try {
          const zData = await api.zoneData(
            matchedZone.gn_zone,
            matchedZone.river_key || '',
            matchedZone.district,
            matchedZone.local_authority,
          );
          if (zData.current) {
            floodAlert = evaluateAlert(zData.current, matchedZone.river_key);
          }
          floodLookupFailed = false;
        } catch {
          if (matchedZone.station_id) {
            const st = stations.find((s) => s.id === matchedZone.station_id);
            if (st) {
              floodAlert = evaluateStationFloodAlert(st);
              floodLookupFailed = false;
            } else {
              floodLookupFailed = true;
            }
          } else {
            floodLookupFailed = true;
          }
        }
      } else {
        const districtStationIds = new Set(
          locations
            .filter(
              (z) =>
                z.district.trim().toLowerCase() === district.trim().toLowerCase() &&
                z.station_id != null,
            )
            .map((z) => z.station_id as number),
        );
        for (const st of stations) {
          if (!districtStationIds.has(st.id)) continue;
          const a = evaluateStationFloodAlert(st);
          if (a) {
            floodAlert = a;
            break;
          }
        }
      }

      const dataUnavailable =
        landslideFetchError && !landslideMatch && floodLookupFailed && !floodAlert;

      const nextResult: LocationWarningCheckResult = {
        district,
        area: areaValue,
        landslide: landslideMatch,
        flood: floodAlert,
        dataUnavailable,
        checkedAt: Date.now(),
      };

      setLocationResult(nextResult);
      setCheckingLocation(false);

      const hasActiveWarning = Boolean(landslideMatch || floodAlert);
      const warningKey = `${district.toLowerCase()}::${areaValue.toLowerCase()}::${
        landslideMatch?.bulletin.doc_id ?? 'none'
      }::${floodAlert?.stationName ?? 'none'}:${floodAlert?.severity ?? 'none'}`;

      if (hasActiveWarning && dismissedKeyRef.current !== warningKey) {
        setModalOpen(true);
      } else {
        setModalOpen(false);
      }
    },
    [activeBulletin, floodFetchError, landslideFetchError, locations, stations],
  );

  const handleDistrictChange = (nextDistrict: string) => {
    setSelectedDistrict(nextDistrict);
    setSelectedArea('');
    setLocationResult(null);
    setModalOpen(false);
    dismissedKeyRef.current = null;
  };

  const handleAreaChange = (nextArea: string) => {
    setSelectedArea(nextArea);
    dismissedKeyRef.current = null;
    if (!nextArea || !selectedDistrict) {
      setLocationResult(null);
      setModalOpen(false);
      return;
    }
    const opt = areaOptions.find((o) => o.value === nextArea);
    void runLocationWarningLookup(selectedDistrict, nextArea, opt?.zone);
  };

  const handleClearSelection = () => {
    setSelectedDistrict('');
    setSelectedArea('');
    setLocationResult(null);
    setModalOpen(false);
    dismissedKeyRef.current = null;
  };

  const handleCloseModal = () => {
    if (locationResult) {
      const key = `${locationResult.district.toLowerCase()}::${locationResult.area.toLowerCase()}::${
        locationResult.landslide?.bulletin.doc_id ?? 'none'
      }::${locationResult.flood?.stationName ?? 'none'}:${locationResult.flood?.severity ?? 'none'}`;
      dismissedKeyRef.current = key;
    }
    setModalOpen(false);
  };

  const handleViewModalDetails = (focus: 'landslide' | 'flood') => {
    handleCloseModal();
    if (focus === 'flood' && locationResult?.flood?.riverId) {
      router.push(`/water-monitor?river=${encodeURIComponent(locationResult.flood.riverId)}`);
      return;
    }
    const targetCard = document.getElementById(
      `district-card-${(locationResult?.district || '').trim().toLowerCase().replace(/\s+/g, '-')}`,
    );
    if (targetCard) {
      targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      document.getElementById('district-warnings')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const levelBadgeLabel = (lvl: LandslideLevel) =>
    lvl === 'red'
      ? t('level3Label')
      : lvl === 'amber'
        ? t('level2Label')
        : t('level1Label');

  const syncedTimeLabel = lastSyncedAt
    ? t('lastSynced', { time: formatTimeHHMM(lastSyncedAt, locale) })
    : '';

  const renderDistrictDivisions = (d: LandslideDistrictEntry) => (
    <div className="space-y-2 text-xs">
      {d.level_3_red?.length > 0 && (
        <div className="rounded-lg bg-[#FDF2F2] border border-[#FECACA] px-3 py-2 text-[#991B1B] leading-relaxed break-words">
          <span className="font-extrabold">{t('level3Label')}: </span>
          <span>
            {d.level_3_red
              .map((x) => `${x.marker || ''}${getLocalizedGnZoneName(x.dsd, locale)}`)
              .join(', ')}
          </span>
        </div>
      )}
      {d.level_2_amber?.length > 0 && (
        <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-[#92400E] leading-relaxed break-words">
          <span className="font-extrabold">{t('level2Label')}: </span>
          <span>
            {d.level_2_amber
              .map((x) => `${x.marker || ''}${getLocalizedGnZoneName(x.dsd, locale)}`)
              .join(', ')}
          </span>
        </div>
      )}
      {d.level_1_yellow?.length > 0 && (
        <div className="rounded-lg bg-[#FEFCE8] border border-[#FEF08A] px-3 py-2 text-[#854D0E] leading-relaxed break-words">
          <span className="font-extrabold">{t('level1Label')}: </span>
          <span>
            {d.level_1_yellow
              .map((x) => `${x.marker || ''}${getLocalizedGnZoneName(x.dsd, locale)}`)
              .join(', ')}
          </span>
        </div>
      )}
    </div>
  );

  // Hero status pill styling (light dashboard theme)
  const heroStatusStyle = loading
    ? {
        pill: 'bg-white/90 border-[#CBE3EA] text-[#0E5A64]',
        dot: 'bg-[#087985]',
        label: t('statusChecking'),
      }
    : landslideFetchError
      ? {
          pill: 'bg-[#FDF2F2] border-[#FECACA] text-[#991B1B]',
          dot: 'bg-[#DC2626]',
          label: t('statusUnavailable'),
        }
      : activeBulletin
        ? activeHighestLevel === 'red'
          ? {
              pill: 'bg-[#FDF2F2] border-[#FECACA] text-[#991B1B]',
              dot: 'bg-[#DC2626] animate-pulse motion-reduce:animate-none',
              label: t('statusActive24h'),
            }
          : {
              pill: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
              dot: 'bg-[#D97706] animate-pulse motion-reduce:animate-none',
              label: t('statusActive24h'),
            }
        : {
            pill: 'bg-[#E9F7F1] border-[#B7DEC9] text-[#14532D]',
            dot: 'bg-[#16A34A]',
            label: t('statusClear24h'),
          };

  const highestRiskDisplay = landslideFetchError
    ? { label: t('heroValueUnavailable'), cls: 'text-[#B91C1C]' }
    : activeHighestLevel === 'red'
      ? { label: t('level3Short'), cls: 'text-[#DC2626]' }
      : activeHighestLevel === 'amber'
        ? { label: t('level2Short'), cls: 'text-[#B45309]' }
        : activeHighestLevel === 'yellow'
          ? { label: t('level1Short'), cls: 'text-[#A16207]' }
          : { label: t('heroRiskNone'), cls: 'text-[#0E5A64]' };

  const bulletinSourceName =
    activeBulletin?.metadata?.issuing_authority?.trim() || t('bulletinSourceDefault');

  return (
    <>
      <div className="min-h-dvh bg-[#F7F8F5] text-[#0B2340] flex flex-col overflow-x-hidden">
        <AppHeader selectedRiverId={selectedRiverId} riverName={activeRiver.name} />

        <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-6 flex-1">
          {/* A. Light-Theme Landslide Hero Banner */}
          <section className="rounded-2xl bg-gradient-to-br from-[#EFF9F8] via-[#F6FBF9] to-[#E8F5F6] text-[#0B2340] border border-[#CDE4E8] shadow-[0_1px_3px_rgba(11,35,64,0.05)] overflow-hidden">
            <div className="p-4 sm:p-6 lg:p-7 grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-5 lg:gap-8 items-center">
              {/* Left: Status badge, heading, description, sync controls & risk legend */}
              <div className="space-y-3 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {loading && showSkeleton ? (
                    <div
                      className="h-6 w-48 rounded-full bg-[#DCECEF] animate-pulse motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${heroStatusStyle.pill}`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${heroStatusStyle.dot}`}
                        aria-hidden="true"
                      />
                      <span>{heroStatusStyle.label}</span>
                    </span>
                  )}

                  {syncedTimeLabel && !loading && (
                    <span className="text-[11px] text-[#52657A] font-medium">
                      {syncedTimeLabel}
                    </span>
                  )}

                  {!loading && (
                    <button
                      type="button"
                      onClick={() => void loadData(true)}
                      disabled={refreshing}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white hover:bg-[#F0F9FA] border border-[#CBE3EA] text-[11px] font-semibold text-[#087985] shadow-[0_1px_2px_rgba(11,35,64,0.04)] transition cursor-pointer disabled:opacity-60"
                    >
                      <i
                        className={`fas fa-arrows-rotate text-[10px] ${
                          refreshing ? 'animate-spin motion-reduce:animate-none' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <span>{t('mapRefreshData')}</span>
                    </button>
                  )}
                </div>

                <h1 className="text-2xl sm:text-[28px] lg:text-3xl font-black tracking-tight leading-tight text-[#0B2340]">
                  {t('pageTitle')}
                </h1>

                <p className="text-sm text-[#475569] leading-relaxed max-w-2xl">
                  {t('pageDescription')}
                </p>

                {/* Official Severity Level Strip */}
                <div className="pt-1 flex flex-wrap gap-2 text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FDF2F2] text-[#991B1B] border border-[#FECACA]">
                    <span className="w-2 h-2 rounded-full bg-[#DC2626] shrink-0" aria-hidden="true" />
                    {t('level3Short')}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                    <span className="w-2 h-2 rounded-full bg-[#D97706] shrink-0" aria-hidden="true" />
                    {t('level2Short')}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FEFCE8] text-[#854D0E] border border-[#FEF08A]">
                    <span className="w-2 h-2 rounded-full bg-[#EAB308] shrink-0" aria-hidden="true" />
                    {t('level1Short')}
                  </span>
                </div>
              </div>

              {/* Right: Clean White Summary Metric Cards */}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 min-w-0">
                {loading && showSkeleton ? (
                  [0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-white/90 border border-[#DCE9EE] p-3 sm:p-3.5 space-y-2 animate-pulse motion-reduce:animate-none"
                    >
                      <div className="h-2.5 w-20 rounded bg-slate-200" />
                      <div className="h-4 w-24 rounded bg-slate-100" />
                    </div>
                  ))
                ) : (
                  <>
                    <div className="rounded-xl bg-white border border-[#DCE9EE] shadow-[0_1px_3px_rgba(11,35,64,0.05)] p-3 sm:p-3.5 min-w-0 flex flex-col justify-between">
                      <div className="text-[11px] font-semibold text-[#64748B] truncate">
                        {t('heroMetricActiveWarnings')}
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-[#0B2340] mt-1 tabular-nums truncate">
                        {loading
                          ? '—'
                          : landslideFetchError
                            ? t('heroValueUnavailable')
                            : t('heroAreasSummary', { count: activeTotalAreas })}
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-[#DCE9EE] shadow-[0_1px_3px_rgba(11,35,64,0.05)] p-3 sm:p-3.5 min-w-0 flex flex-col justify-between">
                      <div className="text-[11px] font-semibold text-[#64748B] truncate">
                        {t('heroMetricAffectedDistricts')}
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-[#0B2340] mt-1 tabular-nums truncate">
                        {loading
                          ? '—'
                          : landslideFetchError
                            ? t('heroValueUnavailable')
                            : t('heroDistrictsSummary', { count: activeDistrictCount })}
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-[#DCE9EE] shadow-[0_1px_3px_rgba(11,35,64,0.05)] p-3 sm:p-3.5 min-w-0 flex flex-col justify-between">
                      <div className="text-[11px] font-semibold text-[#64748B] truncate">
                        {t('heroMetricHighestRisk')}
                      </div>
                      <div
                        className={`text-sm sm:text-base font-extrabold mt-1 truncate ${
                          loading ? 'text-[#64748B]' : highestRiskDisplay.cls
                        }`}
                      >
                        {loading ? '—' : highestRiskDisplay.label}
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-[#DCE9EE] shadow-[0_1px_3px_rgba(11,35,64,0.05)] p-3 sm:p-3.5 min-w-0 flex flex-col justify-between">
                      <div className="text-[11px] font-semibold text-[#64748B] truncate">
                        {t('heroMetricLatestUpdate')}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-[#0B2340] mt-1 leading-snug break-words">
                        {loading
                          ? '—'
                          : landslideFetchError
                            ? t('heroValueUnavailable')
                            : activeBulletin && latestBulletinTimestamp
                              ? latestBulletinTimestamp
                              : latestBulletinTimestamp
                                ? latestBulletinTimestamp
                                : t('heroNoRecentBulletin')}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* B. Latest Official Bulletin Summary */}
          <section
            aria-label={t('bulletinHeading')}
            className="rounded-2xl bg-white border border-[#E2E8F0] shadow-xs p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0B2340] flex items-center gap-2">
                  <i className="fas fa-file-shield text-[#087985]" aria-hidden="true" />
                  <span>{t('bulletinHeading')}</span>
                </h2>

                {!loading && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      landslideFetchError
                        ? 'bg-[#FDF2F2] border-[#FECACA] text-[#991B1B]'
                        : activeBulletin
                          ? activeHighestLevel === 'red'
                            ? 'bg-[#FDF2F2] border-[#FECACA] text-[#991B1B]'
                            : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                          : 'bg-[#F0F7F4] border-[#B7DEC9] text-[#14532D]'
                    }`}
                  >
                    {landslideFetchError
                      ? t('bulletinStatusUnavailable')
                      : activeBulletin
                        ? t('bulletinStatusActive')
                        : t('bulletinStatusClear')}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]">
                  <span className="text-[#64748B]">{t('bulletinSourceLabel')}:</span>
                  <span className="font-bold text-[#0B2340]">{bulletinSourceName}</span>
                </span>

                {activeBulletin?.metadata?.message_id && (
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#F1F5F9] border border-[#CBD5E1] text-[#0B2340]">
                    {t('bulletinRef')}: {activeBulletin.metadata.message_id}
                  </span>
                )}
              </div>
            </div>

            {loading ? (
              showSkeleton ? (
                <div className="space-y-4" aria-busy="true" aria-label={t('loadingInformation')}>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
                    <span
                      className="w-3 h-3 rounded-full border-2 border-[#087985] border-t-transparent animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                    <span>{t('loadingInformation')}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 animate-pulse motion-reduce:animate-none">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2">
                        <div className="h-2.5 w-20 rounded bg-slate-200" />
                        <div className="h-4 w-32 rounded bg-slate-200" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="min-h-[88px]" aria-busy="true" />
              )
            ) : landslideFetchError ? (
              <div className="rounded-xl bg-[#FDF2F2] border border-[#FECACA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <i className="fas fa-triangle-exclamation text-[#DC2626] text-lg mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[#991B1B]">{t('errorBulletinsTitle')}</div>
                    <p className="text-xs text-[#7F1D1D] leading-relaxed">{t('errorBulletinsBody')}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadData(true)}
                  className="px-4 min-h-[40px] py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer shrink-0 transition"
                >
                  {t('retryFetch')}
                </button>
              </div>
            ) : activeBulletin ? (
              <div className="space-y-4">
                {/* Metadata row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                    <div className="text-[11px] font-semibold text-[#64748B]">{t('bulletinRef')}</div>
                    <div className="text-xs sm:text-sm font-extrabold text-[#0B2340] mt-1 break-words">
                      {activeBulletin.metadata?.message_id || activeBulletin.title}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                    <div className="text-[11px] font-semibold text-[#64748B]">{t('publishedTime')}</div>
                    <div className="text-xs sm:text-sm font-extrabold text-[#0B2340] mt-1">
                      {activeBulletin.published_iso
                        ? formatDateTime(activeBulletin.published_iso, locale, true)
                        : activeBulletin.analyzed_at || '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                    <div className="text-[11px] font-semibold text-[#64748B]">{t('validityPeriod')}</div>
                    <div className="text-xs sm:text-sm font-extrabold text-[#0B2340] mt-1 break-words">
                      {activeBulletin.metadata?.validity_period_raw || '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                    <div className="text-[11px] font-semibold text-[#64748B]">{t('revisionLabel')}</div>
                    <div className="text-xs sm:text-sm font-extrabold text-[#0B2340] mt-1 break-words">
                      {activeBulletin.metadata?.update && activeBulletin.metadata.update !== '-'
                        ? activeBulletin.metadata.update
                        : '—'}
                    </div>
                  </div>
                </div>

                {/* Severity Counters */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-[#FDF2F2] border border-[#FECACA] p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#991B1B]">{t('level3Label')}</div>
                      <p className="text-[11px] text-[#7F1D1D] mt-0.5 leading-snug">{t('level3Desc')}</p>
                    </div>
                    <span className="text-2xl sm:text-3xl font-black text-[#DC2626] tabular-nums shrink-0">
                      {activeBulletin.summary?.level_3_red_count ?? 0}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#92400E]">{t('level2Label')}</div>
                      <p className="text-[11px] text-[#78350F] mt-0.5 leading-snug">{t('level2Desc')}</p>
                    </div>
                    <span className="text-2xl sm:text-3xl font-black text-[#D97706] tabular-nums shrink-0">
                      {activeBulletin.summary?.level_2_amber_count ?? 0}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FEFCE8] border border-[#FEF08A] p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#854D0E]">{t('level1Label')}</div>
                      <p className="text-[11px] text-[#713F12] mt-0.5 leading-snug">{t('level1Desc')}</p>
                    </div>
                    <span className="text-2xl sm:text-3xl font-black text-[#CA8A04] tabular-nums shrink-0">
                      {activeBulletin.summary?.level_1_yellow_count ?? 0}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl bg-[#F0F7F4] border border-[#B7DEC9] p-4 flex items-start gap-3">
                  <i className="fas fa-circle-check text-[#0E5A64] text-lg mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <div className="text-sm font-bold text-[#14532D]">{t('noDistrictsActive')}</div>
                    <p className="text-xs text-[#166534] leading-relaxed">{t('noDistrictsActiveBody')}</p>
                  </div>
                </div>

                {latestPastBulletin && (
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-[#E2E8F0] text-[#334155] text-[10px] font-bold uppercase tracking-wide shrink-0">
                        {t('pastBadge')}
                      </span>
                      <span className="truncate">
                        {t('latestArchivedNote', {
                          title: latestPastBulletin.title,
                          time: latestBulletinTimestamp || '—',
                        })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPast(true);
                        document.getElementById('past-bulletins')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="text-xs font-bold text-[#087985] hover:underline cursor-pointer shrink-0"
                    >
                      {t('viewArchivedBulletins')}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Special Attention Areas Banner */}
            {activeBulletin?.metadata?.special_attention_areas && (
              <div className="rounded-xl bg-[#FDF2F2] border border-[#F8B4B4] p-4 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
                  <i className="fas fa-road-barrier text-sm" aria-hidden="true" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-[#991B1B]">
                    {t('specialAttentionTitle')}
                  </div>
                  <p className="text-xs sm:text-sm text-[#7F1D1D] leading-relaxed break-words">
                    {activeBulletin.metadata.special_attention_areas}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* C. Landslide Risk Map + Active Warnings Panel */}
          <LandslideRiskMap
            bulletin={activeBulletin}
            latestPastBulletin={latestPastBulletin}
            loading={loading}
            showSkeleton={showSkeleton}
            fetchError={landslideFetchError}
            onSelectDistrict={(d) => handleDistrictChange(d)}
            onViewDetails={() => {
              document.getElementById('district-warnings')?.scrollIntoView({ behavior: 'smooth' });
            }}
            onRetry={() => void loadData(true)}
          />

          {/* D. Location Selection (Triggers Warning Lookup & Centered Modal — NEVER on scroll) */}
          <section
            aria-label={t('locationCardTitle')}
            className="rounded-2xl bg-white border border-[#CBE3EA] shadow-xs p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E6F4F7] border border-[#BFE0E8] text-[#087985] flex items-center justify-center shrink-0">
                  <i className="fas fa-location-crosshairs text-base" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0B2340]">
                    {t('locationCardTitle')}
                  </h2>
                  <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                    {t('locationCardSubtitle')}
                  </p>
                </div>
              </div>

              {(selectedDistrict || selectedArea) && (
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="px-3.5 min-h-[38px] py-1.5 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-xs font-bold text-[#334155] transition cursor-pointer shrink-0"
                >
                  <i className="fas fa-rotate-left mr-1.5 text-[11px]" aria-hidden="true" />
                  {t('clearSelection')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. District dropdown */}
              <div className="space-y-1.5">
                <label
                  htmlFor="landslide-district-select"
                  className="block text-xs font-bold text-[#0B2340]"
                >
                  {t('districtLabel')}
                </label>
                <select
                  id="landslide-district-select"
                  value={selectedDistrict}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full min-w-0 max-w-full truncate bg-white border border-[#BFE0E8] rounded-xl px-3.5 min-h-[48px] py-2.5 text-base sm:text-sm font-medium text-[#0B2340] focus:outline-none focus:border-[#087985] focus:ring-2 focus:ring-[#087985]/20 transition cursor-pointer"
                >
                  <option value="">{t('districtPlaceholder')}</option>
                  {districtOptions.map((d) => (
                    <option key={d} value={d}>
                      {getLocalizedDistrictName(d, locale)}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Dependent GN Division / GA Area dropdown */}
              <div className="space-y-1.5">
                <label
                  htmlFor="landslide-area-select"
                  className="block text-xs font-bold text-[#0B2340]"
                >
                  {t('areaLabel')}
                </label>
                <select
                  id="landslide-area-select"
                  value={selectedArea}
                  disabled={!selectedDistrict}
                  onChange={(e) => handleAreaChange(e.target.value)}
                  className="w-full min-w-0 max-w-full truncate bg-white border border-[#BFE0E8] rounded-xl px-3.5 min-h-[48px] py-2.5 text-base sm:text-sm font-medium text-[#0B2340] focus:outline-none focus:border-[#087985] focus:ring-2 focus:ring-[#087985]/20 transition cursor-pointer disabled:opacity-55 disabled:bg-[#F2F8FA] disabled:cursor-not-allowed"
                >
                  <option value="">
                    {selectedDistrict ? t('areaPlaceholder') : t('areaPlaceholderDisabled')}
                  </option>
                  {areaOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Selection Result Inline Status */}
            {checkingLocation && selectedDistrict && selectedArea && (
              <div className="rounded-xl bg-[#F0F9FA] border border-[#BFE0E8] px-4 py-3 text-xs text-[#054E56] flex items-center gap-2.5">
                <i
                  className="fas fa-circle-notch fa-spin motion-reduce:animate-none shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {t('checkingLocation', {
                    area: getLocalizedGnZoneName(selectedArea, locale),
                    district: getLocalizedDistrictName(selectedDistrict, locale),
                  })}
                </span>
              </div>
            )}

            {!checkingLocation &&
              locationResult &&
              (locationResult.dataUnavailable ? (
                <div className="rounded-xl bg-[#FFFBEB] border border-[#FCD34D] p-4 flex items-start gap-3">
                  <i className="fas fa-triangle-exclamation text-[#D97706] text-base mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <div className="text-xs sm:text-sm font-bold text-[#92400E]">
                      {t('warningUnavailableTitle')}
                    </div>
                    <p className="text-xs text-[#78350F] leading-relaxed">
                      {t('warningUnavailableBody', {
                        area: getLocalizedGnZoneName(locationResult.area, locale),
                        district: getLocalizedDistrictName(locationResult.district, locale),
                      })}
                    </p>
                  </div>
                </div>
              ) : locationResult.landslide || locationResult.flood ? (
                <div className="rounded-xl bg-[#FDF2F2] border border-[#FECACA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <i className="fas fa-bell text-[#DC2626] mt-0.5 shrink-0" aria-hidden="true" />
                    <div className="text-xs text-[#991B1B] font-semibold">
                      {t('modalLocationMeta', {
                        area: getLocalizedGnZoneName(locationResult.area, locale),
                        district: getLocalizedDistrictName(locationResult.district, locale),
                      })}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="px-4 min-h-[38px] py-1.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer shrink-0 transition"
                  >
                    {t('reopenWarning')}
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-[#F0F7F4] border border-[#B7DEC9] p-4 flex items-start gap-3">
                  <i className="fas fa-circle-check text-[#0E5A64] text-base mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <div className="text-xs sm:text-sm font-bold text-[#14532D]">
                      {t('noActiveWarningTitle')}
                    </div>
                    <p className="text-xs text-[#166534] leading-relaxed">
                      {t('noActiveWarningBody', {
                        area: getLocalizedGnZoneName(locationResult.area, locale),
                        district: getLocalizedDistrictName(locationResult.district, locale),
                      })}
                    </p>
                  </div>
                </div>
              ))}
          </section>

          {/* E. District-wise Warning Overview */}
          {activeBulletin && (activeBulletin.districts?.length ?? 0) > 0 && (
            <section id="district-warnings" className="scroll-mt-24 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-[#0B2340] flex items-center gap-2">
                  <i className="fas fa-map-marked-alt text-[#B45309]" aria-hidden="true" />
                  <span>{t('districtsHeading')}</span>
                </h2>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-white border border-[#E2E8F0] text-[#475569]">
                  {t('districtsCount', { count: activeBulletin.districts?.length ?? 0 })}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(activeBulletin.districts ?? []).map((d) => {
                  const highest = getDistrictHighestLevel(d) ?? 'yellow';
                  const isSelected =
                    Boolean(selectedDistrict) &&
                    d.district.trim().toLowerCase() === selectedDistrict.trim().toLowerCase();
                  const updatedStr = activeBulletin.published_iso
                    ? formatDateTime(activeBulletin.published_iso, locale, true)
                    : activeBulletin.analyzed_at || '';

                  return (
                    <article
                      key={d.district}
                      id={`district-card-${d.district.trim().toLowerCase().replace(/\s+/g, '-')}`}
                      className={`rounded-2xl bg-white border p-5 space-y-3 shadow-xs transition ${
                        isSelected
                          ? 'border-[#DC2626] ring-2 ring-red-100'
                          : 'border-[#E2E8F0] hover:border-[#BFE0E8]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm sm:text-base font-extrabold text-[#0B2340]">
                              {t('districtCardSuffix', {
                                district: getLocalizedDistrictName(d.district, locale),
                              })}
                            </h3>
                            {isSelected && (
                              <span className="px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-bold">
                                {t('selectedDistrictBadge')}
                              </span>
                            )}
                          </div>
                          {updatedStr && (
                            <p className="text-[11px] text-[#64748B] mt-0.5">
                              {t('updatedAt', { time: updatedStr })}
                            </p>
                          )}
                        </div>
                        <WarningSeverityBadge
                          severity={highest}
                          label={levelBadgeLabel(highest)}
                          pulse={highest === 'red'}
                        />
                      </div>

                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        {t('affectedDivisions')}
                      </div>
                      {renderDistrictDivisions(d)}
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* F. Landslide & Road Safety Information */}
          <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-xs p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#0B2340] flex items-center gap-2">
                <i className="fas fa-shield-halved text-[#087985]" aria-hidden="true" />
                <span>{t('safetyHeading')}</span>
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">{t('safetySubtitle')}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                {
                  icon: 'fa-eye',
                  color: 'bg-amber-50 text-amber-700 border-amber-200',
                  title: t('safetySignsTitle'),
                  body: t('safetySignsBody'),
                },
                {
                  icon: 'fa-person-running',
                  color: 'bg-red-50 text-red-700 border-red-200',
                  title: t('safetyEvacuateTitle'),
                  body: t('safetyEvacuateBody'),
                },
                {
                  icon: 'fa-car-burst',
                  color: 'bg-orange-50 text-orange-700 border-orange-200',
                  title: t('safetyRoadsTitle'),
                  body: t('safetyRoadsBody'),
                },
                {
                  icon: 'fa-kit-medical',
                  color: 'bg-teal-50 text-teal-800 border-teal-200',
                  title: t('safetyEmergencyTitle'),
                  body: t('safetyEmergencyBody'),
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 space-y-2"
                >
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${card.color}`}>
                    <i className={`fas ${card.icon} text-sm`} aria-hidden="true" />
                  </div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#0B2340] leading-snug">
                    {card.title}
                  </h3>
                  <p className="text-xs text-[#475569] leading-relaxed">{card.body}</p>
                </div>
              ))}
            </div>
          </section>

          {/* G. Past Warnings (Expandable Archive) */}
          {pastReports.length > 0 && (
            <section
              id="past-bulletins"
              className="scroll-mt-24 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <i className="fas fa-clock-rotate-left text-[#087985]" aria-hidden="true" />
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0B2340]">
                    {t('pastHeading')}
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569] text-[11px] font-bold">
                    {pastReports.length}
                  </span>
                </div>

                {activeBulletin && (
                  <button
                    type="button"
                    onClick={() => setShowPast((v) => !v)}
                    aria-expanded={showPast}
                    className="px-3.5 min-h-[36px] py-1.5 rounded-full bg-[#E6F4F7] hover:bg-[#087985] text-[#054E56] hover:text-white text-xs font-bold transition cursor-pointer"
                  >
                    {showPast
                      ? t('pastHide')
                      : t('pastShow', { count: pastReports.length })}
                  </button>
                )}
              </div>

              {(!activeBulletin || showPast) && (
                <div className="space-y-3">
                  {pastReports.slice(0, 8).map((r) => {
                    const isExpanded = expandedPastId === r.doc_id;
                    const pubStr = r.published_iso
                      ? formatDateTime(r.published_iso, locale, true)
                      : r.analyzed_at || '—';

                    return (
                      <div
                        key={r.doc_id}
                        className="rounded-xl border border-[#E6E1D6] bg-[#FAF8F4]/70 overflow-hidden"
                      >
                        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-[#E2E8F0] text-[#475569] text-[10px] font-bold">
                                {t('pastBadge')}
                              </span>
                              <span className="text-xs sm:text-sm font-bold text-[#0B2340] break-words">
                                {r.title}
                              </span>
                              {r.metadata?.message_id && (
                                <span className="font-mono text-[11px] text-[#64748B]">
                                  {r.metadata.message_id}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#475569] break-words">
                              <strong>{t('publishedTime')}:</strong> {pubStr} &bull;{' '}
                              <strong>{t('pastDistrictsLabel')}:</strong>{' '}
                              {(r.districts ?? [])
                                .map((d) => getLocalizedDistrictName(d.district, locale))
                                .join(', ') || t('pastNoDistricts')}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold">
                              L3: {r.summary?.level_3_red_count ?? 0}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                              L2: {r.summary?.level_2_amber_count ?? 0}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-yellow-50 text-yellow-800 border border-yellow-200 text-[11px] font-bold">
                              L1: {r.summary?.level_1_yellow_count ?? 0}
                            </span>
                            {(r.districts?.length ?? 0) > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedPastId(isExpanded ? null : r.doc_id)
                                }
                                className="px-3 py-1 rounded-full border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[11px] font-bold text-[#0B2340] cursor-pointer"
                              >
                                {isExpanded ? t('pastHideDetails') : t('pastViewDetails')}
                              </button>
                            )}
                          </div>
                        </div>

                        {isExpanded && (r.districts?.length ?? 0) > 0 && (
                          <div className="px-4 pb-4 pt-2 border-t border-[#E6E1D6] grid grid-cols-1 md:grid-cols-2 gap-3 bg-white">
                            {(r.districts ?? []).map((d) => (
                              <div key={d.district} className="space-y-1.5">
                                <div className="text-xs font-extrabold text-[#0B2340]">
                                  {t('districtCardSuffix', {
                                    district: getLocalizedDistrictName(d.district, locale),
                                  })}
                                </div>
                                {renderDistrictDivisions(d)}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* H. Official Sources & Emergency Hotlines */}
          <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-xs p-5 sm:p-6 space-y-4">
            <h2 className="text-sm sm:text-base font-extrabold text-[#0B2340] flex items-center gap-2">
              <i className="fas fa-landmark text-[#087985]" aria-hidden="true" />
              <span>{t('sourcesHeading')}</span>
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {[
                { name: t('sourceDmcName'), role: t('sourceDmcRole'), icon: 'fa-tower-broadcast' },
                { name: t('sourceNbroName'), role: t('sourceNbroRole'), icon: 'fa-mountain' },
                { name: t('sourceIrrigationName'), role: t('sourceIrrigationRole'), icon: 'fa-water' },
              ].map((src) => (
                <div
                  key={src.name}
                  className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 flex items-start gap-3"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#E6F4F7] text-[#087985] flex items-center justify-center shrink-0">
                    <i className={`fas ${src.icon} text-sm`} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-[#0B2340]">{src.name}</div>
                    <p className="text-[11px] text-[#475569] mt-0.5 leading-relaxed">{src.role}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
              {[
                { code: '117', label: tHeader('emergencyDmcLabel'), accent: 'bg-[#FDF2F2] border-[#E5989B] text-[#991B1B]' },
                { code: '1990', label: tHeader('emergencyAmbulanceLabel'), accent: 'bg-[#F0F7F4] border-[#B7DEC9] text-[#14532D]' },
                { code: '119', label: tHeader('emergencyPoliceLabel'), accent: 'bg-[#F5F2EB] border-[#DDD7C9] text-[#111827]' },
                { code: '110', label: tHeader('emergencyFireLabel'), accent: 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]' },
              ].map((h) => (
                <a
                  key={h.code}
                  href={`tel:${h.code}`}
                  className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition hover:brightness-95 ${h.accent}`}
                >
                  <span className="text-xs font-bold leading-snug break-words">{h.label}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/90 text-[#111827] font-mono text-xs font-extrabold border border-black/10 shrink-0">
                    {h.code}
                  </span>
                </a>
              ))}
            </div>
          </section>
        </main>

        <Footer />
      </div>

      {/* Centered Selection-Triggered Warning Modal */}
      {modalOpen && locationResult && (locationResult.landslide || locationResult.flood) && (
        <LocationWarningModal
          result={locationResult}
          onClose={handleCloseModal}
          onViewDetails={handleViewModalDetails}
        />
      )}
    </>
  );
}
