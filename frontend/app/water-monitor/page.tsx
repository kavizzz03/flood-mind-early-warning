'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import type { StationInfo } from '@/lib/types';

function status(level: number, alertLvl: number | null, minor: number, major: number, critical: number, rawStatus?: string | null) {
  if (level >= critical) return { text: '🚨 CRITICAL FLOOD', color: 'text-rose-400 bg-rose-950/60 border-rose-500', bar: 'bg-rose-500 animate-pulse' };
  if (level >= major) return { text: '🚨 MAJOR FLOOD', color: 'text-orange-400 bg-orange-950/60 border-orange-500', bar: 'bg-orange-500' };
  if (level >= minor) return { text: '⚠️ MINOR FLOOD', color: 'text-amber-400 bg-amber-950/60 border-amber-500', bar: 'bg-amber-500' };
  if (alertLvl !== null && level >= alertLvl) return { text: `⚡ ${rawStatus || 'ALERT LEVEL'}`, color: 'text-yellow-300 bg-yellow-950/60 border-yellow-500', bar: 'bg-yellow-400 animate-pulse' };
  return { text: '✅ NORMAL LEVEL', color: 'text-emerald-400 bg-emerald-950/60 border-emerald-500', bar: 'bg-emerald-500' };
}

function WaterMonitorContent() {
  const searchParams = useSearchParams();
  const river = (searchParams.get('river') || 'kelani').toLowerCase();
  const [stations, setStations] = useState<StationInfo[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const load = () => api.stations(river).then((s) => { setStations(s); setError(false); }).catch(() => setError(true));
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [river]);

  return (
    <div className="bg-slate-950 min-h-screen p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="mb-8 border-b border-slate-800 pb-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-black text-cyan-400 font-mono">💧 Live Water Monitor</h1>
            <p className="text-slate-500 text-xs mt-0.5">Latest gauge reading per station · refreshes every 30s</p>
          </div>
          <Link href={`/dashboard?river=${encodeURIComponent(river)}`} className="px-4 py-2 text-xs font-bold bg-slate-900 border border-slate-800 rounded-xl transition text-slate-300 hover:bg-slate-800">← Back To Main Dashboard</Link>
        </header>

        {error && <div className="text-xs text-rose-500 font-mono p-4 bg-rose-950/20 border border-rose-900 rounded-xl">Telemetry Cluster Offline</div>}
        {!stations && !error && <div className="text-center py-10 text-slate-500 font-mono text-xs animate-pulse">Loading stations…</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 font-mono">
          {stations?.map((n) => {
            const level = parseFloat(n.current_water_level) || 0;
            const alertLvl = n.alert_flood_m ? parseFloat(n.alert_flood_m) : null;
            const minor = parseFloat(n.minor_flood_m), major = parseFloat(n.major_flood_m), critical = parseFloat(n.critical_flood_m);
            const st = status(level, alertLvl, minor, major, critical, n.alert_status);
            const pct = Math.min((level / critical) * 100, 100);
            return (
              <div key={n.id} className="bg-slate-900 border border-slate-800/80 rounded-2xl p-5 shadow-lg flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <h4 className="text-sm font-black text-slate-200">{n.name}</h4>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Limits (m): {alertLvl !== null ? `Al:${alertLvl.toFixed(2)} | ` : ''}Mi:{minor.toFixed(2)} | Ma:{major.toFixed(2)} | Cr:{critical.toFixed(2)}
                      </p>
                    </div>
                    <span className={`text-[9px] px-2.5 py-1 rounded-md border font-black tracking-wider ${st.color}`}>{st.text}</span>
                  </div>
                  <div className="mt-4 bg-slate-950/60 p-4 rounded-xl border border-slate-900 flex justify-between items-baseline">
                    <span className="text-xs text-slate-500 uppercase tracking-widest">Gauge Height</span>
                    <div><span className="text-3xl font-black text-slate-100">{level.toFixed(2)}</span><span className="text-xs font-bold text-slate-400 ml-0.5">m</span></div>
                  </div>
                  <div className="mt-4">
                    <div className="flex justify-between text-[10px] text-slate-500 mb-1"><span>Baseline</span><span>Critical Cap ({critical.toFixed(2)}m)</span></div>
                    <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-900"><div className={`h-full ${st.bar} transition-all duration-500`} style={{ width: `${pct}%` }} /></div>
                  </div>
                </div>
                <div className="mt-5 pt-3 border-t border-slate-800/60 flex justify-between text-[9px] text-slate-500">
                  <span>System Node Pipeline Sync</span>
                  <span>{n.recorded_at ? n.recorded_at.slice(0, 16) : 'No Active Feed'}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function WaterMonitorPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <WaterMonitorContent />
    </Suspense>
  );
}
