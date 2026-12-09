'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Bar, Line } from 'react-chartjs-2';
import { useLocale, useTranslations } from 'next-intl';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { MatrixLog, MatrixStation } from '@/lib/types';
import { formatDateTime, formatDecimal, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import MetricStatCard from '@/components/MetricStatCard';
import Footer from '@/components/Footer';
import { PageShellSkeleton } from '@/components/LazySection';

const RANGES = ['6h', '24h', '2d', '4d', '7d', '2w', '1m', '6m', '1y'] as const;
type MeasurementKey = 'water' | 'rainfall' | 'humidity' | 'temperature';

const PAGE_SIZE = 15;

function parseMetric(log: MatrixLog, key: MeasurementKey): number | null {
  const raw =
    key === 'water'
      ? log.scaled_depth_meters
      : key === 'rainfall'
        ? log.rainfall
        : key === 'humidity'
          ? log.humidity
          : log.temperature;
  if (raw === null || raw === undefined || raw === '') return null;
  const num = parseFloat(raw);
  return Number.isFinite(num) ? num : null;
}

function HistoricalContent() {
  const locale = useLocale();
  const tCharts = useTranslations('charts');
  const tZone = useTranslations('stationTargeting');
  const tRead = useTranslations('readings');
  const tThresh = useTranslations('thresholds');
  const tTools = useTranslations('tools');
  const tErr = useTranslations('errors');
  const tCommon = useTranslations('common');

  const rangeLabelMap: Record<(typeof RANGES)[number], string> = {
    '6h': tTools('range6h'),
    '24h': tTools('range24hShort'),
    '2d': tTools('range2d'),
    '4d': tTools('range4d'),
    '7d': tTools('range7d'),
    '2w': tTools('range2w'),
    '1m': tTools('range1m'),
    '6m': tTools('range6m'),
    '1y': tTools('range1y'),
  };

  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();
  const searchParams = useSearchParams();
  const initialMetricParam = searchParams.get('metric');
  const initialMetric: MeasurementKey =
    initialMetricParam === 'rainfall' ||
    initialMetricParam === 'humidity' ||
    initialMetricParam === 'temperature'
      ? initialMetricParam
      : 'water';
  const [range, setRange] = useState<(typeof RANGES)[number]>('24h');
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null);
  const [measurement, setMeasurement] = useState<MeasurementKey>(initialMetric);
  const [comparePeriods, setComparePeriods] = useState(false);
  const [page, setPage] = useState(1);

  const [data, setData] = useState<MatrixStation[] | null>(null);
  const [loadedScope, setLoadedScope] = useState('');
  const [error, setError] = useState(false);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('');

  const scopeKey = `${selectedRiverId}:${range}`;

  useEffect(() => {
    let cancelled = false;
    api
      .historicalMatrix(range, selectedRiverId)
      .then((d) => {
        if (!cancelled) {
          setError(false);
          setData(d);
          setLoadedScope(scopeKey);
          setSelectedStationId((prev) =>
            prev && d.some((s) => s.station_metadata.id === prev)
              ? prev
              : d[0]?.station_metadata.id ?? null
          );
          setPage(1);
          setLastUpdatedLabel(formatTimeHHMM(new Date(), locale));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedScope(scopeKey);
          setError(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [locale, range, selectedRiverId, scopeKey]);

  const loading = loadedScope !== scopeKey;
  const visibleData = useMemo(() => (loading ? [] : data ?? []), [loading, data]);
  const activeStation = useMemo(
    () =>
      visibleData.find((s) => s.station_metadata.id === selectedStationId) ??
      visibleData[0] ??
      null,
    [visibleData, selectedStationId]
  );

  const unitMap: Record<MeasurementKey, string> = {
    water: tCommon('unitMeters'),
    rainfall: tCommon('unitMillimeters'),
    humidity: tCommon('unitPercent'),
    temperature: tCommon('unitCelsius'),
  };

  const labelMap: Record<MeasurementKey, string> = {
    water: tRead('waterLevel'),
    rainfall: tRead('rainfall'),
    humidity: tRead('relativeHumidity'),
    temperature: tRead('temperature'),
  };

  const activeUnit = unitMap[measurement];
  const activeLabel = labelMap[measurement];
  const stationTitle = activeStation
    ? getLocalizedStationName(activeStation.station_metadata.name, locale)
    : activeRiver.name;

  // Extract valid points for the selected measurement
  const validRows = useMemo(() => {
    if (!activeStation) return [];
    const minor = parseFloat(activeStation.station_metadata.minor_flood_m) || 0;
    const major = parseFloat(activeStation.station_metadata.major_flood_m) || 0;
    const critical = parseFloat(activeStation.station_metadata.critical_flood_m) || 0;

    return activeStation.timeline_logs
      .map((log) => {
        const val = parseMetric(log, measurement);
        if (val === null) return null;
        let status = tRead('statusNormalShort');
        let statusClass = 'bg-[#F0F7F4] text-[#14532D] border-[#B7DEC9]';
        if (measurement === 'water') {
          if (critical > 0 && val >= critical) {
            status = tRead('statusCriticalShort');
            statusClass = 'bg-[#FDF2F2] text-[#991B1B] border-[#FECACA]';
          } else if (major > 0 && val >= major) {
            status = tRead('statusMajorShort');
            statusClass = 'bg-[#FFF5EB] text-[#9A3412] border-[#FED7AA]';
          } else if (minor > 0 && val >= minor) {
            status = tRead('statusMinorShort');
            statusClass = 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]';
          }
        } else {
          status = tCommon('recorded');
          statusClass = 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]';
        }
        return {
          recorded_at: log.recorded_at,
          value: val,
          status,
          statusClass,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
  }, [activeStation, measurement, tRead, tCommon]);

  // Summary KPIs
  const summary = useMemo(() => {
    if (validRows.length === 0) return null;
    let highest = validRows[0].value;
    let lowest = validRows[0].value;
    let sum = 0;
    for (const r of validRows) {
      if (r.value > highest) highest = r.value;
      if (r.value < lowest) lowest = r.value;
      sum += r.value;
    }
    return {
      highest,
      lowest,
      average: sum / validRows.length,
      count: validRows.length,
    };
  }, [validRows]);

  // Period Comparison (Earlier Half vs Recent Half of validRows)
  const comparison = useMemo(() => {
    if (!comparePeriods || validRows.length < 4) return null;
    const mid = Math.floor(validRows.length / 2);
    const earlier = validRows.slice(0, mid);
    const recent = validRows.slice(mid);
    const avg = (arr: typeof validRows) =>
      arr.reduce((acc, r) => acc + r.value, 0) / arr.length;
    const earlierAvg = avg(earlier);
    const recentAvg = avg(recent);
    const diff = recentAvg - earlierAvg;
    const earlierPeak = Math.max(...earlier.map((r) => r.value));
    const recentPeak = Math.max(...recent.map((r) => r.value));
    return { earlierAvg, recentAvg, diff, earlierPeak, recentPeak };
  }, [comparePeriods, validRows]);

  // Paginated table rows (newest first)
  const newestFirst = useMemo(() => [...validRows].reverse(), [validRows]);
  const totalPages = Math.max(1, Math.ceil(newestFirst.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = newestFirst.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const exportCsv = () => {
    if (!activeStation || validRows.length === 0) return;
    const header = ['Timestamp', 'Station', 'Measurement', 'Value', 'Unit', 'Status'];
    const lines = [
      header.join(','),
      ...newestFirst.map((r) =>
        [
          `"${r.recorded_at}"`,
          `"${stationTitle.replace(/"/g, '""')}"`,
          `"${activeLabel}"`,
          r.value.toFixed(2),
          `"${activeUnit}"`,
          `"${r.status}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `floodmind-${selectedRiverId}-${activeStation.station_metadata.id}-${measurement}-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const minorM = activeStation ? parseFloat(activeStation.station_metadata.minor_flood_m) || 0 : 0;
  const majorM = activeStation ? parseFloat(activeStation.station_metadata.major_flood_m) || 0 : 0;
  const criticalM = activeStation ? parseFloat(activeStation.station_metadata.critical_flood_m) || 0 : 0;
  const labels = validRows.map((r) => formatDateTime(r.recorded_at, locale, false));
  const values = validRows.map((r) => r.value);
  const decimals = measurement === 'humidity' ? 0 : measurement === 'water' ? 2 : 1;

  return (
    <div className="min-h-dvh bg-[#F7F8F5] text-[#0B2340] flex flex-col overflow-x-hidden">
      <AppHeader
        selectedRiverId={selectedRiverId}
        riverName={activeRiver.name}
        assignedStationId={activeStation?.station_metadata.id ?? null}
        assignedStationName={activeStation ? stationTitle : null}
      />

      <ZoneContextBar
        rivers={rivers}
        selectedRiverId={selectedRiverId}
        activeRiver={activeRiver}
        onRiverChange={setSelectedRiverId}
        assignedStationId={activeStation?.station_metadata.id ?? null}
        assignedStationName={activeStation?.station_metadata.name ?? null}
        lastUpdatedLabel={lastUpdatedLabel}
        isRefreshing={loading}
        subtitleOverride={tZone('subtitleHistorical')}
      />

      <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {/* A. Heading & Filters */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0B2340] flex items-center gap-2">
                <i className="fas fa-clock-rotate-left text-[#087985]" aria-hidden="true" />
                <span>{tCharts('historicalTitle', { river: activeRiver.name })}</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {tCharts('historicalSubtitle', { river: activeRiver.name })}
              </p>
            </div>

            {/* Date Range Pills */}
            <div className="flex flex-wrap items-center gap-1 bg-[#F7F8F5] p-1 rounded-xl border border-[#E2E8F0]">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2.5 min-h-[34px] rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    range === r
                      ? 'bg-[#087985] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#0B2340]'
                  }`}
                >
                  {rangeLabelMap[r]}
                </button>
              ))}
            </div>
          </div>

          {!loading && visibleData.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#F1F5F9]">
              {/* Station Selector */}
              <div className="flex-1 min-w-[200px] sm:max-w-xs">
                <select
                  aria-label={tCharts('selectStationAria')}
                  value={activeStation?.station_metadata.id ?? ''}
                  onChange={(e) => {
                    setSelectedStationId(Number(e.target.value));
                    setPage(1);
                  }}
                  className="w-full bg-[#F7F8F5] border border-[#CBD5E1] rounded-xl px-3 min-h-[40px] py-1.5 text-xs font-semibold text-[#0B2340] focus:outline-none focus:border-[#087985]"
                >
                  {visibleData.map((s) => (
                    <option key={s.station_metadata.id} value={s.station_metadata.id}>
                      {getLocalizedStationName(s.station_metadata.name, locale)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Measurement Selector */}
              <div className="inline-flex flex-wrap rounded-xl bg-[#F7F8F5] border border-[#E2E8F0] p-0.5">
                {(['water', 'rainfall', 'humidity', 'temperature'] as MeasurementKey[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMeasurement(m);
                      setPage(1);
                    }}
                    className={`px-3 min-h-[36px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                      measurement === m
                        ? 'bg-[#0B2340] text-white shadow-xs'
                        : 'text-[#475569] hover:text-[#0B2340]'
                    }`}
                  >
                    {labelMap[m]}
                  </button>
                ))}
              </div>

              {/* Optional Period Comparison Toggle */}
              <button
                type="button"
                onClick={() => setComparePeriods((v) => !v)}
                aria-pressed={comparePeriods}
                className={`ml-auto inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  comparePeriods
                    ? 'bg-[#E6F4F7] border-[#087985] text-[#087985]'
                    : 'bg-white border-[#CBD5E1] text-[#0B2340] hover:bg-[#F7F8F5]'
                }`}
              >
                <i className="fas fa-scale-balanced text-[11px]" aria-hidden="true" />
                <span>{tCharts('comparePeriods')}</span>
              </button>
            </div>
          )}
        </section>

        {error && (
          <div className="rounded-2xl bg-[#FDF2F2] border border-[#FECACA] p-8 text-center text-[#7F1D1D] text-xs font-medium">
            {tErr('historicalFailed', { river: activeRiver.name })}
          </div>
        )}

        {loading && !error && (
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-12 text-center text-[#64748B] text-xs animate-pulse">
            {tCharts('loadingHistorical', { range: rangeLabelMap[range], river: activeRiver.name })}
          </div>
        )}

        {!loading && !error && !activeStation && (
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-12 text-center text-[#64748B] text-xs">
            {tCharts('noMonitoringStations', { river: activeRiver.name })}
          </div>
        )}

        {!loading && !error && activeStation && (
          <>
            {/* B. Historical Summary KPIs */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <MetricStatCard
                label={tCharts('highestMetric', { metric: activeLabel })}
                value={summary ? formatDecimal(summary.highest, locale, decimals) : '--'}
                unit={activeUnit}
                icon="fa-arrow-up"
                iconTone="orange"
                subtitle={tCharts('rangeWindow', { range: rangeLabelMap[range] })}
              />
              <MetricStatCard
                label={tCharts('lowestMetric', { metric: activeLabel })}
                value={summary ? formatDecimal(summary.lowest, locale, decimals) : '--'}
                unit={activeUnit}
                icon="fa-arrow-down"
                iconTone="teal"
                subtitle={tCharts('rangeWindow', { range: rangeLabelMap[range] })}
              />
              <MetricStatCard
                label={tCharts('averageMetric', { metric: activeLabel })}
                value={summary ? formatDecimal(summary.average, locale, decimals) : '--'}
                unit={activeUnit}
                icon="fa-wave-square"
                iconTone="navy"
                subtitle={stationTitle}
              />
              <MetricStatCard
                label={tCharts('validReadings')}
                value={summary ? summary.count.toLocaleString() : '0'}
                icon="fa-database"
                iconTone="slate"
                subtitle={tCharts('measuredRecordsOnly')}
              />
            </section>

            {/* E. Optional Period Comparison Card */}
            {comparison && (
              <section className="rounded-2xl bg-white border border-[#CBE3EA] p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    {tCharts('earlierHalfAvg')}
                  </div>
                  <div className="text-xl font-extrabold text-[#0B2340] mt-1 tabular-nums">
                    {formatDecimal(comparison.earlierAvg, locale, decimals)} {activeUnit}
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    {tCharts('peakValue', { value: formatDecimal(comparison.earlierPeak, locale, decimals), unit: activeUnit })}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    {tCharts('recentHalfAvg')}
                  </div>
                  <div className="text-xl font-extrabold text-[#087985] mt-1 tabular-nums">
                    {formatDecimal(comparison.recentAvg, locale, decimals)} {activeUnit}
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    {tCharts('peakValue', { value: formatDecimal(comparison.recentPeak, locale, decimals), unit: activeUnit })}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F0F9FA] border border-[#CBE3EA] p-3.5 flex flex-col justify-center">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#087985]">
                    {tCharts('periodChange')}
                  </div>
                  <div className="text-xl font-extrabold text-[#0B2340] mt-1 tabular-nums">
                    {comparison.diff >= 0 ? '+' : '−'}
                    {formatDecimal(Math.abs(comparison.diff), locale, decimals)} {activeUnit}
                  </div>
                  <div className="text-[11px] text-[#475569] mt-0.5">
                    {tCharts('recentVsEarlier', { range: rangeLabelMap[range] })}
                  </div>
                </div>
              </section>
            )}

            {/* C. Historical Visualization */}
            <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0B2340]">
                    {tCharts('metricHistoryTitle', { metric: activeLabel, station: stationTitle })}
                  </h3>
                  {measurement === 'water' && (
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      {tThresh('summaryCompact', {
                        minor: formatDecimal(minorM, locale, 2),
                        major: formatDecimal(majorM, locale, 2),
                        critical: formatDecimal(criticalM, locale, 2),
                      })}
                    </p>
                  )}
                </div>
                <span className="text-[11px] font-medium text-[#64748B]">
                  {tCharts('measuredDataRange', { range: rangeLabelMap[range] })}
                </span>
              </div>

              {validRows.length === 0 ? (
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-10 text-center text-xs text-[#64748B]">
                  {tCharts('noTelemetryRange', { range: rangeLabelMap[range] })}
                </div>
              ) : (
                <div className="h-[300px] sm:h-[340px] bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-3">
                  {measurement === 'rainfall' ? (
                    <Bar
                      key={`hist-bar-${activeStation.station_metadata.id}-${range}-${locale}`}
                      data={{
                        labels,
                        datasets: [
                          {
                            label: `${activeLabel} (${activeUnit})`,
                            data: values,
                            backgroundColor: '#087985',
                            borderRadius: 4,
                          },
                        ],
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                          x: { grid: { display: false }, ticks: { color: '#64748B', font: { size: 10 }, maxTicksLimit: 8 } },
                          y: { beginAtZero: true, grid: { color: 'rgba(11,35,64,0.06)' }, ticks: { color: '#475569', font: { size: 10 } } },
                        },
                      }}
                    />
                  ) : (
                    <Line
                      key={`hist-line-${activeStation.station_metadata.id}-${measurement}-${range}-${locale}`}
                      data={{
                        labels,
                        datasets: [
                          {
                            label: `${activeLabel} (${activeUnit})`,
                            data: values,
                            borderColor: measurement === 'temperature' ? '#D97706' : '#087985',
                            backgroundColor:
                              measurement === 'temperature'
                                ? 'rgba(217, 119, 6, 0.1)'
                                : 'rgba(8, 121, 133, 0.1)',
                            borderWidth: 2.2,
                            pointRadius: validRows.length > 60 ? 0 : 2,
                            tension: 0.2,
                            fill: true,
                          },
                          ...(measurement === 'water' && minorM > 0
                            ? [
                                {
                                  label: tRead('statusMinorShort'),
                                  data: Array(labels.length).fill(minorM),
                                  borderColor: '#D97706',
                                  borderDash: [5, 5],
                                  borderWidth: 1.3,
                                  pointRadius: 0,
                                  fill: false,
                                },
                              ]
                            : []),
                          ...(measurement === 'water' && majorM > 0
                            ? [
                                {
                                  label: tRead('statusMajorShort'),
                                  data: Array(labels.length).fill(majorM),
                                  borderColor: '#EA580C',
                                  borderDash: [5, 5],
                                  borderWidth: 1.3,
                                  pointRadius: 0,
                                  fill: false,
                                },
                              ]
                            : []),
                          ...(measurement === 'water' && criticalM > 0
                            ? [
                                {
                                  label: tRead('statusCriticalShort'),
                                  data: Array(labels.length).fill(criticalM),
                                  borderColor: '#C82333',
                                  borderDash: [4, 4],
                                  borderWidth: 1.5,
                                  pointRadius: 0,
                                  fill: false,
                                },
                              ]
                            : []),
                        ],
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        interaction: { mode: 'index', intersect: false },
                        plugins: { legend: { display: measurement === 'water' } },
                        scales: {
                          x: { grid: { display: false }, ticks: { color: '#64748B', font: { size: 10 }, maxTicksLimit: 8 } },
                          y: {
                            beginAtZero: measurement === 'water',
                            grid: { color: 'rgba(11,35,64,0.06)' },
                            ticks: { color: '#475569', font: { size: 10 } },
                          },
                        },
                      }}
                    />
                  )}
                </div>
              )}
            </section>

            {/* D. Historical Records Table with Pagination & CSV Export */}
            <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0B2340]">{tCharts('historicalRecordsTitle')}</h3>
                  <p className="text-[11px] text-[#64748B]">
                    {tCharts('showingReadings', { shown: pageRows.length, total: newestFirst.length })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportCsv}
                  disabled={validRows.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-[#087985] hover:bg-[#06626C] disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <i className="fas fa-download text-[11px]" aria-hidden="true" />
                  <span>{tCharts('exportCsv')}</span>
                </button>
              </div>

              {pageRows.length > 0 ? (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                          <th className="py-2 pr-4">{tCharts('tableTimestamp')}</th>
                          <th className="py-2 pr-4">{tCharts('tableStation')}</th>
                          <th className="py-2 pr-4">{activeLabel}</th>
                          <th className="py-2">{tCharts('tableStatus')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {pageRows.map((row, idx) => (
                          <tr key={`${row.recorded_at}-${idx}`} className="hover:bg-[#F8FAFC]">
                            <td className="py-2.5 pr-4 font-mono text-[11px] text-[#475569] whitespace-nowrap">
                              {formatDateTime(row.recorded_at, locale, true)}
                            </td>
                            <td className="py-2.5 pr-4 font-medium text-[#0B2340]">{stationTitle}</td>
                            <td className="py-2.5 pr-4 font-bold text-[#0B2340] tabular-nums whitespace-nowrap">
                              {formatDecimal(row.value, locale, decimals)} {activeUnit}
                            </td>
                            <td className="py-2.5">
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${row.statusClass}`}
                              >
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9] text-xs">
                      <span className="text-[#64748B]">
                        {tCommon('pageOf', { page: safePage, total: totalPages })}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          disabled={safePage <= 1}
                          className="px-3 min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F7F8F5] disabled:opacity-40 font-semibold text-[#0B2340] cursor-pointer"
                        >
                          {tCommon('previous')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          disabled={safePage >= totalPages}
                          className="px-3 min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F7F8F5] disabled:opacity-40 font-semibold text-[#0B2340] cursor-pointer"
                        >
                          {tCommon('next')}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-6 text-center text-xs text-[#64748B]">
                  {tCharts('noReadings')}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function HistoricalPage() {
  return (
    <Suspense fallback={<PageShellSkeleton />}>
      <RiverProvider>
        <HistoricalContent />
      </RiverProvider>
    </Suspense>
  );
}
