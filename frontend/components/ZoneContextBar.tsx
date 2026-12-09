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
  'w-full min-w-0 max-w-full truncate bg-white border border-[#BFE0E8] rounded-xl px-3 min-h-[48px] py-2 text-base sm:text-xs font-medium text-[#111827] focus:outline-none focus:border-[#0E5A64] focus:ring-2 focus:ring-[#0E5A64]/15 transition cursor-pointer disabled:opacity-50 disabled:bg-[#F2F8FA]';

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
    <section className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 pt-2.5">
      <div className="bg-white/90 backdrop-blur-xs border border-[#DCE9EE] rounded-2xl shadow-[0_2px_8px_rgba(11,35,64,0.04)] px-3.5 sm:px-4 py-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 lg:gap-4">
          {/* Left: Selected River + Active Zone / Station */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 min-w-0 flex-1">
            {/* River Switcher Pill */}
            <label className="inline-flex items-center gap-1.5 bg-[#F4FAFC] border border-[#CBE3EA] hover:border-[#087985] hover:bg-[#EAF6F9] rounded-full px-3 min-h-[36px] py-1 text-xs font-bold text-[#0B2340] transition cursor-pointer min-w-0 max-w-full shrink-0">
              <i className="fas fa-water text-xs text-[#087985] shrink-0" aria-hidden="true" />
              <select
                aria-label={tRiver('selectBasinAria')}
                value={selectedRiverId}
                onChange={(e) => onRiverChange(e.target.value)}
                className="bg-transparent min-w-0 max-w-full truncate text-base sm:text-xs font-bold text-[#0B2340] focus:outline-none cursor-pointer pr-1"
              >
                {rivers.map((r) => (
                  <option key={r.id} value={r.id} className="text-[#111827] bg-white">
                    {r.name}
                  </option>
                ))}
              </select>
            </label>

            <span className="text-[#CBD5E1] hidden sm:inline shrink-0" aria-hidden="true">/</span>

            {/* Active Zone / Station Heading */}
            <div className="flex items-center gap-2 min-w-0">
              {hasZoneSupport && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F4F7] border border-[#CBE3EA] text-[10px] font-bold uppercase tracking-wider text-[#054E56] shrink-0">
                  <i className="fas fa-location-dot text-[9px]" aria-hidden="true" />
                  <span>{t('myZone')}</span>
                </span>
              )}
              <h1 className="text-sm sm:text-[16px] font-extrabold tracking-tight text-[#0B2340] truncate min-w-0">
                {primaryHeading}
              </h1>
            </div>

            {subtitleOverride ? (
              <span className="text-xs text-[#64748B] truncate">{subtitleOverride}</span>
            ) : (
              breadcrumbs && (
                <span className="text-xs text-[#64748B] truncate hidden xl:inline">
                  {breadcrumbs}
                </span>
              )
            )}

            {localizedStation && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[#087985] text-[11px] font-semibold truncate max-w-full sm:max-w-[240px] shrink-0">
                <i className="fas fa-tower-broadcast text-[10px] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {assignedStationId
                    ? t('readsStation', { id: assignedStationId, station: localizedStation })
                    : t('readsStationNoId', { station: localizedStation })}
                </span>
              </span>
            )}
          </div>

          {/* Right: Live status + Change Zone button */}
          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5 shrink-0">
            <div
              className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-medium text-[#475569] whitespace-nowrap shrink-0"
              role="status"
              aria-live="polite"
            >
              <span
                className={`w-2 h-2 rounded-full inline-block shrink-0 ${refreshFailed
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

            {hasZoneSupport && onToggleZonePicker && (
              <button
                type="button"
                onClick={() => onToggleZonePicker(!zonePickerOpen)}
                aria-expanded={zonePickerOpen}
                className={`inline-flex items-center gap-1.5 px-3.5 min-h-[36px] py-1 rounded-full text-xs font-semibold border transition active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${zonePickerOpen
                  ? 'bg-white text-[#087985] border-[#087985] shadow-xs hover:bg-[#F0F9FA]'
                  : 'bg-[#087985] text-white border-[#087985] shadow-xs hover:bg-[#054E56]'
                  }`}
              >
                <i className={`fas ${zonePickerOpen ? 'fa-check' : 'fa-sliders'} text-[11px]`} aria-hidden="true" />
                <span>{zonePickerOpen ? t('done') : t('changeZone')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Zone Selector Drawer */}
        {hasZoneSupport && onZoneChange && zonePickerOpen && (
          <div className="fm-dropdown-in mt-3 pt-3 border-t border-[#E2E8F0]">
            <div className="bg-[#F8FAFC] border border-[#DCE9EE] rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-[#E6F4F7] border border-[#C5E2EA] text-[#087985] flex items-center justify-center shrink-0 mt-0.5">
                    <i className="fas fa-map-location-dot text-xs" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#0B2340]">{t('drawerTitle')}</p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">{t('drawerSubtitle')}</p>
                  </div>
                </div>
                {autoLoaded && assignedStationName && (
                  <span className="text-[11px] font-medium text-[#14532D] bg-[#F0F7F4] border border-[#B7DEC9] px-2.5 py-1 rounded-full">
                    <i className="fas fa-check-circle mr-1" /> {t('autoLoadedBadge')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <ZoneSelects
                  locations={locations}
                  value={sel ?? { district: '', local_authority: '', gn_zone: '' }}
                  onChange={onZoneChange}
                  selectClass={lightSelectClass}
                  placeholders={[t('selectDistrict'), t('selectLocalAuthority'), t('selectGnZone')]}
                />
              </div>

              {locations.length === 0 && (
                <p className="text-xs text-[#64748B]">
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
