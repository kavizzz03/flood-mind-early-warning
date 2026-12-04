'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { RiverConfig } from './RiverContext';
import type { Zone } from '@/lib/types';
import { getLocalizedStationName } from '@/i18n/format';
import {
  getLocalizedDistrictName,
  getLocalizedGnZoneName,
  getLocalizedLocalAuthorityName,
} from '@/i18n/zones';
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
  isRefreshing?: boolean;
  refreshFailed?: boolean;
  zonePickerOpen?: boolean;
  onToggleZonePicker?: (open?: boolean) => void;
  subtitleOverride?: string;
}

const lightSelectClass =
  'w-full bg-white border border-[#BFE0E8] rounded-xl px-3 min-h-[48px] py-2 text-base sm:text-xs font-medium text-[#111827] focus:outline-none focus:border-[#0E5A64] focus:ring-2 focus:ring-[#0E5A64]/15 transition cursor-pointer disabled:opacity-50 disabled:bg-[#F2F8FA]';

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
  isRefreshing = false,
  refreshFailed = false,
  zonePickerOpen = false,
  onToggleZonePicker,
  subtitleOverride,
}: ZoneContextBarProps) {
  const locale = useLocale();
  const t = useTranslations('stationTargeting');
  const tRiver = useTranslations('riverSelect');

  const localizedStation = assignedStationName ? getLocalizedStationName(assignedStationName, locale) : null;
  const hasZoneSupport = Boolean(onZoneChange);
  const primaryHeading = sel?.gn_zone
    ? getLocalizedGnZoneName(sel.gn_zone, locale)
    : localizedStation
      ? localizedStation
      : activeRiver.name;

  const breadcrumbs = [
    sel?.local_authority ? getLocalizedLocalAuthorityName(sel.local_authority, locale) : '',
    sel?.district ? getLocalizedDistrictName(sel.district, locale) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className="bg-gradient-to-r from-[#F0F8FA] via-[#F7FBFC] to-[#F0F8FA] border-b border-[#CBE3EA]">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-3.5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-2.5 lg:gap-4">
          {/* Left: MY ZONE / Active River + Station Badge */}
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-x-2.5 gap-y-2 min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0E5A64]/10 border border-[#0E5A64]/25 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#0E5A64] shrink-0 whitespace-nowrap">
              <i className={`fas ${hasZoneSupport ? 'fa-location-dot' : 'fa-water'} text-[10px]`} aria-hidden="true" />
              <span>{hasZoneSupport ? t('myZone') : tRiver('activeBasin')}</span>
            </span>

            <h1 className="text-base sm:text-[18px] font-extrabold tracking-tight text-[#0B2B31] truncate min-w-0">
              {primaryHeading}
            </h1>

            {subtitleOverride ? (
              <span className="text-xs sm:text-[13px] text-[#4B6B73] truncate">{subtitleOverride}</span>
            ) : (
              breadcrumbs && (
                <span className="text-xs sm:text-[13px] text-[#4B6B73] truncate hidden xl:inline">
                  {breadcrumbs}
                </span>
              )
            )}

            <span className="text-[#94B8C0] hidden sm:inline shrink-0">·</span>

            {/* Inline River Switcher */}
            <label className="inline-flex items-center gap-1.5 bg-white border border-[#BFE0E8] hover:border-[#0E5A64] rounded-full px-3 min-h-[40px] py-1 text-xs font-semibold text-[#0E5A64] shadow-[0_1px_2px_rgba(14,90,100,0.06)] transition cursor-pointer shrink-0">
              <i className="fas fa-water text-xs" aria-hidden="true" />
              <select
                aria-label={tRiver('selectBasinAria')}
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

            {localizedStation && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E6F4F7] border border-[#C5E2EA] text-[#0E5A64] text-xs font-semibold truncate max-w-[240px] shrink-0">
                <i className="fas fa-tower-broadcast text-[11px] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {assignedStationId
                    ? t('readsStation', { id: assignedStationId, station: localizedStation })
                    : t('readsStationNoId', { station: localizedStation })}
                </span>
              </span>
            )}
          </div>

          {/* Right: Change Zone button on the MY ZONE row, with Live status below it */}
          <div className="flex flex-col items-start lg:items-end gap-1.5 shrink-0">
            {hasZoneSupport && onToggleZonePicker && (
              <button
                type="button"
                onClick={() => onToggleZonePicker(!zonePickerOpen)}
                aria-expanded={zonePickerOpen}
                className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                  zonePickerOpen
                    ? 'bg-white text-[#0E5A64] border-[#0E5A64] shadow-xs hover:bg-[#E6F4F7]'
                    : 'bg-[#0E5A64] text-white border-[#0E5A64] shadow-sm hover:bg-[#0B4A53]'
                }`}
              >
                <i className={`fas ${zonePickerOpen ? 'fa-check' : 'fa-sliders'} text-[11px]`} aria-hidden="true" />
                <span>{zonePickerOpen ? t('done') : t('changeZone')}</span>
              </button>
            )}

            <div className="flex items-center gap-2 text-xs text-[#4B6B73] whitespace-nowrap shrink-0" role="status" aria-live="polite">
              <span
                className={`w-2.5 h-2.5 rounded-full inline-block shrink-0 ${
                  refreshFailed
                    ? 'bg-amber-500'
                    : isRefreshing
                      ? 'bg-[#18B6D2] animate-ping'
                      : 'bg-emerald-600 animate-pulse'
                }`}
                aria-hidden="true"
              />
              <span>
                {refreshFailed
                  ? t('refreshFailed')
                  : isRefreshing
                    ? t('liveRefreshing')
                    : lastUpdatedLabel
                      ? t('liveUpdated', { time: lastUpdatedLabel })
                      : t('liveSyncing')}
              </span>
            </div>
          </div>
        </div>

        {/* Collapsible Zone & River Selector Drawer */}
        {hasZoneSupport && onZoneChange && zonePickerOpen && (
          <div className="mt-3.5 pt-3.5 border-t border-[#CBE3EA]">
            <div className="bg-white border-2 border-[#0E5A64]/25 rounded-2xl p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-[#E6F4F7] border border-[#C5E2EA] text-[#0E5A64] flex items-center justify-center shrink-0 mt-0.5">
                    <i className="fas fa-map-location-dot text-xs" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#0B2B31]">{t('drawerTitle')}</p>
                    <p className="text-[11px] text-[#4B6B73] mt-0.5">{t('drawerSubtitle')}</p>
                  </div>
                </div>
                {autoLoaded && assignedStationName && (
                  <span className="text-[11px] font-medium text-[#14532D] bg-[#F0F7F4] border border-[#B7DEC9] px-2.5 py-1 rounded-full">
                    <i className="fas fa-check-circle mr-1" /> {t('autoLoadedBadge')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <select
                  aria-label={tRiver('selectRiverAria')}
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
                  placeholders={[t('selectDistrict'), t('selectLocalAuthority'), t('selectGnZone')]}
                />
              </div>

              {locations.length === 0 && (
                <p className="text-xs text-[#6B7280]">
                  {t('noZonesConfigured', { river: activeRiver.name })}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
