'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { useLocale, useTranslations } from 'next-intl';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { HistoryPoint, StationPredictionNode } from '@/lib/types';
import {
  formatDateTime,
  formatDecimal,
  formatFullDate,
  formatShortDate,
  formatTimeHHMM,
  getLocalizedStationName,
} from '@/i18n/format';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import MetricStatCard from '@/components/MetricStatCard';
import DataFreshnessBadge from '@/components/DataFreshnessBadge';
import Footer from '@/components/Footer';
import { PageShellSkeleton } from '@/components/LazySection';

type HorizonOption = 2 | 4;
type MetricMode = 'both' | 'water' | 'rainfall';

function getRainMeta(rainMm: number) {
  if (rainMm >= 50) return { icon: 'fa-cloud-showers-heavy', color: 'text-[#B45309]', bg: 'bg-[#FEF3C7]', labelKey: 'rainHeavy' as const };
  if (rainMm >= 15) return { icon: 'fa-cloud-rain', color: 'text-[#087985]', bg: 'bg-[#E0F2FE]', labelKey: 'rainModerate' as const };
  if (rainMm > 1) return { icon: 'fa-cloud-sun-rain', color: 'text-[#087985]', bg: 'bg-[#E6F4F7]', labelKey: 'rainLight' as const };
  return { icon: 'fa-sun', color: 'text-[#D97706]', bg: 'bg-[#FEF9C3]', labelKey: 'rainDry' as const };
}

