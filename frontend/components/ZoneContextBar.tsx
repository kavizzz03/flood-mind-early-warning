'use client';

import type { RiverConfig } from './RiverContext';
import type { Zone } from '@/lib/types';
import ZoneSelects, { type ZoneSelection } from './ZoneSelects';

interface ZoneContextBarProps {
  rivers: RiverConfig[];
  selectedRiverId: string;
  activeRiver: RiverConfig;
  onRiverChange: (nextRiverId: string) => void;
  /** Optional zone props (used on the Overview dashboard). */
  sel?: ZoneSelection;
  locations?: Zone[];
  onZoneChange?: (nextZone: ZoneSelection) => void;
  assignedStationId?: number | null;
  assignedStationName?: string | null;
  autoLoaded?: boolean;
  lastUpdatedLabel?: string;
  zonePickerOpen?: boolean;
  onToggleZonePicker?: (open?: boolean) => void;
  subtitleOverride?: string;
}

const lightSelectClass =
  'w-full bg-white border border-[#D8D1C2] rounded-xl px-3 min-h-[48px] h-12 text-base sm:text-xs font-medium text-[#111827] focus:outline-none focus:border-[#0E5A64] focus:ring-2 focus:ring-[#0E5A64]/15 transition cursor-pointer disabled:opacity-50 disabled:bg-[#F5F2EB]';

export default function ZoneContextBar({
  rivers,
  selectedRiverId,
  activeRiver,
  onRiverChange,
  sel,
  locations = [],
  onZoneChange,
  assignedStationId = null,
  assignedStationName = null,
  autoLoaded = false,
  lastUpdatedLabel = '',
  zonePickerOpen = false,
  onToggleZonePicker,
  subtitleOverride,
}: ZoneContextBarProps) {
  const hasZoneSupport = Boolean(onZoneChange);
  const primaryHeading = sel?.gn_zone
    ? sel.gn_zone
    : assignedStationName
      ? assignedStationName
      : activeRiver.name;

  const breadcrumbs = [sel?.local_authority, sel?.district].filter(Boolean).join(' · ');

  return (
    <section className="bg-[#F5F2EB] border-b border-[#E6E1D6]">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: MY ZONE / Active River + Station Badge + Change Zone */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6B7280] shrink-0">
              {hasZoneSupport ? 'MY ZONE' : 'ACTIVE BASIN'}
            </span>

            <h1 className="text-base sm:text-[18px] font-extrabold tracking-tight text-[#111827] truncate">
              {primaryHeading}
            </h1>

            {subtitleOverride ? (
              <span className="text-xs sm:text-[13px] text-[#6B7280]">{subtitleOverride}</span>
            ) : (
              breadcrumbs && (
                <span className="text-xs sm:text-[13px] text-[#6B7280] truncate">
                  {breadcrumbs}
                </span>
              )
            )}

            <span className="text-[#9CA3AF] hidden sm:inline">·</span>

            {/* Inline River Switcher */}
            <label className="inline-flex items-center gap-1.5 bg-white border border-[#D8D1C2] hover:border-[#0E5A64]/60 rounded-full px-3 min-h-[44px] text-xs font-semibold text-[#0E5A64] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition cursor-pointer">
              <i className="fas fa-water text-xs" aria-hidden="true" />
              <select
                aria-label="Select River Basin"
                value={selectedRiverId}
                onChange={(e) => onRiverChange(e.target.value)}
                className="bg-transparent text-base sm:text-xs font-semibold text-[#0E5A64] focus:outline-none cursor-pointer pr-1"
              >
                {rivers.map((r) => (
                  <option key={r.id} value={r.id} className="text-[#111827] bg-white">
                    {r.name}
                  </option>
                ))}
              </select>
            </label>

            {assignedStationName && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E7E1D3] text-[#374151] text-xs font-semibold break-words">
                Reads {assignedStationId ? `Station ${assignedStationId} · ` : ''}
                {assignedStationName.replace(/^Station\s+\d+\s*[-–·]\s*/i, '')}
              </span>
            )}

            {hasZoneSupport && onToggleZonePicker && (
              <button
                type="button"
                onClick={() => onToggleZonePicker(!zonePickerOpen)}
                aria-expanded={zonePickerOpen}
                className={`px-4 min-h-[44px] rounded-full text-xs font-semibold border transition cursor-pointer ${zonePickerOpen
                  ? 'bg-[#0E5A64] text-white border-[#0E5A64]'
                  : 'bg-transparent text-[#0E5A64] border-[#0E5A64]/45 hover:bg-[#0E5A64] hover:text-white'
                  }`}
              >
                {zonePickerOpen ? 'Done' : 'Change zone'}
              </button>
            )}
          </div>

          {/* Right: Live telemetry heartbeat */}
          <div className="flex items-center gap-2 text-xs text-[#4B5563] shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block animate-pulse" aria-hidden="true" />
            <span>
              Live · {lastUpdatedLabel ? `updated ${lastUpdatedLabel}` : 'syncing'} · refreshes every 30 s
            </span>
          </div>
        </div>

        {/* Collapsible Zone & River Selector Drawer */}
        {hasZoneSupport && onZoneChange && zonePickerOpen && (
          <div className="mt-3.5 pt-3.5 border-t border-[#E6E1D6]">
            <div className="bg-white border border-[#E2DDD0] rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#111827]">
                    Regional Station Targeting (River → District → Local Authority → GN Zone)
                  </p>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    Choose your river basin and Grama Niladhari zone to bind all charts, forecasts, and thresholds to your local gauging station.
                  </p>
                </div>
                {autoLoaded && assignedStationName && (
                  <span className="text-[11px] font-medium text-[#14532D] bg-[#F0F7F4] border border-[#B7DEC9] px-2.5 py-1 rounded-full">
                    <i className="fas fa-check-circle mr-1" /> Auto-loaded registered zone
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <select
                  aria-label="Select River"
                  value={selectedRiverId}
                  onChange={(e) => onRiverChange(e.target.value)}
                  className={lightSelectClass}
                >
                  {rivers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>

                <ZoneSelects
                  locations={locations}
                  value={sel ?? { district: '', local_authority: '', gn_zone: '' }}
                  onChange={onZoneChange}
                  selectClass={lightSelectClass}
                  placeholders={['Select District', 'Select Local Authority', 'Select GN Zone']}
                />
              </div>

              {locations.length === 0 && (
                <p className="text-xs text-[#6B7280]">
                  No administrative GN zones are configured for <strong>{activeRiver.name}</strong> yet.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
