'use client';

import { useId } from 'react';

export interface FloodMindLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg' | 'responsive';
  showWordmark?: boolean;
  wordmarkClassName?: string;
  className?: string;
}

const SIZE_CONFIG = {
  sm: {
    iconClass: 'w-[30px] h-[30px]',
    textClass: 'text-[16px]',
    gapClass: 'gap-2',
  },
  md: {
    iconClass: 'w-[36px] h-[36px]',
    textClass: 'text-[18px] sm:text-[20px]',
    gapClass: 'gap-2.5',
  },
  lg: {
    iconClass: 'w-[44px] h-[44px] sm:w-[48px] sm:h-[48px]',
    textClass: 'text-2xl sm:text-[28px]',
    gapClass: 'gap-3',
  },
  responsive: {
    iconClass: 'w-[30px] h-[30px] sm:w-[36px] sm:h-[36px]',
    textClass: 'text-[16px] sm:text-[19px]',
    gapClass: 'gap-2 sm:gap-2.5',
  },
} as const;

export function FloodMindMark({
  size = 36,
  variant = 'light',
  className = '',
}: {
  size?: number;
  variant?: 'light' | 'dark';
  className?: string;
}) {
  const clipId = useId();
  const isDark = variant === 'dark';

  const bgFill = isDark ? '#0E2E4D' : '#0B2340';
  const bgStroke = isDark ? 'rgba(24, 182, 210, 0.35)' : 'rgba(8, 121, 133, 0.2)';
  const dropFill = isDark ? '#18B6D2' : '#087985';
  const dropUpperHighlight = isDark ? '#5CD4E8' : '#18B6D2';
  const waveStroke = isDark ? '#0B2340' : '#F7F8F5';

  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M20 7.2C20 7.2 10.4 17.6 10.4 24C10.4 29.3 14.7 33.4 20 33.4C25.3 33.4 29.6 29.3 29.6 24C29.6 17.6 20 7.2 20 7.2Z" />
        </clipPath>
      </defs>

      {/* Geometric rounded container */}
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="10.5"
        fill={bgFill}
        stroke={bgStroke}
        strokeWidth="1.25"
      />

      {/* Minimal water droplet */}
      <path
        d="M20 7.2C20 7.2 10.4 17.6 10.4 24C10.4 29.3 14.7 33.4 20 33.4C25.3 33.4 29.6 29.3 29.6 24C29.6 17.6 20 7.2 20 7.2Z"
        fill={dropFill}
      />

      {/* Subtle top-left crescent sheen for geometric depth */}
      <path
        d="M20 7.2C20 7.2 12.2 15.8 11.4 21.8C14.3 19.6 17.2 19.8 20 21.1C22.8 22.4 25.7 22.4 28.7 20.6C27.2 15.2 20 7.2 20 7.2Z"
        fill={dropUpperHighlight}
        fillOpacity="0.45"
      />

      {/* Two clean flowing river wave lines clipped inside the droplet */}
      <g clipPath={`url(#${clipId})`}>
        <path
          d="M8.5 23.2C11.3 21.1 14.3 21.1 17.1 23.2C19.9 25.3 22.9 25.3 25.7 23.2C27.4 21.9 29.3 21.6 31.5 22.4"
          stroke={waveStroke}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M8.5 28.1C11.3 26.2 14.3 26.2 17.1 28.1C19.9 30 22.9 30 25.7 28.1C27.4 26.9 29.3 26.6 31.5 27.4"
          stroke={waveStroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeOpacity="0.82"
        />
      </g>
    </svg>
  );
}

export default function FloodMindLogo({
  variant = 'light',
  size = 'responsive',
  showWordmark = true,
  wordmarkClassName = '',
  className = '',
}: FloodMindLogoProps) {
  const cfg = SIZE_CONFIG[size];
  const isDark = variant === 'dark';

  return (
    <span className={`inline-flex items-center ${cfg.gapClass} select-none ${className}`}>
      <FloodMindMark variant={variant} className={cfg.iconClass} />
      {showWordmark && (
        <span
          className={`${cfg.textClass} font-extrabold tracking-[-0.025em] leading-none whitespace-nowrap ${wordmarkClassName}`}
        >
          <span className={isDark ? 'text-[#F7F8F5]' : 'text-[#0B2340]'}>Flood</span>
          <span className={isDark ? 'text-[#18B6D2]' : 'text-[#087985]'}>Mind</span>
        </span>
      )}
    </span>
  );
}
