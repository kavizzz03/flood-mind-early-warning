'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';

type LandslideItem = Awaited<ReturnType<typeof api.adminListLandslides>>['items'][number];
type LandslideSummary = Awaited<ReturnType<typeof api.adminListLandslides>>['summary'];

export default function LandslideAdminPanel({
  onNotice,
}: {
  onNotice: (n: { text: string; ok: boolean }) => void;
}) {
  const [items, setItems] = useState<LandslideItem[]>([]);
  const [summary, setSummary] = useState<LandslideSummary | null>(null);
  const [availableDistricts, setAvailableDistricts] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [inspectItem, setInspectItem] = useState<LandslideItem | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState('Manual Landslide Risk Marking');
  const [manualDistrict, setManualDistrict] = useState('');
  const [manualRed, setManualRed] = useState('');
  const [manualAmber, setManualAmber] = useState('');
  const [manualYellow, setManualYellow] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminListLandslides({
        page,
        page_size: pageSize,
        search,
        district: districtFilter,
        level: levelFilter,
      });
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.total_pages);
      setAvailableDistricts(res.available_districts);
      setSummary(res.summary);
    } catch (err) {
      onNotice({ text: err instanceof Error ? err.message : 'Failed to load landslide reports.', ok: false });
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, districtFilter, levelFilter, onNotice]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await api.adminSyncLandslides(5, true);
      onNotice({
        text: `DMC Sync: ${res.newly_saved} new saved, ${res.skipped_existing} duplicate(s) skipped, ${res.deleted_pdfs} PDF(s) cleaned up.`,
        ok: res.success,
      });
      setPage(1);
      await loadData();
    } catch (err) {
      onNotice({ text: err instanceof Error ? err.message : 'DMC landslide sync failed.', ok: false });
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleActive = async (item: LandslideItem) => {
    try {
      await api.adminUpdateLandslide(item.doc_id, { is_active: !item.is_active });
      onNotice({
        text: `Marked "${item.metadata?.message_id || item.doc_id}" as ${!item.is_active ? 'Active' : 'Archived'}.`,
        ok: true,
      });
      await loadData();
    } catch (err) {
      onNotice({ text: err instanceof Error ? err.message : 'Failed to update status.', ok: false });
    }
  };

  const handleDelete = async (item: LandslideItem) => {
    if (!confirm(`Delete landslide report "${item.metadata?.message_id || item.doc_id}"?`)) return;
    try {
      await api.adminDeleteLandslide(item.doc_id);
      onNotice({ text: 'Landslide report deleted from DB.', ok: true });
      await loadData();
    } catch (err) {
      onNotice({ text: err instanceof Error ? err.message : 'Failed to delete report.', ok: false });
    }
  };

  const parseDsdInput = (raw: string) =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((dsd) => ({ dsd, marker: '*', change_code: 'newly_added', change_description: 'Manual marking' }));

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualDistrict.trim()) {
      onNotice({ text: 'District name is required.', ok: false });
      return;
    }
    setSavingManual(true);
    try {
      await api.adminCreateLandslide({
        title: manualTitle.trim() || 'Manual Landslide Risk Marking',
        notes: manualNotes.trim(),
        is_active: true,
        districts: [
          {
            district: manualDistrict.trim(),
            level_1_yellow: parseDsdInput(manualYellow),
            level_2_amber: parseDsdInput(manualAmber),
            level_3_red: parseDsdInput(manualRed),
          },
        ],
      });
      onNotice({ text: 'Manual landslide marking saved to DB.', ok: true });
      setManualOpen(false);
      setManualDistrict('');
      setManualRed('');
      setManualAmber('');
      setManualYellow('');
      setManualNotes('');
      await loadData();
    } catch (err) {
      onNotice({ text: err instanceof Error ? err.message : 'Failed to save manual marking.', ok: false });
    } finally {
      setSavingManual(false);
    }
  };

  const inputCls =
    'w-full bg-white border border-slate-300 rounded-xl px-3 min-h-[40px] py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100';

  return (
    <div className="space-y-5">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        {[
          { label: 'Total DB Reports', val: summary?.total_reports ?? 0, cls: 'text-[#0F294A]', bg: 'bg-slate-100 text-slate-700', icon: 'fa-database' },
          { label: 'Active Reports', val: summary?.active_reports ?? 0, cls: 'text-blue-600', bg: 'bg-blue-50 text-blue-600', icon: 'fa-shield-halved' },
          { label: 'Latest Level 3 (Red)', val: summary?.latest_red ?? 0, cls: 'text-red-600', bg: 'bg-red-50 text-red-600', icon: 'fa-triangle-exclamation' },
          { label: 'Latest Level 2 (Amber)', val: summary?.latest_amber ?? 0, cls: 'text-amber-600', bg: 'bg-amber-50 text-amber-600', icon: 'fa-circle-exclamation' },
          { label: 'Latest Level 1 (Yellow)', val: summary?.latest_yellow ?? 0, cls: 'text-yellow-600', bg: 'bg-yellow-50 text-yellow-700', icon: 'fa-eye' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] text-slate-500 font-medium">{k.label}</div>
              <div className={`text-2xl font-black mt-0.5 ${k.cls}`}>{k.val}</div>
            </div>
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${k.bg}`}>
              <i className={`fas ${k.icon} text-sm`} />
            </div>
          </div>
        ))}
      </div>

      {/* DMC Sync & Auto-Scheduler Info Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
            <i className="fas fa-mountain text-amber-600" />
            <span>DMC / NBRO Landslide Early Warning Sync</span>
          </h3>
          <p className="text-xs text-slate-600">
            Fetches only <strong>new</strong> DMC PDFs (duplicates skipped automatically), extracts Level 1/2/3 DSDs into Firestore, and <strong>deletes downloaded PDFs</strong> after saving. Also runs automatically with the ML Auto-Scheduler (6h / 1d).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="px-4 min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
          >
            <i className="fas fa-plus mr-1.5" />
            Add Manual Marking
          </button>
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="px-4 min-h-[40px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60 transition"
          >
            <i className={`fas fa-rotate mr-1.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing DMC PDFs...' : 'Sync New DMC Reports'}
          </button>
        </div>
      </div>

      {/* Large-Data Search, Filter & Paginated Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search Message ID, District, DSD..."
            className={`${inputCls} lg:col-span-2`}
          />
          <select
            value={districtFilter}
            onChange={(e) => {
              setDistrictFilter(e.target.value);
              setPage(1);
            }}
            className={inputCls}
          >
            <option value="">All Districts ({availableDistricts.length})</option>
            {availableDistricts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            value={levelFilter}
            onChange={(e) => {
              setLevelFilter(e.target.value);
              setPage(1);
            }}
            className={inputCls}
          >
            <option value="">All Warning Levels</option>
            <option value="level_3_red">Level 3 (Red - Evacuation)</option>
            <option value="level_2_amber">Level 2 (Amber - Alert)</option>
            <option value="level_1_yellow">Level 1 (Yellow - Watch)</option>
          </select>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className={inputCls}
          >
            <option value={10}>10 rows / page</option>
            <option value={25}>25 rows / page</option>
            <option value={50}>50 rows / page</option>
            <option value={100}>100 rows / page</option>
          </select>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="p-3">Published &amp; Message ID</th>
                <th className="p-3">Source</th>
                <th className="p-3">Districts &amp; Risk Counts</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400 font-mono">
                    Loading landslide records...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">
                    No landslide reports match the current filters. Click &ldquo;Sync New DMC Reports&rdquo; to fetch from DMC.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.doc_id} className="hover:bg-slate-50/80">
                    <td className="p-3">
                      <div className="font-bold text-[#0F294A]">{item.title}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {item.published_iso || item.analyzed_at} &bull; {item.metadata?.message_id || item.doc_id}
                      </div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          item.source_type === 'manual'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        {item.source_type === 'manual' ? 'Manual Marking' : 'DMC Auto'}
                      </span>
                    </td>
                    <td className="p-3 space-y-1">
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                        <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                          L3 Red: {item.summary?.level_3_red_count ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                          L2 Amber: {item.summary?.level_2_amber_count ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-yellow-50 text-yellow-800 border border-yellow-200">
                          L1 Yellow: {item.summary?.level_1_yellow_count ?? 0}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-md">
                        {(item.districts || []).map((d) => d.district).join(', ') || 'No districts'}
                      </div>
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(item)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer border ${
                          item.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {item.is_active ? 'Active' : 'Archived'}
                      </button>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap space-x-2.5">
                      <button
                        type="button"
                        onClick={() => setInspectItem(item)}
                        className="text-blue-600 font-semibold hover:underline cursor-pointer"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="text-red-600 font-semibold hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
          <span>
            Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} total record{total === 1 ? '' : 's'})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer font-semibold"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer font-semibold"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Inspect Modal */}
      {inspectItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0F294A]">{inspectItem.title}</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {inspectItem.metadata?.message_id || inspectItem.doc_id} &bull; {inspectItem.published_iso}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <i className="fas fa-times" />
              </button>
            </div>
            {inspectItem.metadata?.validity_period_raw && (
              <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-700">
                <strong>Validity:</strong> {inspectItem.metadata.validity_period_raw}
              </div>
            )}
            {inspectItem.metadata?.special_attention_areas && (
              <div className="text-xs bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900">
                <strong>Special Attention:</strong> {inspectItem.metadata.special_attention_areas}
              </div>
            )}
            <div className="space-y-3">
              {(inspectItem.districts || []).map((d) => (
                <div key={d.district} className="border border-slate-200 rounded-xl p-3 space-y-2 text-xs">
                  <div className="font-bold text-[#0F294A]">{d.district} District</div>
                  {d.level_3_red?.length > 0 && (
                    <div className="text-red-700">
                      <strong>Level 3 (Red):</strong> {d.level_3_red.map((x) => `${x.marker || ''}${x.dsd}`).join(', ')}
                    </div>
                  )}
                  {d.level_2_amber?.length > 0 && (
                    <div className="text-amber-700">
                      <strong>Level 2 (Amber):</strong> {d.level_2_amber.map((x) => `${x.marker || ''}${x.dsd}`).join(', ')}
                    </div>
                  )}
                  {d.level_1_yellow?.length > 0 && (
                    <div className="text-yellow-800">
                      <strong>Level 1 (Yellow):</strong> {d.level_1_yellow.map((x) => `${x.marker || ''}${x.dsd}`).join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Manual Marking Modal */}
      {manualOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveManual}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-6 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-base font-bold text-[#0F294A]">Add Manual Landslide Marking</h3>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 cursor-pointer"
              >
                <i className="fas fa-times" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Report Title</label>
              <input value={manualTitle} onChange={(e) => setManualTitle(e.target.value)} required className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">District *</label>
              <input
                value={manualDistrict}
                onChange={(e) => setManualDistrict(e.target.value)}
                required
                placeholder="e.g. Kandy, Ratnapura, Nuwara Eliya"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-red-700 mb-1">Level 3 (Red - Evacuation DSDs, comma separated)</label>
              <input value={manualRed} onChange={(e) => setManualRed(e.target.value)} placeholder="e.g. Ududumbara, Medadumbara" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-amber-700 mb-1">Level 2 (Amber - Alert DSDs, comma separated)</label>
              <input value={manualAmber} onChange={(e) => setManualAmber(e.target.value)} placeholder="e.g. Pathadumbara" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-yellow-800 mb-1">Level 1 (Yellow - Watch DSDs, comma separated)</label>
              <input value={manualYellow} onChange={(e) => setManualYellow(e.target.value)} placeholder="e.g. Yatinuwara, Udunuwara" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
              <input value={manualNotes} onChange={(e) => setManualNotes(e.target.value)} placeholder="Optional field notes" className={inputCls} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="px-4 min-h-[38px] rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={savingManual}
                className="px-5 min-h-[38px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {savingManual ? 'Saving...' : 'Save Marking'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
