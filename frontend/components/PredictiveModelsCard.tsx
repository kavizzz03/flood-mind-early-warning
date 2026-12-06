'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { ForecastDay } from '@/lib/types';
import { formatDecimal, formatShortDate } from '@/i18n/format';

interface Props {
  titleLabel: string;
  forecast: ForecastDay[];
}

function getWeatherMeta(rainMm: number) {
  if (rainMm >= 50) {
    return {
      icon: 'fa-cloud-showers-heavy',
      iconColor: 'text-[#B45309]',
      iconBg: 'bg-[#FEF3C7]',
      labelKey: 'rainHeavy' as const,
      cardClass: 'bg-[#FFFBEB] border-[#FCD34D]',
      valueColor: 'text-[#B45309]',
    };
  }
  if (rainMm >= 15) {
    return {
      icon: 'fa-cloud-rain',
      iconColor: 'text-[#087985]',
      iconBg: 'bg-[#E0F2FE]',
      labelKey: 'rainModerate' as const,
      cardClass: 'bg-[#F8FAFC] border-[#CBD5E1]',
      valueColor: 'text-[#087985]',
    };
  }
  if (rainMm > 1) {
    return {
      icon: 'fa-cloud-sun-rain',
      iconColor: 'text-[#087985]',
      iconBg: 'bg-[#E6F4F7]',
      labelKey: 'rainLight' as const,
      cardClass: 'bg-[#F8FAFC] border-[#E2E8F0]',
      valueColor: 'text-[#0B2340]',
    };
  }
  return {
    icon: 'fa-sun',
    iconColor: 'text-[#D97706]',
    iconBg: 'bg-[#FEF9C3]',
    labelKey: 'rainDry' as const,
    cardClass: 'bg-[#F8FAFC] border-[#E2E8F0]',
    valueColor: 'text-[#0B2340]',
  };
}

export default function PredictiveModelsCard({ titleLabel, forecast }: Props) {
  const locale = useLocale();
  const t = useTranslations('forecast');
  const tCommon = useTranslations('common');

  return (
    <section className="rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <i className="fas fa-cloud-sun-rain text-[#087985] text-sm shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[#0B2340] break-words">
            {t('cardTitle', { target: titleLabel })}
          </h2>
        </div>
        <span className="text-[11px] font-medium text-[#64748B]">{t('cardSubtitle')}</span>
      </div>

      {forecast.length > 0 ? (
        <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 -mx-1 px-1 sm:grid sm:grid-cols-4 sm:overflow-visible sm:mx-0 sm:px-0 sm:pb-0">
          {forecast.map((d, idx) => {
            const rain = Number(d.expected_rainfall_mm);
            const temp = Number(d.expected_temp_c);
            const hum = Number(d.expected_humidity);
            const meta = getWeatherMeta(Number.isFinite(rain) ? rain : 0);

            return (
              <div
                key={`${d.forecast_date}-${idx}`}
                className={`min-w-[144px] sm:min-w-0 snap-start shrink-0 rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition ${meta.cardClass}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0B2340]">
                    {formatShortDate(d.forecast_date, locale)}
                  </span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${meta.iconBg}`}>
                    <i className={`fas ${meta.icon} text-xs ${meta.iconColor}`} aria-hidden="true" />
                  </span>
                </div>

                <div>
                  <div className={`text-lg font-extrabold leading-tight tabular-nums ${meta.valueColor}`}>
                    {formatDecimal(rain, locale, 1)}{' '}
                    <span className="text-xs font-semibold text-[#64748B]">{tCommon('unitMillimeters')}</span>
                  </div>
                  <div className="text-[11px] font-medium text-[#475569] mt-0.5">
                    {t(meta.labelKey)}
                  </div>
                </div>

                <div className="pt-2 border-t border-black/5 flex items-center justify-between text-[11px] text-[#475569] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <i className="fas fa-temperature-half text-[10px] text-[#D97706]" aria-hidden="true" />
                    {Number.isFinite(temp) ? formatDecimal(temp, locale, 0) : String(d.expected_temp_c)}
                    {tCommon('unitCelsius')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <i className="fas fa-droplet text-[10px] text-[#087985]" aria-hidden="true" />
                    {Number.isFinite(hum) ? Math.round(hum) : String(d.expected_humidity)}
                    {tCommon('unitPercent')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-xs text-[#64748B]">
          {t('noForecast', { target: titleLabel })}
        </div>
      )}
    </section>
  );
}
