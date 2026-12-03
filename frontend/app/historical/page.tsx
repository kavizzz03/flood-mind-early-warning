'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Line } from 'react-chartjs-2';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { MatrixStation } from '@/lib/types';
import Particles from '@/components/Particles';
import Footer from '@/components/Footer';

const RANGES = ['6h', '24h', '2d', '4d', '7d', '2w', '1m', '6m', '1y'];

function risk(values: number[], m: MatrixStation['station_metadata']) {
  const total = values.length;
  let critical = 0, major = 0, minor = 0;
  const alertOrMinor = parseFloat(m.alert_flood_m || m.minor_flood_m);
  values.forEach((v) => {
    if (v >= parseFloat(m.critical_flood_m)) critical++;
    else if (v >= parseFloat(m.major_flood_m)) major++;
    else if (v >= alertOrMinor) minor++;
  });
  if (critical > total * 0.2) return { label: 'Critical Hazard', icon: 'fa-exclamation-triangle', badge: 'bg-rose-950/60 text-rose-400 border-rose-800 animate-pulse', outline: 'border-rose-900/60 shadow-lg shadow-rose-950/20' };
  if (major > total * 0.2) return { label: 'High Risk', icon: 'fa-exclamation-circle', badge: 'bg-orange-950/50 text-orange-400 border-orange-800/60', outline: 'border-orange-900/50' };
  if (minor > total * 0.2) return { label: 'Alert Boundary', icon: 'fa-exclamation', badge: 'bg-amber-950/40 text-amber-400 border-amber-900/40', outline: 'border-amber-900/40' };
  return { label: 'Normal Baseline', icon: 'fa-check-circle', badge: 'bg-emerald-950/40 text-emerald-400 border-emerald-900/50', outline: 'border-slate-800/80' };
}

