'use client';

import { useCallback, useEffect, useState } from 'react';

interface DmcIngestionStatus {
  status: 'completed' | 'skipped' | 'never_run' | string;
  ingested_at?: string;
  pdf_url?: string;
  pdf_filename?: string;
  pdf_sha256?: string;
  report_datetime?: string;
  ingested_counts?: Record<string, number>;
  total_ingested?: number;
  ml_forecast_triggered?: boolean;
  reason?: string;
  errors?: string[];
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

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/ingest-dmc/status', { credentials: 'include' });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Failed with status ${res.status}`);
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
        throw new Error(text || `Ingestion failed with status ${res.status}`);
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
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold text-slate-900">DMC Hydrological PDF Pipeline</h2>
              {statusBadge()}
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Fetches the latest DMC water level &amp; rainfall PDF, extracts all 4 rivers, updates Firestore, and triggers ML forecasts.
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
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Report Timestamp</div>
          <div className="text-lg font-bold text-slate-900 mt-1">
            {loading ? 'Loading...' : data?.report_datetime || '—'}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Last Ingested</div>
          <div className="text-sm font-semibold text-slate-800 mt-1.5">
            {data?.ingested_at ? new Date(data.ingested_at).toLocaleString() : '—'}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Stations Updated</div>
          <div className="text-lg font-bold text-slate-900 mt-1">
            {data?.total_ingested ?? 0} <span className="text-sm font-normal text-slate-400">/ 21</span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">ML Forecast</div>
          <div className="text-lg font-bold text-slate-900 mt-1">
            {data?.ml_forecast_triggered ? 'Triggered' : '—'}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-4">
          Extracted Stations by River
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {RIVER_CARDS.map((river) => {
            const count = data?.ingested_counts?.[river.key] ?? 0;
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
