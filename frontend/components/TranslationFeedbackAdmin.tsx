'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { TranslationFeedbackItem } from '@/lib/types';

export default function TranslationFeedbackAdmin() {
  const [items, setItems] = useState<TranslationFeedbackItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [keyEdits, setKeyEdits] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    api
      .adminListTranslationFeedback(filter === 'all' ? undefined : filter)
      .then((rows) => setItems(rows))
      .catch(() => setError('Could not load translation feedback.'))
      .finally(() => setLoading(false));
  }, [filter]);

  useEffect(() => {
    // Initial/filter-change data fetch; load() sets loading state before the request starts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const updateStatus = async (id: string, status: 'approved' | 'rejected' | 'pending') => {
    try {
      await api.adminUpdateTranslationFeedback(id, {
        status,
        message_key: keyEdits[id] || undefined,
      });
      load();
    } catch {
      setError('Failed to update feedback status.');
    }
  };

  return (
    <section className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <i className="fas fa-language text-cyan-400" />
            <span>Translation Issue Reports</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Approve verified corrections here, then run <code className="text-cyan-300">npm run i18n:apply-feedback</code> to update{' '}
            <code className="text-cyan-300">messages/*.json</code> and lock keys in <code className="text-cyan-300">messages/.locked.json</code>.
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          {(['pending', 'approved', 'rejected', 'all'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg font-semibold capitalize cursor-pointer transition ${
                filter === tab
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="text-xs text-rose-300 bg-rose-950/40 border border-rose-500/40 p-3 rounded-xl">{error}</div>}

      {loading ? (
        <div className="text-xs text-slate-400 py-6 text-center animate-pulse">Loading feedback submissions...</div>
      ) : items.length === 0 ? (
        <div className="text-xs text-slate-400 py-6 text-center">No translation feedback items in this filter.</div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 font-mono uppercase font-bold">
                    {item.language}
                  </span>
                  <span className="text-slate-400 font-mono truncate max-w-md">{item.page_url}</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {item.status.toUpperCase()} · {item.created_at}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800">
                  <div className="text-[10px] uppercase text-slate-400 mb-1">Text on screen</div>
                  <div className="text-slate-200 break-words">{item.original_text}</div>
                </div>
                <div className="bg-slate-900 rounded-lg p-2.5 border border-slate-800">
                  <div className="text-[10px] uppercase text-slate-400 mb-1">Suggested correction</div>
                  <div className="text-emerald-300 break-words">{item.suggested_text}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <input
                  type="text"
                  placeholder="Optional message key (e.g. header.emergency)"
                  defaultValue={item.message_key || ''}
                  onChange={(e) => setKeyEdits((prev) => ({ ...prev, [item.id]: e.target.value }))}
                  className="flex-1 min-w-[220px] bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateStatus(item.id, 'approved')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => updateStatus(item.id, 'rejected')}
                    className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-semibold cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
