'use client';

import type { FlowCopy } from './language';
import type { StationStatusData, StationStatusLevel } from './types';

interface FlowStatusCardProps {
  station: StationStatusData;
  copy: FlowCopy;
  onViewMap?: (station: StationStatusData) => void;
  onNotifyMe?: (station: StationStatusData) => void;
}

const STATUS_BADGE_STYLES: Record<
  StationStatusLevel,
  { bg: string; text: string; dot: string }
> = {
  normal: { bg: '#E6F5EE', text: '#16653E', dot: '#2E9E6B' },
  alert: { bg: '#FEF6DF', text: '#7C5400', dot: '#E0A100' },
  minor: { bg: '#FDECE5', text: '#9A3412', dot: '#D9531E' },
  major: { bg: '#7A1410', text: '#FFFFFF', dot: '#FCA5A5' },
};

function computeGaugePercent(station: StationStatusData): number {
  const { waterLevelM, thresholds } = station;
  const alertM = Math.max(0.1, thresholds.alertM);
  const minorM = Math.max(alertM + 0.1, thresholds.minorM);
  const majorM = Math.max(minorM + 0.1, thresholds.majorM);
  const ceilingM = majorM + Math.max(0.5, (majorM - minorM) * 1.25);

  if (waterLevelM <= alertM) {
    return Math.max(3, Math.min(25, (waterLevelM / alertM) * 25));
  }
  if (waterLevelM <= minorM) {
    return 25 + ((waterLevelM - alertM) / (minorM - alertM)) * 25;
  }
  if (waterLevelM <= majorM) {
    return 50 + ((waterLevelM - minorM) / (majorM - minorM)) * 25;
  }
  return Math.min(97, 75 + ((waterLevelM - majorM) / (ceilingM - majorM)) * 25);
}

export default function FlowStatusCard({
  station,
  copy,
  onViewMap,
  onNotifyMe,
}: FlowStatusCardProps) {
  const badge = STATUS_BADGE_STYLES[station.status];
  const markerPct = computeGaugePercent(station);

  const trendText =
    station.trendDirection === 'rising'
      ? copy.trendRising(station.trendRateMPerHr.toFixed(2))
      : station.trendDirection === 'falling'
        ? copy.trendFalling(station.trendRateMPerHr.toFixed(2))
        : copy.trendSteady;

  const trendColor =
    station.trendDirection === 'rising'
      ? 'text-[#B42318]'
      : station.trendDirection === 'falling'
        ? 'text-[#16653E]'
        : 'text-[#506070]';

  return (
    <div
      className="bg-white border border-[#D5E2EA] rounded-xl p-3.5 space-y-3 min-w-0"
      aria-label={`${station.name} ${copy.statusLabels[station.status]}`}
    >
      {/* Top row: Station name + Status badge */}
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h3 className="text-[14px] font-semibold text-[#0F2A4A] leading-snug break-words">
              {station.name}
            </h3>
            {station.isMock && (
              <span className="px-1.5 py-0.5 rounded bg-[#F4F8FA] border border-[#D5E2EA] text-[10px] font-medium text-[#506070]">
                {copy.mockDataBadge}
              </span>
            )}
          </div>
          <p className="text-xs text-[#506070] mt-0.5 break-words">{station.riverName}</p>
        </div>

        <span
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0"
          style={{ backgroundColor: badge.bg, color: badge.text }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: badge.dot }}
            aria-hidden="true"
          />
          <span>{copy.statusLabels[station.status]}</span>
        </span>
      </div>

      {/* Water level + trend */}
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <div className="flex items-baseline gap-1">
          <span className="text-[26px] font-bold tracking-tight text-[#0F2A4A] leading-none tabular-nums">
            {station.waterLevelM.toFixed(2)}
          </span>
          <span className="text-xs font-semibold text-[#506070]">m</span>
        </div>
        <span className={`text-xs font-medium tabular-nums ${trendColor}`}>{trendText}</span>
      </div>

      {/* 4-Segment Gauge */}
      <div className="space-y-1">
        <div className="relative pt-1 pb-0.5">
          <div
            className="grid grid-cols-4 gap-0.5 h-2 rounded-full overflow-hidden"
            aria-hidden="true"
          >
            <div className="bg-[#2E9E6B] rounded-l-full" />
            <div className="bg-[#E0A100]" />
            <div className="bg-[#D9531E]" />
            <div className="bg-[#7A1410] rounded-r-full" />
          </div>

          <div
            className="absolute top-0 -translate-x-1/2 transition-all duration-300 motion-reduce:transition-none"
            style={{ left: `${markerPct}%` }}
            aria-hidden="true"
          >
            <div className="w-3.5 h-3.5 rounded-full bg-[#0F2A4A] border-2 border-white shadow-xs" />
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 text-[10px] leading-[1.35] font-medium text-[#506070]">
          <span className="min-w-0 break-words text-left">{copy.gaugeLabels[0]}</span>
          <span className="min-w-0 break-words text-center">{copy.gaugeLabels[1]}</span>
          <span className="min-w-0 break-words text-center">{copy.gaugeLabels[2]}</span>
          <span className="min-w-0 break-words text-right">{copy.gaugeLabels[3]}</span>
        </div>
      </div>

      {/* Action buttons — wrap cleanly in Sinhala/Tamil on narrow viewports */}
      <div className="flex flex-wrap gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => onViewMap?.(station)}
          className="flex-1 min-w-[116px] min-h-[38px] px-3 py-1.5 rounded-lg border border-[#D5E2EA] bg-[#F4F8FA] hover:bg-[#E8F1F5] text-[#0F2A4A] text-xs font-semibold inline-flex items-center justify-center gap-1.5 text-center leading-snug transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
        >
          <span className="break-words">{copy.viewOnMap}</span>
        </button>
        <button
          type="button"
          onClick={() => onNotifyMe?.(station)}
          className="flex-1 min-w-[116px] min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0B7A87] hover:bg-[#096570] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 text-center leading-snug transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87] focus-visible:ring-offset-1"
        >
          <span className="break-words">{copy.notifyMe}</span>
        </button>
      </div>
    </div>
  );
}
