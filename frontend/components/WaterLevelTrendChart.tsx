'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { useLocale, useTranslations } from 'next-intl';
import '@/lib/chart';
import type { HistoryPoint } from '@/lib/types';
import { formatDateTime, formatDecimal, formatShortDate, toIntlLocale } from '@/i18n/format';

const DAY_MS = 86_400_000;
const DEFAULT_SPAN_MS = 7 * DAY_MS;
const MIN_SPAN_MS = DAY_MS;
const MAX_SPAN_MS = 30 * DAY_MS;

function parsePointMs(recordedAt: string): number {
  const iso = recordedAt.includes('T') ? recordedAt : recordedAt.replace(' ', 'T');
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

interface Props {
  stationId: number | null;
  history: HistoryPoint[];
  loadingEarlier?: boolean;
  exhausted?: boolean;
  onNeedEarlier?: (earliestMs: number) => void;
  onRangeLabelChange?: (label: string) => void;
  minorFloodM?: number | null;
  majorFloodM?: number | null;
  criticalFloodM?: number | null;
  heightClass?: string;
}

export default function WaterLevelTrendChart({
  stationId,
  history,
  loadingEarlier = false,
  exhausted = false,
  onNeedEarlier,
  onRangeLabelChange,
  minorFloodM = null,
  majorFloodM = null,
  criticalFloodM = null,
  heightClass = 'h-[235px]',
}: Props) {
  const locale = useLocale();
  const intlLocale = toIntlLocale(locale);
  const tCharts = useTranslations('charts');
  const tTools = useTranslations('tools');
  const tCommon = useTranslations('common');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startEndMs: number;
    lastX: number;
    lastTime: number;
    velocityPxPerMs: number;
  }>({
    active: false,
    startX: 0,
    startEndMs: 0,
    lastX: 0,
    lastTime: 0,
    velocityPxPerMs: 0,
  });
  const pinchRef = useRef<{ initialDist: number; initialSpanMs: number } | null>(null);
  const inertiaRafRef = useRef<number | null>(null);
  const lastFetchedEdgeRef = useRef<number | null>(null);

  const parsedPoints = useMemo(() => {
    return history
      .map((p) => ({
        ms: parsePointMs(p.recorded_at),
        recorded_at: p.recorded_at,
        level: parseFloat(p.scaled_depth_meters),
      }))
      .filter((p) => p.ms > 0 && !Number.isNaN(p.level))
      .sort((a, b) => a.ms - b.ms);
  }, [history]);

  const oldestMs = parsedPoints.length > 0 ? parsedPoints[0].ms : 0;
  const latestMs = parsedPoints.length > 0 ? parsedPoints[parsedPoints.length - 1].ms : 0;

  const [spanMs, setSpanMs] = useState<number>(DEFAULT_SPAN_MS);
  const [windowState, setWindowState] = useState<{ stationId: number | null; endMs: number | null }>({
    stationId,
    endMs: null,
  });

  const rawEndMs = windowState.stationId === stationId && windowState.endMs !== null ? windowState.endMs : latestMs;

  const clampEndMs = useCallback(
    (candidateEndMs: number, currentSpanMs: number): number => {
      if (!latestMs) return 0;
      const minVisible = Math.min(
        Math.max(DAY_MS * 0.25, currentSpanMs * 0.25),
        Math.max(DAY_MS * 0.25, latestMs - oldestMs)
      );
      const minEnd = oldestMs
        ? exhausted
          ? Math.min(latestMs, oldestMs + minVisible)
          : Math.min(latestMs, oldestMs + Math.min(currentSpanMs * 0.15, DAY_MS * 0.25))
        : latestMs;
      return Math.min(latestMs, Math.max(minEnd, candidateEndMs));
    },
    [exhausted, latestMs, oldestMs]
  );

  const windowEndMs = clampEndMs(rawEndMs || latestMs, spanMs);
  const windowStartMs = windowEndMs - spanMs;

  const setEndMs = useCallback(
    (nextEndMs: number) => {
      setWindowState({ stationId, endMs: clampEndMs(nextEndMs, spanMs) });
    },
    [clampEndMs, spanMs, stationId]
  );

  useEffect(() => {
    if (!onRangeLabelChange) return;
    if (!latestMs) {
      onRangeLabelChange('');
      return;
    }
    const timer = window.setTimeout(() => {
      const days = Math.max(1, Math.round(spanMs / DAY_MS));
      onRangeLabelChange(
        tCharts('spanRange', {
          start: formatShortDate(windowStartMs, locale),
          end: formatShortDate(windowEndMs, locale),
          days,
        })
      );
    }, 80);
    return () => window.clearTimeout(timer);
  }, [latestMs, locale, onRangeLabelChange, spanMs, tCharts, windowEndMs, windowStartMs]);

  useEffect(() => {
    if (!onNeedEarlier || !oldestMs || loadingEarlier || exhausted) return;
    if (windowStartMs <= oldestMs + spanMs * 0.25) {
      if (lastFetchedEdgeRef.current !== oldestMs) {
        lastFetchedEdgeRef.current = oldestMs;
        onNeedEarlier(oldestMs);
      }
    }
  }, [exhausted, loadingEarlier, oldestMs, onNeedEarlier, spanMs, windowStartMs]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!latestMs) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = Math.exp(e.deltaY * 0.002);
        setSpanMs((prev) => Math.min(MAX_SPAN_MS, Math.max(MIN_SPAN_MS, Math.round(prev * factor))));
        return;
      }
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 0) {
        e.preventDefault();
        const width = el.clientWidth || 500;
        const msShift = (e.deltaX / width) * spanMs;
        setEndMs(windowEndMs + msShift);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [latestMs, setEndMs, spanMs, windowEndMs]);

  useEffect(() => {
    return () => {
      if (inertiaRafRef.current !== null) {
        cancelAnimationFrame(inertiaRafRef.current);
      }
    };
  }, []);

  const stopInertia = () => {
    if (inertiaRafRef.current !== null) {
      cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!latestMs) return;
    stopInertia();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = { initialDist: dist || 1, initialSpanMs: spanMs };
      dragRef.current.active = false;
      return;
    }

    dragRef.current = {
      active: true,
      startX: e.clientX,
      startEndMs: windowEndMs,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityPxPerMs: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 0) {
        const scale = pinchRef.current.initialDist / dist;
        setSpanMs(Math.min(MAX_SPAN_MS, Math.max(MIN_SPAN_MS, Math.round(pinchRef.current.initialSpanMs * scale))));
      }
      return;
    }

    if (!dragRef.current.active) return;
    const width = containerRef.current?.clientWidth || 500;
    const now = performance.now();
    const dt = Math.max(1, now - dragRef.current.lastTime);
    const dxStep = e.clientX - dragRef.current.lastX;
    dragRef.current.velocityPxPerMs = dxStep / dt;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastTime = now;

    const totalDx = e.clientX - dragRef.current.startX;
    const msShift = (totalDx / width) * spanMs;
    setEndMs(dragRef.current.startEndMs - msShift);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (!dragRef.current.active) return;
    dragRef.current.active = false;

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let velocity = dragRef.current.velocityPxPerMs;
    if (Math.abs(velocity) < 0.08) return;

    const width = containerRef.current?.clientWidth || 500;
    let currentEnd = windowEndMs;
    let lastFrame = performance.now();

    const step = (now: number) => {
      const dt = Math.min(32, now - lastFrame);
      lastFrame = now;
      const dx = velocity * dt;
      const msShift = (dx / width) * spanMs;
      currentEnd = clampEndMs(currentEnd - msShift, spanMs);
      setWindowState({ stationId, endMs: currentEnd });
      velocity *= 0.9;
      if (Math.abs(velocity) > 0.03 && currentEnd < latestMs) {
        inertiaRafRef.current = requestAnimationFrame(step);
      } else {
        inertiaRafRef.current = null;
      }
    };
    inertiaRafRef.current = requestAnimationFrame(step);
  };

  const visiblePoints = useMemo(() => {
    if (parsedPoints.length === 0) return [];
    return parsedPoints.filter((p) => p.ms >= windowStartMs && p.ms <= windowEndMs);
  }, [parsedPoints, windowEndMs, windowStartMs]);

  const shortSpan = spanMs <= 2 * DAY_MS;
  const maxTicks = spanMs <= 2 * DAY_MS ? 8 : spanMs <= 10 * DAY_MS ? 7 : 6;

  const labels = visiblePoints.map((p) =>
    new Intl.DateTimeFormat(intlLocale, {
      day: '2-digit',
      month: 'short',
      ...(shortSpan ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
      timeZone: 'Asia/Colombo',
    }).format(new Date(p.ms))
  );

  const datasets = [
    {
      label: tCharts('waterLevelUnit'),
      data: visiblePoints.map((p) => p.level),
      borderColor: '#0E5A64',
      backgroundColor: 'rgba(14, 90, 100, 0.12)',
      fill: true,
      tension: 0.3,
      pointRadius: visiblePoints.length > 80 ? 0 : 2,
      pointHoverRadius: 4,
      borderWidth: 2.2,
    },
    ...(minorFloodM !== null
      ? [
        {
          label: tCharts('minorFloodUnit'),
          data: visiblePoints.map(() => minorFloodM),
          borderColor: '#D97706',
          borderDash: [5, 4],
          pointRadius: 0,
          borderWidth: 1.5,
          fill: false,
        },
      ]
      : []),
    ...(majorFloodM !== null
      ? [
        {
          label: tCharts('majorFloodUnit'),
          data: visiblePoints.map(() => majorFloodM),
          borderColor: '#EA580C',
          borderDash: [5, 4],
          pointRadius: 0,
          borderWidth: 1.5,
          fill: false,
        },
      ]
      : []),
    ...(criticalFloodM !== null
      ? [
        {
          label: tCharts('criticalLevelUnit'),
          data: visiblePoints.map(() => criticalFloodM),
          borderColor: '#C82333',
          borderDash: [5, 4],
          pointRadius: 0,
          borderWidth: 1.6,
          fill: false,
        },
      ]
      : []),
  ];

  const isAtLatest = !latestMs || windowEndMs >= latestMs - 60_000;
  const isAtOldestEdge = Boolean(exhausted && oldestMs && windowStartMs <= oldestMs + spanMs * 0.15);
  const spanDays = Math.max(1, Math.min(30, Math.round(spanMs / DAY_MS)));
  const unitM = tCommon('unitMeters');

  return (
    <div className="space-y-2.5 flex-1 flex flex-col min-w-0 w-full">
      {/* Compact Chart Legend */}
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#475569]"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="inline-flex items-center gap-1.5 font-medium text-[#0B2340]">
          <span className="w-3 h-0.5 bg-[#0E5A64] rounded-full" aria-hidden="true" />
          <span>{tCharts('waterLevelUnit')}</span>
        </span>
        {minorFloodM !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dashed border-[#D97706]" aria-hidden="true" />
            <span>{tCharts('minorThreshold')}</span>
          </span>
        )}
        {majorFloodM !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dashed border-[#EA580C]" aria-hidden="true" />
            <span>{tCharts('majorThreshold')}</span>
          </span>
        )}
        {criticalFloodM !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dashed border-[#C82333]" aria-hidden="true" />
            <span>{tCharts('criticalThreshold')}</span>
          </span>
        )}
      </div>

      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={(e) => e.stopPropagation()}
        style={{ touchAction: 'none' }}
        className={`relative w-full overflow-hidden select-none cursor-grab active:cursor-grabbing ${heightClass}`}
      >
        {loadingEarlier && (
          <div className="absolute top-1.5 left-2 z-10 px-2.5 py-0.5 rounded-full bg-white/95 border border-[#DDD7C9] text-[10px] font-mono text-[#0E5A64] shadow-xs flex items-center gap-1.5">
            <i className="fas fa-spinner fa-spin" /> {tCharts('loadingEarlier')}
          </div>
        )}
        {!loadingEarlier && isAtOldestEdge && (
          <div className="absolute top-1.5 left-2 z-10 px-2.5 py-0.5 rounded-full bg-white/95 border border-[#E6E1D6] text-[10px] font-mono text-[#6B7280]">
            {tCharts('earliestData')}
          </div>
        )}

        <Line
          key={`trend-line-${locale}`}
          data={{ labels, datasets }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: 'index', intersect: false },
            scales: {
              y: {
                beginAtZero: true,
                grid: { color: 'rgba(15,23,42,0.06)' },
                ticks: {
                  color: '#4B5563',
                  font: { size: 10 },
                  callback: (v) => formatDecimal(Number(v), locale, 1),
                },
              },
              x: {
                grid: { display: false },
                ticks: { color: '#4B5563', font: { size: 9 }, maxTicksLimit: maxTicks },
              },
            },
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  title: (items) => {
                    const idx = items[0]?.dataIndex ?? -1;
                    const pt = visiblePoints[idx];
                    if (!pt) return '';
                    return formatDateTime(pt.ms, locale, true);
                  },
                  label: (ctx) => `${ctx.dataset.label}: ${formatDecimal(Number(ctx.parsed.y), locale, 2)} ${unitM}`,
                },
              },
            },
          }}
        />
      </div>

      {/* Controls: Pan Buttons, Latest, Quick Ranges, and Span Zoom Slider */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 pt-1 text-xs min-w-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => setEndMs(windowEndMs - spanMs * 0.25)}
            aria-label={tTools('panEarlier')}
            className="min-w-[32px] min-h-[32px] sm:min-w-[38px] sm:min-h-[38px] px-2 sm:px-2.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[#0B2340] hover:bg-[#F1F5F9] transition cursor-pointer"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => setEndMs(windowEndMs + spanMs * 0.25)}
            disabled={isAtLatest}
            aria-label={tTools('panNewer')}
            className="min-w-[32px] min-h-[32px] sm:min-w-[38px] sm:min-h-[38px] px-2 sm:px-2.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[#0B2340] hover:bg-[#F1F5F9] disabled:opacity-40 transition cursor-pointer"
          >
            ›
          </button>
          <button
            type="button"
            onClick={() => setEndMs(latestMs)}
            disabled={isAtLatest}
            className="min-h-[32px] sm:min-h-[38px] px-2.5 sm:px-3 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[#087985] font-semibold hover:bg-[#F1F5F9] disabled:opacity-40 transition cursor-pointer"
          >
            {tTools('latest')}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
            {[1, 7, 14, 30].map((d) => {
              const active = spanDays === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSpanMs(d * DAY_MS)}
                  className={`px-1.5 sm:px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${active ? 'bg-[#087985] text-white' : 'text-[#475569] hover:text-[#0B2340]'
                    }`}
                >
                  {d === 1 ? tTools('range24h') : `${d}D`}
                </button>
              );
            })}
          </div>
          <label className="hidden sm:flex items-center gap-1.5 text-[#64748B] text-[11px]">
            <input
              type="range"
              min={1}
              max={30}
              step={1}
              value={spanDays}
              aria-label={tTools('chartSpanAria')}
              onChange={(e) => setSpanMs(Number(e.target.value) * DAY_MS)}
              className="w-16 accent-[#087985] cursor-pointer"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
