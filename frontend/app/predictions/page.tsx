'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { StationPredictionNode } from '@/lib/types';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import Footer from '@/components/Footer';

function riskMeta(level: number, alertLvl: number | null, minor: number, major: number, critical: number) {
  if (critical > 0 && level >= critical) {
    return {
      label: 'Critical',
      badge: 'bg-[#FDF2F2] border-[#E5989B] text-[#991B1B]',
      bar: 'bg-[#C82333]',
    };
  }
  if (major > 0 && level >= major) {
    return {
      label: 'Major',
      badge: 'bg-[#FFF5EB] border-[#F5B076] text-[#9A3412]',
      bar: 'bg-[#EA580C]',
    };
  }
  if (minor > 0 && level >= minor) {
    return {
      label: 'Minor',
      badge: 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]',
      bar: 'bg-[#D97706]',
    };
  }
  if (alertLvl !== null && level >= alertLvl) {
    return {
      label: 'Alert',
      badge: 'bg-[#EFF6FF] border-[#93C5FD] text-[#1E40AF]',
      bar: 'bg-[#3B82F6]',
    };
  }
  return {
    label: 'Normal',
    badge: 'bg-[#F0F7F4] border-[#B7DEC9] text-[#14532D]',
    bar: 'bg-[#0E5A64]',
  };
}

