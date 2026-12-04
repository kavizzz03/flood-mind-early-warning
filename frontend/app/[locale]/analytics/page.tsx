'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Line } from 'react-chartjs-2';
import { useLocale, useTranslations } from 'next-intl';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { StationInfo } from '@/lib/types';
import { formatDecimal, formatShortDate, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import Footer from '@/components/Footer';
import { PageShellSkeleton } from '@/components/LazySection';

const RANGES = ['24h', '4d', '7d', '30d'] as const;

interface Day { date: string; min: number; max: number; rain: number; hum: number | string }

function AnalyticsContent() {
  const locale = useLocale();
  const tZone = useTranslations('stationTargeting');
  const tCharts = useTranslations('charts');
  const tTools = useTranslations('tools');
  const tThresh = useTranslations('thresholds');
  const tF = useTranslations('forecast');
  const tRead = useTranslations('readings');
  const tErr = useTranslations('errors');
  const tCommon = useTranslations('common');

  const searchParams = useSearchParams();
  const initialStationParam = searchParams.get('station_id');
  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();

  const [stations, setStations] = useState<StationInfo[]>([]);
  const [loadedRiver, setLoadedRiver] = useState('');
  const [stationId, setStationId] = useState<number | null>(null);
  const [range, setRange] = useState<(typeof RANGES)[number]>('24h');
  const [series, setSeries] = useState<{ labels: string[]; values: number[] }>({ labels: [], values: [] });
  const [forecast, setForecast] = useState<Day[] | null>(null);
  const [forecastError, setForecastError] = useState(false);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('');

  useEffect(() => {
    const rKey = selectedRiverId;
    let active = true;
    api
      .stations(rKey)
      .then((s) => {
        if (!active) return;
        setStations(s);
        setLoadedRiver(rKey);
        setLastUpdatedLabel(formatTimeHHMM(new Date(), locale));
        const requested = initialStationParam ? Number(initialStationParam) : null;
        if (requested && s.some((x) => x.id === requested)) {
          setStationId(requested);
        } else if (s.length > 0) {
          setStationId(s[0].id);
        } else {
          setStationId(null);
          setSeries({ labels: [], values: [] });
          setForecast(null);
          setForecastError(false);
        }
      })
      .catch(() => {
        if (active) {
          setStations([]);
          setStationId(null);
          setLoadedRiver(rKey);
        }
      });
    return () => {
      active = false;
    };
  }, [locale, selectedRiverId, initialStationParam]);

  const activeStations = loadedRiver === selectedRiverId ? stations : [];
  const station = activeStations.find((s) => s.id === stationId) ?? null;
  const minor = parseFloat(station?.minor_flood_m ?? '0') || 0;
  const major = parseFloat(station?.major_flood_m ?? '0') || 0;
  const critical = parseFloat(station?.critical_flood_m ?? '0') || 0;

  useEffect(() => {
    if (stationId === null || loadedRiver !== selectedRiverId) return;
    let active = true;
    api
      .analyticsSeries(range, stationId)
      .then((res) => {
        if (active) setSeries(res);
      })
      .catch(() => {
        if (active) setSeries({ labels: [], values: [] });
      });
    return () => {
      active = false;
    };
  }, [range, stationId, loadedRiver, selectedRiverId]);

  useEffect(() => {
    if (!station) return;
    let cancelled = false;
    const lat = station.latitude || String(activeRiver.latitude);
    const lon = station.longitude || String(activeRiver.longitude);
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,rain_sum,relative_humidity_2m_max&timezone=Asia%2FColombo&forecast_days=4`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setForecastError(false);
        setForecast(
          Array.from({ length: 4 }, (_, i) => ({
            date: d.daily.time[i],
            min: d.daily.temperature_2m_min[i],
            max: d.daily.temperature_2m_max[i],
            rain: d.daily.rain_sum[i],
            hum: d.daily.relative_humidity_2m_max ? d.daily.relative_humidity_2m_max[i] : tCommon('na'),
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setForecastError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [station, activeRiver.latitude, activeRiver.longitude, tCommon]);

  const flat = (v: number) => Array(series.labels.length).fill(v);
  const loadingStations = loadedRiver !== selectedRiverId;
  const stationTitle = station ? getLocalizedStationName(station.name, locale) : activeRiver.name;
  const unitM = tCommon('unitMeters');
  const unitMm = tCommon('unitMillimeters');
  const unitC = tCommon('unitCelsius');
  const unitPct = tCommon('unitPercent');

  return (
    <div className="min-h-dvh bg-[#FAF8F4] text-[#111827] flex flex-col overflow-x-hidden">
      <AppHeader selectedRiverId={selectedRiverId} assignedStationId={stationId} />

      <ZoneContextBar
        rivers={rivers}
        selectedRiverId={selectedRiverId}
        activeRiver={activeRiver}
        onRiverChange={setSelectedRiverId}
        assignedStationId={station?.id ?? null}
        assignedStationName={station?.name ?? null}
        lastUpdatedLabel={lastUpdatedLabel}
        subtitleOverride={tZone('subtitleAnalytics')}
      />

      <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {loadingStations ? (
          <div className="rounded-2xl bg-white border border-[#E6E1D6] p-12 text-center text-[#6B7280] text-xs animate-pulse">
            {tCharts('loadingStations', { river: activeRiver.name })}
          </div>
        ) : activeStations.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E6E1D6] p-12 text-center text-[#6B7280] text-xs">
            {tCharts('noTelemetryStations', { river: activeRiver.name })}
          </div>
        ) : (
          <>
            <section className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-5">
                <div className="w-full sm:w-1/2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6B7280] mb-1.5">
                    {tZone('targetGaugingStation', { river: activeRiver.name })}
                  </label>
                  <select
                    value={stationId ?? ''}
                    onChange={(e) => setStationId(Number(e.target.value))}
                    className="w-full bg-[#FAF8F4] border border-[#D8D1C2] rounded-xl px-3.5 min-h-[48px] py-2 text-base sm:text-sm text-[#111827] font-semibold focus:outline-none focus:border-[#0E5A64]"
                  >
                    {activeStations.map((s) => (
                      <option key={s.id} value={s.id}>
                        {getLocalizedStationName(s.name, locale)} ({unitM})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="bg-[#F5F2EB] p-1 rounded-2xl sm:rounded-full border border-[#E6E1D6] flex flex-wrap justify-center gap-1 w-full sm:w-auto">
                  {RANGES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={`px-3 sm:px-4 min-h-[44px] py-1.5 text-xs font-semibold rounded-full transition cursor-pointer ${
                        range === r ? 'bg-[#0E5A64] text-white shadow-xs' : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      {r === '24h' ? tTools('range24h') : tTools('rangeDays', { days: r.replace('d', '') })}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 mb-4 font-mono text-[11px] items-center px-1">
                <div className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-[#0E5A64] block" /><span className="text-[#374151]">{tCharts('liveReadingUnit')}</span></div>
                <div className="flex items-center gap-1.5"><span className="w-3 h-0.5 border-t border-dashed border-[#D97706] block" /><span className="text-[#B45309]">{tThresh('minorLine', { value: formatDecimal(minor, locale, 2) })}</span></div>
                <div className="flex items-center gap-1.5"><span className="w-3 h-0.5 border-t border-dashed border-[#EA580C] block" /><span className="text-[#C2410C]">{tThresh('majorLine', { value: formatDecimal(major, locale, 2) })}</span></div>
                <div className="flex items-center gap-1.5"><span className="w-3 h-0.5 border-t border-dashed border-[#C82333] block" /><span className="text-[#991B1B]">{tThresh('criticalLine', { value: formatDecimal(critical, locale, 2) })}</span></div>
              </div>

              <div className="h-[380px] bg-[#FAF8F4] p-4 rounded-xl border border-[#E6E1D6] relative">
                <Line
                  key={`analytics-chart-${stationId}-${range}-${locale}`}
                  data={{
                    labels: series.labels,
                    datasets: [
                      { label: tCharts('liveHeightUnit'), data: series.values, borderColor: '#0E5A64', backgroundColor: 'rgba(14,90,100,0.1)', borderWidth: 2.4, tension: 0.15, fill: true, pointRadius: range === '24h' ? 2 : 0, order: 1 },
                      { label: tCharts('minorThreshold'), data: flat(minor), borderColor: '#D97706', borderWidth: 1.4, borderDash: [5, 5], pointRadius: 0, fill: false, order: 2 },
                      { label: tCharts('majorThreshold'), data: flat(major), borderColor: '#EA580C', borderWidth: 1.4, borderDash: [5, 5], pointRadius: 0, fill: false, order: 2 },
                      { label: tCharts('criticalThreshold'), data: flat(critical), borderColor: '#C82333', borderWidth: 1.8, borderDash: [6, 4], pointRadius: 0, fill: false, order: 2 },
                    ],
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                      x: { grid: { color: 'rgba(15,23,42,0.04)' }, ticks: { color: '#6B7280', font: { size: 10 } } },
                      y: { grid: { color: 'rgba(15,23,42,0.06)' }, ticks: { color: '#4B5563', font: { size: 10 } }, suggestedMax: critical * 1.1 },
                    },
                  }}
                />
              </div>
            </section>

            <section className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 sm:p-6">
              <h3 className="text-sm font-bold text-[#111827] mb-4 flex items-center gap-2">
                <i className="fas fa-cloud-sun-rain text-[#0E5A64]" />
                <span>{tF('extendedTitle', { target: stationTitle })}</span>
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-mono text-xs text-[#4B5563]">
                {forecastError && <div className="text-[#991B1B] font-bold col-span-4 text-center">{tErr('weatherFailed')}</div>}
                {!forecast && !forecastError && <div className="col-span-4 text-center py-4 animate-pulse">{tF('loadingWeather')}</div>}
                {forecast?.map((d) => (
                  <div key={d.date} className={`p-4 rounded-xl border ${d.rain > 50 ? 'border-[#FCD34D] bg-[#FFFBEB]' : 'border-[#E6E1D6] bg-[#FAF8F4]'}`}>
                    <div className="text-[#111827] font-bold border-b border-[#E6E1D6] pb-1.5 mb-2">{formatShortDate(d.date, locale)}</div>
                    <div>{tRead('tempShort')}: <span className="text-[#111827] font-bold">{formatDecimal(d.min, locale, 1)}{unitC} – {formatDecimal(d.max, locale, 1)}{unitC}</span></div>
                    <div className="text-[#0E5A64] mt-1">{tRead('rainfall')}: <span className="font-bold">{formatDecimal(d.rain, locale, 1)} {unitMm}</span></div>
                    <div className="text-[#15803D] mt-1">{tRead('maxHumidity')}: <span>{d.hum}{typeof d.hum === 'number' ? unitPct : ''}</span></div>
                  </div>
                ))}
              </div>
            </section>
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
