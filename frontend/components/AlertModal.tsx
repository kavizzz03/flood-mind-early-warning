'use client';

import { useEffect, useId, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { formatDecimal, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';

export interface FloodAlert {
  severity: 'critical' | 'major' | 'minor' | 'alert';
  stationName: string;
  level: number;
  threshold: number;
  minorThreshold?: number;
  majorThreshold?: number;
  criticalThreshold?: number;
  recordedAt?: string | null;
  stationId?: number | null;
  riverId?: string;
}

interface Current {
  scaled_depth_meters: string | null;
  alert_flood_m?: string | null;
  minor_flood_m: string;
  major_flood_m: string;
  critical_flood_m: string;
  station_name: string | null;
  recorded_at?: string | null;
  station_id?: number | null;
}

export function evaluateAlert(c: Current, riverId?: string): FloodAlert | null {
  const level = parseFloat(c.scaled_depth_meters ?? '') || 0;
  const alertLvl = c.alert_flood_m ? parseFloat(c.alert_flood_m) || Infinity : Infinity;
  const minor = parseFloat(c.minor_flood_m) || Infinity;
  const major = parseFloat(c.major_flood_m) || Infinity;
  const critical = parseFloat(c.critical_flood_m) || Infinity;
  const stationName = c.station_name || '';

  const shared = {
    stationName,
    level,
    minorThreshold: Number.isFinite(minor) ? minor : undefined,
    majorThreshold: Number.isFinite(major) ? major : undefined,
    criticalThreshold: Number.isFinite(critical) ? critical : undefined,
    recordedAt: c.recorded_at ?? null,
    stationId: c.station_id ?? null,
    riverId,
  };

  if (level >= critical) return { ...shared, severity: 'critical', threshold: critical };
  if (level >= major) return { ...shared, severity: 'major', threshold: major };
  if (level >= minor) return { ...shared, severity: 'minor', threshold: minor };
  if (level >= alertLvl) return { ...shared, severity: 'alert', threshold: alertLvl };
  return null;
}

interface AlertModalProps {
  alert: FloodAlert;
  onClose: () => void;
  onViewStation?: (alert: FloodAlert) => void;
  queueIndex?: number;
  queueTotal?: number;
}

const SEVERITY_STYLES: Record<
  FloodAlert['severity'],
  {
    accentBar: string;
    iconBox: string;
    badge: string;
    title: string;
    barFill: string;
    deltaText: string;
  }
> = {
  critical: {
    accentBar: 'bg-[#C82333]',
    iconBox: 'bg-[#FDF2F2] border-[#E5989B] text-[#C82333]',
    badge: 'bg-[#FDF2F2] border-[#E5989B] text-[#991B1B]',
    title: 'text-[#991B1B]',
    barFill: 'bg-[#C82333]',
    deltaText: 'text-[#991B1B]',
  },
  major: {
    accentBar: 'bg-[#EA580C]',
    iconBox: 'bg-[#FFF5EB] border-[#F5B076] text-[#EA580C]',
    badge: 'bg-[#FFF5EB] border-[#F5B076] text-[#9A3412]',
    title: 'text-[#9A3412]',
    barFill: 'bg-[#EA580C]',
    deltaText: 'text-[#9A3412]',
  },
  alert: {
    accentBar: 'bg-[#EA580C]',
    iconBox: 'bg-[#FFF5EB] border-[#F5B076] text-[#EA580C]',
    badge: 'bg-[#FFF5EB] border-[#F5B076] text-[#9A3412]',
    title: 'text-[#9A3412]',
    barFill: 'bg-[#EA580C]',
    deltaText: 'text-[#9A3412]',
  },
  minor: {
    accentBar: 'bg-[#EAB308]',
    iconBox: 'bg-[#FFFBEB] border-[#FCD34D] text-[#D97706]',
    badge: 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]',
    title: 'text-[#92400E]',
    barFill: 'bg-[#D97706]',
    deltaText: 'text-[#92400E]',
  },
};

export default function AlertModal({
  alert,
  onClose,
  onViewStation,
  queueIndex = 1,
  queueTotal = 1,
}: AlertModalProps) {
  const locale = useLocale();
  const tAlerts = useTranslations('alerts');
  const tKit = useTranslations('emergencyKit');
  const tCommon = useTranslations('common');

  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const ackButtonRef = useRef<HTMLButtonElement | null>(null);

  const canDismissOutsideOrEsc = alert.severity === 'minor' || alert.severity === 'alert';

  // Focus management, body scroll lock, focus trap, and Esc handling
  useEffect(() => {
    const previousActive = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Focus the Acknowledge button on open
    const focusTimer = window.setTimeout(() => {
      ackButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && canDismissOutsideOrEsc) {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousActive?.focus?.();
    };
  }, [canDismissOutsideOrEsc, onClose]);

  const station = alert.stationName
    ? getLocalizedStationName(alert.stationName, locale)
    : tCommon('unknownStation');

  const levelStr = formatDecimal(alert.level, locale, 2);
  const thresholdStr = formatDecimal(alert.threshold, locale, 2);
  const delta = Math.max(0, alert.level - alert.threshold);
  const deltaStr = formatDecimal(delta, locale, 2);
  const unitM = tCommon('unitMeters');

  const timeLabel = (() => {
    if (!alert.recordedAt) return null;
    const iso = alert.recordedAt.includes('T') ? alert.recordedAt : alert.recordedAt.replace(' ', 'T');
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) ? formatTimeHHMM(d, locale) : null;
  })();

  const styles = SEVERITY_STYLES[alert.severity];

  const badgeLabel =
    alert.severity === 'critical'
      ? tAlerts('badgeCritical')
      : alert.severity === 'major'
        ? tAlerts('badgeMajor')
        : alert.severity === 'minor'
          ? tAlerts('badgeMinor')
          : tAlerts('badgeAlert');

  const title =
    alert.severity === 'critical'
      ? tAlerts('modalCriticalTitle')
      : alert.severity === 'major'
        ? tAlerts('modalMajorTitle')
        : alert.severity === 'minor'
          ? tAlerts('modalMinorTitle')
          : tAlerts('modalAlertTitle');

  const shortDescription =
    alert.severity === 'critical'
      ? tAlerts('modalCriticalShort', { station })
      : alert.severity === 'major'
        ? tAlerts('modalMajorShort', { station })
        : alert.severity === 'minor'
          ? tAlerts('modalMinorShort', { station })
          : tAlerts('modalAlertShort', { station });

  const actionText =
    alert.severity === 'critical'
      ? tAlerts('modalCriticalAction')
      : alert.severity === 'major'
        ? tAlerts('modalMajorAction')
        : alert.severity === 'minor'
          ? tAlerts('modalMinorAction')
          : tAlerts('modalAlertAction');

  const actionBullets = actionText
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Progress bar scale against minor / major / critical thresholds
  const maxScale = Math.max(
    alert.criticalThreshold ?? 0,
    alert.majorThreshold ?? 0,
    alert.minorThreshold ?? 0,
    alert.threshold * 1.25,
    alert.level * 1.05,
    1
  );
  const levelPct = Math.min(100, Math.max(4, (alert.level / maxScale) * 100));
  const minorPct = alert.minorThreshold ? Math.min(98, (alert.minorThreshold / maxScale) * 100) : null;
  const majorPct = alert.majorThreshold ? Math.min(98, (alert.majorThreshold / maxScale) * 100) : null;
  const criticalPct = alert.criticalThreshold ? Math.min(98, (alert.criticalThreshold / maxScale) * 100) : null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center px-2 sm:px-4 pt-4 pb-0 sm:py-4 bg-slate-900/55 backdrop-blur-[6px] fm-alert-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && canDismissOutsideOrEsc) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        className="w-full sm:w-[min(520px,calc(100%-32px))] max-h-[85dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden rounded-t-[20px] rounded-b-none sm:rounded-[20px] bg-white border border-[#E6E1D6] shadow-2xl text-[#111827] fm-alert-panel"
      >
        {/* Top 4px Severity Accent Bar */}
        <div className={`h-1 w-full shrink-0 ${styles.accentBar}`} aria-hidden="true" />

        {/* Mobile Bottom-Sheet Drag Handle */}
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center shrink-0" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-[#D1D5DB]" />
        </div>

        {/* Fixed Header */}
        <header className="px-4 pt-3 pb-3 sm:px-6 sm:pt-5 sm:pb-3.5 border-b border-[#F1EDE4] shrink-0">
          <div className="flex items-start gap-3 sm:gap-3.5">
            <div
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center shrink-0 text-lg sm:text-xl ${styles.iconBox}`}
              aria-hidden="true"
            >
              <i className="fas fa-exclamation-triangle" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${styles.badge}`}
                >
                  {badgeLabel}
                </span>
                {queueTotal > 1 && (
                  <span className="text-[11px] font-medium text-[#6B7280] tabular-nums">
                    {tAlerts('queueIndicator', { current: queueIndex, total: queueTotal })}
                  </span>
                )}
              </div>
              <h3
                id={titleId}
                className={`text-[18px] sm:text-lg font-extrabold leading-snug break-words ${styles.title}`}
              >
                {title}
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5 truncate">
                {station}
                {timeLabel ? ` · ${timeLabel}` : ''}
              </p>
            </div>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-6 sm:py-4 space-y-3.5">
          {/* Level Readout Block */}
          <div className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-3 sm:p-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#111827] tabular-nums">
                  {levelStr} {unitM}
                </span>
              </div>
              <span className="text-xs font-medium text-[#4B5563]">
                {tAlerts('thresholdLabel', { severity: badgeLabel, threshold: thresholdStr })}
              </span>
            </div>

            {/* Thin progress bar with threshold markers */}
            <div className="relative mt-2.5 h-2 rounded-full bg-[#E6E1D6] overflow-hidden" aria-hidden="true">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${styles.barFill}`}
                style={{ width: `${levelPct}%` }}
              />
              {minorPct !== null && (
                <span
                  className="absolute inset-y-0 w-0.5 bg-[#D97706]/80"
                  style={{ left: `${minorPct}%` }}
                />
              )}
              {majorPct !== null && (
                <span
                  className="absolute inset-y-0 w-0.5 bg-[#EA580C]/80"
                  style={{ left: `${majorPct}%` }}
                />
              )}
              {criticalPct !== null && (
                <span
                  className="absolute inset-y-0 w-0.5 bg-[#991B1B]/85"
                  style={{ left: `${criticalPct}%` }}
                />
              )}
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
              <span className={`font-semibold tabular-nums ${styles.deltaText}`}>
                {delta > 0 ? tAlerts('aboveThreshold', { delta: deltaStr }) : tAlerts('atThreshold')}
              </span>
            </div>
          </div>

          <p id={descId} className="text-[14px] text-[#374151] leading-relaxed">
            {shortDescription}
          </p>

          {/* Recommended Actions */}
          <div className="bg-[#FAF8F4] p-3 sm:p-3.5 rounded-xl border border-[#E6E1D6]">
            <div className="flex items-center gap-2 text-xs font-bold text-[#111827] mb-1.5">
              <i className="fas fa-shield-halved text-[#0E5A64]" aria-hidden="true" />
              <span>{tKit('recommendedActions')}</span>
            </div>
            <ul className="space-y-1 text-[13px] sm:text-xs text-[#374151] leading-relaxed list-disc pl-4">
              {actionBullets.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>

          {/* Emergency Contacts */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[#6B7280]">
              {tKit('emergencyContacts')}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <a
                href="tel:1990"
                className="min-h-[44px] px-2 py-2 rounded-xl bg-[#F0F7F4] hover:bg-[#E1EFE8] border border-[#B7DEC9] text-[#14532D] flex flex-col items-center justify-center text-center gap-0.5 transition"
              >
                <span className="font-mono text-xs font-bold inline-flex items-center gap-1">
                  <i className="fas fa-phone-alt text-[10px]" aria-hidden="true" /> 1990
                </span>
                <span className="text-[11px] font-medium leading-tight break-words w-full">
                  {tKit('labelSuwasariya')}
                </span>
              </a>
              <a
                href="tel:117"
                className="min-h-[44px] px-2 py-2 rounded-xl bg-[#FDF2F2] hover:bg-[#FCE4E4] border border-[#E5989B] text-[#991B1B] flex flex-col items-center justify-center text-center gap-0.5 transition"
              >
                <span className="font-mono text-xs font-bold inline-flex items-center gap-1">
                  <i className="fas fa-phone-alt text-[10px]" aria-hidden="true" /> 117
                </span>
                <span className="text-[11px] font-medium leading-tight break-words w-full">
                  {tKit('labelDmc')}
                </span>
              </a>
              <a
                href="tel:119"
                className="min-h-[44px] px-2 py-2 rounded-xl bg-[#F5F2EB] hover:bg-[#EAE4D7] border border-[#DDD7C9] text-[#111827] flex flex-col items-center justify-center text-center gap-0.5 transition"
              >
                <span className="font-mono text-xs font-bold inline-flex items-center gap-1">
                  <i className="fas fa-phone-alt text-[10px]" aria-hidden="true" /> 119
                </span>
                <span className="text-[11px] font-medium leading-tight break-words w-full">
                  {tKit('labelPolice')}
                </span>
              </a>
              <a
                href="tel:110"
                className="min-h-[44px] px-2 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FCD34D] text-[#92400E] flex flex-col items-center justify-center text-center gap-0.5 transition"
              >
                <span className="font-mono text-xs font-bold inline-flex items-center gap-1">
                  <i className="fas fa-phone-alt text-[10px]" aria-hidden="true" /> 110
                </span>
                <span className="text-[11px] font-medium leading-tight break-words w-full">
                  {tKit('labelFire')}
                </span>
              </a>
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <footer className="px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] sm:px-6 sm:py-4 border-t border-[#F1EDE4] bg-white shrink-0 space-y-1.5">
          <button
            ref={ackButtonRef}
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] bg-[#0E5A64] hover:bg-[#0B4A53] text-xs font-bold py-2.5 px-4 rounded-xl text-white transition-colors cursor-pointer tracking-wider uppercase flex items-center justify-center gap-1.5"
          >
            <i className="fas fa-check-circle" aria-hidden="true" />
            <span>{tKit('acknowledgeClose')}</span>
          </button>
          {onViewStation && (
            <button
              type="button"
              onClick={() => onViewStation(alert)}
              className="w-full min-h-[44px] text-xs font-semibold text-[#0E5A64] hover:text-[#0B4A53] hover:bg-[#F0F8FA] rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span>{tKit('viewStation')}</span>
              <i className="fas fa-arrow-right text-[11px]" aria-hidden="true" />
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
