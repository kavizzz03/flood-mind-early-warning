'use client';

import { useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import { useLocale, useTranslations } from 'next-intl';
import '@/lib/chart';
import type { ForecastDay } from '@/lib/types';
import { formatDecimal, formatShortDate } from '@/i18n/format';

type ForecastMetric = 'rainfall' | 'temperature' | 'humidity';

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
  const tRead = useTranslations('readings');
  const tCommon = useTranslations('common');
  const [metric, setMetric] = useState<ForecastMetric>('rainfall');

  const labels = forecast.map((d) => formatShortDate(d.forecast_date, locale));
  const rainValues = forecast.map((d) => {
    const v = Number(d.expected_rainfall_mm);
    return Number.isFinite(v) ? v : 0;
  });
  const tempValues = forecast.map((d) => {
    const v = Number(d.expected_temp_c);
    return Number.isFinite(v) ? v : 0;
  });
  const humValues = forecast.map((d) => {
    const v = Number(d.expected_humidity);
    return Number.isFinite(v) ? v : 0;
  });

  const metricTabs: Array<{ id: ForecastMetric; label: string }> = [
    { id: 'rainfall', label: tRead('rainfall') },
    { id: 'temperature', label: tRead('tempShort') },
    { id: 'humidity', label: tRead('humidity') },
  ];

  return (
    <section className="fm-card rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[#E6F4F7] border border-[#CBE3EA] text-[#087985] flex items-center justify-center shrink-0">
            <i className="fas fa-cloud-sun-rain text-xs" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#0B2340] break-words leading-snug">
              {t('cardTitle', { target: titleLabel })}
            </h2>
            <p className="text-[11px] font-medium text-[#64748B]">{t('cardSubtitle')}</p>
          </div>
        </div>

        {forecast.length > 0 && (
          <div className="inline-flex items-center rounded-full bg-[#F4FAFC] border border-[#DCE9EE] p-0.5 text-[11px] font-semibold">
            {metricTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMetric(tab.id)}
                className={`px-2.5 py-1 rounded-full transition cursor-pointer ${
                  metric === tab.id
                    ? 'bg-[#087985] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#0B2340]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {forecast.length > 0 ? (
        <div className="space-y-3">
          {/* Interactive 4-Day Trend Mini Chart */}
          <div className="h-[118px] w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2">
            {metric === 'rainfall' ? (
              <Bar
                key={`pm-rain-${locale}-${labels.join(',')}`}
                data={{
                  labels,
                  datasets: [
                    {
                      label: `${tRead('rainfall')} (${tCommon('unitMillimeters')})`,
                      data: rainValues,
                      backgroundColor: rainValues.map((v) =>
                        v >= 50 ? '#D97706' : v >= 15 ? '#087985' : '#18B6D2'
                      ),
                      borderRadius: 6,
                      maxBarThickness: 34,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  animation: { duration: 350 },
                  plugins: { legend: { display: false } },
                  scales: {
                    x: { grid: { display: false }, ticks: { color: '#64748B', font: { size: 10, weight: 'bold' } } },
                    y: { beginAtZero: true, grid: { color: 'rgba(11,35,64,0.05)' }, ticks: { color: '#64748B', font: { size: 9 }, maxTicksLimit: 4 } },
                  },
                }}
              />
            ) : (
              <Line
                key={`pm-${metric}-${locale}-${labels.join(',')}`}
                data={{
                  labels,
                  datasets: [
                    {
                      label:
                        metric === 'temperature'
                          ? `${tRead('temperature')} (${tCommon('unitCelsius')})`
                          : `${tRead('humidity')} (${tCommon('unitPercent')})`,
                      data: metric === 'temperature' ? tempValues : humValues,
                      borderColor: metric === 'temperature' ? '#D97706' : '#087985',
                      backgroundColor:
                        metric === 'temperature'
                          ? 'rgba(217, 119, 6, 0.12)'
                          : 'rgba(8, 121, 133, 0.12)',
                      borderWidth: 2.2,
                      pointRadius: 3.5,
                      pointHoverRadius: 5,
                      tension: 0.3,
                      fill: true,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  animation: { duration: 350 },
                  plugins: { legend: { display: false } },
                  scales: {
                    x: { grid: { display: false }, ticks: { color: '#64748B', font: { size: 10, weight: 'bold' } } },
                    y: { beginAtZero: false, grid: { color: 'rgba(11,35,64,0.05)' }, ticks: { color: '#64748B', font: { size: 9 }, maxTicksLimit: 4 } },
                  },
                }}
              />
            )}
          </div>

          <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 -mx-1 px-1 sm:grid sm:grid-cols-4 sm:overflow-visible sm:mx-0 sm:px-0 sm:pb-0">
            {forecast.map((d, idx) => {
              const rain = Number(d.expected_rainfall_mm);
              const temp = Number(d.expected_temp_c);
              const hum = Number(d.expected_humidity);
              const meta = getWeatherMeta(Number.isFinite(rain) ? rain : 0);

              return (
                <div
                  key={`${d.forecast_date}-${idx}`}
                  className={`fm-card-interactive min-w-[144px] sm:min-w-0 snap-start shrink-0 rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${meta.cardClass}`}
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
        </div>
      ) : (
        <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-xs text-[#64748B]">
          {t('noForecast', { target: titleLabel })}
        </div>
      )}
    </section>
  );
}