function PredictionsContent() {
  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();
  const [stations, setStations] = useState<StationPredictionNode[] | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('');

  const load = useCallback(() => {
    const rKey = selectedRiverId;
    setError('');
    api
      .predictions(rKey)
      .then((rows) => {
        setStations(rows);
        setLoadedKey(rKey);
        setLastUpdatedLabel(
          new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Colombo' })
        );
      })
      .catch(() => {
        setLoadedKey(rKey);
        setError('Cannot reach the Python FastAPI backend (port 8000). Start the backend and refresh.');
      });
  }, [selectedRiverId]);

  useEffect(() => {
    const rKey = selectedRiverId;
    let active = true;
    api
      .predictions(rKey)
      .then((rows) => {
        if (!active) return;
        setError('');
        setStations(rows);
        setLoadedKey(rKey);
        setLastUpdatedLabel(
          new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Colombo' })
        );
      })
      .catch(() => {
        if (!active) return;
        setLoadedKey(rKey);
        setError('Cannot reach the Python FastAPI backend (port 8000). Start the backend and refresh.');
      });
    return () => {
      active = false;
    };
  }, [selectedRiverId]);

  const runForecastModels = async () => {
    setRunning(true);
    setStatusMsg('');
    try {
      const res = await api.runPredictions(selectedRiverId);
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

  const loading = loadedKey !== selectedRiverId;
  const visibleStations = loading ? [] : stations ?? [];

  return (
    <div className="min-h-dvh bg-[#FAF8F4] text-[#111827] flex flex-col overflow-x-hidden">
      <AppHeader selectedRiverId={selectedRiverId} />

      <ZoneContextBar
        rivers={rivers}
        selectedRiverId={selectedRiverId}
        activeRiver={activeRiver}
        onRiverChange={setSelectedRiverId}
        lastUpdatedLabel={lastUpdatedLabel}
        subtitleOverride="4-Day XGBoost Water Level Forecast"
      />

      <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {/* Action Bar */}
        <section className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#111827] flex items-center gap-2">
              <i className="fas fa-chart-line text-[#0E5A64]" />
              <span>{activeRiver.name} â€” 4-Day Predictive Inundation</span>
            </h2>
            <p className="text-xs text-[#6B7280] mt-1">
              Station-specific XGBoost water level forecasts paired with projected basin rainfall across {activeRiver.name}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs w-full md:w-auto">
            <button
              type="button"
              onClick={runForecastModels}
              disabled={running}
              className="flex-1 sm:flex-none justify-center px-4 min-h-[44px] bg-[#0E5A64] hover:bg-[#0B4A53] disabled:opacity-60 text-white font-semibold rounded-full transition flex items-center gap-2 cursor-pointer"
            >
              <i className={`fas ${running ? 'fa-spinner fa-spin' : 'fa-robot'}`} />
              <span>{running ? 'Running ML...' : 'Run ML Forecast'}</span>
            </button>
            <button
              type="button"
              onClick={load}
              className="flex-1 sm:flex-none justify-center px-4 min-h-[44px] bg-[#FAF8F4] hover:bg-[#F5F2EB] text-[#111827] font-semibold rounded-full border border-[#DDD7C9] transition flex items-center gap-2 cursor-pointer"
            >
              <i className="fas fa-sync-alt text-[#0E5A64]" /> Refresh
            </button>
          </div>
        </section>

        {statusMsg && (
          <div className="p-3.5 rounded-2xl border border-[#B7DEC9] bg-[#F0F7F4] text-[#14532D] text-xs font-medium">
            <i className="fas fa-check-circle mr-2" />
            {statusMsg}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-2xl border border-[#E5989B] bg-[#FDF2F2] text-[#7F1D1D] text-xs font-medium">
            <i className="fas fa-exclamation-triangle mr-2" />
            {error}
          </div>
        )}

        {loading && !error && (
          <div className="rounded-2xl bg-white border border-[#E6E1D6] p-12 text-center text-[#6B7280] text-xs animate-pulse">
            Loading {activeRiver.name} forecasts...
          </div>
        )}

        {!loading && !error && visibleStations.length === 0 && (
          <div className="rounded-2xl bg-white border border-[#E6E1D6] p-12 text-center text-[#6B7280] text-xs">
            No forecasting stations are configured for <strong>{activeRiver.name}</strong> yet.
          </div>
        )}

        {/* Station Prediction Cards */}
        <div className="space-y-6">
          {visibleStations.map((st) => {
            const curLevel = st.current.scaled_depth_meters;
            const alertLvl = st.alert_flood_m ?? null;
            const minor = st.minor_flood_m;
            const major = st.major_flood_m;
            const critical = st.critical_flood_m;
            const r = riskMeta(curLevel, alertLvl, minor, major, critical);
            const maxLevel = Math.max(critical || 1, curLevel + 0.5);
            const progress = Math.min((curLevel / maxLevel) * 100, 100);

            const labels = ['Current', ...st.predictions.map((p) => `Day +${p.prediction_day}`)];
            const waterSeries = [curLevel, ...st.predictions.map((p) => p.predicted_water_level)];
            const rainSeries = [st.current.rainfall, ...st.predictions.map((p) => p.predicted_rainfall)];
            const flat = (v: number) => Array(labels.length).fill(v);

            return (
              <section key={st.id} className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 md:p-6 space-y-5">
                {/* Station Header */}
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 border-b border-[#EFECE4] pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#E8F2F3] flex items-center justify-center text-[#0E5A64]">
                      <i className="fas fa-water" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-[#111827] flex flex-wrap items-center gap-2">
                        <span>{st.name}</span>
                        <span className="text-[11px] font-mono font-normal text-[#6B7280] bg-[#FAF8F4] border border-[#E6E1D6] px-2.5 py-0.5 rounded-full">
                          {st.latitude}, {st.longitude}
                        </span>
                      </h3>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="bg-[#FFFBEB] px-3 py-1 rounded-full border border-[#FCD34D] text-[#92400E]">
                      Minor: <strong>{minor.toFixed(2)}m</strong>
                    </span>
                    <span className="bg-[#FFF5EB] px-3 py-1 rounded-full border border-[#F5B076] text-[#9A3412]">
                      Major: <strong>{major.toFixed(2)}m</strong>
                    </span>
                    <span className="bg-[#FDF2F2] px-3 py-1 rounded-full border border-[#E5989B] text-[#7F1D1D]">
                      Critical: <strong>{critical.toFixed(2)}m</strong>
                    </span>
                    <span className={`px-3 py-1 rounded-full border font-bold uppercase ${r.badge}`}>
                      {r.label}
                    </span>
                  </div>
                </div>

                {/* Telemetry + Chart */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className="bg-[#FAF8F4] border border-[#E6E1D6] p-4 rounded-xl flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="font-bold uppercase tracking-wider text-[#6B7280]">Current Gauge</span>
                        <span className={`px-2 py-0.5 rounded-full border font-bold text-[10px] ${r.badge}`}>
                          {st.current.alert_status}
                        </span>
                      </div>
                      <div className="mt-2 flex items-end gap-2">
                        <span className="text-3xl font-extrabold font-mono text-[#111827] tabular-nums">
                          {curLevel.toFixed(2)}
                        </span>
                        <span className="text-sm text-[#6B7280] mb-1">m</span>
                      </div>
                      <div className="h-2 bg-[#E9E4D8] rounded-full overflow-hidden mt-2">
                        <div className={`h-full ${r.bar} transition-all duration-700`} style={{ width: `${progress}%` }} />
                      </div>
                      <p className="text-[11px] text-[#6B7280] font-mono mt-1.5">
                        Raw Sensor: {st.current.raw_sensor_cm.toFixed(1)} cm
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 font-mono text-xs pt-2 border-t border-[#E6E1D6]">
                      <div className="bg-white border border-[#E6E1D6] p-2.5 rounded-lg">
                        <span className="text-[10px] text-[#6B7280] block uppercase">Rainfall</span>
                        <span className="text-[#0E5A64] font-bold">{st.current.rainfall.toFixed(2)} mm</span>
                      </div>
                      <div className="bg-white border border-[#E6E1D6] p-2.5 rounded-lg">
                        <span className="text-[10px] text-[#6B7280] block uppercase">Temp</span>
                        <span className="text-[#111827] font-bold">
                          {st.current.temperature !== null ? `${st.current.temperature.toFixed(1)}Â°C` : '--'}
                        </span>
                      </div>
                    </div>

                    <div className="text-[10px] font-mono text-[#6B7280]">
                      Last sync: {st.current.recorded_at}
                    </div>
                  </div>

                  <div className="lg:col-span-2 bg-[#FAF8F4] p-4 rounded-xl border border-[#E6E1D6] h-[270px]">
                    <Line
                      data={{
                        labels,
                        datasets: [
                          {
                            label: 'Water Level (m)',
                            data: waterSeries,
                            borderColor: '#0E5A64',
                            backgroundColor: 'rgba(14, 90, 100, 0.12)',
                            borderWidth: 2.4,
                            tension: 0.3,
                            pointRadius: 4,
                            fill: true,
                            yAxisID: 'y',
                          },
                          {
                            label: 'Rainfall (mm)',
                            data: rainSeries,
                            borderColor: '#2563EB',
                            backgroundColor: 'transparent',
                            borderWidth: 1.8,
                            borderDash: [4, 4],
                            tension: 0.2,
                            pointRadius: 3,
                            yAxisID: 'yRain',
                          },
                          {
                            label: 'Minor',
                            data: flat(minor),
                            borderColor: '#D97706',
                            borderWidth: 1.2,
                            borderDash: [6, 6],
                            pointRadius: 0,
                            fill: false,
                            yAxisID: 'y',
                          },
                          {
                            label: 'Major',
                            data: flat(major),
                            borderColor: '#EA580C',
                            borderWidth: 1.2,
                            borderDash: [6, 6],
                            pointRadius: 0,
                            fill: false,
                            yAxisID: 'y',
                          },
                          {
                            label: 'Critical',
                            data: flat(critical),
                            borderColor: '#C82333',
                            borderWidth: 1.5,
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
                            grid: { color: 'rgba(15,23,42,0.05)' },
                            ticks: { color: '#4B5563', font: { family: 'monospace', size: 10 } },
                          },
                          y: {
                            type: 'linear',
                            position: 'left',
                            beginAtZero: true,
                            grid: { color: 'rgba(15,23,42,0.05)' },
                            ticks: { color: '#4B5563', font: { family: 'monospace', size: 10 } },
                            title: { display: true, text: 'Water Level (m)', color: '#4B5563', font: { size: 10 } },
                          },
                          yRain: {
                            type: 'linear',
                            position: 'right',
                            beginAtZero: true,
                            grid: { drawOnChartArea: false },
                            ticks: { color: '#2563EB', font: { family: 'monospace', size: 10 } },
                            title: { display: true, text: 'Rainfall (mm)', color: '#2563EB', font: { size: 10 } },
                          },
                        },
                        plugins: {
                          legend: {
                            position: 'top',
                            labels: { color: '#374151', font: { family: 'monospace', size: 10 }, boxWidth: 12 },
                          },
                        },
                      }}
                    />
                  </div>
                </div>

                {/* 4-Day Prediction Table */}
                <div className="w-full overflow-x-auto rounded-xl border border-[#E6E1D6] bg-white">
                  <table className="w-full text-left font-mono text-xs border-collapse min-w-[680px]">
                    <thead>
                      <tr className="bg-[#F5F2EB] text-[#374151] text-[10px] uppercase tracking-wider border-b border-[#E6E1D6]">
                        <th className="py-3 px-4">Horizon</th>
                        <th className="py-3 px-4">Target Date</th>
                        <th className="py-3 px-4">Predicted Level</th>
                        <th className="py-3 px-4">Projected Rainfall</th>
                        <th className="py-3 px-4">Flood Risk</th>
                        <th className="py-3 px-4">ML Engine</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1EDE4]">
                      {st.predictions.length > 0 ? (
                        st.predictions.map((p) => {
                          const delta = p.predicted_water_level - curLevel;
                          const pr = riskMeta(p.predicted_water_level, alertLvl, minor, major, critical);
                          return (
                            <tr key={p.prediction_day} className="hover:bg-[#FAF8F4] transition-colors">
                              <td className="py-3 px-4 font-bold text-[#0E5A64]">Day +{p.prediction_day}</td>
                              <td className="py-3 px-4 text-[#4B5563]">{p.prediction_date}</td>
                              <td className="py-3 px-4 font-bold text-[#111827] text-sm tabular-nums">
                                {p.predicted_water_level.toFixed(2)} m
                                {delta > 0.05 && (
                                  <span className="text-[10px] text-[#B91C1C] font-normal ml-1.5">â–² +{delta.toFixed(2)}</span>
                                )}
                                {delta < -0.05 && (
                                  <span className="text-[10px] text-[#15803D] font-normal ml-1.5">â–¼ {delta.toFixed(2)}</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-[#2563EB]">{p.predicted_rainfall.toFixed(2)} mm</td>
                              <td className="py-3 px-4">
                                <span className={`text-[10px] uppercase font-bold px-2.5 py-0.5 rounded-full border ${pr.badge}`}>
                                  {p.flood_status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-[11px] text-[#6B7280]">{p.model_name}</td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-[#6B7280] text-xs">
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
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function PredictionsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F4]" />}>
      <RiverProvider>
        <PredictionsContent />
      </RiverProvider>
    </Suspense>
  );
}
