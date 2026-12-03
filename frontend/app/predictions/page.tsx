'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Line } from 'react-chartjs-2';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { PredictionAccuracyReport, StationPredictionNode } from '@/lib/types';
import Particles from '@/components/Particles';
import Footer from '@/components/Footer';

function riskMeta(level: number, alertLvl: number | null, minor: number, major: number, critical: number) {
  if (level >= critical) {
    return {
      label: 'CRITICAL',
      badge: 'bg-rose-500/30 border-rose-500/40 text-rose-400 animate-pulse',
      bar: 'bg-rose-500',
    };
  }
  if (level >= major) {
    return {
      label: 'Major',
      badge: 'bg-amber-500/20 border-amber-500/30 text-amber-400',
      bar: 'bg-amber-500',
    };
  }
  if (level >= minor) {
    return {
      label: 'Minor',
      badge: 'bg-yellow-500/20 border-yellow-500/30 text-yellow-400',
      bar: 'bg-yellow-400',
    };
  }
  if (alertLvl !== null && level >= alertLvl) {
    return {
      label: 'Alert',
      badge: 'bg-sky-500/25 border-sky-400/45 text-sky-300 animate-pulse',
      bar: 'bg-sky-400',
    };
  }
  return {
    label: 'Safe',
    badge: 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400',
    bar: 'bg-emerald-400',
  };
}

