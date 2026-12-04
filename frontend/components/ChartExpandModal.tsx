'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Chart } from 'react-chartjs-2';
import { useLocale, useTranslations } from 'next-intl';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { HistoryPoint, StationInfo } from '@/lib/types';
import { formatDateTime, formatDecimal, getLocalizedStationName } from '@/i18n/format';
import WaterLevelTrendChart from './WaterLevelTrendChart';

function mergeHistoryPoints(existing: HistoryPoint[], incoming: HistoryPoint[]): HistoryPoint[] {
  const byTime = new Map<string, HistoryPoint>();
  for (const pt of existing) byTime.set(pt.recorded_at, pt);
  for (const pt of incoming) byTime.set(pt.recorded_at, pt);
  return Array.from(byTime.values()).sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
}

export interface ChartModalProps {
  mode: 'trend' | 'basin';
  riverKey: string;
  riverName: string;
  stationId: number | null;
  stationName: string | null;
  minorFloodM: number | null;
  majorFloodM: number | null;
  criticalFloodM: number | null;
  initialHistory: HistoryPoint[];
  initialStations: StationInfo[];
  onClose: () => void;
}

export default function ChartExpandModal({
  mode,
  riverKey,
  riverName,
  stationId,
  stationName,
  minorFloodM,
  majorFloodM,
  criticalFloodM,
  initialHistory,
  initialStations,
  onClose,
}: ChartModalProps) {
  const locale = useLocale();
  const tCharts = useTranslations('charts');
  const tTools = useTranslations('tools');
  const tRead = useTranslations('readings');
  const tAuth = useTranslations('auth');
  const tCommon = useTranslations('common');

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const [history, setHistory] = useState<HistoryPoint[]>(initialHistory);
  const [stations, setStations] = useState<StationInfo[]>(initialStations);
  const [rangeLabel, setRangeLabel] = useState('');
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [exhausted, setExhausted] = useState(false);

  const classifyLevel = (
    val: number,
    minor: number | null,
    major: number | null,
    critical: number | null
  ): { label: string; cls: string } => {
    if (critical !== null && val >= critical) return { label: tRead('statusCriticalShort'), cls: 'text-[#B91C1C]' };
    if (major !== null && val >= major) return { label: tRead('statusMajorShort'), cls: 'text-[#C2410C]' };
    if (minor !== null && val >= minor) return { label: tRead('statusMinorShort'), cls: 'text-[#B45309]' };
    return { label: tRead('statusNormalShort'), cls: 'text-[#15803D]' };
  };

  useEffect(() => {
    let active = true;
    if (mode === 'trend' && stationId && initialHistory.length === 0) {
      api
        .stationHistory(stationId)
        .then((rows) => {
          if (active) setHistory(rows);
        })
        .catch(() => {});
    }
    if (mode === 'basin' && riverKey && initialStations.length === 0) {
      api
        .stations(riverKey)
        .then((rows) => {
          if (active) setStations(rows);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [initialHistory.length, initialStations.length, mode, riverKey, stationId]);

  useEffect(() => {
    triggerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const first = dialogRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      first?.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      triggerRef.current?.focus();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;

      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleNeedEarlier = useCallback(
    async (earliestMs: number) => {
      if (!stationId || loadingEarlier || exhausted) return;
      setLoadingEarlier(true);
      try {
        const endIso = new Date(earliestMs).toISOString().slice(0, 19);
        const older = await api.stationHistory(stationId, { days: 14, end: endIso });
        if (older.length === 0) {
          setExhausted(true);
        } else {
          setHistory((prev) => {
            const merged = mergeHistoryPoints(prev, older);
            if (merged.length === prev.length) setExhausted(true);
            return merged;
          });
        }
      } catch {
        // Keep existing view intact on transient error
      } finally {
        setLoadingEarlier(false);
      }
    },
    [exhausted, loadingEarlier, stationId]
  );

  const assignedStation = stationId ? stations.find((s) => s.id === stationId) ?? null : null;
  const targetLabel = stationName ? getLocalizedStationName(stationName, locale) : riverName;
  const unitM = tCommon('unitMeters');
  const title =
    mode === 'trend'
      ? tCharts('trendTitle', { target: targetLabel })
      : tCharts('basinCriticalTitle', { river: riverName, count: stations.length });

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-slate-900/45 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="chart-modal-title"
        className="w-full max-w-5xl max-h-[100dvh] sm:max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white border border-[#E6E1D6] shadow-2xl p-4 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 text-[#111827]"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white flex items-start justify-between gap-3 border-b border-[#EFECE4] pb-3 -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="min-w-0">
            <h2 id="chart-modal-title" className="text-base sm:text-lg font-extrabold tracking-tight text-[#111827] break-words">
              {title}
            </h2>
            {mode === 'trend' && rangeLabel && (
              <p className="text-xs font-mono text-[#0E5A64] mt-0.5">{rangeLabel}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tAuth('closeModalAria')}
            className="w-11 h-11 rounded-full border border-[#DDD7C9] bg-[#FAF8F4] text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F2EB] transition flex items-center justify-center cursor-pointer text-lg shrink-0"
          >
            ×
          </button>
        </div>

        {/* Full-size Chart */}
        {mode === 'trend' ? (
          history.length > 0 ? (
            <WaterLevelTrendChart
              stationId={stationId}
              history={history}
              loadingEarlier={loadingEarlier}
              exhausted={exhausted}
              onNeedEarlier={handleNeedEarlier}
              onRangeLabelChange={setRangeLabel}
              minorFloodM={minorFloodM}
              majorFloodM={majorFloodM}
              criticalFloodM={criticalFloodM}
              heightClass="h-[300px] sm:h-[360px]"
            />
          ) : (
            <div className="h-[240px] rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] flex items-center justify-center text-xs text-[#6B7280]">
              {tCharts('noHistoryModal')}
            </div>
          )
        ) : (
          <div className="relative w-full overflow-hidden h-[300px] sm:h-[360px]">
            <Chart
              key={`modal-basin-${locale}`}
              type="bar"
              data={{
                labels: stations.map((s) => getLocalizedStationName(s.name, locale)),
                datasets: [
                  {
                    type: 'bar',
                    label: tCharts('currentGaugeLevelUnit'),
                    data: stations.map((s) => parseFloat(s.current_water_level)),
                    backgroundColor: stations.map((s) =>
                      assignedStation && s.id === assignedStation.id ? '#0E5A64' : '#7CB3BC'
                    ),
                    order: 1,
                    borderRadius: 6,
                  },
                  {
                    type: 'line',
                    label: tCharts('minorFloodUnit'),
                    data: stations.map((s) => parseFloat(s.minor_flood_m)),
                    borderColor: '#D97706',
                    pointRadius: 4,
                    borderWidth: 2,
                  },
                  {
                    type: 'line',
                    label: tCharts('majorFloodUnit'),
                    data: stations.map((s) => parseFloat(s.major_flood_m)),
                    borderColor: '#EA580C',
                    pointRadius: 4,
                    borderWidth: 2,
                  },
                  {
                    type: 'line',
                    label: tCharts('criticalLevelUnit'),
                    data: stations.map((s) => parseFloat(s.critical_flood_m)),
                    borderColor: '#C82333',
                    pointRadius: 4,
                    borderWidth: 2,
                  },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(15,23,42,0.06)' },
                    ticks: {
                      color: '#4B5563',
                      font: { family: 'monospace' },
                      callback: (v) => formatDecimal(Number(v), locale, 1),
                    },
                  },
                  x: { grid: { display: false }, ticks: { color: '#374151' } },
                },
                plugins: {
                  legend: { labels: { color: '#374151', font: { size: 11 } } },
                  tooltip: {
                    callbacks: {
                      label: (ctx) => `${ctx.dataset.label}: ${formatDecimal(Number(ctx.parsed.y), locale, 2)} ${unitM}`,
                    },
                  },
                },
              }}
            />
          </div>
        )}

        {/* Full Data Table (scrollable with sticky header) */}
        <div className="space-y-1.5">
          <p className="sm:hidden text-xs text-[#6B7280] flex items-center gap-1.5">
            <i className="fas fa-arrows-left-right text-[#0E5A64]" />
            <span>{tTools('swipeHint')}</span>
          </p>
          <div className="rounded-xl border border-[#E6E1D6] bg-white overflow-hidden">
            <div className="max-h-[260px] overflow-auto">
              {mode === 'trend' ? (
                <table className="w-full text-left text-xs font-mono">
                  <thead className="sticky top-0 bg-[#F5F2EB] text-[#374151] border-b border-[#E6E1D6] z-10">
                    <tr>
                      <th className="px-3.5 py-2.5">{tCharts('tableTimestamp')}</th>
                      <th className="px-3.5 py-2.5">{tCharts('tableWaterLevel')}</th>
                      <th className="px-3.5 py-2.5">{tCharts('tableStatus')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EDE4]">
                    {[...history].reverse().map((row) => {
                      const lvl = parseFloat(row.scaled_depth_meters);
                      const st = classifyLevel(lvl, minorFloodM, majorFloodM, criticalFloodM);
                      return (
                        <tr key={row.recorded_at} className="hover:bg-[#FAF8F4]">
                          <td className="px-3.5 py-2 text-[#4B5563]">{formatDateTime(row.recorded_at, locale, true)}</td>
                          <td className="px-3.5 py-2 text-[#111827] font-bold">{formatDecimal(lvl, locale, 2)} {unitM}</td>
                          <td className={`px-3.5 py-2 font-bold ${st.cls}`}>{st.label}</td>
                        </tr>
                      );
                    })}
                    {history.length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-3.5 py-4 text-center text-[#6B7280]">
                          {tCharts('noReadings')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-xs font-mono">
                  <thead className="sticky top-0 bg-[#F5F2EB] text-[#374151] border-b border-[#E6E1D6] z-10">
                    <tr>
                      <th className="px-3.5 py-2.5">{tCharts('tableStation')}</th>
                      <th className="px-3.5 py-2.5">{tCharts('tableCurrent')}</th>
                      <th className="px-3.5 py-2.5">{tCharts('tableMinor')}</th>
                      <th className="px-3.5 py-2.5">{tCharts('tableMajor')}</th>
                      <th className="px-3.5 py-2.5">{tCharts('tableCritical')}</th>
                      <th className="px-3.5 py-2.5">{tCharts('tableStatus')}</th>
                      <th className="px-3.5 py-2.5">{tCharts('tableRecordedAt')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EDE4]">
                    {stations.map((s) => {
                      const lvl = parseFloat(s.current_water_level);
                      const minor = parseFloat(s.minor_flood_m);
                      const major = parseFloat(s.major_flood_m);
                      const crit = parseFloat(s.critical_flood_m);
                      const st = classifyLevel(lvl, minor, major, crit);
                      return (
                        <tr
                          key={s.id}
                          className={`hover:bg-[#FAF8F4] ${assignedStation?.id === s.id ? 'bg-[#E8F2F3]/70' : ''}`}
                        >
                          <td className="px-3.5 py-2 text-[#111827] font-semibold">{getLocalizedStationName(s.name, locale)}</td>
                          <td className="px-3.5 py-2 text-[#0E5A64] font-bold">{formatDecimal(lvl, locale, 2)}</td>
                          <td className="px-3.5 py-2 text-[#B45309]">{formatDecimal(minor, locale, 2)}</td>
                          <td className="px-3.5 py-2 text-[#C2410C]">{formatDecimal(major, locale, 2)}</td>
                          <td className="px-3.5 py-2 text-[#B91C1C]">{formatDecimal(crit, locale, 2)}</td>
                          <td className={`px-3.5 py-2 font-bold ${st.cls}`}>{st.label}</td>
                          <td className="px-3.5 py-2 text-[#6B7280]">{s.recorded_at ? formatDateTime(s.recorded_at, locale, true) : '—'}</td>
                        </tr>
                      );
                    })}
                    {stations.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-3.5 py-4 text-center text-[#6B7280]">
                          {tCharts('noStationsRiver', { river: riverName })}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
