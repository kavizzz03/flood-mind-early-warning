'use client';

import { useLocale, useTranslations } from 'next-intl';
import { formatDecimal, getLocalizedStationName } from '@/i18n/format';

export interface FloodAlert {
  severity: 'critical' | 'major' | 'minor' | 'alert';
  stationName: string;
  level: number;
  threshold: number;
}

interface Current {
  scaled_depth_meters: string | null;
  alert_flood_m?: string | null;
  minor_flood_m: string;
  major_flood_m: string;
  critical_flood_m: string;
  station_name: string | null;
}

export function evaluateAlert(c: Current): FloodAlert | null {
  const level = parseFloat(c.scaled_depth_meters ?? '') || 0;
  const alertLvl = c.alert_flood_m ? parseFloat(c.alert_flood_m) || Infinity : Infinity;
  const minor = parseFloat(c.minor_flood_m) || Infinity;
  const major = parseFloat(c.major_flood_m) || Infinity;
  const critical = parseFloat(c.critical_flood_m) || Infinity;
  const stationName = c.station_name || '';

  if (level >= critical) return { severity: 'critical', stationName, level, threshold: critical };
  if (level >= major) return { severity: 'major', stationName, level, threshold: major };
  if (level >= minor) return { severity: 'minor', stationName, level, threshold: minor };
  if (level >= alertLvl) return { severity: 'alert', stationName, level, threshold: alertLvl };
  return null;
}

export default function AlertModal({ alert, onClose }: { alert: FloodAlert; onClose: () => void }) {
  const locale = useLocale();
  const tAlerts = useTranslations('alerts');
  const tKit = useTranslations('emergencyKit');
  const tCommon = useTranslations('common');

  const station = alert.stationName
    ? getLocalizedStationName(alert.stationName, locale)
    : tCommon('unknownStation');
  const levelStr = formatDecimal(alert.level, locale, 2);
  const thresholdStr = formatDecimal(alert.threshold, locale, 2);

  const title =
    alert.severity === 'critical'
      ? tAlerts('modalCriticalTitle')
      : alert.severity === 'major'
        ? tAlerts('modalMajorTitle')
        : alert.severity === 'minor'
          ? tAlerts('modalMinorTitle')
          : tAlerts('modalAlertTitle');

  const message =
    alert.severity === 'critical'
      ? tAlerts('modalCriticalMessage', { station, threshold: thresholdStr })
      : alert.severity === 'major'
        ? tAlerts('modalMajorMessage', { station, threshold: thresholdStr })
        : alert.severity === 'minor'
          ? tAlerts('modalMinorMessage', { station, threshold: thresholdStr })
          : tAlerts('modalAlertMessage', { station, level: levelStr, threshold: thresholdStr });

  const action =
    alert.severity === 'critical'
      ? tAlerts('modalCriticalAction')
      : alert.severity === 'major'
        ? tAlerts('modalMajorAction')
        : alert.severity === 'minor'
          ? tAlerts('modalMinorAction')
          : tAlerts('modalAlertAction');

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[100dvh] sm:max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white border border-[#E5989B] shadow-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[#111827] animate-fadeIn">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#FDF2F2] border border-[#E5989B] flex items-center justify-center shrink-0 text-xl text-[#C82333]">
            <i className="fas fa-exclamation-triangle" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-extrabold text-[#991B1B] break-words">{title}</h3>
            <p className="text-sm text-[#374151] mt-1 leading-relaxed">{message}</p>
            <div className="mt-3 bg-[#FAF8F4] p-3.5 rounded-xl border border-[#E6E1D6] text-xs text-[#374151] leading-relaxed">
              <strong className="text-[#111827]">{tKit('recommendedActions')}</strong><br />
              <span>{action}</span>
            </div>
            <div className="mt-4 space-y-1.5">
              <p className="text-[10px] font-mono uppercase tracking-wider text-[#6B7280]">{tKit('emergencyContacts')}</p>
              <div className="flex flex-wrap gap-2">
                <a href="tel:1990" className="px-2.5 py-1 rounded-full bg-[#F0F7F4] border border-[#B7DEC9] text-[#14532D] font-mono text-xs font-semibold inline-flex items-center gap-1.5">
                  <i className="fas fa-phone-alt" /> {tKit('contactSuwasariya')}
                </a>
                <a href="tel:117" className="px-2.5 py-1 rounded-full bg-[#FDF2F2] border border-[#E5989B] text-[#991B1B] font-mono text-xs font-semibold inline-flex items-center gap-1.5">
                  <i className="fas fa-phone-alt" /> {tKit('contactDmc')}
                </a>
                <a href="tel:119" className="px-2.5 py-1 rounded-full bg-[#F5F2EB] border border-[#DDD7C9] text-[#111827] font-mono text-xs font-semibold inline-flex items-center gap-1.5">
                  <i className="fas fa-phone-alt" /> {tKit('contactPolice')}
                </a>
                <a href="tel:110" className="px-2.5 py-1 rounded-full bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E] font-mono text-xs font-semibold inline-flex items-center gap-1.5">
                  <i className="fas fa-phone-alt" /> {tKit('contactFire')}
                </a>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full min-h-[44px] bg-[#0E5A64] hover:bg-[#0B4A53] text-xs font-bold py-2.5 px-4 rounded-xl text-white transition-all cursor-pointer tracking-wider uppercase"
            >
              <i className="fas fa-check-circle mr-1" /> {tKit('acknowledgeClose')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