function PredictionsContent() {
  const searchParams = useSearchParams();
  const river = (searchParams.get('river') || 'kelani').toLowerCase();
  const [stations, setStations] = useState<StationPredictionNode[] | null>(null);
  const [accuracy, setAccuracy] = useState<PredictionAccuracyReport | null>(null);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [clock, setClock] = useState('');

  const load = useCallback(() => {
    setError('');
    Promise.all([api.predictions(river), api.predictionAccuracy(river)])
      .then(([rows, acc]) => {
        setStations(rows);
        setAccuracy(acc);
      })
      .catch(() => setError('Cannot reach the Python FastAPI backend (port 8000). Start python_backend and refresh.'));
  }, [river]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const tick = () =>
      setClock(
        new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
          timeZone: 'Asia/Colombo',
        }),
      );
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const runForecastModels = async () => {
    setRunning(true);
    setStatusMsg('');
    try {
      const res = await api.runPredictions(river);
      if (res.success) {
        setStatusMsg(
          `Generated ${res.predictions_generated} fresh XGBoost predictions for ${res.river_key.toUpperCase()} at ${res.generated_at} (${res.timezone}).`,
        );
        load();
      } else {
        setStatusMsg('Could not run ML forecast pipeline.');
      }
    } catch {
      setStatusMsg('Failed to trigger ML forecast on Python backend.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100 relative overflow-x-hidden">
      <Particles />

      <div className="relative z-10 max-w-[1650px] mx-auto p-4 md:p-6 lg:p-8 space-y-6 lg:space-y-8">
        {/* Header */}
        <header className="glass-card-dark p-5 rounded-2xl border border-slate-800/80 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-2xl">
          <div>
            <div className="flex items-center gap-3">
              <span className="live-dot" />
              <h1 className="text-xl md:text-2xl font-black uppercase tracking-tight">
                <span className="gradient-text">FloodMind</span>
                <span className="text-white ml-2">Predictive Analytics</span>
              </h1>
            </div>
            <p className="text-xs font-mono text-slate-400 mt-0.5 flex items-center gap-2">
              <i className="fas fa-satellite-dish text-cyan-400" />
              Firebase Firestore Telemetry &bull; 4-Day Python XGBoost Forecast Models
            </p>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto font-mono text-xs flex-wrap">
            <div className="bg-slate-950/60 border border-slate-800 px-4 py-2 rounded-xl text-slate-400 flex items-center gap-2">
              <i className="fas fa-circle text-emerald-400 text-[8px]" />
              <span>Pipeline:</span>
              <span className="text-cyan-400 font-bold">PYTHON + FIRESTORE</span>
            </div>
            <div className="bg-slate-950/60 border border-slate-800 px-4 py-2 rounded-xl text-slate-300 flex items-center gap-2">
              <i className="far fa-clock text-cyan-400" />
              <span>{clock}</span>
            </div>
            <button
              type="button"
              onClick={runForecastModels}
              disabled={running}
              className="px-4 py-2.5 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-60 text-emerald-300 font-bold rounded-xl border border-emerald-500/40 transition flex items-center gap-2 cursor-pointer"
            >
              <i className={`fas ${running ? 'fa-spinner fa-spin' : 'fa-robot'}`} />
              <span>{running ? 'Running ML...' : 'Run ML Forecast'}</span>
            </button>
            <button
              type="button"
              onClick={load}
              className="px-4 py-2.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 font-bold rounded-xl border border-cyan-500/30 transition flex items-center gap-2 cursor-pointer"
            >
              <i className="fas fa-sync-alt" /> Refresh
            </button>
            <Link
              href={`/dashboard?river=${encodeURIComponent(river)}`}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold rounded-xl border border-slate-800 transition flex items-center gap-2"
            >
              <i className="fas fa-arrow-left" /> Command Gate
            </Link>
          </div>
        </header>

        {/* Hero Banner */}
        <section className="hero-wave glass-card-dark p-6 md:p-10 rounded-2xl border border-slate-800/80 shadow-2xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-3xl md:text-4xl mb-2 flex-wrap">
                <i className="fas fa-robot text-cyan-400" />
                <span className="font-black text-white">Predictive</span>
                <span className="gradient-text">Inundation</span>
                <span className="text-slate-400 text-2xl">|</span>
                <span className="text-slate-300 text-2xl font-light">AI-Driven</span>
              </div>
              <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
                <i className="fas fa-brain text-cyan-400 mr-1" />
                Real-time water level forecasts across a 4-day horizon, powered by station-specific XGBoost machine learning models and Firebase Firestore telemetry.
              </p>
              <div className="flex flex-wrap gap-3 mt-4">
                <span className="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                  <i className="fas fa-calendar-day text-blue-400" /> 4-Day Forecast
                </span>
                <span className="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                  <i className="fas fa-chart-line text-emerald-400" /> Trend Analysis
                </span>
                <span className="bg-slate-950/60 px-3 py-1.5 rounded-full border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1.5">
                  <i className="fas fa-bolt text-yellow-400" /> Live Alerts
                </span>
                {accuracy && (
                  <span className="bg-emerald-950/50 px-3 py-1.5 rounded-full border border-emerald-500/40 text-[11px] text-emerald-300 font-mono flex items-center gap-1.5">
                    <i className="fas fa-bullseye text-emerald-400" />
                    Live Accuracy: <strong>{accuracy.overall_live_accuracy_pct.toFixed(1)}%</strong> (Val: {accuracy.overall_validation_accuracy_pct.toFixed(1)}%)
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-3 font-mono text-xs">
              <Link
                href="/historical"
                className="px-4 py-2 bg-slate-800/60 hover:bg-slate-800 rounded-xl border border-slate-700 text-slate-200 transition flex items-center gap-2"
              >
                <i className="fas fa-history text-indigo-400" /> Historical Trends
              </Link>
              <Link
                href="/analytics"
                className="px-4 py-2 bg-slate-800/60 hover:bg-slate-800 rounded-xl border border-slate-700 text-slate-200 transition flex items-center gap-2"
              >
                <i className="fas fa-chart-column text-cyan-400" /> Station Analytics
              </Link>
            </div>
          </div>
        </section>

        {statusMsg && (
          <div className="p-4 rounded-2xl border border-emerald-500/40 bg-emerald-950/40 text-emerald-300 text-xs font-mono">
            <i className="fas fa-check-circle mr-2" />
            {statusMsg}
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl border border-rose-500/40 bg-rose-950/40 text-rose-300 text-xs font-mono">
            <i className="fas fa-exclamation-triangle mr-2" />
            {error}
          </div>
        )}

        {!stations && !error && (
          <div className="text-center py-20 text-slate-400 font-mono text-xs animate-pulse flex flex-col items-center gap-3">
            <i className="fas fa-spinner fa-spin text-3xl text-cyan-400" />
            <span>Loading station predictions from Firebase Firestore...</span>
          </div>
        )}

        {/* Station Prediction Cards */}
        <main className="space-y-8">
          {stations?.map((st) => {
            const curLevel = st.current.scaled_depth_meters;
            const alertLvl = st.alert_flood_m ?? null;
            const minor = st.minor_flood_m;
            const major = st.major_flood_m;
            const critical = st.critical_flood_m;
            const r = riskMeta(curLevel, alertLvl, minor, major, critical);
            const maxLevel = Math.max(critical, curLevel + 0.5);
            const progress = Math.min((curLevel / maxLevel) * 100, 100);

            const labels = ['Current', ...st.predictions.map((p) => `Day +${p.prediction_day}`)];
            const waterSeries = [curLevel, ...st.predictions.map((p) => p.predicted_water_level)];
            const rainSeries = [st.current.rainfall, ...st.predictions.map((p) => p.predicted_rainfall)];
            const flat = (v: number) => Array(labels.length).fill(v);

            return (
              <section key={st.id} className="glass-card-dark p-5 md:p-6 rounded-2xl border border-slate-800/80 shadow-xl space-y-6">
                {/* Station Header */}
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-slate-800/60 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-400 text-lg">
                      <i className="fas fa-water" />
                    </div>
                    <div>
                      <h2 className="text-base md:text-lg font-black tracking-tight text-white uppercase font-mono flex flex-wrap items-center gap-2">
                        <span className="text-cyan-400">NODE_{String(st.id).padStart(2, '0')}</span>
                        <span className="text-slate-500 font-normal">//</span>
                        <span>{st.name}</span>
                        <span className="text-[10px] font-normal text-slate-400 bg-slate-900/70 px-2.5 py-0.5 rounded-full">
                          <i className="fas fa-map-pin text-cyan-400 mr-1" />
                          {st.latitude}, {st.longitude}
                        </span>
                      </h2>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                    {(() => {
                      const accItem = accuracy?.stations.find((a) => a.station_id === st.id);
                      if (!accItem) return null;
                      return (
                        <div className="bg-emerald-950/50 px-3 py-1.5 rounded-xl border border-emerald-500/40 text-emerald-300">
                          <i className="fas fa-bullseye text-emerald-400 mr-1" />
                          Accuracy: <span className="font-bold">{accItem.live_accuracy_pct.toFixed(1)}%</span>
                          <span className="text-slate-400 ml-1">(Δ {accItem.abs_error_m.toFixed(2)}m)</span>
                        </div>
                      );
                    })()}
                    {alertLvl !== null && (
                      <div className="bg-slate-950/70 px-3 py-1.5 rounded-xl border border-slate-800 text-slate-400">
                        <i className="fas fa-bolt text-sky-400 mr-1" />
                        Alert: <span className="text-sky-300 font-bold">{alertLvl.toFixed(2)}m</span>
                      </div>
                    )}
                    <div className="bg-slate-950/70 px-3 py-1.5 rounded-xl border border-slate-800 text-slate-400">
                      <i className="fas fa-flag-checkered text-yellow-400 mr-1" />
                      Minor: <span className="text-yellow-400 font-bold">{minor.toFixed(2)}m</span>
                    </div>
                    <div className="bg-slate-950/70 px-3 py-1.5 rounded-xl border border-slate-800 text-slate-400">
                      <i className="fas fa-flag text-amber-400 mr-1" />
                      Major: <span className="text-amber-400 font-bold">{major.toFixed(2)}m</span>
                    </div>
                    <div className="bg-slate-950/70 px-3 py-1.5 rounded-xl border border-slate-800 text-slate-400">
                      <i className="fas fa-skull-crossbones text-rose-400 mr-1" />
                      Critical: <span className="text-rose-400 font-bold">{critical.toFixed(2)}m</span>
                    </div>
                    <div className={`px-3 py-1.5 rounded-xl border ${r.badge} font-bold uppercase`}>
                      <i className="fas fa-exclamation-triangle mr-1" />
                      {r.label}
                    </div>
                  </div>
                </div>

                {/* Telemetry + Chart */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="bg-slate-900/50 border border-slate-800/70 p-4 rounded-xl flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex justify-between items-center font-mono text-[10px]">
                        <span className="font-bold uppercase tracking-wider text-slate-400">
                          <i className="fas fa-microchip text-cyan-400 mr-1.5" />
                          Telemetry
                        </span>
                        <span className={`px-2 py-0.5 rounded border uppercase text-[9px] ${r.badge}`}>
                          {st.current.alert_status}
                        </span>
                      </div>
                      <div className="mt-2 flex items-end gap-2">
                        <span className="text-3xl md:text-4xl font-black font-mono tracking-tight text-white">
                          {curLevel.toFixed(2)}
                        </span>
                        <span className="text-sm text-slate-400 mb-1">meters</span>
                      </div>
                      <div className="h-1.5 bg-slate-950 rounded-full overflow-hidden mt-2">
                        <div className={`h-full ${r.bar} transition-all duration-700`} style={{ width: `${progress}%` }} />
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono mt-1.5">
                        <i className="fas fa-ruler-vertical text-cyan-400 mr-1" />
                        Raw Ultrasonic: {st.current.raw_sensor_cm.toFixed(1)} cm
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 font-mono text-xs pt-2 border-t border-slate-800/60">
                      <div className="bg-slate-950/60 p-2.5 rounded-lg flex items-center gap-2">
                        <i className="fas fa-cloud-rain text-blue-400" />
                        <div>
                          <span className="text-[9px] text-slate-500 block uppercase">Rainfall</span>
                          <span className="text-blue-400 font-bold">{st.current.rainfall.toFixed(2)} mm</span>
                        </div>
                      </div>
                      <div className="bg-slate-950/60 p-2.5 rounded-lg flex items-center gap-2">
                        <i className="fas fa-thermometer-half text-emerald-400" />
                        <div>
                          <span className="text-[9px] text-slate-500 block uppercase">Temp</span>
                          <span className="text-emerald-400 font-bold">
                            {st.current.temperature !== null ? `${st.current.temperature.toFixed(1)}°C` : '--'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-[10px] font-mono text-slate-500 uppercase pt-1">
                      <i className="far fa-clock text-cyan-400 mr-1.5" />
                      Last sync: {st.current.recorded_at}
                    </div>
                  </div>

                  <div className="lg:col-span-2 bg-slate-950/40 p-4 rounded-xl border border-slate-800/60 h-[270px]">
                    <Line
                      data={{
                        labels,
                        datasets: [
                          {
                            label: 'Water Level (m)',
                            data: waterSeries,
                            borderColor: '#06b6d4',
                            backgroundColor: 'rgba(6, 182, 212, 0.16)',
                            borderWidth: 2.5,
                            tension: 0.3,
                            pointRadius: 4,
                            fill: true,
                            yAxisID: 'y',
                          },
                          {
                            label: 'Rainfall (mm)',
                            data: rainSeries,
                            borderColor: '#3b82f6',
                            backgroundColor: 'transparent',
                            borderWidth: 1.8,
                            borderDash: [4, 4],
                            tension: 0.2,
                            pointRadius: 3,
                            yAxisID: 'yRain',
                          },
                          {
                            label: 'Minor Threshold',
                            data: flat(minor),
                            borderColor: 'rgba(234, 179, 8, 0.55)',
                            borderWidth: 1.2,
                            borderDash: [6, 6],
                            pointRadius: 0,
                            fill: false,
                            yAxisID: 'y',
                          },
                          {
                            label: 'Major Threshold',
                            data: flat(major),
                            borderColor: 'rgba(245, 158, 11, 0.65)',
                            borderWidth: 1.2,
                            borderDash: [6, 6],
                            pointRadius: 0,
                            fill: false,
                            yAxisID: 'y',
                          },
                          {
                            label: 'Critical Threshold',
                            data: flat(critical),
                            borderColor: 'rgba(239, 68, 68, 0.75)',
                            borderWidth: 1.6,
                            borderDash: [4, 4],
                            pointRadius: 0,
                            fill: false,
                            yAxisID: 'y',
                          },
                        ],
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        interaction: { mode: 'index', intersect: false },
                        scales: {
                          x: {
                            grid: { color: 'rgba(255,255,255,0.04)' },
                            ticks: { color: '#94a3b8', font: { family: 'monospace', size: 10 } },
                          },
                          y: {
                            type: 'linear',
                            position: 'left',
                            beginAtZero: true,
                            grid: { color: 'rgba(255,255,255,0.04)' },
                            ticks: { color: '#94a3b8', font: { family: 'monospace', size: 10 } },
                            title: { display: true, text: 'Water Level (m)', color: '#94a3b8', font: { size: 10 } },
                          },
                          yRain: {
                            type: 'linear',
                            position: 'right',
                            beginAtZero: true,
                            grid: { drawOnChartArea: false },
                            ticks: { color: '#60a5fa', font: { family: 'monospace', size: 10 } },
                            title: { display: true, text: 'Rainfall (mm)', color: '#60a5fa', font: { size: 10 } },
                          },
                        },
                        plugins: {
                          legend: {
                            position: 'top',
                            labels: { color: '#cbd5e1', font: { family: 'monospace', size: 10 }, boxWidth: 12 },
                          },
                        },
                      }}
                    />
                  </div>
                </div>

                {/* 4-Day Prediction Table */}
                <div className="w-full overflow-x-auto rounded-xl border border-slate-800/60 bg-slate-950/30">
                  <table className="w-full text-left font-mono text-xs border-collapse min-w-[700px]">
                    <thead>
                      <tr className="bg-slate-950/80 text-slate-400 text-[10px] uppercase tracking-wider border-b border-slate-800">
                        <th className="py-3 px-4">Day</th>
                        <th className="py-3 px-4">Target Date</th>
                        <th className="py-3 px-4">Predicted Level</th>
                        <th className="py-3 px-4">Projected Rainfall</th>
                        <th className="py-3 px-4">Flood Risk</th>
                        <th className="py-3 px-4">ML Engine</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/70">
                      {st.predictions.length > 0 ? (
                        st.predictions.map((p) => {
                          const delta = p.predicted_water_level - curLevel;
                          const pr = riskMeta(p.predicted_water_level, alertLvl, minor, major, critical);
                          return (
                            <tr key={p.prediction_day} className="hover:bg-slate-900/40 transition-colors">
                              <td className="py-3 px-4 font-bold text-cyan-400">→ Day +{p.prediction_day}</td>
                              <td className="py-3 px-4 text-slate-300">{p.prediction_date}</td>
                              <td className="py-3 px-4 font-bold text-white text-sm">
                                {p.predicted_water_level.toFixed(2)}m
                                {delta > 0.05 && (
                                  <span className="text-[10px] text-rose-400 font-normal ml-1.5">▲ +{delta.toFixed(2)}</span>
                                )}
                                {delta < -0.05 && (
                                  <span className="text-[10px] text-emerald-400 font-normal ml-1.5">▼ {delta.toFixed(2)}</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-blue-400">{p.predicted_rainfall.toFixed(2)} mm</td>
                              <td className="py-3 px-4">
                                <span className={`text-[10px] uppercase font-bold px-2.5 py-0.5 rounded border ${pr.badge}`}>
                                  {p.flood_status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-[11px] text-slate-400">{p.model_name}</td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500 text-xs uppercase tracking-wider">
                            No predictive timelines found for this station.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </main>

        <Footer label="FloodMind Multi-Basin Predictive Hydrology Engine • Python FastAPI + Firebase Firestore" />
      </div>
    </div>
  );
}

export default function PredictionsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0b1120]" />}>
      <PredictionsContent />
    </Suspense>
  );
}
