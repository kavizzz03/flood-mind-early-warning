'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

export type FreshnessState = 'live' | 'recent' | 'delayed' | 'unavailable';

export function getFreshnessState(
  recordedAt: string | null | undefined,
  nowMs: number | null,
  hasValidValue = true
): FreshnessState {
  if (!hasValidValue || !recordedAt) return 'unavailable';
  const iso = recordedAt.includes('T') ? recordedAt : recordedAt.replace(' ', 'T');
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return 'unavailable';
  if (nowMs === null) return 'recent';
  const ageMin = (nowMs - ms) / 60_000;
  if (ageMin <= 15) return 'live';
  if (ageMin <= 120) return 'recent';
  return 'delayed';
}

interface DataFreshnessBadgeProps {
  recordedAt: string | null | undefined;
  hasValidValue?: boolean;
  compact?: boolean;
}

const STYLES: Record<
  FreshnessState,
  { labelKey: 'freshnessLive' | 'freshnessRecent' | 'freshnessDelayed' | 'freshnessUnavailable'; badge: string; dot: string; icon: string }
> = {
  live: {
    labelKey: 'freshnessLive',
    badge: 'bg-[#F0F7F4] text-[#14532D] border-[#B7DEC9]',
    dot: 'bg-emerald-600 animate-pulse',
    icon: 'fa-signal',
  },
  recent: {
    labelKey: 'freshnessRecent',
    badge: 'bg-[#F0F9FA] text-[#087985] border-[#CBE3EA]',
    dot: 'bg-[#087985]',
    icon: 'fa-clock',
  },
  delayed: {
    labelKey: 'freshnessDelayed',
    badge: 'bg-[#FFFBEB] text-[#92400E] border-[#FCD34D]',
    dot: 'bg-[#D97706]',
    icon: 'fa-clock',
  },
  unavailable: {
    labelKey: 'freshnessUnavailable',
    badge: 'bg-[#F8FAFC] text-[#64748B] border-[#CBD5E1]',
    dot: 'bg-[#94A3B8]',
    icon: 'fa-circle-minus',
  },
};

export default function DataFreshnessBadge({
  recordedAt,
  hasValidValue = true,
  compact = false,
}: DataFreshnessBadgeProps) {
  const tCommon = useTranslations('common');
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setNowMs(Date.now()), 0);
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(id);
    };
  }, []);

  const state = getFreshnessState(recordedAt, nowMs, hasValidValue);
  const cfg = STYLES[state];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      } ${cfg.badge}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} aria-hidden="true" />
      <span>{tCommon(cfg.labelKey)}</span>
    </span>
  );
}
