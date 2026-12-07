'use client';

import type { LandslideLevel, UnifiedSeverity } from '@/lib/warnings';

interface SeverityBadgeProps {
  severity: UnifiedSeverity | LandslideLevel;
  label: string;
  size?: 'xs' | 'sm';
  pulse?: boolean;
  className?: string;
}

const STYLE_MAP: Record<UnifiedSeverity | LandslideLevel, { pill: string; dot: string }> = {
  critical: {
    pill: 'bg-[#FDF2F2] text-[#991B1B] border-[#F8B4B4]',
    dot: 'bg-[#DC2626]',
  },
  red: {
    pill: 'bg-[#FDF2F2] text-[#991B1B] border-[#F8B4B4]',
    dot: 'bg-[#DC2626]',
  },
  major: {
    pill: 'bg-[#FFF5EB] text-[#9A3412] border-[#FDBA74]',
    dot: 'bg-[#EA580C]',
  },
  amber: {
    pill: 'bg-[#FFFBEB] text-[#92400E] border-[#FCD34D]',
    dot: 'bg-[#D97706]',
  },
  alert: {
    pill: 'bg-[#FFF5EB] text-[#9A3412] border-[#FDBA74]',
    dot: 'bg-[#EA580C]',
  },
  minor: {
    pill: 'bg-[#FEFCE8] text-[#854D0E] border-[#FDE047]',
    dot: 'bg-[#CA8A04]',
  },
  yellow: {
    pill: 'bg-[#FEFCE8] text-[#854D0E] border-[#FDE047]',
    dot: 'bg-[#CA8A04]',
  },
};

export default function WarningSeverityBadge({
  severity,
  label,
  size = 'xs',
  pulse = false,
  className = '',
}: SeverityBadgeProps) {
  const styles = STYLE_MAP[severity] ?? STYLE_MAP.minor;
  const sizeClass =
    size === 'sm' ? 'px-2.5 py-1 text-xs gap-1.5' : 'px-2 py-0.5 text-[11px] gap-1.5';

  return (
    <span
      className={`inline-flex items-center font-bold rounded-full border leading-snug ${sizeClass} ${styles.pill} ${className}`}
    >
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${styles.dot} ${pulse ? 'animate-pulse' : ''}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
