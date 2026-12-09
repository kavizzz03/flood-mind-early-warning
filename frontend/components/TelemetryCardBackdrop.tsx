'use client';

import type { CSSProperties } from 'react';

type TelemetryBackdropProps =
  | {
      kind: 'water';
      status?: string | null;
      trend?: 'rising' | 'falling' | 'stable' | null;
    }
  | {
      kind: 'rainfall';
      value: number | null;
    }
  | {
      kind: 'temperature';
      value: number | null;
    }
  | {
      kind: 'humidity';
      value: number | null;
    }
  | {
      kind: 'wind';
      value: number | null;
    };

const RAIN_STREAKS = [
  { left: '14%', top: '8%', delay: '0s' },
  { left: '32%', top: '16%', delay: '0.55s' },
  { left: '52%', top: '6%', delay: '1.1s' },
  { left: '70%', top: '14%', delay: '0.3s' },
  { left: '84%', top: '10%', delay: '0.85s' },
  { left: '24%', top: '26%', delay: '1.35s' },
  { left: '62%', top: '24%', delay: '0.75s' },
];

export default function TelemetryCardBackdrop(props: TelemetryBackdropProps) {
  if (props.kind === 'water') {
    const s = (props.status ?? '').toLowerCase();
    const isCritical = s.includes('critical');
    const isMajor = s.includes('major');
    const isMinor = s.includes('minor') || s.includes('alert');
    const isRising = props.trend === 'rising';

    const waveColor = isCritical
      ? '#DC2626'
      : isMajor
        ? '#EA580C'
        : isMinor
          ? '#D97706'
          : '#087985';

    const dur = isCritical || isMajor ? '5.5s' : isRising || isMinor ? '7s' : '11s';
    const opacityClass = isCritical || isMajor ? 'opacity-[0.16]' : isMinor || isRising ? 'opacity-[0.13]' : 'opacity-[0.09]';

    return (
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl" aria-hidden="true">
        <div
          className="absolute inset-x-0 bottom-0 h-1/2"
          style={{
            background: `linear-gradient(to top, ${waveColor}14, transparent)`,
          }}
        />
        <svg
          viewBox="0 0 240 48"
          preserveAspectRatio="none"
          className={`fm-telemetry-wave absolute bottom-0 left-0 w-[135%] h-10 ${opacityClass}`}
          style={{ '--fm-dur': dur } as CSSProperties}
        >
          <path
            d="M0,24 C30,10 60,38 90,24 C120,10 150,38 180,24 C210,10 225,30 240,24 L240,48 L0,48 Z"
            fill={waveColor}
          />
        </svg>
      </div>
    );
  }

  if (props.kind === 'rainfall') {
    const mm = props.value ?? 0;
    const isHeavy = mm >= 50;
    const isModerate = mm >= 15 && mm < 50;
    const isLight = mm > 0 && mm < 15;
    const streakCount = isHeavy ? 7 : isModerate ? 5 : isLight ? 3 : 0;
    const dur = isHeavy ? '1.4s' : isModerate ? '2.1s' : '3.0s';

    return (
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl" aria-hidden="true">
        {/* Soft drifting cloud/mist band */}
        <div
          className="fm-telemetry-mist absolute -top-4 -right-6 w-36 h-20 rounded-full blur-xl opacity-[0.14]"
          style={{
            background: mm > 0 ? 'radial-gradient(circle, #087985 0%, transparent 70%)' : 'radial-gradient(circle, #94A3B8 0%, transparent 70%)',
            '--fm-dur': '14s',
          } as CSSProperties}
        />
        {streakCount > 0 &&
          RAIN_STREAKS.slice(0, streakCount).map((streak, idx) => (
            <span
              key={idx}
              className="fm-telemetry-rain absolute w-[1.5px] h-5 rounded-full bg-[#087985]/20"
              style={{
                left: streak.left,
                top: streak.top,
                animationDelay: streak.delay,
                '--fm-dur': dur,
              } as CSSProperties}
            />
          ))}
      </div>
    );
  }

  if (props.kind === 'temperature') {
    const temp = props.value ?? 26;
    const isHot = temp >= 31;
    const isWarm = temp >= 25 && temp < 31;
    const glowColor = isHot ? '#EA580C' : isWarm ? '#D97706' : '#0284C7';
    const dur = isHot ? '5.5s' : '8s';

    return (
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl" aria-hidden="true">
        <div
          className="fm-telemetry-breathe absolute -top-8 -right-8 w-40 h-40 rounded-full blur-2xl opacity-[0.15]"
          style={{
            background: `radial-gradient(circle, ${glowColor} 0%, transparent 72%)`,
            '--fm-dur': dur,
          } as CSSProperties}
        />
      </div>
    );
  }

  if (props.kind === 'wind') {
    const kmh = props.value ?? 10;
    const isStrong = kmh >= 30;
    const isBreezy = kmh >= 15 && kmh < 30;
    const dur = isStrong ? '2.0s' : isBreezy ? '3.0s' : '4.2s';
    const streaks = [
      { top: '22%', width: '44%', delay: '0s' },
      { top: '48%', width: '56%', delay: '0.9s' },
      { top: '72%', width: '38%', delay: '1.7s' },
    ];

    return (
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl" aria-hidden="true">
        <div
          className="absolute inset-0 opacity-[0.08]"
          style={{
            background: 'linear-gradient(120deg, transparent 20%, #087985 100%)',
          }}
        />
        {streaks.map((s, idx) => (
          <span
            key={idx}
            className="fm-telemetry-wind absolute left-0 h-[1.5px] rounded-full bg-[#087985]/20"
            style={{
              top: s.top,
              width: s.width,
              animationDelay: s.delay,
              '--fm-dur': dur,
            } as CSSProperties}
          />
        ))}
      </div>
    );
  }

  // Humidity
  const hum = props.value ?? 70;
  const isSaturated = hum >= 85;
  const isHumid = hum >= 65 && hum < 85;
  const mistOpacity = isSaturated ? 'opacity-[0.17]' : isHumid ? 'opacity-[0.12]' : 'opacity-[0.08]';

  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl" aria-hidden="true">
      <div
        className={`fm-telemetry-mist absolute -bottom-6 -left-6 w-48 h-20 rounded-full blur-xl ${mistOpacity}`}
        style={{
          background: 'radial-gradient(ellipse at center, #087985 0%, transparent 70%)',
          '--fm-dur': '11s',
        } as CSSProperties}
      />
      {isSaturated && (
        <div
          className="fm-telemetry-mist absolute top-2 -right-8 w-36 h-16 rounded-full blur-xl opacity-[0.12]"
          style={{
            background: 'radial-gradient(ellipse at center, #18B6D2 0%, transparent 70%)',
            animationDelay: '2.5s',
            '--fm-dur': '14s',
          } as CSSProperties}
        />
      )}
    </div>
  );
}
