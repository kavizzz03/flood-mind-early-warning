'use client';

import { Suspense, useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { useLocale, useTranslations } from 'next-intl';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { MatrixStation } from '@/lib/types';
import { formatDateTime, formatDecimal, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import Footer from '@/components/Footer';
import { PageShellSkeleton } from '@/components/LazySection';

const RANGES = ['6h', '24h', '2d', '4d', '7d', '2w', '1m', '6m', '1y'];

function StationCard({ data, range }: { data: MatrixStation; range: string }) {
  const locale = useLocale();
  const tCharts = useTranslations('charts');
  const tRead = useTranslations('readings');
  const tThresh = useTranslations('thresholds');

  const meta = data.station_metadata;
  const logs = data.timeline_logs;
  const stationTitle = getLocalizedStationName(meta.name, locale);

  const risk = (values: number[], m: MatrixStation['station_metadata']) => {
    const total = values.length;
    let critical = 0, major = 0, minor = 0;
    const alertOrMinor = parseFloat(m.alert_flood_m || m.minor_flood_m);
    values.forEach((v) => {
      if (v >= parseFloat(m.critical_flood_m)) critical++;
      else if (v >= parseFloat(m.major_flood_m)) major++;
      else if (v >= alertOrMinor) minor++;
    });
    if (critical > total * 0.2) return { label: tRead('riskCriticalHazard'), badge: 'bg-[#FDF2F2] text-[#991B1B] border-[#E5989B]', outline: 'border-[#E5989B]' };
    if (major > total * 0.2) return { label: tRead('riskHighRisk'), badge: 'bg-[#FFF5EB] text-[#9A3412] border-[#F5B076]', outline: 'border-[#F5B076]' };
    if (minor > total * 0.2) return { label: tRead('riskAlertBoundary'), badge: 'bg-[#FFFBEB] text-[#92400E] border-[#FCD34D]', outline: 'border-[#FCD34D]' };
    return { label: tRead('riskNormalBaseline'), badge: 'bg-[#F0F7F4] text-[#14532D] border-[#B7DEC9]', outline: 'border-[#E6E1D6]' };
  };

  if (!logs.length) {
    return (
      <div className="rounded-2xl bg-white border border-[#E6E1D6] p-8 flex flex-col items-center justify-center text-center space-y-2 min-h-[200px]">
        <div className="text-2xl text-[#9CA3AF]"><i className="fas fa-database" /></div>
        <h3 className="text-sm font-bold text-[#111827]">{stationTitle}</h3>
        <p className="text-xs text-[#6B7280] font-mono">{tCharts('noTelemetryRange', { range: range.toUpperCase() })}</p>
      </div>
    );
  }
  const n = (v: string | null) => (v !== null ? parseFloat(v) : 0);
  const water = logs.map((l) => n(l.scaled_depth_meters));
  const r = risk(water, meta);
  const big = logs.length > 50;

  return (
    <div className={`rounded-2xl bg-white p-5 sm:p-6 border ${r.outline} shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4`}>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#EFECE4] pb-3">
        <div>
          <h3 className="text-base font-extrabold text-[#111827] flex items-center gap-2">
            <i className="fas fa-tower-broadcast text-[#0E5A64]" /> {stationTitle}
          </h3>
          <p className="text-[11px] font-mono text-[#6B7280] mt-0.5">
            {tThresh('summaryCompact', {
              minor: formatDecimal(parseFloat(meta.minor_flood_m), locale, 2),
              major: formatDecimal(parseFloat(meta.major_flood_m), locale, 2),
              critical: formatDecimal(parseFloat(meta.critical_flood_m), locale, 2),
            })}
          </p>
        </div>
        <span className={`px-3 py-1 rounded-full text-[11px] font-bold border ${r.badge}`}>{r.label}</span>
      </div>
      <div className="relative w-full h-[300px]">
        <Line
          key={`hist-${meta.id}-${range}-${locale}`}
          data={{
            labels: logs.map((l) => formatDateTime(l.recorded_at, locale, false)),
            datasets: [
              {
                label: tCharts('waterDepthUnit'),
                data: water,
                borderColor: '#0E5A64',
                backgroundColor: 'rgba(14,90,100,0.1)',
                borderWidth: 2.2,
                pointRadius: big ? 0 : 2,
                yAxisID: 'yWater',
                tension: 0.15,
                fill: true,
                order: 1,
              },
              {
                label: tCharts('rainfallUnit'),
                data: logs.map((l) => n(l.rainfall)),
                borderColor: '#2563EB',
                backgroundColor: 'transparent',
                borderWidth: 1.8,
                pointRadius: big ? 0 : 1.5,
                borderDash: [4, 4],
                yAxisID: 'yRain',
                tension: 0.1,
                order: 2,
              },
              {
                label: tCharts('humidityUnit'),
                data: logs.map((l) => n(l.humidity)),
                borderColor: '#D97706',
                backgroundColor: 'transparent',
                borderWidth: 1.2,
                pointRadius: 0,
                yAxisID: 'yHumidity',
                tension: 0.15,
                order: 3,
              },
            ],
          }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            scales: {
              x: { grid: { color: 'rgba(15,23,42,0.04)' }, ticks: { color: '#6B7280', font: { size: 9, family: 'monospace' }, maxTicksLimit: 10 } },
              yWater: { type: 'linear', position: 'left', title: { display: true, text: tCharts('waterLevelUnit'), color: '#0E5A64', font: { size: 10, weight: 'bold' } }, grid: { color: 'rgba(15,23,42,0.06)' }, ticks: { color: '#4B5563', font: { family: 'monospace' } } },
              yRain: { type: 'linear', position: 'right', title: { display: true, text: tCharts('rainfallUnit'), color: '#2563EB', font: { size: 10, weight: 'bold' } }, grid: { display: false }, ticks: { color: '#2563EB', font: { family: 'monospace' } } },
              yHumidity: { type: 'linear', position: 'right', min: 0, max: 100, display: false },
            },
            plugins: { legend: { labels: { color: '#374151', font: { size: 10, family: 'monospace' } } } },
          }}
        />
      </div>
    </div>
  );
}

function HistoricalContent() {
  const locale = useLocale();
  const tCharts = useTranslations('charts');
  const tZone = useTranslations('stationTargeting');
  const tErr = useTranslations('errors');

  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();
  const [range, setRange] = useState('24h');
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
  const visibleData = loading ? [] : data ?? [];

  return (
    <div className="min-h-dvh bg-[#FAF8F4] text-[#111827] flex flex-col overflow-x-hidden">
      <AppHeader selectedRiverId={selectedRiverId} />

      <ZoneContextBar
        rivers={rivers}
        selectedRiverId={selectedRiverId}
        activeRiver={activeRiver}
        onRiverChange={setSelectedRiverId}
        lastUpdatedLabel={lastUpdatedLabel}
        subtitleOverride={tZone('subtitleHistorical')}
      />

      <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        <section className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#111827] flex items-center gap-2">
              <i className="fas fa-history text-[#0E5A64]" />
              <span>{tCharts('historicalTitle', { river: activeRiver.name })}</span>
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {tCharts('historicalSubtitle', { river: activeRiver.name })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#F5F2EB] p-1.5 rounded-2xl sm:rounded-full border border-[#E6E1D6] w-full md:w-auto justify-center">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 min-h-[44px] rounded-full text-xs font-mono font-semibold transition cursor-pointer ${
                  range === r ? 'bg-[#0E5A64] text-white shadow-xs' : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {r.toUpperCase()}
              </button>
            ))}
          </div>
        </section>

        <div className="space-y-6">
          {error && (
            <div className="rounded-2xl bg-[#FDF2F2] border border-[#E5989B] p-8 text-center text-[#7F1D1D] text-xs font-medium">
              {tErr('historicalFailed', { river: activeRiver.name })}
            </div>
          )}
          {loading && !error && (
            <div className="rounded-2xl bg-white border border-[#E6E1D6] p-12 text-center text-[#6B7280] text-xs animate-pulse">
              {tCharts('loadingHistorical', { range: range.toUpperCase(), river: activeRiver.name })}
            </div>
          )}
          {!loading && !error && visibleData.length === 0 && (
            <div className="rounded-2xl bg-white border border-[#E6E1D6] p-12 text-center text-[#6B7280] text-xs">
              {tCharts('noMonitoringStations', { river: activeRiver.name })}
            </div>
          )}
          {visibleData.map((d) => (
            <StationCard key={`${selectedRiverId}-${d.station_metadata.id}-${range}`} data={d} range={range} />
          ))}
        </div>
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
