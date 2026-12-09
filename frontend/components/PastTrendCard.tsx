'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import type { HistoryPoint } from '@/lib/types';
import { getLocalizedStationName } from '@/i18n/format';
import WaterLevelTrendChart from './WaterLevelTrendChart';

function mergeHistoryPoints(existing: HistoryPoint[], incoming: HistoryPoint[]): HistoryPoint[] {
  const byTime = new Map<string, HistoryPoint>();
  for (const pt of existing) byTime.set(pt.recorded_at, pt);
  for (const pt of incoming) byTime.set(pt.recorded_at, pt);
  return Array.from(byTime.values()).sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
}

interface Props {
  riverName: string;
  stationId: number | null;
  stationName: string | null;
  minorFloodM?: number | null;
  majorFloodM?: number | null;
  criticalFloodM?: number | null;
  onExpand?: (history: HistoryPoint[]) => void;
  onHistoryLoaded?: (stationId: number, history: HistoryPoint[]) => void;
}

export default function PastTrendCard({
  riverName,
  stationId,
  stationName,
  minorFloodM = null,
  majorFloodM = null,
  criticalFloodM = null,
  onExpand,
  onHistoryLoaded,
}: Props) {
  const locale = useLocale();
  const tCharts = useTranslations('charts');
  const tTools = useTranslations('tools');

  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [loadedStationId, setLoadedStationId] = useState<number | null>(null);
  const [rangeLabel, setRangeLabel] = useState('');
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [exhausted, setExhausted] = useState(false);
  const onHistoryLoadedRef = useRef(onHistoryLoaded);

  useEffect(() => {
    onHistoryLoadedRef.current = onHistoryLoaded;
  }, [onHistoryLoaded]);

  useEffect(() => {
    if (!stationId) return;
    let active = true;
    api
      .stationHistory(stationId, { days: 7 })
      .then((rows) => {
        if (active) {
          setHistory(rows);
          setLoadedStationId(stationId);
          setExhausted(false);
          onHistoryLoadedRef.current?.(stationId, rows);
        }
      })
      .catch(() => {
        if (active) {
          setHistory([]);
          setLoadedStationId(stationId);
        }
      });
    return () => {
      active = false;
    };
  }, [stationId]);

  const loading = Boolean(stationId && loadedStationId !== stationId);
  const visibleHistory = stationId && loadedStationId === stationId ? history : [];
  const targetLabel = stationName ? getLocalizedStationName(stationName, locale) : riverName;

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
        // Keep existing view intact
      } finally {
        setLoadingEarlier(false);
      }
    },
    [exhausted, loadingEarlier, stationId]
  );

  const openModal = () => onExpand?.(visibleHistory);

  return (
    <section
      role="button"
      tabIndex={0}
      aria-label={tCharts('trendExpandAria')}
      onClick={openModal}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          openModal();
        }
      }}
      className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-5 space-y-2.5 sm:space-y-3 h-full min-h-[250px] sm:min-h-[380px] w-full min-w-0 overflow-hidden flex flex-col cursor-pointer hover:border-[#0E5A64]/50 transition focus:outline-none focus:ring-2 focus:ring-[#0E5A64]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <i className="fas fa-chart-line text-[#0E5A64] text-sm shrink-0" />
            <h2 className="text-sm font-bold text-[#111827] break-words">
              {tCharts('trendTitle', { target: targetLabel })}
            </h2>
          </div>
          {rangeLabel && visibleHistory.length > 0 && (
            <p className="text-[11px] font-mono text-[#0E5A64] mt-0.5">{rangeLabel}</p>
          )}
        </div>
        <span className="text-[11px] font-medium text-[#6B7280] shrink-0">{tTools('expand')}</span>
      </div>

      {loading ? (
        <div className="flex-1 rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] animate-pulse min-h-[175px] sm:min-h-[260px]" />
      ) : visibleHistory.length > 0 ? (
        <WaterLevelTrendChart
          stationId={stationId}
          history={visibleHistory}
          loadingEarlier={loadingEarlier}
          exhausted={exhausted}
          onNeedEarlier={handleNeedEarlier}
          onRangeLabelChange={setRangeLabel}
          minorFloodM={minorFloodM}
          majorFloodM={majorFloodM}
          criticalFloodM={criticalFloodM}
          heightClass="h-[180px] sm:h-[235px]"
        />
      ) : (
        <div className="flex-1 rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 flex items-center justify-center text-xs text-[#6B7280] text-center">
          {tCharts('noHistory', { target: targetLabel })}
        </div>
      )}
    </section>
  );
}
