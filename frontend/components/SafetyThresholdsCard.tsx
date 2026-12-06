'use client';

import { useLocale, useTranslations } from 'next-intl';
import { formatDecimal } from '@/i18n/format';

interface SafetyThresholdsCardProps {
  targetLabel: string;
  riverName: string;
  hasStationData: boolean;
  hasStations: boolean;
  riverLoading: boolean;
  waterLevel: number | null;
  minorM: number;
  majorM: number;
  criticalM: number;
  statusBarClass: string;
}

export default function SafetyThresholdsCard({
  targetLabel,
  riverName,
  hasStationData,
  hasStations,
  riverLoading,
  waterLevel,
  minorM,
  majorM,
  criticalM,
  statusBarClass,
}: SafetyThresholdsCardProps) {
  const locale = useLocale();
  const tThresh = useTranslations('thresholds');
  const tRead = useTranslations('readings');
  const tCommon = useTranslations('common');
  const unitM = tCommon('unitMeters');

  const scaleMax = Math.max(criticalM > 0 ? criticalM * 1.12 : 10, waterLevel ?? 0, 1);
  const toPct = (val: number) => Math.min(100, Math.max(0, (val / scaleMax) * 100));

  const fillPct = waterLevel !== null ? Math.min(100, Math.max(2, toPct(waterLevel))) : 0;
  const minorPct = minorM > 0 ? toPct(minorM) : null;
  const majorPct = majorM > 0 ? toPct(majorM) : null;
  const criticalPct = criticalM > 0 ? toPct(criticalM) : null;

  const plainSummary = (() => {
    if (waterLevel === null) return null;
    if (criticalM > 0 && waterLevel >= criticalM) {
      return { text: tThresh('plainAboveCritical'), tone: 'text-[#991B1B] bg-[#FDF2F2] border-[#FECACA]' };
    }
    if (majorM > 0 && waterLevel >= majorM) {
      return { text: tThresh('plainAboveMajor'), tone: 'text-[#9A3412] bg-[#FFF5EB] border-[#FED7AA]' };
    }
    if (minorM > 0 && waterLevel >= minorM) {
      return { text: tThresh('plainAboveMinor'), tone: 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]' };
    }
    if (minorM > 0) {
      const diff = formatDecimal(minorM - waterLevel, locale, 2);
      return { text: tThresh('plainBelowMinor', { diff }), tone: 'text-[#166534] bg-[#F0F7F4] border-[#B7DEC9]' };
    }
    return null;
  })();

  return (
    <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-[#0B2340] flex items-center gap-2 min-w-0">
          <i className="fas fa-sliders-h text-[#087985] shrink-0" aria-hidden="true" />
          <span className="truncate">{tThresh('sectionTitle', { target: targetLabel })}</span>
        </h2>
        {waterLevel !== null && (
          <span className="px-2.5 py-0.5 rounded-full bg-[#F0F9FA] border border-[#CBE3EA] text-xs font-bold text-[#087985] tabular-nums">
            {tRead('currentLabel', { value: formatDecimal(waterLevel, locale, 2) })}
          </span>
        )}
      </div>

      {hasStationData ? (
        <div className="space-y-4">
          {plainSummary && (
            <div className={`px-3 py-2 rounded-xl border text-xs font-medium ${plainSummary.tone}`}>
              {plainSummary.text}
            </div>
          )}

          {/* Horizontal Progress Bar with Distinct Threshold Markers */}
          <div className="space-y-2 pt-1">
            <div className="relative w-full h-3.5 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] overflow-visible">
              {/* Filled current level */}
              <div
                className={`h-full rounded-full transition-all duration-700 ${statusBarClass}`}
                style={{ width: `${fillPct}%` }}
              />

              {/* Minor marker */}
              {minorPct !== null && (
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-[#D97706] z-10"
                  style={{ left: `${minorPct}%` }}
                  title={`${tThresh('minorFlood')}: ${formatDecimal(minorM, locale, 2)} ${unitM}`}
                >
                  <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#D97706] border border-white" />
                </div>
              )}

              {/* Major marker */}
              {majorPct !== null && (
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-[#EA580C] z-10"
                  style={{ left: `${majorPct}%` }}
                  title={`${tThresh('majorFlood')}: ${formatDecimal(majorM, locale, 2)} ${unitM}`}
                >
                  <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#EA580C] border border-white" />
                </div>
              )}

              {/* Critical marker */}
              {criticalPct !== null && (
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-[#C82333] z-10"
                  style={{ left: `${criticalPct}%` }}
                  title={`${tThresh('criticalLevel')}: ${formatDecimal(criticalM, locale, 2)} ${unitM}`}
                >
                  <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#C82333] border border-white" />
                </div>
              )}
            </div>

            <div className="flex justify-between text-[11px] font-medium text-[#64748B]">
              <span>{tThresh('baseline')}</span>
              <span>{tThresh('criticalCap', { value: formatDecimal(criticalM, locale, 2) })}</span>
            </div>
          </div>

          {/* 3 Threshold Reference Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-[#92400E] uppercase tracking-wide">
                  {tThresh('minorFlood')}
                </span>
                <span className="w-2 h-2 rounded-full bg-[#D97706]" aria-hidden="true" />
              </div>
              <div className="text-base font-extrabold text-[#B45309] mt-1 tabular-nums">
                {formatDecimal(minorM, locale, 2)} {unitM}
              </div>
              <p className="text-[11px] text-[#92400E]/80 mt-0.5">{tThresh('minorExplain')}</p>
            </div>

            <div className="bg-[#FFF5EB] border border-[#FED7AA] rounded-xl p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-[#9A3412] uppercase tracking-wide">
                  {tThresh('majorFlood')}
                </span>
                <span className="w-2 h-2 rounded-full bg-[#EA580C]" aria-hidden="true" />
              </div>
              <div className="text-base font-extrabold text-[#C2410C] mt-1 tabular-nums">
                {formatDecimal(majorM, locale, 2)} {unitM}
              </div>
              <p className="text-[11px] text-[#9A3412]/80 mt-0.5">{tThresh('majorExplain')}</p>
            </div>

            <div className="bg-[#FDF2F2] border border-[#FECACA] rounded-xl p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-[#7F1D1D] uppercase tracking-wide">
                  {tThresh('criticalLevel')}
                </span>
                <span className="w-2 h-2 rounded-full bg-[#C82333]" aria-hidden="true" />
              </div>
              <div className="text-base font-extrabold text-[#B91C1C] mt-1 tabular-nums">
                {formatDecimal(criticalM, locale, 2)} {unitM}
              </div>
              <p className="text-[11px] text-[#7F1D1D]/80 mt-0.5">{tThresh('criticalExplain')}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-xs text-[#64748B]">
          {!hasStations && !riverLoading
            ? tThresh('noStationsForRiver', { river: riverName })
            : tThresh('selectZoneHint', { river: riverName })}
        </div>
      )}
    </section>
  );
}
