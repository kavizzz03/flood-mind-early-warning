'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Line } from 'react-chartjs-2';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { StationInfo } from '@/lib/types';

const RANGES = ['24h', '4d', '7d', '30d'] as const;

interface Day { date: string; min: number; max: number; rain: number; hum: number | string }

function AnalyticsContent() {
  const searchParams = useSearchParams();
  const river = (searchParams.get('river') || 'kelani').toLowerCase();
  const initialStationParam = searchParams.get('station_id');

  const [stations, setStations] = useState<StationInfo[]>([]);
  const [stationId, setStationId] = useState<number | null>(null);
  const [range, setRange] = useState<(typeof RANGES)[number]>('24h');
  const [series, setSeries] = useState<{ labels: string[]; values: number[] }>({ labels: [], values: [] });
  const [forecast, setForecast] = useState<Day[] | null>(null);
  const [forecastError, setForecastError] = useState(false);

  useEffect(() => {
    api.stations(river).then((s) => {
      setStations(s);
      const requested = initialStationParam ? Number(initialStationParam) : null;
      if (requested && s.some((x) => x.id === requested)) setStationId(requested);
      else if (s.length) setStationId(s[0].id);
    }).catch(() => undefined);
  }, [river, initialStationParam]);

  const station = stations.find((s) => s.id === stationId);
  const alertLvl = station?.alert_flood_m ? parseFloat(station.alert_flood_m) : null;
  const minor = parseFloat(station?.minor_flood_m ?? '0') || 0;
  const major = parseFloat(station?.major_flood_m ?? '0') || 0;
  const critical = parseFloat(station?.critical_flood_m ?? '0') || 0;

  useEffect(() => {
    if (stationId === null) return;
    api.analyticsSeries(range, stationId).then(setSeries).catch(() => setSeries({ labels: [], values: [] }));
  }, [range, stationId]);

  useEffect(() => {
    if (!station) return;
    let cancelled = false;
    const lat = station.latitude || '6.9271', lon = station.longitude || '79.8612';
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,rain_sum,relative_humidity_2m_max&timezone=Asia%2FColombo&forecast_days=4`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setForecastError(false);
        setForecast(Array.from({ length: 4 }, (_, i) => ({
          date: d.daily.time[i], min: d.daily.temperature_2m_min[i], max: d.daily.temperature_2m_max[i],
          rain: d.daily.rain_sum[i], hum: d.daily.relative_humidity_2m_max ? d.daily.relative_humidity_2m_max[i] : 'N/A',
        })));
      })
      .catch(() => { if (!cancelled) setForecastError(true); });
    return () => { cancelled = true; };
  }, [station]);

  const flat = (v: number) => Array(series.labels.length).fill(v);

  return (
    <div className="bg-slate-950 min-h-screen p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="mb-8 border-b border-slate-800 pb-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-black text-cyan-400 font-mono">📈 Historical Analytics Vault</h1>
            <p className="text-slate-500 text-xs mt-0.5">Per-station water levels with flood thresholds and a 4-day weather outlook</p>
          </div>
          <Link href={`/dashboard?river=${encodeURIComponent(river)}`} className="px-4 py-2 text-xs font-bold bg-slate-900 border border-slate-800 rounded-xl transition text-slate-300 hover:bg-slate-800">← Back To Main Dashboard</Link>
        </header>

        <div className="bg-slate-900/70 border border-slate-800/80 p-6 rounded-3xl shadow-xl mb-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
            <div className="w-full sm:w-1/2">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Target Telemetry Node</label>
              <select value={stationId ?? ''} onChange={(e) => setStationId(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-slate-300 focus:outline-none focus:border-cyan-500 font-mono">
                {stations.map((s) => <option key={s.id} value={s.id}>{s.name} (m)</option>)}
              </select>
            </div>
            <div className="bg-slate-950 p-1.5 rounded-xl border border-slate-800/80 flex gap-1">
              {RANGES.map((r) => (
                <button key={r} onClick={() => setRange(r)} className={`px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${range === r ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}>{r === '24h' ? '24H' : r.replace('d', ' Days')}</button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 mb-4 font-mono text-[11px] items-center px-2">
            <div className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-cyan-500 block" /><span className="text-slate-400">Live Reading (m)</span></div>
            {alertLvl !== null && (
              <div className="flex items-center gap-1.5"><span className="w-3 h-0.5 border-t border-dashed border-sky-400/70 block" /><span className="text-sky-300">Alert: {alertLvl.toFixed(2)}m</span></div>
            )}
            <div className="flex items-center gap-1.5"><span className="w-3 h-0.5 border-t border-dashed border-amber-400/60 block" /><span className="text-amber-400/80">Minor: {minor.toFixed(2)}m</span></div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-0.5 border-t border-dashed border-orange-400/60 block" /><span className="text-orange-400/80">Major: {major.toFixed(2)}m</span></div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-0.5 border-t border-dashed border-rose-500/70 block" /><span className="text-rose-400/80">Critical: {critical.toFixed(2)}m</span></div>
          </div>

          <div className="h-[400px] bg-slate-950 p-4 rounded-2xl border border-slate-900 relative shadow-inner">
            <Line
              data={{
                labels: series.labels,
                datasets: [
                  { label: 'Live Height (m)', data: series.values, borderColor: '#06b6d4', backgroundColor: 'rgba(6,182,212,0.04)', borderWidth: 2.5, tension: 0.15, fill: true, pointRadius: range === '24h' ? 2 : 0, order: 1 },
                  ...(alertLvl !== null ? [{ label: 'Alert Threshold', data: flat(alertLvl), borderColor: 'rgba(56,189,248,0.65)', borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, fill: false, order: 2 }] : []),
                  { label: 'Minor Threshold', data: flat(minor), borderColor: 'rgba(251,191,36,0.6)', borderWidth: 1.5, borderDash: [5, 5], pointRadius: 0, fill: false, order: 2 },
                  { label: 'Major Threshold', data: flat(major), borderColor: 'rgba(249,115,22,0.6)', borderWidth: 1.5, borderDash: [5, 5], pointRadius: 0, fill: false, order: 2 },
                  { label: 'Critical Threshold', data: flat(critical), borderColor: 'rgba(244,63,94,0.7)', borderWidth: 2, borderDash: [6, 4], pointRadius: 0, fill: false, order: 2 },
                ],
              }}
              options={{
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  x: { grid: { color: '#0f172a' }, ticks: { color: '#475569', font: { size: 10 } } },
                  y: { grid: { color: '#0f172a' }, ticks: { color: '#475569', font: { size: 10 } }, suggestedMax: critical * 1.1 },
                },
              }}
            />
          </div>
        </div>

        <div className="bg-slate-900/70 border border-slate-800/80 p-6 rounded-3xl shadow-xl">
          <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 font-mono mb-4">🌦️ Extended Meteorological Basin Forecast (Next 4 Days)</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-mono text-xs text-slate-400">
            {forecastError && <div className="text-rose-500 font-bold col-span-4 text-center">Failed to fetch meteorological weather data.</div>}
            {!forecast && !forecastError && <div className="col-span-4 text-center py-4 animate-pulse">Loading localized precipitation telemetry...</div>}
            {forecast?.map((d) => (
              <div key={d.date} className={`p-4 rounded-xl border ${d.rain > 50 ? 'border-amber-500/60 bg-amber-950/20' : 'border-slate-800 bg-slate-950/50'}`}>
                <div className="text-slate-400 font-bold border-b border-slate-800 pb-1 mb-2">{d.date}</div>
                <div className="text-slate-200">🌡️ Temp: <span className="text-slate-50 font-bold">{d.min}°C - {d.max}°C</span></div>
                <div className="text-blue-400 mt-1">🌧️ Rainfall: <span className="font-black">{d.rain} mm</span></div>
                <div className="text-emerald-500 mt-1">💧 Max Hum: <span>{d.hum}%</span></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <AnalyticsContent />
    </Suspense>
  );
}
