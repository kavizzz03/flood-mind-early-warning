'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

interface LatestDbReading {
  station_id: number;
  station_name: string;
  river_key: string;
  unit: string;
  water_level: number | null;
  rainfall_mm: number;
  alert_status: string;
  alert_flood_m?: number | null;
  minor_flood_m?: number | null;
  major_flood_m?: number | null;
  recorded_at: string;
}

interface DmcIngestionStatus {
  status: 'completed' | 'skipped' | 'never_run' | string;
  ingested_at?: string;
  pdf_url?: string;
  pdf_filename?: string;
  pdf_sha256?: string;
  pdf_deleted_after_ingest?: boolean;
  report_datetime?: string;
  ingested_counts?: Record<string, number>;
  total_ingested?: number;
  ml_forecast_triggered?: boolean;
  reason?: string;
  errors?: string[];
  last_db_updated_at?: string | null;
  db_counts_by_river?: Record<string, number>;
  latest_db_readings?: LatestDbReading[];
}

interface DmcIngestionAdminPanelProps {
  onNotice?: (message: string) => void;
}

const RIVER_CARDS = [
  { key: 'kelani', label: 'Kelani River', expected: 7, accent: 'border-sky-200 bg-sky-50/70 text-sky-900' },
  { key: 'kalu', label: 'Kalu Ganga', expected: 5, accent: 'border-emerald-200 bg-emerald-50/70 text-emerald-900' },
  { key: 'mahaweli', label: 'Mahaweli River', expected: 5, accent: 'border-indigo-200 bg-indigo-50/70 text-indigo-900' },
  { key: 'nilwala', label: 'Nilwala Ganga', expected: 4, accent: 'border-teal-200 bg-teal-50/70 text-teal-900' },
] as const;

