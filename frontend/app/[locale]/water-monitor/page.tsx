'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { Line } from 'react-chartjs-2';
import { useLocale, useTranslations } from 'next-intl';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { HistoryPoint, StationInfo, StationPredictionNode } from '@/lib/types';
import { formatDateTime, formatDecimal, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import DataFreshnessBadge from '@/components/DataFreshnessBadge';
import SafetyThresholdsCard from '@/components/SafetyThresholdsCard';
import Footer from '@/components/Footer';
import { LazyCardSkeleton, PageShellSkeleton } from '@/components/LazySection';

const StationMapCard = dynamic(() => import('@/components/StationMapCard'), {
  ssr: false,
  loading: () => <LazyCardSkeleton minHeight={420} />,
});

function WaterMonitorContent() {
  const locale = useLocale();
  const tZone = useTranslations('stationTargeting');
  const tRead = useTranslations('readings');
  const tCharts = useTranslations('charts');
  const tErr = useTranslations('errors');
  const tCommon = useTranslations('common');

  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();
  const [stations, setStations] = useState<StationInfo[] | null>(null);
  const [predNodes, setPredNodes] = useState<StationPredictionNode[]>([]);
  const [loadedRiver, setLoadedRiver] = useState('');
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null);
  const [stationHistory, setStationHistory] = useState<HistoryPoint[]>([]);
  const [mobileTab, setMobileTab] = useState<'map' | 'stations'>('map');
  const [error, setError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('');

  const statusMeta = (level: number | null, minor: number, major: number, critical: number) => {
    if (level === null || !Number.isFinite(level)) {
      return {
        text: tRead('noReading'),
        color: 'text-[#64748B] bg-[#F8FAFC] border-[#CBD5E1]',
        bar: 'bg-[#94A3B8]',
      };
    }
    if (critical > 0 && level >= critical) {
      return {
        text: tRead('statusCriticalShort'),
        color: 'text-[#991B1B] bg-[#FDF2F2] border-[#FECACA]',
        bar: 'bg-[#C82333]',
      };
    }
    if (major > 0 && level >= major) {
      return {
        text: tRead('statusMajorShort'),
        color: 'text-[#9A3412] bg-[#FFF5EB] border-[#FED7AA]',
        bar: 'bg-[#EA580C]',
      };
    }
    if (minor > 0 && level >= minor) {
      return {
        text: tRead('statusMinorShort'),
        color: 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]',
        bar: 'bg-[#D97706]',
      };
    }
    return {
      text: tRead('statusNormalShort'),
      color: 'text-[#14532D] bg-[#F0F7F4] border-[#B7DEC9]',
      bar: 'bg-[#087985]',
    };
  };

  useEffect(() => {
    const rKey = selectedRiverId;
    let active = true;
    const load = (background = false) => {
      if (background) setIsRefreshing(true);
      Promise.all([
        api.stations(rKey),
        api.predictions(rKey).catch(() => [] as StationPredictionNode[]),
      ])
        .then(([s, preds]) => {
          if (!active) return;
          setStations(s);
          setPredNodes(preds);
          setLoadedRiver(rKey);
          setSelectedStationId((prev) =>
            prev && s.some((x) => x.id === prev) ? prev : s[0]?.id ?? null
          );
          setError(false);
          setLastUpdatedLabel(formatTimeHHMM(new Date(), locale));
        })
        .catch(() => {
          if (active) {
            setLoadedRiver(rKey);
            setError(true);
          }
        })
        .finally(() => {
          if (active && background) setIsRefreshing(false);
        });
    };
    load(false);
    const id = window.setInterval(() => load(true), 30_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [locale, selectedRiverId]);

  const loading = loadedRiver !== selectedRiverId;
  const visibleStations = useMemo(() => (loading ? [] : stations ?? []), [loading, stations]);
  const selectedStation = useMemo(
    () => visibleStations.find((s) => s.id === selectedStationId) ?? visibleStations[0] ?? null,
    [visibleStations, selectedStationId]
  );

  // Fetch recent 48h history for the selected station's mini trend chart & trend calculation
  useEffect(() => {
    const stId = selectedStation?.id;
    if (!stId) return;
    let active = true;
    api
      .stationHistory(stId, { days: 2 })
      .then((rows) => {
        if (active) setStationHistory(rows);
      })
      .catch(() => {
        if (active) setStationHistory([]);
      });
    return () => {
      active = false;
    };
  }, [selectedStation?.id]);

  const handleSelectStation = useCallback((st: StationInfo) => {
    setSelectedStationId(st.id);
  }, []);

  const selectedPred = useMemo(
    () => (selectedStation ? predNodes.find((p) => p.id === selectedStation.id) ?? null : null),
    [predNodes, selectedStation]
  );

  const selectedLevel =
    selectedStation && selectedStation.current_water_level !== ''
      ? parseFloat(selectedStation.current_water_level)
      : NaN;
  const validSelectedLevel = Number.isFinite(selectedLevel) ? selectedLevel : null;

  const trend = useMemo(() => {
    if (validSelectedLevel === null || stationHistory.length < 2) return null;
    const pts = stationHistory
      .map((h) => ({
        ms: new Date(h.recorded_at.includes('T') ? h.recorded_at : h.recorded_at.replace(' ', 'T')).getTime(),
        v: parseFloat(h.scaled_depth_meters),
      }))
      .filter((p) => Number.isFinite(p.ms) && Number.isFinite(p.v))
      .sort((a, b) => a.ms - b.ms);
    if (pts.length < 2) return null;
    const prev = pts[Math.max(0, pts.length - 3)];
    const delta = validSelectedLevel - prev.v;
    if (Math.abs(delta) < 0.03) return { dir: 'stable' as const, delta: 0 };
    return { dir: delta > 0 ? ('rising' as const) : ('falling' as const), delta: Math.abs(delta) };
  }, [stationHistory, validSelectedLevel]);

  const miniChart = useMemo(() => {
    const pts = stationHistory
      .map((h) => ({
        label: formatDateTime(h.recorded_at, locale, false),
        v: parseFloat(h.scaled_depth_meters),
      }))
      .filter((p) => Number.isFinite(p.v));
    return {
      labels: pts.map((p) => p.label),
      values: pts.map((p) => p.v),
    };
  }, [locale, stationHistory]);

  const unitM = tCommon('unitMeters');
  const unitMm = tCommon('unitMillimeters');
  const unitC = tCommon('unitCelsius');
  const unitPct = tCommon('unitPercent');

  const selectedTitle = selectedStation
    ? getLocalizedStationName(selectedStation.name, locale)
    : activeRiver.name;

  const selMinor = selectedStation ? parseFloat(selectedStation.minor_flood_m) || 0 : 0;
  const selMajor = selectedStation ? parseFloat(selectedStation.major_flood_m) || 0 : 0;
  const selCritical = selectedStation ? parseFloat(selectedStation.critical_flood_m) || 0 : 0;
  const selStatus = statusMeta(validSelectedLevel, selMinor, selMajor, selCritical);

  return (
    <div className="min-h-dvh bg-[#F7F8F5] text-[#0B2340] flex flex-col overflow-x-hidden">
      <AppHeader
        selectedRiverId={selectedRiverId}
        riverName={activeRiver.name}
        assignedStationId={selectedStation?.id ?? null}
        assignedStationName={selectedStation ? selectedTitle : null}
      />

      <ZoneContextBar
        rivers={rivers}
        selectedRiverId={selectedRiverId}
        activeRiver={activeRiver}
        onRiverChange={setSelectedRiverId}
        assignedStationId={selectedStation?.id ?? null}
        assignedStationName={selectedStation?.name ?? null}
        lastUpdatedLabel={lastUpdatedLabel}
        isRefreshing={loading || isRefreshing}
        refreshFailed={error}
        subtitleOverride={tZone('subtitleLiveMonitor')}
      />

      <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {error && (
          <div className="text-xs text-[#7F1D1D] font-medium p-4 bg-[#FDF2F2] border border-[#FECACA] rounded-2xl flex items-center gap-2">
            <i className="fas fa-exclamation-triangle" aria-hidden="true" />
            <span>{tErr('telemetryOffline', { river: activeRiver.name })}</span>
          </div>
        )}

        {/* Mobile Map / Stations Toggle */}
        <div className="lg:hidden flex items-center justify-between gap-2 bg-white border border-[#E2E8F0] rounded-2xl p-1.5 shadow-[0_1px_3px_rgba(11,35,64,0.04)]">
          <button
            type="button"
            onClick={() => setMobileTab('map')}
            className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mobileTab === 'map'
                ? 'bg-[#087985] text-white shadow-xs'
                : 'text-[#475569] hover:text-[#0B2340]'
            }`}
          >
            <i className="fas fa-map-location-dot" aria-hidden="true" />
            <span>{tCharts('mapViewTab')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('stations')}
            className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mobileTab === 'stations'
                ? 'bg-[#087985] text-white shadow-xs'
                : 'text-[#475569] hover:text-[#0B2340]'
            }`}
          >
            <i className="fas fa-list-ul" aria-hidden="true" />
            <span>{tCharts('stationsTab', { count: visibleStations.length })}</span>
          </button>
        </div>

        {/* Desktop Side-by-Side: Interactive Map (Left) + Station Overview List (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-5 items-stretch">
          {/* A. Primary Interactive Google Map */}
          <div className={`${mobileTab === 'map' ? 'block' : 'hidden'} lg:block min-h-[420px] h-full`}>
            <StationMapCard
              riverKey={selectedRiverId}
              riverName={activeRiver.name}
              riverLat={activeRiver.latitude}
              riverLon={activeRiver.longitude}
              stationId={selectedStation?.id ?? null}
              onSelectStation={handleSelectStation}
            />
          </div>

          {/* B. Station Overview List */}
          <section
            className={`${
              mobileTab === 'stations' ? 'flex' : 'hidden'
            } lg:flex flex-col rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3 max-h-[520px]`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
              <h2 className="text-sm font-bold text-[#0B2340] flex items-center gap-2">
                <i className="fas fa-tower-broadcast text-[#087985]" aria-hidden="true" />
                <span>{tCharts('riverStationsHeading', { river: activeRiver.name })}</span>
              </h2>
              <span className="text-[11px] font-semibold text-[#64748B]">
                {tCharts('activeStationsCount', { count: visibleStations.length })}
              </span>
            </div>

            {loading && !error ? (
              <div className="flex-1 flex items-center justify-center text-xs text-[#64748B] animate-pulse py-10">
                {tCharts('loadingStations', { river: activeRiver.name })}
              </div>
            ) : visibleStations.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-[#64748B] py-10 text-center">
                {tCharts('noLiveStations', { river: activeRiver.name })}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                {visibleStations.map((st) => {
                  const lvlNum = parseFloat(st.current_water_level);
                  const validLvl = Number.isFinite(lvlNum) ? lvlNum : null;
                  const sMeta = statusMeta(
                    validLvl,
                    parseFloat(st.minor_flood_m) || 0,
                    parseFloat(st.major_flood_m) || 0,
                    parseFloat(st.critical_flood_m) || 0
                  );
                  const isSelected = selectedStation?.id === st.id;

                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleSelectStation(st)}
                      className={`fm-card-interactive w-full text-left rounded-xl border p-3.5 cursor-pointer ${
                        isSelected
                          ? 'bg-[#F0F9FA] border-[#087985] ring-1 ring-[#087985]/30 shadow-[0_4px_14px_-6px_rgba(8,121,133,0.22)]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#9ACCD8] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#0B2340] truncate">
                            {getLocalizedStationName(st.name, locale)}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${sMeta.color}`}>
                              {sMeta.text}
                            </span>
                            <DataFreshnessBadge
                              recordedAt={st.recorded_at}
                              hasValidValue={validLvl !== null}
                              compact
                            />
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-lg font-extrabold text-[#0B2340] tabular-nums leading-none">
                            {validLvl !== null ? formatDecimal(validLvl, locale, 2) : '--'}
                            <span className="text-xs font-semibold text-[#64748B] ml-0.5">{unitM}</span>
                          </div>
                          <div className="text-[10px] text-[#64748B] mt-1">
                            {st.recorded_at ? formatDateTime(st.recorded_at, locale, false) : tRead('noActiveFeed')}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* C. Selected Station Details Panel */}
        {selectedStation && (
          <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F1F5F9] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold text-[#0B2340]">{selectedTitle}</h3>
                  <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${selStatus.color}`}>
                    {selStatus.text}
                  </span>
                  <DataFreshnessBadge
                    recordedAt={selectedStation.recorded_at}
                    hasValidValue={validSelectedLevel !== null}
                  />
                </div>
                <p className="text-xs text-[#64748B] mt-1">
                  {activeRiver.name} · {parseFloat(selectedStation.latitude).toFixed(4)}°N,{' '}
                  {parseFloat(selectedStation.longitude).toFixed(4)}°E
                  {selectedStation.recorded_at
                    ? ` · ${tCharts('lastUpdatedAt', { time: formatDateTime(selectedStation.recorded_at, locale, true) })}`
                    : ''}
                </p>
              </div>

              {trend && (
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold self-start sm:self-center ${
                    trend.dir === 'rising'
                      ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                      : trend.dir === 'falling'
                        ? 'bg-[#F0F9FA] border-[#CBE3EA] text-[#087985]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                  }`}
                >
                  <i
                    className={`fas ${
                      trend.dir === 'rising'
                        ? 'fa-arrow-trend-up'
                        : trend.dir === 'falling'
                          ? 'fa-arrow-trend-down'
                          : 'fa-minus'
                    } text-[11px]`}
                    aria-hidden="true"
                  />
                  <span>
                    {trend.dir === 'rising'
                      ? tRead('trendRising', { delta: formatDecimal(trend.delta, locale, 2) })
                      : trend.dir === 'falling'
                        ? tRead('trendFalling', { delta: formatDecimal(trend.delta, locale, 2) })
                        : tRead('trendStable')}
                  </span>
                </span>
              )}
            </div>

            {/* Live Readings Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  {tRead('waterLevel')}
                </div>
                <div className="text-2xl font-extrabold text-[#0B2340] mt-1 tabular-nums">
                  {validSelectedLevel !== null ? formatDecimal(validSelectedLevel, locale, 2) : '--'}{' '}
                  <span className="text-sm font-semibold text-[#64748B]">{unitM}</span>
                </div>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  {tRead('rainfall')}
                </div>
                <div className="text-2xl font-extrabold text-[#087985] mt-1 tabular-nums">
                  {selectedPred ? formatDecimal(selectedPred.current.rainfall, locale, 1) : '--'}{' '}
                  <span className="text-sm font-semibold text-[#64748B]">{unitMm}</span>
                </div>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  {tRead('temperature')}
                </div>
                <div className="text-2xl font-extrabold text-[#0B2340] mt-1 tabular-nums">
                  {selectedPred?.current.temperature !== null && selectedPred?.current.temperature !== undefined
                    ? formatDecimal(selectedPred.current.temperature, locale, 1)
                    : '--'}{' '}
                  <span className="text-sm font-semibold text-[#64748B]">{unitC}</span>
                </div>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  {tRead('relativeHumidity')}
                </div>
                <div className="text-2xl font-extrabold text-[#0B2340] mt-1 tabular-nums">
                  {selectedPred?.current.humidity !== null && selectedPred?.current.humidity !== undefined
                    ? Math.round(selectedPred.current.humidity)
                    : '--'}
                  <span className="text-sm font-semibold text-[#64748B] ml-0.5">{unitPct}</span>
                </div>
              </div>
            </div>

            {/* Thresholds + Mini Historical Trend */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
              <SafetyThresholdsCard
                targetLabel={selectedTitle}
                riverName={activeRiver.name}
                hasStationData={Boolean(selectedStation)}
                hasStations={visibleStations.length > 0}
                riverLoading={loading}
                waterLevel={validSelectedLevel}
                minorM={selMinor}
                majorM={selMajor}
                criticalM={selCritical}
                statusBarClass={selStatus.bar}
              />

              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex flex-col justify-between space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#0B2340] flex items-center gap-1.5">
                    <i className="fas fa-chart-line text-[#087985]" aria-hidden="true" />
                    <span>{tCharts('recent48hTrend')}</span>
                  </h4>
                  <span className="text-[11px] text-[#64748B]">{unitM}</span>
                </div>
                {miniChart.values.length > 1 ? (
                  <div className="h-[190px] w-full">
                    <Line
                      key={`mini-trend-${selectedStation.id}-${locale}`}
                      data={{
                        labels: miniChart.labels,
                        datasets: [
                          {
                            label: tCharts('waterLevelUnit'),
                            data: miniChart.values,
                            borderColor: '#087985',
                            backgroundColor: 'rgba(8, 121, 133, 0.12)',
                            borderWidth: 2,
                            pointRadius: 0,
                            tension: 0.3,
                            fill: true,
                          },
                        ],
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                          x: { grid: { display: false }, ticks: { color: '#64748B', font: { size: 9 }, maxTicksLimit: 5 } },
                          y: { beginAtZero: true, grid: { color: 'rgba(11,35,64,0.06)' }, ticks: { color: '#475569', font: { size: 10 } } },
                        },
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-xs text-[#64748B] min-h-[160px]">
                    {tCharts('noHistory', { target: selectedTitle })}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function WaterMonitorPage() {
  return (
    <Suspense fallback={<PageShellSkeleton />}>
      <RiverProvider>
        <WaterMonitorContent />
      </RiverProvider>
    </Suspense>
  );
}
