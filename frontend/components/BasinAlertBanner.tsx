'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { StationInfo } from '@/lib/types';
import { formatDecimal, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';

interface BasinAlertBannerProps {
  riverName: string;
  stations: StationInfo[];
  assignedStationId: number | null;
  loading?: boolean;
  refreshFailed?: boolean;
  lastUpdatedLabel?: string;
  onSeeBasin?: () => void;
}

type Severity = 'critical' | 'major' | 'minor';

const STALE_THRESHOLD_MS = 6 * 60 * 60 * 1000; // 6 hours

function parseRecordedMs(recordedAt: string | null | undefined): number | null {
  if (!recordedAt) return null;
  const iso = recordedAt.includes('T') ? recordedAt : recordedAt.replace(' ', 'T');
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function getStationSeverity(st: StationInfo): {
  severity: Severity;
  level: number;
  threshold: number;
} | null {
  const level = parseFloat(st.current_water_level);
  const minor = parseFloat(st.minor_flood_m);
  const major = parseFloat(st.major_flood_m);
  const critical = parseFloat(st.critical_flood_m);
  if (!Number.isFinite(level)) return null;
  if (Number.isFinite(critical) && critical > 0 && level >= critical) {
    return { severity: 'critical', level, threshold: critical };
  }
  if (Number.isFinite(major) && major > 0 && level >= major) {
    return { severity: 'major', level, threshold: major };
  }
  if (Number.isFinite(minor) && minor > 0 && level >= minor) {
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
  refreshFailed = false,
  lastUpdatedLabel = '',
  onSeeBasin,
}: BasinAlertBannerProps) {
  const locale = useLocale();
  const t = useTranslations('thresholds');
  const tRead = useTranslations('readings');
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const initTimer = window.setTimeout(() => setNowMs(Date.now()), 0);
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(id);
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3.5 text-xs text-[#64748B] flex items-center gap-3 animate-pulse">
        <span className="w-8 h-8 rounded-xl bg-[#F1F5F9] shrink-0" aria-hidden="true" />
        <span>{t('bannerChecking', { river: riverName })}</span>
      </div>
    );
  }

  if (stations.length === 0) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-[13px] text-[#334155]"
      >
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#E2E8F0] text-[#475569] flex items-center justify-center shrink-0">
            <i className="fas fa-tower-broadcast text-sm" aria-hidden="true" />
          </span>
          <div>
            <p className="font-bold text-[#0B2340]">{tRead('statusNoStations')}</p>
            <p className="text-xs text-[#475569] mt-0.5">{t('bannerNoStations', { river: riverName })}</p>
          </div>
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

  let missingReadingsCount = 0;
  let newestRecordedMs: number | null = null;

  for (const st of stations) {
    const level = parseFloat(st.current_water_level);
    if (!Number.isFinite(level)) {
      missingReadingsCount += 1;
    }
    const recMs = parseRecordedMs(st.recorded_at);
    if (recMs !== null && (newestRecordedMs === null || recMs > newestRecordedMs)) {
      newestRecordedMs = recMs;
    }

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

  // Active flood warning always takes priority so users are alerted immediately
  if (topAlert) {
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
            iconBox: 'bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]',
            icon: 'fa-circle-exclamation',
            badge: 'bg-[#B91C1C] text-white',
            link: 'text-[#7F1D1D]',
          }
        : severity === 'major'
          ? {
              wrap: 'border-[#F5B076] bg-[#FFF5EB] text-[#9A3412]',
              iconBox: 'bg-[#FFEDD5] text-[#C2410C] border border-[#FED7AA]',
              icon: 'fa-triangle-exclamation',
              badge: 'bg-[#EA580C] text-white',
              link: 'text-[#9A3412]',
            }
          : {
              wrap: 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]',
              iconBox: 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]',
              icon: 'fa-triangle-exclamation',
              badge: 'bg-[#D97706] text-white',
              link: 'text-[#92400E]',
            };

    return (
      <div
        role="status"
        className={`rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-[13px] shadow-[0_1px_3px_rgba(11,35,64,0.04)] ${styles.wrap}`}
      >
        <div className="flex items-start gap-3 leading-snug">
          <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${styles.iconBox}`}>
            <i className={`fas ${styles.icon} text-base`} aria-hidden="true" />
          </span>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${styles.badge}`}>
                {severityLabel}
              </span>
              <strong className="font-bold">
                {t('bannerAlertHeadline', { severity: severityLabel, station: shortName, id: station.id })}
              </strong>
            </div>
            <p className="text-xs opacity-95">
              {t('bannerAlertDetail', {
                level: formatDecimal(level, locale, 2),
                threshold: formatDecimal(threshold, locale, 2),
                severity: severityLabel,
                relation: relationText,
              })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:shrink-0 pl-12 sm:pl-0">
          {lastUpdatedLabel && (
            <span className="text-[11px] font-medium opacity-80 whitespace-nowrap">
              {t('bannerLastUpdated', { time: lastUpdatedLabel })}
            </span>
          )}
          {onSeeBasin && (
            <button
              type="button"
              onClick={onSeeBasin}
              className={`font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer whitespace-nowrap ${styles.link}`}
            >
              {t('seeWholeBasin')}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Never show "Normal" if monitoring is interrupted, incomplete, or stale
  const isAllMissing = missingReadingsCount === stations.length;
  const isIncomplete = missingReadingsCount > 0 && missingReadingsCount < stations.length;
  const isStale =
    nowMs !== null && newestRecordedMs !== null && nowMs - newestRecordedMs > STALE_THRESHOLD_MS;

  if (refreshFailed) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-[13px] text-[#92400E]"
      >
        <div className="flex items-start sm:items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
            <i className="fas fa-triangle-exclamation text-sm" aria-hidden="true" />
          </span>
          <div>
            <p className="font-bold">{t('bannerInterruptedTitle')}</p>
            <p className="text-xs opacity-90 mt-0.5">{t('bannerInterruptedDetail', { river: riverName })}</p>
          </div>
        </div>
        {lastUpdatedLabel && (
          <span className="text-[11px] font-medium opacity-80 whitespace-nowrap pl-12 sm:pl-0">
            {t('bannerLastUpdated', { time: lastUpdatedLabel })}
          </span>
        )}
      </div>
    );
  }

  if (isAllMissing) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-[13px] text-[#334155]"
      >
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#E2E8F0] text-[#475569] flex items-center justify-center shrink-0">
            <i className="fas fa-circle-info text-sm" aria-hidden="true" />
          </span>
          <div>
            <p className="font-bold text-[#0B2340]">{tRead('statusAwaiting')}</p>
            <p className="text-xs text-[#475569] mt-0.5">{t('bannerNoStations', { river: riverName })}</p>
          </div>
        </div>
      </div>
    );
  }

  if (isIncomplete) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-[13px] text-[#334155]"
      >
        <div className="flex items-start sm:items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#E2E8F0] text-[#475569] flex items-center justify-center shrink-0">
            <i className="fas fa-circle-info text-sm" aria-hidden="true" />
          </span>
          <div>
            <p className="font-bold text-[#0B2340]">{t('bannerIncompleteTitle')}</p>
            <p className="text-xs text-[#475569] mt-0.5">
              {t('bannerIncompleteDetail', {
                river: riverName,
                missing: missingReadingsCount,
                total: stations.length,
              })}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:shrink-0 pl-12 sm:pl-0">
          {lastUpdatedLabel && (
            <span className="text-[11px] font-medium text-[#64748B] whitespace-nowrap">
              {t('bannerLastUpdated', { time: lastUpdatedLabel })}
            </span>
          )}
          {onSeeBasin && (
            <button
              type="button"
              onClick={onSeeBasin}
              className="font-semibold text-[#087985] underline underline-offset-2 hover:opacity-80 cursor-pointer whitespace-nowrap"
            >
              {t('seeWholeBasin')}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isStale && newestRecordedMs !== null) {
    const staleTime = formatTimeHHMM(new Date(newestRecordedMs), locale);
    return (
      <div
        role="status"
        className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-[13px] text-[#92400E]"
      >
        <div className="flex items-start sm:items-center gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
            <i className="fas fa-clock text-sm" aria-hidden="true" />
          </span>
          <div>
            <p className="font-bold">{t('bannerStaleTitle')}</p>
            <p className="text-xs opacity-90 mt-0.5">
              {t('bannerStaleDetail', { river: riverName, time: staleTime })}
            </p>
          </div>
        </div>
        {onSeeBasin && (
          <button
            type="button"
            onClick={onSeeBasin}
            className="font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer whitespace-nowrap pl-12 sm:pl-0"
          >
            {t('seeWholeBasin')}
          </button>
        )}
      </div>
    );
  }

  // Calm, reassuring Normal Conditions banner
  return (
    <div
      role="status"
      className="rounded-2xl border border-[#B7DEC9] bg-[#F0F7F4] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-[13px] text-[#14532D]"
    >
      <div className="flex items-start sm:items-center gap-3">
        <span className="w-9 h-9 rounded-xl bg-white/80 border border-[#B7DEC9] text-[#15803D] flex items-center justify-center shrink-0">
          <i className="fas fa-shield-halved text-sm" aria-hidden="true" />
        </span>
        <div>
          <p className="font-bold text-[#14532D]">{t('bannerNormalTitle')}</p>
          <p className="text-xs text-[#166534] mt-0.5">
            {t('bannerNormal', { river: riverName, count: stations.length })}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 sm:shrink-0 pl-12 sm:pl-0">
        {lastUpdatedLabel && (
          <span className="text-[11px] font-medium text-[#166534]/80 whitespace-nowrap">
            {t('bannerLastUpdated', { time: lastUpdatedLabel })}
          </span>
        )}
        {onSeeBasin && (
          <button
            type="button"
            onClick={onSeeBasin}
            className="font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer whitespace-nowrap"
          >
            {t('seeWholeBasin')}
          </button>
        )}
      </div>
    </div>
  );
}
