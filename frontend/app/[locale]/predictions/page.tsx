'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { useLocale, useTranslations } from 'next-intl';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { StationPredictionNode } from '@/lib/types';
import { formatDateTime, formatDecimal, formatFullDate, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import Footer from '@/components/Footer';
import { PageShellSkeleton } from '@/components/LazySection';

function PredictionsContent() {
  const locale = useLocale();
  const tF = useTranslations('forecast');
  const tRead = useTranslations('readings');
  const tThresh = useTranslations('thresholds');
  const tTools = useTranslations('tools');
  const tCharts = useTranslations('charts');
  const tZone = useTranslations('stationTargeting');
  const tErr = useTranslations('errors');
  const tCommon = useTranslations('common');

  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();
  const [stations, setStations] = useState<StationPredictionNode[] | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('');

  const riskMeta = (level: number, alertLvl: number | null, minor: number, major: number, critical: number) => {
    if (critical > 0 && level >= critical) {
      return {
        label: tRead('statusCriticalShort'),
        badge: 'bg-[#FDF2F2] border-[#E5989B] text-[#991B1B]',
        bar: 'bg-[#C82333]',
      };
    }
    if (major > 0 && level >= major) {
      return {
        label: tRead('statusMajorShort'),
        badge: 'bg-[#FFF5EB] border-[#F5B076] text-[#9A3412]',
        bar: 'bg-[#EA580C]',
      };
    }
    if (minor > 0 && level >= minor) {
      return {
        label: tRead('statusMinorShort'),
        badge: 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]',
        bar: 'bg-[#D97706]',
      };
    }
    if (alertLvl !== null && level >= alertLvl) {
      return {
        label: tRead('statusAlert'),
        badge: 'bg-[#EFF6FF] border-[#93C5FD] text-[#1E40AF]',
        bar: 'bg-[#3B82F6]',
      };
    }
    return {
      label: tRead('statusNormalShort'),
      badge: 'bg-[#F0F7F4] border-[#B7DEC9] text-[#14532D]',
      bar: 'bg-[#0E5A64]',
    };
  };

  const load = useCallback(() => {
    const rKey = selectedRiverId;
    setError('');
    api
      .predictions(rKey)
      .then((rows) => {
        setStations(rows);
        setLoadedKey(rKey);
        setLastUpdatedLabel(formatTimeHHMM(new Date(), locale));
      })
      .catch(() => {
        setLoadedKey(rKey);
        setError(tErr('backendUnreachable'));
      });
  }, [locale, selectedRiverId, tErr]);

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

  const runForecastModels = async () => {
    setRunning(true);
    setStatusMsg('');
    try {
      const res = await api.runPredictions(selectedRiverId);
      if (res.success) {
        setStatusMsg(
          tF('generatedMsg', {
            count: res.predictions_generated,
            river: activeRiver.name,
            time: res.generated_at,
            timezone: res.timezone,
          })
        );
        load();
      } else {
        setStatusMsg(tErr('mlPipelineFailed'));
      }
    } catch {
      setStatusMsg(tErr('mlTriggerFailed'));
    } finally {
      setRunning(false);
    }
  };

  const loading = loadedKey !== selectedRiverId;
  const visibleStations = loading ? [] : stations ?? [];
  const unitM = tCommon('unitMeters');
  const unitMm = tCommon('unitMillimeters');
  const unitC = tCommon('unitCelsius');

  return (
    <div className="min-h-dvh bg-[#FAF8F4] text-[#111827] flex flex-col overflow-x-hidden">
      <AppHeader selectedRiverId={selectedRiverId} />

      <ZoneContextBar
        rivers={rivers}
        selectedRiverId={selectedRiverId}
        activeRiver={activeRiver}
        onRiverChange={setSelectedRiverId}
        lastUpdatedLabel={lastUpdatedLabel}
        subtitleOverride={tZone('subtitleForecast')}
      />

      <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {/* Action Bar */}
        <section className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#111827] flex items-center gap-2">
              <i className="fas fa-chart-line text-[#0E5A64]" />
              <span>{tF('pageTitle', { river: activeRiver.name })}</span>
            </h2>
            <p className="text-xs text-[#6B7280] mt-1">
              {tF('pageSubtitle', { river: activeRiver.name })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs w-full md:w-auto">
            <button
              type="button"
              onClick={runForecastModels}
              disabled={running}
              className="flex-1 sm:flex-none justify-center px-4 min-h-[44px] py-2 bg-[#0E5A64] hover:bg-[#0B4A53] disabled:opacity-60 text-white font-semibold rounded-full transition flex items-center gap-2 cursor-pointer"
            >
              <i className={`fas ${running ? 'fa-spinner fa-spin' : 'fa-robot'}`} />
              <span>{running ? tTools('runningMl') : tTools('runMlForecast')}</span>
            </button>
            <button
              type="button"
              onClick={load}
              className="flex-1 sm:flex-none justify-center px-4 min-h-[44px] py-2 bg-[#FAF8F4] hover:bg-[#F5F2EB] text-[#111827] font-semibold rounded-full border border-[#DDD7C9] transition flex items-center gap-2 cursor-pointer"
            >
              <i className="fas fa-sync-alt text-[#0E5A64]" /> {tTools('refresh')}
            </button>
          </div>
        </section>

        {statusMsg && (
          <div className="p-3.5 rounded-2xl border border-[#B7DEC9] bg-[#F0F7F4] text-[#14532D] text-xs font-medium">
            <i className="fas fa-check-circle mr-2" />
            {statusMsg}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-2xl border border-[#E5989B] bg-[#FDF2F2] text-[#7F1D1D] text-xs font-medium">
            <i className="fas fa-exclamation-triangle mr-2" />
            {error}
          </div>
        )}

        {loading && !error && (
          <div className="rounded-2xl bg-white border border-[#E6E1D6] p-12 text-center text-[#6B7280] text-xs animate-pulse">
            {tF('loadingRiver', { river: activeRiver.name })}
          </div>
        )}

        {!loading && !error && visibleStations.length === 0 && (
          <div className="rounded-2xl bg-white border border-[#E6E1D6] p-12 text-center text-[#6B7280] text-xs">
            {tF('noStations', { river: activeRiver.name })}
          </div>
        )}

        {/* Station Prediction Cards */}
        <div className="space-y-6">
          {visibleStations.map((st) => {
            const curLevel = st.current.scaled_depth_meters;
            const alertLvl = st.alert_flood_m ?? null;
            const minor = st.minor_flood_m;
            const major = st.major_flood_m;
            const critical = st.critical_flood_m;
            const r = riskMeta(curLevel, alertLvl, minor, major, critical);
            const maxLevel = Math.max(critical || 1, curLevel + 0.5);
            const progress = Math.min((curLevel / maxLevel) * 100, 100);

            const labels = [tF('currentPoint'), ...st.predictions.map((p) => tF('dayPlus', { day: p.prediction_day }))];
            const waterSeries = [curLevel, ...st.predictions.map((p) => p.predicted_water_level)];
            const rainSeries = [st.current.rainfall, ...st.predictions.map((p) => p.predicted_rainfall)];
            const flat = (v: number) => Array(labels.length).fill(v);

            return (
              <section key={st.id} className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 md:p-6 space-y-5">
                {/* Station Header */}
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 border-b border-[#EFECE4] pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#E8F2F3] flex items-center justify-center text-[#0E5A64] shrink-0">
                      <i className="fas fa-water" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-[#111827] flex flex-wrap items-center gap-2">
                        <span>{getLocalizedStationName(st.name, locale)}</span>
                        <span className="text-[11px] font-mono font-normal text-[#6B7280] bg-[#FAF8F4] border border-[#E6E1D6] px-2.5 py-0.5 rounded-full">
                          {st.latitude}, {st.longitude}
                        </span>
                      </h3>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="bg-[#FFFBEB] px-3 py-1 rounded-full border border-[#FCD34D] text-[#92400E]">
                      {tThresh('minorLine', { value: formatDecimal(minor, locale, 2) })}
                    </span>
                    <span className="bg-[#FFF5EB] px-3 py-1 rounded-full border border-[#F5B076] text-[#9A3412]">
                      {tThresh('majorLine', { value: formatDecimal(major, locale, 2) })}
                    </span>
                    <span className="bg-[#FDF2F2] px-3 py-1 rounded-full border border-[#E5989B] text-[#7F1D1D]">
                      {tThresh('criticalLine', { value: formatDecimal(critical, locale, 2) })}
                    </span>
                    <span className={`px-3 py-1 rounded-full border font-bold uppercase ${r.badge}`}>
                      {r.label}
                    </span>
                  </div>
                </div>

                {/* Telemetry + Chart */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className="bg-[#FAF8F4] border border-[#E6E1D6] p-4 rounded-xl flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex justify-between items-center text-[11px] gap-2">
                        <span className="font-bold uppercase tracking-wider text-[#6B7280]">{tRead('currentGauge')}</span>
                        <span className={`px-2 py-0.5 rounded-full border font-bold text-[10px] ${r.badge}`}>
                          {r.label}
                        </span>
                      </div>
                      <div className="mt-2 flex items-end gap-2">
                        <span className="text-3xl font-extrabold font-mono text-[#111827] tabular-nums">
                          {formatDecimal(curLevel, locale, 2)}
                        </span>
                        <span className="text-sm text-[#6B7280] mb-1">{unitM}</span>
                      </div>
                      <div className="h-2 bg-[#E9E4D8] rounded-full overflow-hidden mt-2">
                        <div className={`h-full ${r.bar} transition-all duration-700`} style={{ width: `${progress}%` }} />
                      </div>
                      <p className="text-[11px] text-[#6B7280] font-mono mt-1.5">
                        {tRead('rawSensor', { value: formatDecimal(st.current.raw_sensor_cm, locale, 1) })}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 font-mono text-xs pt-2 border-t border-[#E6E1D6]">
                      <div className="bg-white border border-[#E6E1D6] p-2.5 rounded-lg">
                        <span className="text-[10px] text-[#6B7280] block uppercase">{tRead('rainfall')}</span>
                        <span className="text-[#0E5A64] font-bold">{formatDecimal(st.current.rainfall, locale, 2)} {unitMm}</span>
                      </div>
                      <div className="bg-white border border-[#E6E1D6] p-2.5 rounded-lg">
                        <span className="text-[10px] text-[#6B7280] block uppercase">{tRead('tempShort')}</span>
                        <span className="text-[#111827] font-bold">
                          {st.current.temperature !== null ? `${formatDecimal(st.current.temperature, locale, 1)}${unitC}` : '--'}
                        </span>
                      </div>
                    </div>

                    <div className="text-[10px] font-mono text-[#6B7280]">
                      {tRead('lastSync', { time: formatDateTime(st.current.recorded_at, locale, true) })}
                    </div>
                  </div>

                  <div className="lg:col-span-2 bg-[#FAF8F4] p-4 rounded-xl border border-[#E6E1D6] h-[270px]">
                    <Line
                      key={`pred-chart-${st.id}-${locale}`}
                      data={{
                        labels,
                        datasets: [
                          {
                            label: tCharts('waterLevelUnit'),
                            data: waterSeries,
                            borderColor: '#0E5A64',
                            backgroundColor: 'rgba(14, 90, 100, 0.12)',
                            borderWidth: 2.4,
                            tension: 0.3,
                            pointRadius: 4,
                            fill: true,
                            yAxisID: 'y',
                          },
                          {
                            label: tCharts('rainfallUnit'),
                            data: rainSeries,
                            borderColor: '#2563EB',
                            backgroundColor: 'transparent',
                            borderWidth: 1.8,
                            borderDash: [4, 4],
                            tension: 0.2,
                            pointRadius: 3,
                            yAxisID: 'yRain',
                          },
                          {
                            label: tRead('statusMinorShort'),
                            data: flat(minor),
                            borderColor: '#D97706',
                            borderWidth: 1.2,
                            borderDash: [6, 6],
                            pointRadius: 0,
                            fill: false,
                            yAxisID: 'y',
                          },
                          {
                            label: tRead('statusMajorShort'),
                            data: flat(major),
                            borderColor: '#EA580C',
                            borderWidth: 1.2,
                            borderDash: [6, 6],
                            pointRadius: 0,
                            fill: false,
                            yAxisID: 'y',
                          },
                          {
                            label: tRead('statusCriticalShort'),
                            data: flat(critical),
                            borderColor: '#C82333',
                            borderWidth: 1.5,
                            borderDash: [4, 4],
                            pointRadius: 0,
                            fill: false,
                            yAxisID: 'y',
                          },
                        ],
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        interaction: { mode: 'index', intersect: false },
                        scales: {
                          x: {
                            grid: { color: 'rgba(15,23,42,0.05)' },
                            ticks: { color: '#4B5563', font: { family: 'monospace', size: 10 } },
                          },
                          y: {
                            type: 'linear',
                            position: 'left',
                            beginAtZero: true,
                            grid: { color: 'rgba(15,23,42,0.05)' },
                            ticks: { color: '#4B5563', font: { family: 'monospace', size: 10 } },
                            title: { display: true, text: tCharts('waterLevelUnit'), color: '#4B5563', font: { size: 10 } },
                          },
                          yRain: {
                            type: 'linear',
                            position: 'right',
                            beginAtZero: true,
                            grid: { drawOnChartArea: false },
                            ticks: { color: '#2563EB', font: { family: 'monospace', size: 10 } },
                            title: { display: true, text: tCharts('rainfallUnit'), color: '#2563EB', font: { size: 10 } },
                          },
                        },
                        plugins: {
                          legend: {
                            position: 'top',
                            labels: { color: '#374151', font: { family: 'monospace', size: 10 }, boxWidth: 12 },
                          },
                        },
                      }}
                    />
                  </div>
                </div>

                {/* 4-Day Prediction Table */}
                <div className="w-full overflow-x-auto rounded-xl border border-[#E6E1D6] bg-white">
                  <table className="w-full text-left font-mono text-xs border-collapse min-w-[680px]">
                    <thead>
                      <tr className="bg-[#F5F2EB] text-[#374151] text-[10px] uppercase tracking-wider border-b border-[#E6E1D6]">
                        <th className="py-3 px-4">{tF('tableHorizon')}</th>
                        <th className="py-3 px-4">{tF('tableTargetDate')}</th>
                        <th className="py-3 px-4">{tF('tablePredictedLevel')}</th>
                        <th className="py-3 px-4">{tF('tableProjectedRainfall')}</th>
                        <th className="py-3 px-4">{tF('tableFloodRisk')}</th>
                        <th className="py-3 px-4">{tF('tableMlEngine')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1EDE4]">
                      {st.predictions.length > 0 ? (
                        st.predictions.map((p) => {
                          const delta = p.predicted_water_level - curLevel;
                          const pr = riskMeta(p.predicted_water_level, alertLvl, minor, major, critical);
                          return (
                            <tr key={p.prediction_day} className="hover:bg-[#FAF8F4] transition-colors">
                              <td className="py-3 px-4 font-bold text-[#0E5A64]">{tF('dayPlus', { day: p.prediction_day })}</td>
                              <td className="py-3 px-4 text-[#4B5563]">{formatFullDate(p.prediction_date, locale)}</td>
                              <td className="py-3 px-4 font-bold text-[#111827] text-sm tabular-nums">
                                {formatDecimal(p.predicted_water_level, locale, 2)} {unitM}
                                {delta > 0.05 && (
                                  <span className="text-[10px] text-[#B91C1C] font-normal ml-1.5">▲ +{formatDecimal(delta, locale, 2)}</span>
                                )}
                                {delta < -0.05 && (
                                  <span className="text-[10px] text-[#15803D] font-normal ml-1.5">▼ {formatDecimal(delta, locale, 2)}</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-[#2563EB]">{formatDecimal(p.predicted_rainfall, locale, 2)} {unitMm}</td>
                              <td className="py-3 px-4">
                                <span className={`text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-full border ${pr.badge}`}>
                                  {pr.label}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-[11px] text-[#6B7280]">{p.model_name}</td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-[#6B7280] text-xs">
                            {tF('noTimelines')}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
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
