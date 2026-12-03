'use client';

import { useEffect, useState } from 'react';
import { Chart } from 'react-chartjs-2';
import '@/lib/chart';
import { api } from '@/lib/api';
import type { StationInfo } from '@/lib/types';

interface Props {
  riverKey: string;
  riverName: string;
  assignedStationId: number | null;
  onExpand?: (stations: StationInfo[]) => void;
}

export default function BasinMappingCard({ riverKey, riverName, assignedStationId, onExpand }: Props) {
  const [stations, setStations] = useState<StationInfo[]>([]);
  const [loadedKey, setLoadedKey] = useState('');

  useEffect(() => {
    if (!riverKey) return;
    let active = true;
    api
      .stations(riverKey)
      .then((rows) => {
        if (active) {
          setStations(rows);
          setLoadedKey(riverKey);
        }
      })
      .catch(() => {
        if (active) {
          setStations([]);
          setLoadedKey(riverKey);
        }
      });
    return () => {
      active = false;
    };
  }, [riverKey]);

  const loading = Boolean(riverKey && loadedKey !== riverKey);
  const visibleStations = riverKey && loadedKey === riverKey ? stations : [];
  const assignedStation = assignedStationId ? visibleStations.find((s) => s.id === assignedStationId) ?? null : null;

  const openModal = () => onExpand?.(visibleStations);

  return (
    <section
      role="button"
      tabIndex={0}
      aria-label="Expand Basin Critical Threshold Mapping chart and data table"
      onClick={openModal}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          openModal();
        }
      }}
      className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 space-y-2 h-full min-h-[380px] flex flex-col cursor-pointer hover:border-[#0E5A64]/50 transition focus:outline-none focus:ring-2 focus:ring-[#0E5A64]"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <i className="fas fa-chart-bar text-[#0E5A64] text-sm" />
          <h2 className="text-sm font-bold text-[#111827]">
            {riverName} — Basin Threshold Mapping ({visibleStations.length} Stations)
          </h2>
        </div>
        <div className="flex items-center gap-2.5">
          {assignedStation && (
            <span className="text-[11px] font-semibold text-[#0E5A64] bg-[#E8F2F3] px-2.5 py-0.5 rounded-full">
              Active: {assignedStation.name.replace(/^Station\s+\d+\s*[-–·]\s*/i, '')}
            </span>
          )}
          <span className="text-[11px] font-medium text-[#6B7280]">Expand ↗</span>
        </div>
      </div>

      <p className="text-xs text-[#6B7280]">
        Live gauge levels across {riverName} compared against Minor, Major, and Critical thresholds.
      </p>

      {loading ? (
        <div className="flex-1 rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] animate-pulse min-h-[260px] mt-2" />
      ) : visibleStations.length === 0 ? (
        <div className="flex-1 rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-4 flex items-center justify-center text-xs text-[#6B7280] text-center mt-2">
          No gauging stations configured for {riverName} yet.
        </div>
      ) : (
        <>
          {/* Mobile vertical bar list for crisp readability at 320-390px */}
          <div className="md:hidden space-y-2.5 pt-2">
            {visibleStations.map((s) => {
              const lvl = parseFloat(s.current_water_level) || 0;
              const minor = parseFloat(s.minor_flood_m) || 0;
              const major = parseFloat(s.major_flood_m) || 0;
              const crit = parseFloat(s.critical_flood_m) || 1;
              const pct = Math.min(100, Math.max(4, (lvl / crit) * 100));
              const isOwn = assignedStation && s.id === assignedStation.id;
              const barColor =
                lvl >= crit
                  ? 'bg-[#C82333]'
                  : lvl >= major
                    ? 'bg-[#EA580C]'
                    : lvl >= minor
                      ? 'bg-[#D97706]'
                      : isOwn
                        ? 'bg-[#0E5A64]'
                        : 'bg-[#7CB3BC]';
              return (
                <div
                  key={s.id}
                  className={`rounded-xl border p-3 space-y-1.5 ${
                    isOwn ? 'bg-[#E8F2F3]/60 border-[#0E5A64]/40' : 'bg-[#FAF8F4] border-[#E6E1D6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#111827] truncate">
                      {s.name.replace(/^Station\s+\d+\s*[-–·]\s*/i, '')}
                    </span>
                    <span className="font-mono font-extrabold text-[#0E5A64] tabular-nums shrink-0">
                      {lvl.toFixed(2)} m
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-white border border-[#E6E1D6] overflow-hidden">
                    <div className={`h-full ${barColor} transition-all duration-500`} style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex flex-wrap justify-between gap-1 text-xs font-mono text-[#6B7280]">
                    <span>Mi: {minor.toFixed(1)}m</span>
                    <span>Ma: {major.toFixed(1)}m</span>
                    <span>Cr: {crit.toFixed(1)}m</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Chart.js multi-station bar + threshold lines */}
          <div className="hidden md:block relative w-full overflow-hidden flex-1 min-h-[260px] pt-3">
            <Chart
              type="bar"
              data={{
                labels: visibleStations.map((s) => s.name.replace(/^Station\s+\d+\s*[-–·]\s*/i, '')),
                datasets: [
                  {
                    type: 'bar',
                    label: 'Current Level (m)',
                    data: visibleStations.map((s) => parseFloat(s.current_water_level)),
                    backgroundColor: visibleStations.map((s) =>
                      assignedStation && s.id === assignedStation.id ? '#0E5A64' : '#7CB3BC'
                    ),
                    order: 1,
                    borderRadius: 6,
                  },
                  {
                    type: 'line',
                    label: 'Minor (m)',
                    data: visibleStations.map((s) => parseFloat(s.minor_flood_m)),
                    borderColor: '#D97706',
                    pointRadius: 3.5,
                    borderWidth: 2,
                  },
                  {
                    type: 'line',
                    label: 'Major (m)',
                    data: visibleStations.map((s) => parseFloat(s.major_flood_m)),
                    borderColor: '#EA580C',
                    pointRadius: 3.5,
                    borderWidth: 2,
                  },
                  {
                    type: 'line',
                    label: 'Critical (m)',
                    data: visibleStations.map((s) => parseFloat(s.critical_flood_m)),
                    borderColor: '#C82333',
                    pointRadius: 3.5,
                    borderWidth: 2,
                  },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(15,23,42,0.06)' },
                    ticks: { color: '#4B5563', font: { family: 'monospace', size: 11 } },
                  },
                  x: {
                    grid: { display: false },
                    ticks: { color: '#374151', font: { size: 11 }, maxRotation: 45, autoSkip: true },
                  },
                },
                plugins: {
                  legend: {
                    labels: { color: '#374151', font: { size: 11 }, boxWidth: 12 },
                  },
                },
              }}
            />
          </div>
        </>
      )}
    </section>
  );
}