function PredictionsContent() {
  const locale = useLocale();
  const tF = useTranslations('forecast');
  const tRead = useTranslations('readings');
  const tCharts = useTranslations('charts');
  const tZone = useTranslations('stationTargeting');
  const tErr = useTranslations('errors');
  const tCommon = useTranslations('common');

  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();
  const [stations, setStations] = useState<StationPredictionNode[] | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null);
  const [horizonDays, setHorizonDays] = useState<HorizonOption>(4);
  const [metricMode, setMetricMode] = useState<MetricMode>('both');
  const [recentHistory, setRecentHistory] = useState<HistoryPoint[]>([]);
  const [error, setError] = useState('');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('');

  const riskMeta = (level: number, alertLvl: number | null, minor: number, major: number, critical: number) => {
    if (critical > 0 && level >= critical) {
      return {
        tier: 'critical' as const,
        label: tRead('statusCriticalShort'),
        badge: 'bg-[#FDF2F2] border-[#FECACA] text-[#991B1B]',
        icon: 'fa-circle-exclamation',
      };
    }
    if (major > 0 && level >= major) {
      return {
        tier: 'major' as const,
        label: tRead('statusMajorShort'),
        badge: 'bg-[#FFF5EB] border-[#FED7AA] text-[#9A3412]',
        icon: 'fa-triangle-exclamation',
      };
    }
    if (minor > 0 && level >= minor) {
      return {
        tier: 'minor' as const,
        label: tRead('statusMinorShort'),
        badge: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
        icon: 'fa-triangle-exclamation',
      };
    }
    if (alertLvl !== null && level >= alertLvl) {
      return {
        tier: 'alert' as const,
        label: tRead('statusAlert'),
        badge: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]',
        icon: 'fa-circle-info',
      };
    }
    return {
      tier: 'normal' as const,
      label: tRead('statusNormalShort'),
      badge: 'bg-[#F0F7F4] border-[#B7DEC9] text-[#14532D]',
      icon: 'fa-shield-halved',
    };
  };

  useEffect(() => {
    const rKey = selectedRiverId;
    let active = true;
    api
      .predictions(rKey)
      .then((rows) => {
        if (!active) return;
        setError('');
        setStations(rows);
        setLoadedKey(rKey);
        setSelectedStationId((prev) =>
          prev && rows.some((r) => r.id === prev) ? prev : rows[0]?.id ?? null
        );
        setLastUpdatedLabel(formatTimeHHMM(new Date(), locale));
      })
      .catch(() => {
        if (!active) return;
        setLoadedKey(rKey);
        setError(tErr('backendUnreachable'));
      });
    return () => {
      active = false;
    };
  }, [locale, selectedRiverId, tErr]);

  const loading = loadedKey !== selectedRiverId;
  const visibleStations = useMemo(() => (loading ? [] : stations ?? []), [loading, stations]);
  const activeStation = useMemo(
    () => visibleStations.find((s) => s.id === selectedStationId) ?? visibleStations[0] ?? null,
    [visibleStations, selectedStationId]
  );

  // Load recent measured history for the selected station so the chart clearly shows Solid (measured) -> Dashed (predicted)
  useEffect(() => {
    const stId = activeStation?.id;
    if (!stId) return;
    let active = true;
    api
      .stationHistory(stId, { days: 2 })
      .then((rows) => {
        if (active) setRecentHistory(rows);
      })
      .catch(() => {
        if (active) setRecentHistory([]);
      });
    return () => {
      active = false;
    };
  }, [activeStation?.id]);

  const unitM = tCommon('unitMeters');
  const unitMm = tCommon('unitMillimeters');

  const stationTitle = activeStation
    ? getLocalizedStationName(activeStation.name, locale)
    : activeRiver.name;

  const slicedPredictions = useMemo(() => {
    if (!activeStation) return [];
    return activeStation.predictions.slice(0, horizonDays);
  }, [activeStation, horizonDays]);

  const summaryStats = useMemo(() => {
    if (!activeStation || slicedPredictions.length === 0) return null;
    const peakPred = slicedPredictions.reduce(
      (best, p) => (p.predicted_water_level > best.predicted_water_level ? p : best),
      slicedPredictions[0]
    );
    const totalRain = slicedPredictions.reduce((sum, p) => sum + (Number(p.predicted_rainfall) || 0), 0);
    const generatedAt = slicedPredictions[0]?.generated_at ?? null;
    const modelName = slicedPredictions[0]?.model_name ?? null;
    const peakRisk = riskMeta(
      peakPred.predicted_water_level,
      activeStation.alert_flood_m ?? null,
      activeStation.minor_flood_m,
      activeStation.major_flood_m,
      activeStation.critical_flood_m
    );
    return { peakPred, totalRain, generatedAt, modelName, peakRisk };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStation, slicedPredictions]);

  // Build combined historical (solid) + predicted (dashed) chart datasets
  const chartData = (() => {
    if (!activeStation) return null;

    // Sample up to 6 recent historical points before the current point
    const validHist = recentHistory
      .map((h) => ({
        label: formatDateTime(h.recorded_at, locale, false),
        level: parseFloat(h.scaled_depth_meters),
      }))
      .filter((h) => Number.isFinite(h.level));

    const step = Math.max(1, Math.floor(validHist.length / 6));
    const sampledHist = validHist.filter((_, i) => i % step === 0).slice(-6);

    const histLabels = sampledHist.map((h) => h.label);
    const predLabels = slicedPredictions.map((p) => formatShortDate(p.prediction_date, locale));
    const labels = [...histLabels, tF('currentPoint'), ...predLabels];

    const histCount = sampledHist.length;
    const curLevel = activeStation.current.scaled_depth_meters;

    const historicalSeries: (number | null)[] = [
      ...sampledHist.map((h) => h.level),
      curLevel,
      ...slicedPredictions.map(() => null),
    ];

    const predictedSeries: (number | null)[] = [
      ...sampledHist.map(() => null),
      curLevel,
      ...slicedPredictions.map((p) => p.predicted_water_level),
    ];

    const rainfallSeries: (number | null)[] = [
      ...sampledHist.map(() => null),
      activeStation.current.rainfall,
      ...slicedPredictions.map((p) => p.predicted_rainfall),
    ];

    const flat = (v: number) => Array(labels.length).fill(v);

    const datasets = [];
    if (metricMode === 'both' || metricMode === 'water') {
      datasets.push(
        {
          label: tF('datasetMeasured', { unit: tCharts('waterLevelUnit') }),
          data: historicalSeries,
          borderColor: '#0B2340',
          backgroundColor: 'rgba(11, 35, 64, 0.08)',
          borderWidth: 2.4,
          tension: 0.25,
          pointRadius: 3,
          fill: true,
          yAxisID: 'y',
        },
        {
          label: tF('datasetPredicted', { unit: tCharts('waterLevelUnit') }),
          data: predictedSeries,
          borderColor: '#087985',
          backgroundColor: 'rgba(24, 182, 210, 0.12)',
          borderWidth: 2.5,
          borderDash: [6, 4],
          tension: 0.25,
          pointRadius: 4,
          pointBackgroundColor: '#18B6D2',
          fill: true,
          yAxisID: 'y',
        }
      );
      if (activeStation.minor_flood_m > 0) {
        datasets.push({
          label: tRead('statusMinorShort'),
          data: flat(activeStation.minor_flood_m),
          borderColor: '#D97706',
          borderWidth: 1.3,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
          yAxisID: 'y',
        });
      }
      if (activeStation.major_flood_m > 0) {
        datasets.push({
          label: tRead('statusMajorShort'),
          data: flat(activeStation.major_flood_m),
          borderColor: '#EA580C',
          borderWidth: 1.3,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
          yAxisID: 'y',
        });
      }
      if (activeStation.critical_flood_m > 0) {
        datasets.push({
          label: tRead('statusCriticalShort'),
          data: flat(activeStation.critical_flood_m),
          borderColor: '#C82333',
          borderWidth: 1.5,
          borderDash: [4, 4],
          pointRadius: 0,
          fill: false,
          yAxisID: 'y',
        });
      }
    }

    if (metricMode === 'both' || metricMode === 'rainfall') {
      datasets.push({
        label: tCharts('rainfallUnit'),
        data: rainfallSeries,
        borderColor: '#18B6D2',
        backgroundColor: 'rgba(24, 182, 210, 0.14)',
        borderWidth: 1.8,
        borderDash: [3, 3],
        tension: 0.2,
        pointRadius: 3,
        fill: metricMode === 'rainfall',
        yAxisID: metricMode === 'rainfall' ? 'y' : 'yRain',
      });
    }

    return { labels, datasets, histCount };
  })();

  // Deterministic plain-language explanation based strictly on real forecast values
  const plainExplanation = useMemo(() => {
    if (!activeStation || !summaryStats) return null;
    const { peakPred, totalRain, peakRisk } = summaryStats;
    const peakStr = `${formatDecimal(peakPred.predicted_water_level, locale, 2)} ${unitM}`;
    const peakDate = formatShortDate(peakPred.prediction_date, locale);
    const rainStr = `${formatDecimal(totalRain, locale, 1)} ${unitMm}`;

    if (peakRisk.tier === 'critical') {
      return tF('explainCritical', {
        station: stationTitle,
        peak: peakStr,
        date: peakDate,
        threshold: `${formatDecimal(activeStation.critical_flood_m, locale, 2)} ${unitM}`,
        rain: rainStr,
        days: horizonDays,
      });
    }
    if (peakRisk.tier === 'major') {
      return tF('explainMajor', {
        station: stationTitle,
        peak: peakStr,
        date: peakDate,
        threshold: `${formatDecimal(activeStation.major_flood_m, locale, 2)} ${unitM}`,
        rain: rainStr,
        days: horizonDays,
      });
    }
    if (peakRisk.tier === 'minor') {
      return tF('explainMinor', {
        station: stationTitle,
        peak: peakStr,
        date: peakDate,
        threshold: `${formatDecimal(activeStation.minor_flood_m, locale, 2)} ${unitM}`,
        rain: rainStr,
      });
    }
    const margin = Math.max(0, activeStation.minor_flood_m - peakPred.predicted_water_level);
    return tF('explainNormal', {
      days: horizonDays,
      station: stationTitle,
      peak: peakStr,
      date: peakDate,
      margin: `${formatDecimal(margin, locale, 2)} ${unitM}`,
      rain: rainStr,
    });
  }, [activeStation, summaryStats, locale, unitM, unitMm, stationTitle, horizonDays, tF]);

  return (
    <div className="min-h-dvh bg-[#F7F8F5] text-[#0B2340] flex flex-col overflow-x-hidden">
      <AppHeader
        selectedRiverId={selectedRiverId}
        riverName={activeRiver.name}
        assignedStationId={activeStation?.id ?? null}
        assignedStationName={activeStation ? stationTitle : null}
      />

      <ZoneContextBar
        rivers={rivers}
        selectedRiverId={selectedRiverId}
        activeRiver={activeRiver}
        onRiverChange={setSelectedRiverId}
        assignedStationId={activeStation?.id ?? null}
        assignedStationName={activeStation?.name ?? null}
        lastUpdatedLabel={lastUpdatedLabel}
        isRefreshing={loading}
        subtitleOverride={tZone('subtitleForecast')}
      />

      <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {/* Compact Header & Filters */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#0B2340] flex items-center gap-2">
                <i className="fas fa-chart-line text-[#087985]" aria-hidden="true" />
                <span>{tF('pageTitle', { river: activeRiver.name })}</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {tF('pageSubtitle', { river: activeRiver.name })}
              </p>
            </div>
            {activeStation && (
              <DataFreshnessBadge recordedAt={activeStation.current.recorded_at} />
            )}
          </div>

          {!loading && visibleStations.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#F1F5F9]">
              {/* Station Selector */}
              <div className="flex-1 min-w-[200px] sm:max-w-xs">
                <label className="sr-only" htmlFor="pred-station-select">
                  {tF('selectStationAria')}
                </label>
                <select
                  id="pred-station-select"
                  value={activeStation?.id ?? ''}
                  onChange={(e) => setSelectedStationId(Number(e.target.value))}
                  className="w-full bg-[#F7F8F5] border border-[#CBD5E1] rounded-xl px-3 min-h-[40px] py-1.5 text-xs font-semibold text-[#0B2340] focus:outline-none focus:border-[#087985]"
                >
                  {visibleStations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {getLocalizedStationName(s.name, locale)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Horizon Selector */}
              <div className="inline-flex rounded-xl bg-[#F7F8F5] border border-[#E2E8F0] p-0.5">
                {([2, 4] as HorizonOption[]).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setHorizonDays(days)}
                    className={`px-3 min-h-[36px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                      horizonDays === days
                        ? 'bg-[#087985] text-white shadow-xs'
                        : 'text-[#475569] hover:text-[#0B2340]'
                    }`}
                  >
                    {tF('horizonDays', { days })}
                  </button>
                ))}
              </div>

              {/* Measurement Type */}
              <div className="inline-flex rounded-xl bg-[#F7F8F5] border border-[#E2E8F0] p-0.5">
                {(
                  [
                    { id: 'both', label: tF('metricBoth') },
                    { id: 'water', label: tRead('waterLevel') },
                    { id: 'rainfall', label: tRead('rainfall') },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMetricMode(m.id)}
                    className={`px-3 min-h-[36px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                      metricMode === m.id
                        ? 'bg-[#0B2340] text-white shadow-xs'
                        : 'text-[#475569] hover:text-[#0B2340]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {error && (
          <div className="p-4 rounded-2xl border border-[#FECACA] bg-[#FDF2F2] text-[#7F1D1D] text-xs font-medium flex items-center gap-2">
            <i className="fas fa-exclamation-triangle" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loading && !error && (
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-12 text-center text-[#64748B] text-xs animate-pulse">
            {tF('loadingRiver', { river: activeRiver.name })}
          </div>
        )}

        {!loading && !error && !activeStation && (
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-12 text-center text-[#64748B] text-xs">
            {tF('noStations', { river: activeRiver.name })}
          </div>
        )}

        {!loading && !error && activeStation && (
          <>
            {/* A. Forecast Summary KPIs */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <MetricStatCard
                label={tRead('currentGauge')}
                value={formatDecimal(activeStation.current.scaled_depth_meters, locale, 2)}
                unit={unitM}
                icon="fa-water"
                iconTone="teal"
                subtitle={stationTitle}
              />
              <MetricStatCard
                label={tF('peakForecastLabel', { days: horizonDays })}
                value={
                  summaryStats
                    ? formatDecimal(summaryStats.peakPred.predicted_water_level, locale, 2)
                    : '--'
                }
                unit={unitM}
                badge={
                  summaryStats ? (
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${summaryStats.peakRisk.badge}`}
                    >
                      {summaryStats.peakRisk.label}
                    </span>
                  ) : undefined
                }
                subtitle={
                  summaryStats
                    ? formatShortDate(summaryStats.peakPred.prediction_date, locale)
                    : tF('noTimelines')
                }
              />
              <MetricStatCard
                label={tF('expectedRainfallLabel', { days: horizonDays })}
                value={summaryStats ? formatDecimal(summaryStats.totalRain, locale, 1) : '--'}
                unit={unitMm}
                icon="fa-cloud-rain"
                iconTone="navy"
                subtitle={tF('currentRainfall', {
                  value: formatDecimal(activeStation.current.rainfall, locale, 1),
                  unit: unitMm,
                })}
              />
              <MetricStatCard
                label={tF('forecastStatusLabel')}
                value={slicedPredictions.length > 0 ? tCommon('available') : tCommon('unavailable')}
                icon="fa-clock"
                iconTone={slicedPredictions.length > 0 ? 'green' : 'slate'}
                subtitle={
                  summaryStats?.generatedAt
                    ? tF('generatedAt', { time: formatDateTime(summaryStats.generatedAt, locale, false) })
                    : tF('noModelOutput')
                }
              />
            </section>

            {/* D. Plain-Language Explanation */}
            {plainExplanation && summaryStats && (
              <section
                className={`rounded-2xl border p-4 flex items-start gap-3 text-xs sm:text-[13px] ${summaryStats.peakRisk.badge}`}
              >
                <i className={`fas ${summaryStats.peakRisk.icon} text-base mt-0.5 shrink-0`} aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold leading-relaxed">{plainExplanation}</p>
                  <p className="text-[11px] opacity-80">
                    {tF('disclaimer')}
                  </p>
                </div>
              </section>
            )}

            {/* B. Main Predicted Water-Level Chart (Solid Measured -> Dashed Predicted) */}
            <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0B2340]">
                    {tF('chartTitle', { station: stationTitle })}
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    {tF('chartSubtitle')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#475569]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-[#0B2340]" aria-hidden="true" /> {tF('legendMeasured')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 border-t-2 border-dashed border-[#087985]" aria-hidden="true" /> {tF('legendPredicted')}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#92400E]">
                    <span className="w-3 border-t-2 border-dashed border-[#D97706]" aria-hidden="true" /> {tRead('statusMinorShort')} ({formatDecimal(activeStation.minor_flood_m, locale, 1)}{unitM})
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#9A3412]">
                    <span className="w-3 border-t-2 border-dashed border-[#EA580C]" aria-hidden="true" /> {tRead('statusMajorShort')} ({formatDecimal(activeStation.major_flood_m, locale, 1)}{unitM})
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#991B1B]">
                    <span className="w-3 border-t-2 border-dashed border-[#C82333]" aria-hidden="true" /> {tRead('statusCriticalShort')} ({formatDecimal(activeStation.critical_flood_m, locale, 1)}{unitM})
                  </span>
                </div>
              </div>

              <div className="h-[300px] sm:h-[340px] bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-3">
                {chartData && (
                  <Line
                    key={`pred-main-${activeStation.id}-${horizonDays}-${metricMode}-${locale}`}
                    data={{ labels: chartData.labels, datasets: chartData.datasets }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      interaction: { mode: 'index', intersect: false },
                      plugins: { legend: { display: false } },
                      scales: {
                        x: {
                          grid: { color: 'rgba(11,35,64,0.04)' },
                          ticks: { color: '#64748B', font: { size: 10 }, maxRotation: 0, autoSkip: true },
                        },
                        y: {
                          type: 'linear',
                          position: 'left',
                          beginAtZero: true,
                          title: {
                            display: true,
                            text: metricMode === 'rainfall' ? tCharts('rainfallUnit') : tCharts('waterLevelUnit'),
                            color: '#0B2340',
                            font: { size: 10, weight: 'bold' },
                          },
                          grid: { color: 'rgba(11,35,64,0.06)' },
                          ticks: { color: '#475569', font: { size: 10 } },
                        },
                        ...(metricMode === 'both'
                          ? {
                              yRain: {
                                type: 'linear' as const,
                                position: 'right' as const,
                                beginAtZero: true,
                                title: {
                                  display: true,
                                  text: tCharts('rainfallUnit'),
                                  color: '#087985',
                                  font: { size: 10, weight: 'bold' },
                                },
                                grid: { display: false },
                                ticks: { color: '#087985', font: { size: 10 } },
                              },
                            }
                          : {}),
                      },
                    }}
                  />
                )}
              </div>
            </section>

            {/* C. Forecast Timeline Cards */}
            <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0B2340] flex items-center gap-2">
                  <i className="fas fa-calendar-days text-[#087985]" aria-hidden="true" />
                  <span>{tF('timelineTitle', { days: horizonDays })}</span>
                </h3>
                <span className="text-[11px] text-[#64748B]">{stationTitle}</span>
              </div>

              {slicedPredictions.length > 0 ? (
                <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 -mx-1 px-1 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:overflow-visible sm:mx-0 sm:px-0 sm:pb-0">
                  {slicedPredictions.map((p) => {
                    const pr = riskMeta(
                      p.predicted_water_level,
                      activeStation.alert_flood_m ?? null,
                      activeStation.minor_flood_m,
                      activeStation.major_flood_m,
                      activeStation.critical_flood_m
                    );
                    const rainMeta = getRainMeta(p.predicted_rainfall);

                    return (
                      <div
                        key={p.prediction_day}
                        className="min-w-[200px] sm:min-w-0 snap-start shrink-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-extrabold text-[#0B2340]">
                              {formatFullDate(p.prediction_date, locale)}
                            </div>
                            <div className="text-[11px] text-[#64748B]">
                              {tF('dayPlus', { day: p.prediction_day })}
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${pr.badge}`}>
                            {pr.label}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0]">
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-[#64748B]">
                              {tRead('waterLevel')}
                            </div>
                            <div className="text-lg font-extrabold text-[#0B2340] tabular-nums">
                              {formatDecimal(p.predicted_water_level, locale, 2)}{' '}
                              <span className="text-xs font-semibold text-[#64748B]">{unitM}</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-[#64748B]">
                              {tRead('rainfall')}
                            </div>
                            <div className="text-lg font-extrabold text-[#087985] tabular-nums">
                              {formatDecimal(p.predicted_rainfall, locale, 1)}{' '}
                              <span className="text-xs font-semibold text-[#64748B]">{unitMm}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-[#475569]">
                          <span className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${rainMeta.bg}`}>
                            <i className={`fas ${rainMeta.icon} text-[11px] ${rainMeta.color}`} aria-hidden="true" />
                          </span>
                          <span>{tF(rainMeta.labelKey)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-6 text-center text-xs text-[#64748B]">
                  {tF('noTimelines')}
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

export default function PredictionsPage() {
  return (
    <Suspense fallback={<PageShellSkeleton />}>
      <RiverProvider>
        <PredictionsContent />
      </RiverProvider>
    </Suspense>
  );
}