export default function DmcIngestionAdminPanel({ onNotice }: DmcIngestionAdminPanelProps) {
  const [data, setData] = useState<DmcIngestionStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [running, setRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [riverFilter, setRiverFilter] = useState<string>('all');
  const [stationSearch, setStationSearch] = useState<string>('');

  const filteredReadings = useMemo(() => {
    const list = data?.latest_db_readings ?? [];
    const q = stationSearch.trim().toLowerCase();
    return list.filter((row) => {
      if (riverFilter !== 'all' && row.river_key !== riverFilter) return false;
      if (q && !row.station_name.toLowerCase().includes(q) && !row.river_key.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data?.latest_db_readings, riverFilter, stationSearch]);

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/ingest-dmc/status', { credentials: 'include' });
      if (!res.ok) {
        const text = await res.text();
        let detail = text;
        try {
          const parsed = JSON.parse(text);
          detail = parsed.detail || parsed.error || text;
        } catch {
          // keep raw text
        }
        throw new Error(detail || `Failed with status ${res.status}`);
      }
      const json: DmcIngestionStatus = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load DMC ingestion status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const triggerIngest = async (force: boolean) => {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/ingest-dmc?force=${force ? 'true' : 'false'}&run_predictions=true`,
        { method: 'POST', credentials: 'include' }
      );
      if (!res.ok) {
        const text = await res.text();
        let detail = text;
        try {
          const parsed = JSON.parse(text);
          detail = parsed.detail || parsed.error || text;
        } catch {
          // keep raw text
        }
        throw new Error(detail || `Ingestion failed with status ${res.status}`);
      }
      const json: DmcIngestionStatus = await res.json();
      setData(json);
      if (onNotice) {
        onNotice(
          json.status === 'skipped'
            ? 'DMC PDF is already up to date (skipped).'
            : `DMC ingestion completed: ${json.total_ingested ?? 0} stations updated.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'DMC ingestion failed.';
      setError(msg);
      if (onNotice) onNotice(`DMC ingestion error: ${msg}`);
    } finally {
      setRunning(false);
    }
  };

  const statusBadge = () => {
    const st = data?.status ?? 'never_run';
    if (st === 'completed') {
      return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">Completed</span>;
    }
    if (st === 'skipped') {
      return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-800">Up to Date</span>;
    }
    return <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">Never Run</span>;
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold text-slate-900">DMC Hydrological PDF Pipeline</h2>
              {statusBadge()}
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <i className="fas fa-trash-can-arrow-up text-[10px]" />
                {data?.pdf_deleted_after_ingest ? 'Downloaded PDF Deleted After DB Save' : 'Auto-Delete PDF After DB Save'}
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Fetches the latest DMC water level &amp; rainfall PDF, stores all 4 rivers in the database, automatically deletes the temporary PDF, and queues ML forecasts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchStatus()}
              disabled={loading || running}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <i className="fas fa-rotate mr-1.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void triggerIngest(false)}
              disabled={running}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              <i className={`fas ${running ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-down'} mr-1.5`} />
              {running ? 'Running...' : 'Sync Latest PDF'}
            </button>
            <button
              type="button"
              onClick={() => void triggerIngest(true)}
              disabled={running}
              className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-sm font-medium hover:bg-slate-900 disabled:opacity-50"
            >
              Force Re-ingest
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            <i className="fas fa-circle-exclamation mr-2" />
            {error}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Last DB Data Update</div>
          <div className="text-base font-bold text-slate-900 mt-1 font-mono">
            {loading ? 'Loading...' : data?.last_db_updated_at || data?.report_datetime || '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Latest recorded_at in DB</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Last PDF Sync Run</div>
          <div className="text-sm font-semibold text-slate-800 mt-1.5">
            {data?.ingested_at ? new Date(data.ingested_at).toLocaleString() : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {data?.report_datetime ? `Report: ${data.report_datetime}` : 'Awaiting next DMC PDF'}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">DB Stations Active</div>
          <div className="text-lg font-bold text-slate-900 mt-1">
            {data?.latest_db_readings?.length ?? data?.total_ingested ?? 0}{' '}
            <span className="text-sm font-normal text-slate-400">/ 21</span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">ML Forecast &amp; PDF Cleanup</div>
          <div className="text-sm font-bold text-slate-900 mt-1.5">
            {data?.ml_forecast_triggered ? 'ML Queued' : 'Ready'} &bull;{' '}
            <span className="text-emerald-700">{data?.pdf_deleted_after_ingest ? 'PDF Deleted' : 'Auto-Clean'}</span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-4">
          Stations Stored in DB by River
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {RIVER_CARDS.map((river) => {
            const count = data?.db_counts_by_river?.[river.key] ?? data?.ingested_counts?.[river.key] ?? 0;
            return (
              <div key={river.key} className={`rounded-xl border p-4 ${river.accent}`}>
                <div className="text-sm font-semibold">{river.label}</div>
                <div className="text-2xl font-bold mt-1">
                  {count} <span className="text-xs font-normal opacity-75">/ {river.expected} stations</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Latest Stored DB Water Level & Rainfall Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Latest River Water Levels &amp; Rainfall (From Database)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing latest stored telemetry across all 21 stations &bull; Last DB update:{' '}
              <span className="font-mono font-semibold text-slate-700">{data?.last_db_updated_at || '—'}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {(['all', 'kelani', 'kalu', 'nilwala', 'mahaweli'] as const).map((rk) => (
                <button
                  key={rk}
                  type="button"
                  onClick={() => setRiverFilter(rk)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                    riverFilter === rk ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {rk === 'all' ? 'All Rivers' : rk}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={stationSearch}
              onChange={(e) => setStationSearch(e.target.value)}
              placeholder="Search station..."
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left">Station</th>
                <th className="px-4 py-2.5 text-left">River</th>
                <th className="px-4 py-2.5 text-right">Water Level</th>
                <th className="px-4 py-2.5 text-right">Rainfall (mm)</th>
                <th className="px-4 py-2.5 text-center">Alert Status</th>
                <th className="px-4 py-2.5 text-right">Last Updated (DB)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">
                    Loading latest database records...
                  </td>
                </tr>
              ) : filteredReadings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">
                    No matching station telemetry found in database.
                  </td>
                </tr>
              ) : (
                filteredReadings.map((row) => {
                  const stUp = (row.alert_status || '').toUpperCase();
                  const badgeCls = stUp.includes('CRITICAL') || stUp.includes('MAJOR')
                    ? 'bg-red-100 text-red-800 border-red-200'
                    : stUp.includes('MINOR')
                    ? 'bg-orange-100 text-orange-800 border-orange-200'
                    : stUp.includes('ALERT')
                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-200';
                  return (
                    <tr key={row.station_id} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{row.station_name}</td>
                      <td className="px-4 py-2.5 capitalize text-slate-600">{row.river_key}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                        {row.water_level !== null ? `${row.water_level.toFixed(2)} ${row.unit}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-700">
                        {row.rainfall_mm.toFixed(1)} mm
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeCls}`}>
                          {row.alert_status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600">
                        {row.recorded_at || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {data?.pdf_url && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm text-slate-600">
            <span className="font-semibold text-slate-800">Source PDF:</span>{' '}
            <a
              href={data.pdf_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:underline break-all"
            >
              {data.pdf_filename || data.pdf_url}
            </a>
          </div>
          {data.pdf_sha256 && (
            <div className="text-xs font-mono text-slate-400">
              SHA-256: {data.pdf_sha256.slice(0, 12)}…
            </div>
          )}
        </div>
      )}

      {data?.errors && data.errors.length > 0 && (
        <div className="bg-amber-50 rounded-2xl border border-amber-200 p-5">
          <h4 className="text-sm font-bold text-amber-900 mb-2">Warnings / Errors</h4>
          <ul className="list-disc list-inside text-xs text-amber-800 space-y-1">
            {data.errors.map((errMsg, idx) => (
              <li key={idx}>{errMsg}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
