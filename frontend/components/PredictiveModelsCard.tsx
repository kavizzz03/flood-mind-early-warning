'use client';

import type { ForecastDay } from '@/lib/types';

interface Props {
  titleLabel: string;
  forecast: ForecastDay[];
}

export default function PredictiveModelsCard({ titleLabel, forecast }: Props) {
  return (
    <section className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 space-y-3.5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <i className="fas fa-cloud-sun-rain text-[#0E5A64] text-sm" />
          <h2 className="text-sm font-bold text-[#111827]">
            4-Day Hydro-Meteorological Forecast ({titleLabel})
          </h2>
        </div>
        <span className="text-[11px] font-medium text-[#6B7280]">Projected rainfall &amp; conditions</span>
      </div>

      {forecast.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {forecast.map((d) => {
            const rain = Number(d.expected_rainfall_mm);
            const heavy = rain >= 50;
            return (
              <div
                key={d.forecast_date}
                className={`rounded-xl border p-3.5 text-center transition ${heavy
                  ? 'bg-[#FFFBEB] border-[#FCD34D]'
                  : 'bg-[#FAF8F4] border-[#E6E1D6]'
                  }`}
              >
                <div className="text-[11px] font-mono font-semibold text-[#4B5563] mb-1">
                  {d.forecast_date}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#6B7280]">Rainfall Vol</div>
                <div className={`text-lg font-extrabold font-mono mt-0.5 tabular-nums ${heavy ? 'text-[#B45309]' : 'text-[#0E5A64]'}`}>
                  {rain.toFixed(1)} mm
                </div>
                <div className="text-[11px] text-[#4B5563] mt-1 font-mono">
                  H: {d.expected_humidity}% · {d.expected_temp_c}°C
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 text-xs text-[#6B7280]">
          No 4-day meteorological forecast data available for <strong>{titleLabel}</strong> yet.
        </div>
      )}
    </section>
  );
}
