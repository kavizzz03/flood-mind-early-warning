'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { ForecastDay } from '@/lib/types';
import { formatDecimal, formatShortDate } from '@/i18n/format';

interface Props {
  titleLabel: string;
  forecast: ForecastDay[];
}

export default function PredictiveModelsCard({ titleLabel, forecast }: Props) {
  const locale = useLocale();
  const t = useTranslations('forecast');
  const tCommon = useTranslations('common');

  return (
    <section className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 space-y-3.5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <i className="fas fa-cloud-sun-rain text-[#0E5A64] text-sm shrink-0" />
          <h2 className="text-sm font-bold text-[#111827] break-words">
            {t('cardTitle', { target: titleLabel })}
          </h2>
        </div>
        <span className="text-[11px] font-medium text-[#6B7280]">{t('cardSubtitle')}</span>
      </div>

      {forecast.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {forecast.map((d, idx) => {
            const rain = Number(d.expected_rainfall_mm);
            const temp = Number(d.expected_temp_c);
            const hum = Number(d.expected_humidity);
            const heavy = rain >= 50;
            return (
              <div
                key={`${d.forecast_date}-${idx}`}
                className={`rounded-xl border p-3.5 text-center transition ${
                  heavy ? 'bg-[#FFFBEB] border-[#FCD34D]' : 'bg-[#FAF8F4] border-[#E6E1D6]'
                }`}
              >
                <div className="text-[11px] font-mono font-semibold text-[#4B5563] mb-1">
                  {formatShortDate(d.forecast_date, locale)}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#6B7280]">{t('rainfallVol')}</div>
                <div className={`text-lg font-extrabold font-mono mt-0.5 tabular-nums ${heavy ? 'text-[#B45309]' : 'text-[#0E5A64]'}`}>
                  {formatDecimal(rain, locale, 1)} {tCommon('unitMillimeters')}
                </div>
                <div className="text-[11px] text-[#4B5563] mt-1 font-mono">
                  {t('humidityTemp', {
                    humidity: Number.isFinite(hum) ? Math.round(hum) : String(d.expected_humidity),
                    temp: Number.isFinite(temp) ? formatDecimal(temp, locale, 1) : String(d.expected_temp_c),
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 text-xs text-[#6B7280]">
          {t('noForecast', { target: titleLabel })}
        </div>
      )}
    </section>
  );
}
