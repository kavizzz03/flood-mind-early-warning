'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Bar, Line } from 'react-chartjs-2';
import { useLocale, useTranslations } from 'next-intl';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { MatrixStation } from '@/lib/types';
import { formatDateTime, formatDecimal, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import MetricStatCard from '@/components/MetricStatCard';
import Footer from '@/components/Footer';
import { PageShellSkeleton } from '@/components/LazySection';

const RANGE_OPTIONS = [
  { key: '24h', matrixRange: '24h' },
  { key: '4d', matrixRange: '4d' },
  { key: '7d', matrixRange: '7d' },
  { key: '30d', matrixRange: '1m' },
] as const;

type RangeKey = (typeof RANGE_OPTIONS)[number]['key'];

interface StationAggregate {
  id: number;
  name: string;
  avgLevel: number | null;
  peakLevel: number | null;
  totalRain: number;
  validWaterCount: number;
  minorCrossings: number;
  majorCrossings: number;
  criticalCrossings: number;
  minorM: number;
  majorM: number;
  criticalM: number;
}

function AnalyticsContent() {
  const locale = useLocale();
  const tZone = useTranslations('stationTargeting');
  const tCharts = useTranslations('charts');
  const tRead = useTranslations('readings');
  const tTools = useTranslations('tools');
  const tCommon = useTranslations('common');

  const rangeLabels: Record<RangeKey, string> = {
    '24h': tTools('range24h'),
    '4d': tTools('rangeDays', { days: 4 }),
    '7d': tTools('rangeDays', { days: 7 }),
    '30d': tTools('rangeDays', { days: 30 }),
  };

  const searchParams = useSearchParams();
  const initialStationParam = searchParams.get('station_id');
  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();

  const [range, setRange] = useState<RangeKey>('7d');
  const [stationFilter, setStationFilter] = useState<string>(initialStationParam || 'all');
  const [matrix, setMatrix] = useState<MatrixStation[] | null>(null);
  const [loadedScope, setLoadedScope] = useState('');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('');

  const activeRangeCfg = RANGE_OPTIONS.find((r) => r.key === range) ?? RANGE_OPTIONS[2];
  const activeRangeLabel = rangeLabels[activeRangeCfg.key];
  const scopeKey = `${selectedRiverId}:${activeRangeCfg.matrixRange}`;

  useEffect(() => {
    let active = true;
    api
      .historicalMatrix(activeRangeCfg.matrixRange, selectedRiverId)
      .then((rows) => {
        if (!active) return;
        setMatrix(rows);
        setLoadedScope(scopeKey);
        setLastUpdatedLabel(formatTimeHHMM(new Date(), locale));
        setStationFilter((prev) => {
          if (prev === 'all') return 'all';
          return rows.some((r) => String(r.station_metadata.id) === prev) ? prev : 'all';
        });
      })
      .catch(() => {
        if (active) {
          setMatrix([]);
          setLoadedScope(scopeKey);
        }
      });
    return () => {
      active = false;
    };
  }, [activeRangeCfg.matrixRange, locale, scopeKey, selectedRiverId]);

  const loading = loadedScope !== scopeKey;
  const allStations = useMemo(() => (loading ? [] : matrix ?? []), [loading, matrix]);

  const scopedStations = useMemo(() => {
    if (stationFilter === 'all') return allStations;
    return allStations.filter((s) => String(s.station_metadata.id) === stationFilter);
  }, [allStations, stationFilter]);

  const selectedStationObj =
    stationFilter !== 'all'
      ? allStations.find((s) => String(s.station_metadata.id) === stationFilter) ?? null
      : null;

  // Compute deterministic per-station aggregates across the basin
  const stationAggregates = useMemo<StationAggregate[]>(() => {
    return allStations.map((st) => {
      const m = st.station_metadata;
      const minorM = parseFloat(m.minor_flood_m) || 0;
      const majorM = parseFloat(m.major_flood_m) || 0;
      const criticalM = parseFloat(m.critical_flood_m) || 0;

      let waterSum = 0;
      let waterCount = 0;
      let peak: number | null = null;
      let totalRain = 0;
      let minorCrossings = 0;
      let majorCrossings = 0;
      let criticalCrossings = 0;

      for (const log of st.timeline_logs) {
        if (log.scaled_depth_meters !== null && log.scaled_depth_meters !== '') {
          const v = parseFloat(log.scaled_depth_meters);
          if (Number.isFinite(v)) {
            waterSum += v;
            waterCount += 1;
            if (peak === null || v > peak) peak = v;
            if (criticalM > 0 && v >= criticalM) criticalCrossings += 1;
            else if (majorM > 0 && v >= majorM) majorCrossings += 1;
            else if (minorM > 0 && v >= minorM) minorCrossings += 1;
          }
        }
        if (log.rainfall !== null && log.rainfall !== '') {
          const r = parseFloat(log.rainfall);
          if (Number.isFinite(r) && r > 0) totalRain += r;
        }
      }

      return {
        id: m.id,
        name: getLocalizedStationName(m.name, locale),
        avgLevel: waterCount > 0 ? waterSum / waterCount : null,
        peakLevel: peak,
        totalRain,
        validWaterCount: waterCount,
        minorCrossings,
        majorCrossings,
        criticalCrossings,
        minorM,
        majorM,
        criticalM,
      };
    });
  }, [allStations, locale]);

  // Scoped summary KPIs
  const scopedSummary = useMemo(() => {
    const targets =
      stationFilter === 'all'
        ? stationAggregates
        : stationAggregates.filter((a) => String(a.id) === stationFilter);

    const validAvgs = targets.filter((t) => t.avgLevel !== null);
    const avgWater =
      validAvgs.length > 0
        ? validAvgs.reduce((acc, t) => acc + (t.avgLevel ?? 0), 0) / validAvgs.length
        : null;
    const validPeaks = targets.filter((t) => t.peakLevel !== null);
    const peakWater =
      validPeaks.length > 0 ? Math.max(...validPeaks.map((t) => t.peakLevel ?? 0)) : null;
    const totalRainfall = targets.reduce((acc, t) => acc + t.totalRain, 0);
    const totalCrossings = targets.reduce(
      (acc, t) => acc + t.minorCrossings + t.majorCrossings + t.criticalCrossings,
      0
    );

    return { avgWater, peakWater, totalRainfall, totalCrossings };
  }, [stationAggregates, stationFilter]);

  // Time-bucketed water & rainfall patterns for the primary selected station (or first station with logs)
  const primarySeriesStation = useMemo(() => {
    if (selectedStationObj) return selectedStationObj;
    return scopedStations.find((s) => s.timeline_logs.length > 0) ?? scopedStations[0] ?? null;
  }, [scopedStations, selectedStationObj]);

  const timeSeries = useMemo(() => {
    if (!primarySeriesStation) return { labels: [], water: [], rain: [] };
    const logs = primarySeriesStation.timeline_logs;
    const labels: string[] = [];
    const water: (number | null)[] = [];
    const rain: number[] = [];

    for (const log of logs) {
      labels.push(formatDateTime(log.recorded_at, locale, false));
      const w = log.scaled_depth_meters !== null ? parseFloat(log.scaled_depth_meters) : NaN;
      water.push(Number.isFinite(w) ? w : null);
      const r = log.rainfall !== null ? parseFloat(log.rainfall) : NaN;
      rain.push(Number.isFinite(r) && r >= 0 ? r : 0);
    }
    return { labels, water, rain };
  }, [locale, primarySeriesStation]);

  // Deterministic River Insights
  const insights = useMemo(() => {
    const list: { title: string; detail: string; icon: string; tone: string }[] = [];
    const withAvg = stationAggregates.filter((a) => a.avgLevel !== null);
    if (withAvg.length > 0) {
      const highestAvg = withAvg.reduce((best, cur) =>
        (cur.avgLevel ?? 0) > (best.avgLevel ?? 0) ? cur : best
      );
      list.push({
        title: tCharts('insightHighestAvgTitle'),
        detail: tCharts('insightHighestAvgDetail', {
          station: highestAvg.name,
          value: formatDecimal(highestAvg.avgLevel ?? 0, locale, 2),
          unit: tCommon('unitMeters'),
          range: activeRangeLabel,
        }),
        icon: 'fa-water',
        tone: 'text-[#087985] bg-[#E6F4F7]',
      });
    }

    const withRain = stationAggregates.filter((a) => a.totalRain > 0);
    if (withRain.length > 0) {
      const wettest = withRain.reduce((best, cur) => (cur.totalRain > best.totalRain ? cur : best));
      list.push({
        title: tCharts('insightHighestRainTitle'),
        detail: tCharts('insightHighestRainDetail', {
          station: wettest.name,
          value: formatDecimal(wettest.totalRain, locale, 1),
          unit: tCommon('unitMillimeters'),
        }),
        icon: 'fa-cloud-rain',
        tone: 'text-[#0B2340] bg-[#EFF4F8]',
      });
    }

    const totalCrossings = stationAggregates.reduce(
      (sum, a) => sum + a.minorCrossings + a.majorCrossings + a.criticalCrossings,
      0
    );
    list.push({
      title: tCharts('thresholdCrossings'),
      detail:
        totalCrossings > 0
          ? tCharts('insightCrossingsSome', { count: totalCrossings, river: activeRiver.name })
          : tCharts('insightCrossingsNone', { river: activeRiver.name, range: activeRangeLabel }),
      icon: totalCrossings > 0 ? 'fa-triangle-exclamation' : 'fa-shield-halved',
      tone:
        totalCrossings > 0
          ? 'text-[#B45309] bg-[#FFFBEB]'
          : 'text-[#15803D] bg-[#F0F7F4]',
    });

    return list;
  }, [activeRangeLabel, activeRiver.name, locale, stationAggregates, tCharts, tCommon]);

  const unitM = tCommon('unitMeters');
  const unitMm = tCommon('unitMillimeters');
  const primaryStationName = primarySeriesStation
    ? getLocalizedStationName(primarySeriesStation.station_metadata.name, locale)
    : activeRiver.name;

  return (
    <div className="min-h-dvh bg-[#F7F8F5] text-[#0B2340] flex flex-col overflow-x-hidden">
      <AppHeader
        selectedRiverId={selectedRiverId}
        riverName={activeRiver.name}
        assignedStationId={selectedStationObj?.station_metadata.id ?? null}
        assignedStationName={selectedStationObj ? primaryStationName : null}
      />

      <ZoneContextBar
        rivers={rivers}
        selectedRiverId={selectedRiverId}
        activeRiver={activeRiver}
        onRiverChange={setSelectedRiverId}
        assignedStationId={selectedStationObj?.station_metadata.id ?? null}
        assignedStationName={selectedStationObj?.station_metadata.name ?? null}
        lastUpdatedLabel={lastUpdatedLabel}
        isRefreshing={loading}
        subtitleOverride={tZone('subtitleAnalytics')}
      />

      <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {/* A. Analytics Overview & Filter Bar */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0B2340] flex items-center gap-2">
                <i className="fas fa-chart-column text-[#087985]" aria-hidden="true" />
                <span>{tCharts('analyticsTitle', { river: activeRiver.name })}</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {tCharts('analyticsSubtitle')}
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-[#F7F8F5] border border-[#E2E8F0] p-1">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRange(opt.key)}
                  className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                    range === opt.key
                      ? 'bg-[#087985] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#0B2340]'
                  }`}
                >
                  {rangeLabels[opt.key]}
                </button>
              ))}
            </div>
          </div>

          {!loading && allStations.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#F1F5F9]">
              <div className="flex-1 min-w-[200px] sm:max-w-xs">
                <select
                  aria-label={tCharts('filterStationAria')}
                  value={stationFilter}
                  onChange={(e) => setStationFilter(e.target.value)}
                  className="w-full bg-[#F7F8F5] border border-[#CBD5E1] rounded-xl px-3 min-h-[40px] py-1.5 text-xs font-semibold text-[#0B2340] focus:outline-none focus:border-[#087985]"
                >
                  <option value="all">{tCharts('allStationsCount', { count: allStations.length })}</option>
                  {allStations.map((s) => (
                    <option key={s.station_metadata.id} value={String(s.station_metadata.id)}>
                      {getLocalizedStationName(s.station_metadata.name, locale)}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-xs text-[#64748B]">
                {tCharts('derivedFromReadings', { range: activeRangeLabel })}
              </span>
            </div>
          )}
        </section>

        {loading ? (
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-12 text-center text-[#64748B] text-xs animate-pulse">
            {tCharts('loadingStations', { river: activeRiver.name })}
          </div>
        ) : allStations.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-12 text-center text-[#64748B] text-xs">
            {tCharts('noTelemetryStations', { river: activeRiver.name })}
          </div>
        ) : (
          <>
            {/* B. Aggregated Summary Metrics */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <MetricStatCard
                label={tCharts('avgWaterLevel')}
                value={
                  scopedSummary.avgWater !== null
                    ? formatDecimal(scopedSummary.avgWater, locale, 2)
                    : '--'
                }
                unit={unitM}
                icon="fa-water"
                iconTone="teal"
                subtitle={stationFilter === 'all' ? tCharts('riverMean', { river: activeRiver.name }) : primaryStationName}
              />
              <MetricStatCard
                label={tCharts('highestWaterLevel')}
                value={
                  scopedSummary.peakWater !== null
                    ? formatDecimal(scopedSummary.peakWater, locale, 2)
                    : '--'
                }
                unit={unitM}
                icon="fa-arrow-trend-up"
                iconTone="orange"
                subtitle={tCharts('rangePeak', { range: activeRangeLabel })}
              />
              <MetricStatCard
                label={tCharts('totalRecordedRainfall')}
                value={formatDecimal(scopedSummary.totalRainfall, locale, 1)}
                unit={unitMm}
                icon="fa-cloud-rain"
                iconTone="navy"
                subtitle={tCharts('rangeCumulative', { range: activeRangeLabel })}
              />
              <MetricStatCard
                label={tCharts('thresholdCrossings')}
                value={scopedSummary.totalCrossings.toLocaleString()}
                icon="fa-triangle-exclamation"
                iconTone={scopedSummary.totalCrossings > 0 ? 'amber' : 'green'}
                subtitle={tCharts('readingsAboveMinor')}
              />
            </section>

            {/* D. Deterministic River Insights */}
            {insights.length > 0 && (
              <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {insights.map((ins) => (
                  <div
                    key={ins.title}
                    className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 flex items-start gap-3"
                  >
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${ins.tone}`}
                    >
                      <i className={`fas ${ins.icon} text-sm`} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-[#0B2340]">{ins.title}</h3>
                      <p className="text-xs text-[#475569] mt-1 leading-relaxed">{ins.detail}</p>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* C. Main Visualizations (2x2 Grid) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* 1. Water-Level Patterns Over Time */}
              <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0B2340]">
                    {tCharts('waterPatternTitle', { station: primaryStationName })}
                  </h3>
                  <span className="text-[11px] text-[#64748B]">{activeRangeLabel}</span>
                </div>
                <div className="h-[260px] bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-3">
                  <Line
                    key={`ana-water-${primarySeriesStation?.station_metadata.id}-${range}-${locale}`}
                    data={{
                      labels: timeSeries.labels,
                      datasets: [
                        {
                          label: tCharts('waterLevelUnit'),
                          data: timeSeries.water,
                          borderColor: '#087985',
                          backgroundColor: 'rgba(8, 121, 133, 0.12)',
                          borderWidth: 2.2,
                          pointRadius: timeSeries.labels.length > 50 ? 0 : 2,
                          tension: 0.25,
                          fill: true,
                        },
                      ],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                      scales: {
                        x: { grid: { display: false }, ticks: { color: '#64748B', font: { size: 10 }, maxTicksLimit: 6 } },
                        y: { beginAtZero: true, grid: { color: 'rgba(11,35,64,0.06)' }, ticks: { color: '#475569', font: { size: 10 } } },
                      },
                    }}
                  />
                </div>
              </section>

              {/* 2. Rainfall Patterns Over Time */}
              <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0B2340]">
                    {tCharts('rainfallPatternTitle', { station: primaryStationName })}
                  </h3>
                  <span className="text-[11px] text-[#64748B]">{unitMm}</span>
                </div>
                <div className="h-[260px] bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-3">
                  <Bar
                    key={`ana-rain-${primarySeriesStation?.station_metadata.id}-${range}-${locale}`}
                    data={{
                      labels: timeSeries.labels,
                      datasets: [
                        {
                          label: tCharts('rainfallUnit'),
                          data: timeSeries.rain,
                          backgroundColor: '#18B6D2',
                          borderRadius: 4,
                        },
                      ],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                      scales: {
                        x: { grid: { display: false }, ticks: { color: '#64748B', font: { size: 10 }, maxTicksLimit: 6 } },
                        y: { beginAtZero: true, grid: { color: 'rgba(11,35,64,0.06)' }, ticks: { color: '#475569', font: { size: 10 } } },
                      },
                    }}
                  />
                </div>
              </section>

              {/* 3. Station-to-Station Comparison */}
              <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0B2340]">
                    {tCharts('stationComparisonTitle')}
                  </h3>
                  <span className="text-[11px] text-[#64748B]">{unitM}</span>
                </div>
                <div className="h-[260px] bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-3">
                  <Bar
                    key={`ana-compare-${selectedRiverId}-${range}-${locale}`}
                    data={{
                      labels: stationAggregates.map((a) => a.name),
                      datasets: [
                        {
                          label: tCharts('averageUnit', { unit: unitM }),
                          data: stationAggregates.map((a) => a.avgLevel ?? 0),
                          backgroundColor: '#087985',
                          borderRadius: 5,
                        },
                        {
                          label: tCharts('peakUnit', { unit: unitM }),
                          data: stationAggregates.map((a) => a.peakLevel ?? 0),
                          backgroundColor: '#0B2340',
                          borderRadius: 5,
                        },
                      ],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { labels: { color: '#475569', font: { size: 11 }, boxWidth: 12 } } },
                      scales: {
                        x: { grid: { display: false }, ticks: { color: '#475569', font: { size: 10 } } },
                        y: { beginAtZero: true, grid: { color: 'rgba(11,35,64,0.06)' }, ticks: { color: '#475569', font: { size: 10 } } },
                      },
                    }}
                  />
                </div>
              </section>

              {/* 4. Historical Threshold Crossings Breakdown */}
              <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0B2340]">
                    {tCharts('crossingsByStationTitle')}
                  </h3>
                  <span className="text-[11px] text-[#64748B]">{tCharts('readingsInRange', { range: activeRangeLabel })}</span>
                </div>
                <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                  {stationAggregates.map((a) => {
                    const total = a.minorCrossings + a.majorCrossings + a.criticalCrossings;
                    return (
                      <div
                        key={a.id}
                        className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0B2340] truncate">{a.name}</div>
                          <div className="text-[11px] text-[#64748B]">
                            {tCharts('stationReadingsPeak', {
                              count: a.validWaterCount,
                              peak: a.peakLevel !== null ? `${formatDecimal(a.peakLevel, locale, 2)} ${unitM}` : '--',
                            })}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] font-bold">
                          {total === 0 ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F0F7F4] border border-[#B7DEC9] text-[#14532D]">
                              {tRead('statusNormalShort')}
                            </span>
                          ) : (
                            <>
                              {a.minorCrossings > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E]">
                                  {tRead('statusMinorShort')}: {a.minorCrossings}
                                </span>
                              )}
                              {a.majorCrossings > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#FFF5EB] border border-[#FED7AA] text-[#9A3412]">
                                  {tRead('statusMajorShort')}: {a.majorCrossings}
                                </span>
                              )}
                              {a.criticalCrossings > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#FDF2F2] border border-[#FECACA] text-[#991B1B]">
                                  {tRead('statusCriticalShort')}: {a.criticalCrossings}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<PageShellSkeleton />}>
      <RiverProvider>
        <AnalyticsContent />
      </RiverProvider>
    </Suspense>
  );
}
