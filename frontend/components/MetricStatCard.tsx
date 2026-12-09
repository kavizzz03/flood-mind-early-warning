'use client';

import type { ReactNode } from 'react';

interface MetricStatCardProps {
  label: string;
  value: ReactNode;
  unit?: string;
  subtitle?: ReactNode;
  icon?: string;
  iconTone?: 'teal' | 'navy' | 'amber' | 'orange' | 'red' | 'green' | 'slate';
  badge?: ReactNode;
  loading?: boolean;
  onClick?: () => void;
}

const ICON_TONES = {
  teal: 'bg-[#E6F4F7] text-[#087985] border-[#CBE3EA]',
  navy: 'bg-[#EFF4F8] text-[#0B2340] border-[#CBD5E1]',
  amber: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  orange: 'bg-[#FFF5EB] text-[#C2410C] border-[#FED7AA]',
  red: 'bg-[#FDF2F2] text-[#B91C1C] border-[#FECACA]',
  green: 'bg-[#F0F7F4] text-[#15803D] border-[#B7DEC9]',
  slate: 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]',
} as const;

export default function MetricStatCard({
  label,
  value,
  unit,
  subtitle,
  icon,
  iconTone = 'teal',
  badge,
  loading = false,
  onClick,
}: MetricStatCardProps) {
  const interactiveCls = onClick
    ? 'fm-card-interactive cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985]'
    : 'fm-card hover:border-[#CBE3EA] hover:shadow-[0_6px_18px_-8px_rgba(11,35,64,0.10)]';

  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
          {label}
        </span>
        {badge ? (
          badge
        ) : icon ? (
          <span
            className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${ICON_TONES[iconTone]}`}
          >
            <i className={`fas ${icon} text-xs`} aria-hidden="true" />
          </span>
        ) : null}
      </div>

      <div className="text-2xl sm:text-[26px] font-extrabold text-[#0B2340] leading-tight tabular-nums">
        {loading ? (
          <span
            className="inline-block h-7 w-24 rounded-lg bg-[#E2E8F0] animate-pulse align-middle"
            aria-hidden="true"
          />
        ) : (
          <>
            {value}
            {unit && (
              <span className="text-sm font-semibold text-[#64748B] ml-1">{unit}</span>
            )}
          </>
        )}
      </div>

      {subtitle && (
        <div className="text-[11px] text-[#64748B] truncate">{subtitle}</div>
      )}
    </>
  );

  const baseClass = `rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 flex flex-col justify-between gap-2 h-full w-full ${interactiveCls}`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
