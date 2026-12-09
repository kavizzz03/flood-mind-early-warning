'use client';

import { useEffect, useId, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  landslideLevelToUnified,
  severityRank,
  type LandslideLevel,
  type LocationWarningCheckResult,
} from '@/lib/warnings';
import { formatDateTime, formatDecimal, getLocalizedStationName } from '@/i18n/format';
import { getLocalizedDistrictName, getLocalizedGnZoneName } from '@/i18n/zones';
import WarningSeverityBadge from '@/components/WarningSeverityBadge';
import {
  FloodRippleAnimation,
  LandslideSlopeAnimation,
} from '@/components/DisasterAnimations';

interface LocationWarningModalProps {
  result: LocationWarningCheckResult;
  onClose: () => void;
  onViewDetails: (focus: 'landslide' | 'flood') => void;
}

export default function LocationWarningModal({
  result,
  onClose,
  onViewDetails,
}: LocationWarningModalProps) {
  const locale = useLocale();
  const t = useTranslations('landslides');
  const tAlerts = useTranslations('alerts');
  const tCommon = useTranslations('common');

  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const { landslide, flood, district, area } = result;
  if (!landslide && !flood) return null;

  const hasBoth = Boolean(landslide && flood);
  const localizedDistrict = getLocalizedDistrictName(district, locale);
  const localizedArea = getLocalizedGnZoneName(area, locale);

  const landslideSevRank = landslide
    ? severityRank(landslideLevelToUnified(landslide.matchedAreaLevel ?? landslide.highestLevel))
    : 0;
  const floodSevRank = flood ? severityRank(flood.severity) : 0;
  const primaryHazard: 'landslide' | 'flood' =
    landslide && (!flood || landslideSevRank >= floodSevRank) ? 'landslide' : 'flood';

  const effectiveLandslideLevel: LandslideLevel =
    landslide?.matchedAreaLevel ?? landslide?.highestLevel ?? 'amber';

  const headerGradient =
    primaryHazard === 'flood'
      ? 'bg-gradient-to-r from-[#0B3D5E] via-[#0369A1] to-[#0284C7]'
      : effectiveLandslideLevel === 'red'
        ? 'bg-gradient-to-r from-[#991B1B] to-[#DC2626]'
        : effectiveLandslideLevel === 'amber'
          ? 'bg-gradient-to-r from-[#B45309] to-[#EA580C]'
          : 'bg-gradient-to-r from-[#A16207] to-[#CA8A04]';

  const badgeText = hasBoth
    ? t('modalCombinedBadge')
    : primaryHazard === 'landslide'
      ? t('modalLandslideBadge')
      : t('modalFloodBadge');

  const modalTitle = hasBoth
    ? t('modalTitleBoth', { area: localizedArea })
    : primaryHazard === 'landslide'
      ? t('modalTitleLandslide', { area: localizedArea })
      : t('modalTitleFlood', { area: localizedArea });

  const levelLabel = (lvl: LandslideLevel) =>
    lvl === 'red'
      ? t('level3Label')
      : lvl === 'amber'
        ? t('level2Label')
        : t('level1Label');

  const landslideInstruction =
    effectiveLandslideLevel === 'red'
      ? t('modalLandslideInstr3')
      : effectiveLandslideLevel === 'amber'
        ? t('modalLandslideInstr2')
        : t('modalLandslideInstr1');

  const floodBadgeLabel = flood
    ? flood.severity === 'critical'
      ? tAlerts('badgeCritical')
      : flood.severity === 'major'
        ? tAlerts('badgeMajor')
        : flood.severity === 'minor'
          ? tAlerts('badgeMinor')
          : tAlerts('badgeAlert')
    : '';

  const renderLandslideBlock = () => {
    if (!landslide) return null;
    const pubLabel = landslide.bulletin.published_iso
      ? formatDateTime(landslide.bulletin.published_iso, locale, true)
      : landslide.bulletin.analyzed_at || '';

    return (
      <div className="rounded-xl border border-amber-200/80 bg-[#FFFDF7] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#0B2340]">
            <i className="fas fa-mountain text-[#B45309]" aria-hidden="true" />
            <span>{t('modalLandslideBadge')}</span>
          </div>
          <WarningSeverityBadge
            severity={effectiveLandslideLevel}
            label={levelLabel(effectiveLandslideLevel)}
            pulse={effectiveLandslideLevel === 'red'}
          />
        </div>

        <LandslideSlopeAnimation
          active={true}
          severity={effectiveLandslideLevel}
          className="!w-full !h-24"
        />

        <p className="text-xs sm:text-[13px] text-[#1E293B] leading-relaxed">
          {t('modalLandslideDesc', { district: localizedDistrict })}
        </p>

        {landslide.matchedAreaLevel && landslide.matchedAreaName && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-[#92400E]">
            {t('modalLandslideMatchedArea', {
              area: getLocalizedGnZoneName(landslide.matchedAreaName, locale),
              level: levelLabel(landslide.matchedAreaLevel),
            })}
          </div>
        )}

        <div className="rounded-lg bg-white border border-[#E6E1D6] p-3 space-y-1.5 text-xs">
          {landslide.districtData.level_3_red?.length > 0 && (
            <div className="text-[#991B1B] leading-relaxed break-words">
              <strong className="font-bold">{t('level3Label')}:</strong>{' '}
              {landslide.districtData.level_3_red
                .map((x) => `${x.marker || ''}${getLocalizedGnZoneName(x.dsd, locale)}`)
                .join(', ')}
            </div>
          )}
          {landslide.districtData.level_2_amber?.length > 0 && (
            <div className="text-[#92400E] leading-relaxed break-words">
              <strong className="font-bold">{t('level2Label')}:</strong>{' '}
              {landslide.districtData.level_2_amber
                .map((x) => `${x.marker || ''}${getLocalizedGnZoneName(x.dsd, locale)}`)
                .join(', ')}
            </div>
          )}
          {landslide.districtData.level_1_yellow?.length > 0 && (
            <div className="text-[#854D0E] leading-relaxed break-words">
              <strong className="font-bold">{t('level1Label')}:</strong>{' '}
              {landslide.districtData.level_1_yellow
                .map((x) => `${x.marker || ''}${getLocalizedGnZoneName(x.dsd, locale)}`)
                .join(', ')}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#475569]">
          {pubLabel && (
            <span>
              <strong className="text-[#0B2340]">{t('publishedTime')}:</strong> {pubLabel}
            </span>
          )}
          {landslide.bulletin.metadata?.validity_period_raw && (
            <span>
              <strong className="text-[#0B2340]">{t('validityPeriod')}:</strong>{' '}
              {landslide.bulletin.metadata.validity_period_raw}
            </span>
          )}
        </div>

        <div className="rounded-lg bg-[#FAF8F4] border border-[#E6E1D6] p-3 text-xs text-[#334155] leading-relaxed">
          <div className="font-bold text-[#0B2340] mb-1 flex items-center gap-1.5">
            <i className="fas fa-shield-halved text-[#B45309]" aria-hidden="true" />
            <span>{t('modalInstructionsTitle')}</span>
          </div>
          <p>{landslideInstruction}</p>
        </div>
      </div>
    );
  };

  const renderFloodBlock = () => {
    if (!flood) return null;
    const stationLabel = flood.stationName
      ? getLocalizedStationName(flood.stationName, locale)
      : tCommon('unknownStation');
    const pubLabel = flood.recordedAt
      ? formatDateTime(flood.recordedAt, locale, true)
      : '';

    return (
      <div className="rounded-xl border border-sky-200 bg-[#F0F9FF] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#0B2340]">
            <i className="fas fa-water text-[#0284C7]" aria-hidden="true" />
            <span>{t('modalFloodBadge')}</span>
          </div>
          <WarningSeverityBadge
            severity={flood.severity}
            label={floodBadgeLabel}
            pulse={flood.severity === 'critical'}
          />
        </div>

        <FloodRippleAnimation />

        <p className="text-xs sm:text-[13px] text-[#0C4A6E] leading-relaxed">
          {t('modalFloodDesc', {
            station: stationLabel,
            level: formatDecimal(flood.level, locale, 2),
            threshold: formatDecimal(flood.threshold, locale, 2),
          })}
        </p>

        {pubLabel && (
          <div className="text-[11px] text-[#0369A1]">
            <strong>{t('publishedTime')}:</strong> {pubLabel}
          </div>
        )}

        <div className="rounded-lg bg-white/90 border border-sky-200/80 p-3 text-xs text-[#0C4A6E] leading-relaxed">
          <div className="font-bold text-[#0B2340] mb-1 flex items-center gap-1.5">
            <i className="fas fa-shield-halved text-[#0284C7]" aria-hidden="true" />
            <span>{t('modalInstructionsTitle')}</span>
          </div>
          <p>{t('modalFloodInstr')}</p>
        </div>
      </div>
    );
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[125] flex items-center justify-center p-3 sm:p-4 bg-slate-950/55 backdrop-blur-[5px] fm-alert-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[88dvh] flex flex-col rounded-2xl bg-white border border-[#DCE6EC] shadow-2xl overflow-hidden fm-alert-panel text-[#0B2340]">
        {/* Header */}
        <div className={`px-5 py-4 text-white flex items-start justify-between gap-3 shrink-0 ${headerGradient}`}>
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider opacity-90">
              {badgeText}
            </div>
            <h3 id={titleId} className="text-base sm:text-lg font-extrabold leading-snug mt-0.5 break-words">
              {modalTitle}
            </h3>
            <p className="text-xs opacity-90 mt-0.5 truncate">
              {t('modalLocationMeta', { area: localizedArea, district: localizedDistrict })}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={t('modalCloseAria')}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <i className="fas fa-times text-sm" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content (prioritizes the most severe hazard first) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {primaryHazard === 'landslide' ? (
            <>
              {renderLandslideBlock()}
              {renderFloodBlock()}
            </>
          ) : (
            <>
              {renderFloodBlock()}
              {renderLandslideBlock()}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <a
            href="tel:117"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#991B1B] hover:underline"
          >
            <i className="fas fa-phone-volume text-[11px]" aria-hidden="true" />
            <span>{t('hotlineLabel')}: 117</span>
          </a>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => onViewDetails(primaryHazard)}
              className="px-4 min-h-[40px] py-2 rounded-xl bg-[#087985] hover:bg-[#054E56] text-white text-xs font-bold transition cursor-pointer"
            >
              {t('modalViewDetails')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-[40px] py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#0B2340] text-xs font-bold transition cursor-pointer"
            >
              {t('modalClose')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
