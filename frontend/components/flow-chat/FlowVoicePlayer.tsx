'use client';

import type { FlowCopy } from './language';

interface FlowVoicePlayerProps {
  messageId: string;
  isActive: boolean;
  isLoading: boolean;
  isPaused: boolean;
  progress: number;
  elapsedSec: number;
  durationSec: number;
  rate: 1 | 1.5 | 2;
  supported: boolean;
  copy: FlowCopy;
  onStart: (messageId: string) => void;
  onTogglePause: () => void;
  onStop: () => void;
  onCycleSpeed: () => void;
}

function formatTimer(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function FlowVoicePlayer({
  messageId,
  isActive,
  isLoading,
  isPaused,
  progress,
  elapsedSec,
  durationSec,
  rate,
  supported,
  copy,
  onStart,
  onTogglePause,
  onStop,
  onCycleSpeed,
}: FlowVoicePlayerProps) {
  if (!supported) return null;

  if (isActive && isLoading) {
    return (
      <button
        type="button"
        onClick={onStop}
        aria-label={copy.stopLabel}
        className="min-h-[32px] px-2 py-1 rounded-md inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0B7A87] bg-[#E6F4F7] transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
      >
        <i className="fas fa-circle-notch fa-spin motion-reduce:animate-none text-[11px]" aria-hidden="true" />
        <span>{copy.listenLabel}</span>
      </button>
    );
  }

  if (!isActive) {
    return (
      <button
        type="button"
        onClick={() => onStart(messageId)}
        aria-label={copy.listenLabel}
        title={copy.listenLabel}
        className="min-h-[32px] px-2 py-1 rounded-md inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5B7083] hover:text-[#0F2A4A] hover:bg-[#E8F1F5] transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
      >
        <i className="fas fa-volume-high text-[11px]" aria-hidden="true" />
        <span>{copy.listenLabel}</span>
      </button>
    );
  }

  const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));

  return (
    <div
      role="region"
      aria-label={copy.listenLabel}
      className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-white border border-[#C6DCE3] px-2 py-1 max-w-full min-w-0"
    >
      <button
        type="button"
        onClick={onTogglePause}
        aria-label={isPaused ? copy.playLabel : copy.pauseLabel}
        className="w-7 h-7 rounded-full bg-[#0B7A87] hover:bg-[#096570] text-white flex items-center justify-center shrink-0 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
      >
        <i className={`fas ${isPaused ? 'fa-play ml-0.5' : 'fa-pause'} text-[10px]`} aria-hidden="true" />
      </button>

      <div className="flex items-center gap-2 flex-1 min-w-[72px]">
        <div className="flex-1 h-1.5 rounded-full bg-[#E2ECF1] overflow-hidden min-w-[40px]" aria-hidden="true">
          <div
            className="h-full rounded-full bg-[#0B7A87] transition-all duration-150 motion-reduce:transition-none"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-[11px] font-medium text-[#506070] tabular-nums whitespace-nowrap shrink-0">
          {formatTimer(elapsedSec)} / {formatTimer(durationSec)}
        </span>
      </div>

      <div className="inline-flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onCycleSpeed}
          aria-label={`${copy.speedLabel}: ${rate}x`}
          className="px-1.5 py-0.5 rounded bg-[#F4F8FA] border border-[#D5E2EA] hover:bg-[#E8F1F5] text-[11px] font-semibold text-[#0F2A4A] tabular-nums cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
        >
          {rate}×
        </button>

        <button
          type="button"
          onClick={onStop}
          aria-label={copy.stopLabel}
          title={copy.stopLabel}
          className="w-7 h-7 rounded-md text-[#5B7083] hover:text-[#B42318] hover:bg-[#FDECE5]/60 flex items-center justify-center cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
        >
          <i className="fas fa-stop text-[10px]" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
