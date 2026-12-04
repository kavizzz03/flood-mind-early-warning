'use client';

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

// Geographic bounding box of Sri Lanka mapped into SVG viewBox (0..260, 0..380)
const GEO = {
  minLat: 5.88,
  maxLat: 9.88,
  minLng: 79.55,
  maxLng: 81.95,
};

function project(lat: number, lng: number): { x: number; y: number } {
  const xNorm = (lng - GEO.minLng) / (GEO.maxLng - GEO.minLng);
  const yNorm = (GEO.maxLat - lat) / (GEO.maxLat - GEO.minLat);
  const x = Math.max(30, Math.min(230, 32 + xNorm * 196));
  const y = Math.max(22, Math.min(358, 22 + yNorm * 336));
  return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
}

// Simplified, geographically faithful Sri Lanka silhouette
const SRI_LANKA_PATH =
  'M 96 22 ' +
  'C 103 19, 114 22, 119 29 ' +
  'C 124 36, 121 44, 117 49 ' +
  'C 122 57, 134 74, 145 92 ' +
  'C 157 111, 169 126, 178 144 ' +
  'C 185 157, 193 170, 202 184 ' +
  'C 212 199, 222 218, 227 238 ' +
  'C 231 255, 228 273, 219 289 ' +
  'C 211 304, 198 319, 183 331 ' +
  'C 167 344, 148 354, 128 358 ' +
  'C 113 361, 98 356, 86 347 ' +
  'C 74 338, 66 322, 60 305 ' +
  'C 54 287, 50 266, 48 245 ' +
  'C 46 225, 49 204, 51 184 ' +
  'C 53 165, 52 146, 56 127 ' +
  'C 60 110, 68 95, 74 80 ' +
  'C 79 67, 79 52, 84 40 ' +
  'C 87 32, 90 25, 96 22 Z';

// River network vector paths in the same coordinate space
const RIVER_PATHS: Record<string, string> = {
  mahaweli: 'M 118 248 C 122 232, 132 220, 140 205 C 148 190, 155 170, 166 151 C 171 142, 175 134, 177 127',
  kelani: 'M 116 266 C 103 263, 91 262, 79 266 C 69 269, 60 272, 53 275',
  kalu: 'M 118 286 C 106 289, 94 294, 82 299 C 73 303, 66 306, 60 308',
  nilwala: 'M 124 316 C 122 328, 120 339, 118 351',
};

// Subtle secondary drainage lines for geographic texture
const SECONDARY_RIVERS = [
  'M 105 220 C 92 215, 76 210, 54 206', // Maha Oya / Deduru Oya
  'M 112 175 C 97 166, 82 154, 61 142', // Malwathu Oya
  'M 148 258 C 166 260, 186 262, 215 268', // Gal Oya / Maduru Oya
  'M 146 296 C 156 308, 165 322, 174 335', // Walawe Ganga
];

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
        <div className="flex items-center justify-between text-[11px] font-medium tracking-wide text-[#94A3B8] mb-1 px-1">
          <span className="inline-flex items-center gap-1.5 text-[#F7F8F5]/90 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#18B6D2]" />
            <span>{countryLabel}</span>
          </span>
          <span className="font-mono text-[10px] text-[#94A3B8]/80">7.87° N · 80.77° E</span>
        </div>

        <svg
          viewBox="0 0 260 380"
          role="img"
          aria-label={ariaLabel}
          className="w-full h-auto block"
        >
          <defs>
            <linearGradient id="sl-land-fill" x1="130" y1="22" x2="130" y2="358" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#123A5E" stopOpacity="0.82" />
              <stop offset="55%" stopColor="#0D2D4C" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#09213B" stopOpacity="0.92" />
            </linearGradient>
            <linearGradient id="sl-border-grad" x1="48" y1="22" x2="228" y2="358" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#18B6D2" stopOpacity="0.55" />
              <stop offset="50%" stopColor="#087985" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#18B6D2" stopOpacity="0.4" />
            </linearGradient>
            <filter id="river-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle graticule lines */}
          <g stroke="#94A3B8" strokeOpacity="0.08" strokeWidth="0.75" strokeDasharray="3 4">
            <line x1="20" y1="95" x2="240" y2="95" />
            <line x1="20" y1="190" x2="240" y2="190" />
            <line x1="20" y1="285" x2="240" y2="285" />
            <line x1="90" y1="16" x2="90" y2="364" />
            <line x1="170" y1="16" x2="170" y2="364" />
          </g>

          {/* Island silhouette */}
          <path
            d={SRI_LANKA_PATH}
            fill="url(#sl-land-fill)"
            stroke="url(#sl-border-grad)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Subtle central highland contour hint */}
          <ellipse
            cx="126"
            cy="264"
            rx="34"
            ry="44"
            fill="none"
            stroke="#18B6D2"
            strokeOpacity="0.14"
            strokeWidth="0.9"
            strokeDasharray="2 3"
          />

          {/* Secondary river drainage lines */}
          <g fill="none" stroke="#18B6D2" strokeOpacity="0.2" strokeWidth="1" strokeLinecap="round">
            {SECONDARY_RIVERS.map((d, idx) => (
              <path key={idx} d={d} />
            ))}
          </g>

          {/* Major monitored river network paths */}
          {Object.entries(RIVER_PATHS).map(([key, d]) => {
            const isSelected = key === selectedRiverKey;
            return (
              <path
                key={key}
                d={d}
                fill="none"
                stroke={isSelected ? '#18B6D2' : '#087985'}
                strokeOpacity={isSelected ? 1 : 0.72}
                strokeWidth={isSelected ? 2.6 : 1.5}
                strokeLinecap="round"
                filter={isSelected ? 'url(#river-glow)' : undefined}
                className="transition-all duration-300"
              />
            );
          })}

          {/* Dynamic location markers for monitored rivers */}
          {rivers.map((r) => {
            const pt = project(r.latitude, r.longitude);
            const isSelected = r.key === selectedRiverKey;
            const label = getRiverLabel(r);
            const interactive = Boolean(onSelectRiver);

            return (
              <g
                key={r.key}
                transform={`translate(${pt.x}, ${pt.y})`}
                onClick={interactive ? () => onSelectRiver?.(r.key) : undefined}
                onKeyDown={
                  interactive
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectRiver?.(r.key);
                        }
                      }
                    : undefined
                }
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-label={interactive ? label : undefined}
                aria-pressed={interactive ? isSelected : undefined}
                className={interactive ? 'cursor-pointer focus:outline-none group' : undefined}
              >
                {interactive && <circle r="14" fill="transparent" />}

                {isSelected && (
                  <circle
                    r="11"
                    fill="#18B6D2"
                    fillOpacity="0.22"
                    className="fm-map-pulse"
                  />
                )}
                <circle
                  r={isSelected ? 6 : 4.2}
                  fill={isSelected ? '#18B6D2' : '#0E3A5C'}
                  stroke={isSelected ? '#F7F8F5' : '#18B6D2'}
                  strokeWidth={isSelected ? 2 : 1.4}
                  className={interactive ? 'transition-all duration-200 group-hover:fill-[#18B6D2]' : 'transition-all duration-300'}
                />
              </g>
            );
          })}
        </svg>

        {/* Active river footer inside map card */}
        {selectedRiver && (
          <div className="mt-1 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 px-1">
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
