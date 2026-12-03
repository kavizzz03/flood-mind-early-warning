'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Line } from 'react-chartjs-2';
import '@/lib/chart';
import type { HistoryPoint } from '@/lib/types';

const DAY_MS = 86_400_000;
const DEFAULT_SPAN_MS = 7 * DAY_MS;
const MIN_SPAN_MS = DAY_MS;
const MAX_SPAN_MS = 30 * DAY_MS;

function parsePointMs(recordedAt: string): number {
  const iso = recordedAt.includes('T') ? recordedAt : recordedAt.replace(' ', 'T');
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function formatRangeDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function formatSpanLabel(spanMs: number): string {
  const days = Math.max(1, Math.round(spanMs / DAY_MS));
  return days === 1 ? '1 day' : `${days} days`;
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
      onRangeLabelChange(`${formatRangeDate(windowStartMs)} – ${formatRangeDate(windowEndMs)} · ${formatSpanLabel(spanMs)}`);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [latestMs, onRangeLabelChange, spanMs, windowEndMs, windowStartMs]);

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
    new Date(p.ms).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      ...(shortSpan ? { hour: '2-digit', minute: '2-digit' } : {}),
    })
  );

  const datasets = [
    {
      label: 'Water Level (m)',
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
            label: 'Minor Flood (m)',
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
            label: 'Major Flood (m)',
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
            label: 'Critical Level (m)',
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

  return (
    <div className="space-y-2.5 flex-1 flex flex-col">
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
            <i className="fas fa-spinner fa-spin" /> Loading earlier...
          </div>
        )}
        {!loadingEarlier && isAtOldestEdge && (
          <div className="absolute top-1.5 left-2 z-10 px-2.5 py-0.5 rounded-full bg-white/95 border border-[#E6E1D6] text-[10px] font-mono text-[#6B7280]">
            Earliest available data
          </div>
        )}

        <Line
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
                ticks: { color: '#4B5563', font: { size: 10 } },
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
                    return new Date(pt.ms).toLocaleString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                  },
                  label: (ctx) => `${ctx.dataset.label}: ${Number(ctx.parsed.y).toFixed(2)} m`,
                },
              },
            },
          }}
        />
      </div>

      {/* Controls: Pan Buttons, Latest, and Span Zoom Slider */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-mono"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEndMs(windowEndMs - spanMs * 0.25)}
            aria-label="Pan earlier"
            className="min-w-[44px] min-h-[44px] px-3 rounded-lg bg-[#F5F2EB] border border-[#DDD7C9] text-[#111827] hover:bg-[#EAE4D7] transition cursor-pointer"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => setEndMs(windowEndMs + spanMs * 0.25)}
            disabled={isAtLatest}
            aria-label="Pan newer"
            className="min-w-[44px] min-h-[44px] px-3 rounded-lg bg-[#F5F2EB] border border-[#DDD7C9] text-[#111827] hover:bg-[#EAE4D7] disabled:opacity-40 transition cursor-pointer"
          >
            ›
          </button>
          <button
            type="button"
            onClick={() => setEndMs(latestMs)}
            disabled={isAtLatest}
            className="min-h-[44px] px-3.5 rounded-lg bg-[#F5F2EB] border border-[#DDD7C9] text-[#0E5A64] font-semibold hover:bg-[#EAE4D7] disabled:opacity-40 transition cursor-pointer"
          >
            Latest
          </button>
        </div>

        <label className="flex items-center gap-2 text-[#4B5563] min-h-[44px]">
          <span>Span: {spanDays}d</span>
          <input
            type="range"
            min={1}
            max={30}
            step={1}
            value={spanDays}
            aria-label="Chart time span in days"
            onChange={(e) => setSpanMs(Number(e.target.value) * DAY_MS)}
            className="w-24 accent-[#0E5A64] cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
}