function StationCard({ data, range }: { data: MatrixStation; range: string }) {
  const meta = data.station_metadata;
  const logs = data.timeline_logs;
  if (!logs.length) {
    return (
      <div className="glass-card-dark p-8 rounded-2xl border border-slate-900 flex flex-col items-center justify-center text-center space-y-2 min-h-[220px]">
        <div className="text-4xl text-slate-600"><i className="fas fa-database" /></div>
        <h3 className="text-sm font-bold text-slate-300">{meta.name} Station</h3>
        <p className="text-xs text-slate-500 font-mono">No telemetry records found for this timeframe ({range.toUpperCase()}).</p>
      </div>
    );
  }
  const n = (v: string | null) => (v !== null ? parseFloat(v) : 0);
  const water = logs.map((l) => n(l.scaled_depth_meters));
  const r = risk(water, meta);
  const big = logs.length > 50;

  return (
    <div className={`glass-card-dark p-6 rounded-2xl border ${r.outline} transition-all space-y-4`}>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-800/60 pb-3">
        <div>
          <h3 className="text-base font-black text-slate-100 flex items-center gap-2"><i className="fas fa-tower-broadcast text-cyan-400" /> {meta.name} Station</h3>
          <p className="text-[10px] font-mono text-slate-500 uppercase mt-0.5">
            {meta.alert_flood_m && (
              <>
                <i className="fas fa-bolt text-sky-400 mr-1" />Alert: {meta.alert_flood_m}m <span className="mx-1">|</span>
              </>
            )}
            <i className="fas fa-flag-checkered text-yellow-400 mr-1" />Minor: {meta.minor_flood_m}m <span className="mx-1">|</span>
            <i className="fas fa-flag text-amber-400 mr-1" />Major: {meta.major_flood_m}m <span className="mx-1">|</span>
            <i className="fas fa-skull-crossbones text-rose-400 mr-1" />Crit: {meta.critical_flood_m}m
          </p>
        </div>
        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-mono uppercase tracking-wider font-bold border ${r.badge}`}><i className={`fas ${r.icon} mr-1`} />{r.label}</span>
      </div>
      <div className="relative w-full h-[320px]">
        <Line
          data={{
            labels: logs.map((l) => l.recorded_at),
            datasets: [
              { label: 'Water Depth (m)', data: water, borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.12)', borderWidth: 2.5, pointRadius: big ? 0 : 2, yAxisID: 'yWater', tension: 0.15, fill: true, order: 1 },
              { label: 'Rainfall (mm)', data: logs.map((l) => n(l.rainfall)), borderColor: '#2dd4bf', backgroundColor: 'transparent', borderWidth: 2, pointRadius: big ? 0 : 1.5, borderDash: [4, 4], yAxisID: 'yRain', tension: 0.1, order: 2 },
              { label: 'Humidity (%)', data: logs.map((l) => n(l.humidity)), borderColor: '#fb923c', backgroundColor: 'transparent', borderWidth: 1.2, pointRadius: 0, yAxisID: 'yHumidity', tension: 0.15, order: 3 },
            ],
          }}
          options={{
            responsive: true, maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            scales: {
              x: { grid: { color: 'rgba(30,41,59,0.2)' }, ticks: { color: '#64748b', font: { size: 9, family: 'monospace' }, maxTicksLimit: 10 } },
              yWater: { type: 'linear', position: 'left', title: { display: true, text: 'Water Level (m)', color: '#3b82f6', font: { size: 10, weight: 'bold' } }, grid: { color: 'rgba(30,41,59,0.3)' }, ticks: { color: '#94a3b8', font: { family: 'monospace' } } },
              yRain: { type: 'linear', position: 'right', title: { display: true, text: 'Rainfall (mm)', color: '#2dd4bf', font: { size: 10, weight: 'bold' } }, grid: { display: false }, ticks: { color: '#94a3b8', font: { family: 'monospace' } } },
              yHumidity: { type: 'linear', position: 'right', min: 0, max: 100, display: false },
            },
            plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 10, family: 'monospace' } } } },
          }}
        />
      </div>
    </div>
  );
}

function HistoricalContent() {
  const searchParams = useSearchParams();
  const river = (searchParams.get('river') || 'kelani').toLowerCase();
  const [range, setRange] = useState('24h');
  const [data, setData] = useState<MatrixStation[] | null>(null);
  const [error, setError] = useState(false);
  const [clock, setClock] = useState('');

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Colombo' }));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.historicalMatrix(range, river)
      .then((d) => { if (!cancelled) { setError(false); setData(d); } })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [range, river]);

  return (
    <div className="relative">
      <Particles />
      <header className="bg-slate-900/80 backdrop-blur-md border-b border-slate-800 sticky top-0 z-50 shadow-2xl">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-blue-600 to-teal-500 p-2.5 rounded-xl shadow-lg shadow-blue-500/20"><i className="fas fa-chart-line text-white text-xl" /></div>
            <div>
              <h1 className="text-md font-bold tracking-wider uppercase"><span className="gradient-text">Historical Trend Analyzer</span></h1>
              <p className="text-[10px] font-mono text-slate-400 uppercase tracking-widest"><i className="fas fa-database text-cyan-400 mr-1" /> FloodMind Climate Core Subsystem</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="bg-slate-950/60 border border-slate-800 px-4 py-2 rounded-xl text-slate-400 flex items-center gap-2 text-xs font-mono"><span className="live-dot" /> Pipeline: <span className="text-cyan-400 font-bold">ONLINE</span></div>
            <div className="bg-slate-950/60 border border-slate-800 px-4 py-2 rounded-xl text-slate-300 flex items-center gap-2 text-xs font-mono"><i className="far fa-clock text-cyan-400" /> <span>{clock}</span></div>
            <Link href={`/dashboard?river=${encodeURIComponent(river)}`} className="text-[11px] font-mono font-bold tracking-wider uppercase border border-slate-800 bg-slate-900 text-slate-300 px-4 py-2 rounded-xl hover:bg-slate-800 transition-all flex items-center gap-2"><i className="fas fa-arrow-left" /> Dashboard</Link>
          </div>
        </div>
      </header>

      <section className="max-w-7xl mx-auto px-6 pt-6 relative z-10">
        <div className="hero-wave glass-card-dark p-6 md:p-10 rounded-2xl shadow-2xl">
          <div className="flex items-center gap-2 text-3xl md:text-4xl mb-2">
            <i className="fas fa-history text-blue-400" /><span className="font-black text-white">Past Water Level</span><span className="gradient-text">Analysis</span>
          </div>
          <p className="text-sm text-slate-300 max-w-xl leading-relaxed"><i className="fas fa-chart-simple text-cyan-400 mr-1" /> Explore historical telemetry data across all monitoring stations. Adjust the timeframe to spot trends.</p>
        </div>
      </section>

      <main className="max-w-7xl w-full mx-auto p-6 space-y-8 relative z-10">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-950/60 p-1.5 rounded-xl border border-slate-800">
            {RANGES.map((r) => (
              <button key={r} onClick={() => setRange(r)} className={`px-3 py-1.5 rounded-lg text-xs font-mono tracking-tighter transition-all cursor-pointer ${range === r ? 'bg-blue-600 text-white shadow-[0_0_20px_rgba(37,99,235,0.3)]' : 'text-slate-400 hover:text-white'}`}>{r.toUpperCase()}</button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 bg-slate-950/40 px-4 py-2 rounded-xl border border-slate-800">
            <i className="fas fa-phone-alt text-emerald-400" />
            <span>Emergency: <span className="text-emerald-400 font-bold">1990</span> (Suwasariya) | <span className="text-blue-400 font-bold">117</span> (DMC)</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8">
          {error && <div className="text-center py-20 text-rose-400 font-mono text-sm"><i className="fas fa-exclamation-triangle text-3xl block mb-4" /> Error loading data. Please refresh.</div>}
          {!data && !error && (
            <div className="text-center py-20 text-slate-500 font-mono text-xs animate-pulse flex flex-col items-center gap-4">
              <i className="fas fa-spinner fa-spin text-3xl text-cyan-400" /><span>Loading {range.toUpperCase()} data...</span>
            </div>
          )}
          {data?.map((d) => <StationCard key={`${d.station_metadata.id}-${range}`} data={d} range={range} />)}
        </div>
      </main>
      <Footer label="FloodMind Data System Engine Module." />
    </div>
  );
}

export default function HistoricalPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <HistoricalContent />
    </Suspense>
  );
}
