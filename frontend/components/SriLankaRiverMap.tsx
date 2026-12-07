'use client';

import Image from 'next/image';
import sriLankaRiverMapImg from '@/image/Sri Lanka River Map.png';
import type { RiverInfo } from '@/lib/types';

interface SriLankaRiverMapProps {
  rivers: RiverInfo[];
  selectedRiverKey: string;
  onSelectRiver?: (key: string) => void;
  getRiverLabel: (river: RiverInfo) => string;
  ariaLabel: string;
  activeLabel?: string;
  countryLabel?: string;
}

// Percentage coordinates matching each river marker on `Sri Lanka River Map.png`
const IMAGE_HOTSPOTS: Record<string, { x: number; y: number }> = {
  mahaweli: { x: 60, y: 45 },
  kelani: { x: 35, y: 63 },
  kalu: { x: 36, y: 74 },
  nilwala: { x: 50, y: 83 },
};

export default function SriLankaRiverMap({
  rivers,
  selectedRiverKey,
  onSelectRiver,
  getRiverLabel,
  ariaLabel,
  activeLabel,
  countryLabel = 'Sri Lanka',
}: SriLankaRiverMapProps) {
  const selectedRiver = rivers.find((r) => r.key === selectedRiverKey) ?? rivers[0] ?? null;
  const activeSpot = IMAGE_HOTSPOTS[selectedRiverKey] ?? IMAGE_HOTSPOTS.mahaweli;

  return (
    <div className="relative w-full max-w-[250px] sm:max-w-[285px] lg:max-w-[305px] xl:max-w-[325px] mx-auto select-none">
      {/* Soft ambient cyan halo behind the island */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-6 rounded-full opacity-45 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(24,182,210,0.34) 0%, rgba(8,121,133,0.16) 55%, transparent 80%)',
        }}
      />

      <div className="relative rounded-3xl border border-white/12 bg-[#0B2340]/55 backdrop-blur-md p-4 sm:p-5 shadow-[0_24px_60px_rgba(4,12,28,0.45)]">
        {/* Subtle coordinate grid header */}
        <div className="flex items-center justify-between text-[11px] font-medium tracking-wide text-[#94A3B8] mb-2 px-1">
          <span className="inline-flex items-center gap-1.5 text-[#F7F8F5]/90 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#18B6D2]" />
            <span>{countryLabel}</span>
          </span>
          <span className="font-mono text-[10px] text-[#94A3B8]/80">7.87° N · 80.77° E</span>
        </div>

        <div className="relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#07182E]/60">
          <Image
            src={sriLankaRiverMapImg}
            alt={ariaLabel}
            className="w-full h-auto object-contain block"
            priority
          />

          {/* Spotlight mask: dims unselected rivers and highlights only the active river */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-all duration-300"
            style={{
              background: `radial-gradient(circle 72px at ${activeSpot.x}% ${activeSpot.y}%, rgba(24,182,210,0.08) 0%, rgba(5,18,36,0.42) 55%, rgba(4,12,28,0.68) 100%)`,
            }}
          />

          {/* Interactive & glowing marker overlay for the 4 rivers */}
          {Object.entries(IMAGE_HOTSPOTS).map(([key, pos]) => {
            const isSelected = key === selectedRiverKey;
            const riverObj = rivers.find((r) => r.key === key);
            const label = riverObj ? getRiverLabel(riverObj) : key;
            const interactive = Boolean(onSelectRiver);

            return (
              <button
                key={key}
                type="button"
                onClick={interactive ? () => onSelectRiver?.(key) : undefined}
                aria-label={label}
                aria-pressed={isSelected}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center ${
                  interactive ? 'cursor-pointer' : 'pointer-events-none'
                }`}
              >
                {isSelected && (
                  <>
                    <span className="absolute w-10 h-10 rounded-full bg-[#18B6D2]/35 animate-ping" />
                    <span className="absolute w-8 h-8 rounded-full border-2 border-[#38BDF8] bg-[#18B6D2]/25 shadow-[0_0_18px_rgba(24,182,210,0.9)]" />
                  </>
                )}
                <span
                  className={`relative rounded-full transition-all duration-300 ${
                    isSelected
                      ? 'w-3.5 h-3.5 bg-[#38BDF8] border-2 border-white shadow-[0_0_12px_#38BDF8]'
                      : 'w-2 h-2 bg-white/25 border border-white/40 opacity-50'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Active river footer inside map card */}
        {selectedRiver && (
          <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              {activeLabel && (
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  {activeLabel}
                </div>
              )}
              <div className="text-xs sm:text-sm font-semibold text-[#F7F8F5] truncate">
                {getRiverLabel(selectedRiver)}
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#18B6D2] shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#18B6D2] animate-pulse" />
              <span>{selectedRiver.latitude.toFixed(2)}°N</span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
