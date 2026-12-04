'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { StationInfo } from '@/lib/types';
import { formatDecimal, getLocalizedStationName } from '@/i18n/format';

interface BasinAlertBannerProps {
  riverName: string;
  stations: StationInfo[];
  assignedStationId: number | null;
  loading?: boolean;
  onSeeBasin?: () => void;
}

type Severity = 'critical' | 'major' | 'minor';

function getStationSeverity(st: StationInfo): {
  severity: Severity;
  level: number;
  threshold: number;
} | null {
  const level = parseFloat(st.current_water_level);
  const minor = parseFloat(st.minor_flood_m);
  const major = parseFloat(st.major_flood_m);
  const critical = parseFloat(st.critical_flood_m);
  if (Number.isNaN(level)) return null;
  if (!Number.isNaN(critical) && critical > 0 && level >= critical) {
    return { severity: 'critical', level, threshold: critical };
  }
  if (!Number.isNaN(major) && major > 0 && level >= major) {
    return { severity: 'major', level, threshold: major };
  }
  if (!Number.isNaN(minor) && minor > 0 && level >= minor) {
    return { severity: 'minor', level, threshold: minor };
  }
  return null;
}

const RANK: Record<Severity, number> = { critical: 3, major: 2, minor: 1 };

export default function BasinAlertBanner({
  riverName,
  stations,
  assignedStationId,
  loading = false,
  onSeeBasin,
}: BasinAlertBannerProps) {
  const locale = useLocale();
  const t = useTranslations('thresholds');
  const tRead = useTranslations('readings');

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E6E1D6] bg-white px-4 py-3 text-xs text-[#6B7280] animate-pulse">
        {t('bannerChecking', { river: riverName })}
      </div>
    );
  }

  if (stations.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E6E1D6] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#9CA3AF] shrink-0" />
          <span>{t('bannerNoStations', { river: riverName })}</span>
        </div>
      </div>
    );
  }

  let topAlert: {
    station: StationInfo;
    severity: Severity;
    level: number;
    threshold: number;
  } | null = null;

  for (const st of stations) {
    const res = getStationSeverity(st);
    if (!res) continue;
    if (
      !topAlert ||
      RANK[res.severity] > RANK[topAlert.severity] ||
      (RANK[res.severity] === RANK[topAlert.severity] && res.level - res.threshold > topAlert.level - topAlert.threshold)
    ) {
      topAlert = { station: st, ...res };
    }
  }

  if (!topAlert) {
    return (
      <div className="rounded-2xl border border-[#B7DEC9] bg-[#F0F7F4] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#14532D]">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 shrink-0" />
          <span>{t('bannerNormal', { river: riverName, count: stations.length })}</span>
        </div>
        {onSeeBasin && (
          <button
            type="button"
            onClick={onSeeBasin}
            className="font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer shrink-0"
          >
            {t('seeWholeBasin')}
          </button>
        )}
      </div>
    );
  }

  const { station, severity, level, threshold } = topAlert;
  const shortName = getLocalizedStationName(station.name, locale);
  const severityLabel =
    severity === 'critical'
      ? tRead('statusCriticalShort')
      : severity === 'major'
        ? tRead('statusMajorShort')
        : tRead('statusMinorShort');

  const isOwnStation = assignedStationId !== null && station.id === assignedStationId;
  const relationText = isOwnStation
    ? t('relationOwnStation')
    : assignedStationId !== null
      ? station.id < assignedStationId
        ? t('relationDownstream')
        : t('relationUpstream')
      : t('relationBasinActive', { river: riverName });

  const styles =
    severity === 'critical'
      ? {
          wrap: 'border-[#E5989B] bg-[#FDF2F2] text-[#7F1D1D]',
          dot: 'bg-[#7F1D1D]',
          link: 'text-[#7F1D1D]',
        }
      : severity === 'major'
        ? {
            wrap: 'border-[#F5B076] bg-[#FFF5EB] text-[#9A3412]',
            dot: 'bg-[#C2410C]',
            link: 'text-[#9A3412]',
          }
        : {
            wrap: 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]',
            dot: 'bg-[#D97706]',
            link: 'text-[#92400E]',
          };

  return (
    <div
      role="status"
      className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-[13px] ${styles.wrap}`}
    >
      <div className="flex items-start sm:items-center gap-2.5 leading-snug">
        <span className={`w-2.5 h-2.5 rounded-[3px] shrink-0 mt-1 sm:mt-0 ${styles.dot}`} aria-hidden="true" />
        <p>
          <strong className="font-bold">
            {t('bannerAlertHeadline', { severity: severityLabel, station: shortName, id: station.id })}
          </strong>{' '}
          {t('bannerAlertDetail', {
            level: formatDecimal(level, locale, 2),
            threshold: formatDecimal(threshold, locale, 2),
            severity: severityLabel,
            relation: relationText,
          })}
        </p>
      </div>

      {onSeeBasin && (
        <button
          type="button"
          onClick={onSeeBasin}
          className={`font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer shrink-0 ${styles.link}`}
        >
          {t('seeWholeBasin')}
        </button>
      )}
    </div>
  );
}
