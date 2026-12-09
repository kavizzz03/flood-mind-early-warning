'use client';

import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';

type PublicLandslideItem = Awaited<ReturnType<typeof api.publicLandslides>>['items'][number];

function parsePublishedMs(item: PublicLandslideItem): number {
  const datePart = (item.published_date || '').trim();
  const timePart = (item.published_time || '00:00').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    const t = /^\d{2}:\d{2}$/.test(timePart) ? timePart : '00:00';
    const ms = Date.parse(`${datePart}T${t}:00+05:30`);
    if (Number.isFinite(ms)) return ms;
  }
  if (item.analyzed_at) {
    const ms = Date.parse(item.analyzed_at.replace(' ', 'T') + '+05:30');
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

function isWithinLast24Hours(item: PublicLandslideItem, nowMs: number): boolean {
  const ms = parsePublishedMs(item);
  if (!ms) return false;
  const diff = nowMs - ms;
  return diff >= -3600 * 1000 && diff <= 24 * 60 * 60 * 1000;
}

function LandslideRoadblockIllustration({ active }: { active: boolean }) {
  return (
    <div className="relative w-full sm:w-52 h-28 rounded-xl bg-gradient-to-br from-[#0B2340] via-[#133357] to-[#1E456E] border border-white/15 overflow-hidden shrink-0 flex items-center justify-center shadow-inner">
      <svg viewBox="0 0 220 110" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="fmHillGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id="fmSlopeGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#78350F" />
            <stop offset="100%" stopColor="#451A03" />
          </linearGradient>
        </defs>

        {/* Background hill & slope */}
        <path d="M0,110 L0,22 L78,34 L126,82 L220,82 L220,110 Z" fill="url(#fmHillGrad)" />
        <path d="M0,26 L75,38 L120,84 L92,88 L55,54 L0,45 Z" fill="url(#fmSlopeGrad)" opacity="0.9" />

        {/* Road surface */}
        <rect x="0" y="84" width="220" height="26" fill="#0F172A" />
        <line x1="12" y1="97" x2="42" y2="97" stroke="#F8FAFC" strokeWidth="2" strokeDasharray="8 6" opacity="0.55" />
        <line x1="158" y1="97" x2="210" y2="97" stroke="#F8FAFC" strokeWidth="2" strokeDasharray="8 6" opacity="0.55" />

        {/* Animated falling landslide rocks */}
        <g className={active ? 'animate-bounce' : ''} style={{ animationDuration: '2.1s' }}>
          <circle cx="84" cy="54" r="6.5" fill="#B45309" stroke="#F59E0B" strokeWidth="1" />
          <circle cx="98" cy="67" r="5" fill="#92400E" stroke="#FBBF24" strokeWidth="1" />
          <circle cx="110" cy="77" r="7.5" fill="#78350F" stroke="#F59E0B" strokeWidth="1" />
          <polygon points="90,84 103,72 118,84" fill="#92400E" />
        </g>

        {/* Roadblock barrier */}
        <g transform="translate(132, 64)">
          <rect x="6" y="18" width="4" height="14" fill="#94A3B8" />
          <rect x="34" y="18" width="4" height="14" fill="#94A3B8" />
          <rect x="0" y="8" width="44" height="12" rx="2.5" fill="#F59E0B" stroke="#78350F" strokeWidth="1.2" />
          <path d="M7,8 L14,20 M19,8 L26,20 M31,8 L38,20" stroke="#0F172A" strokeWidth="3" />
          {/* Flashing caution beacon */}
          <circle
            cx="22"
            cy="3"
            r="4.5"
            fill={active ? '#EF4444' : '#10B981'}
            className={active ? 'animate-ping' : ''}
            opacity="0.75"
          />
          <circle cx="22" cy="3" r="3" fill={active ? '#EF4444' : '#10B981'} />
        </g>

        {/* Rain streaks when active */}
        {active && (
          <g stroke="#38BDF8" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" className="animate-pulse">
            <line x1="150" y1="10" x2="145" y2="24" />
            <line x1="172" y1="14" x2="167" y2="28" />
            <line x1="194" y1="8" x2="189" y2="22" />
            <line x1="125" y1="16" x2="120" y2="30" />
          </g>
        )}
      </svg>
      <span
        className={`absolute bottom-1.5 left-2 px-2 py-0.5 rounded-md text-[9.5px] font-bold uppercase tracking-wider backdrop-blur-xs border ${
          active
            ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
            : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
        }`}
      >
        {active ? 'Landslide & Roadblock Watch' : 'Slopes Clear (24h)'}
      </span>
    </div>
  );
}

export default function LandslideDashboardSection({
  selectedDistrict,
  suppressPopup = false,
}: {
  selectedDistrict?: string;
  suppressPopup?: boolean;
}) {
  const [reports, setReports] = useState<PublicLandslideItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPast, setShowPast] = useState(false);
  const [dismissedPopupKey, setDismissedPopupKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .publicLandslides(1, 15)
      .then((res) => {
        if (!active) return;
        setReports(res.items || []);
      })
      .catch(() => {
        if (!active) return;
        setReports([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const nowMs = Date.now();
  const { recent24h, pastReports } = useMemo(() => {
    const rec: PublicLandslideItem[] = [];
    const past: PublicLandslideItem[] = [];
    for (const r of reports) {
      if (isWithinLast24Hours(r, nowMs)) rec.push(r);
      else past.push(r);
    }
    return { recent24h: rec, pastReports: past };
  }, [reports, nowMs]);

  const activeBulletin = recent24h[0] ?? null;

  const districtMatch = useMemo(() => {
    const targetDist = (selectedDistrict || '').trim().toLowerCase();
    if (!targetDist || !activeBulletin) return null;
    const found = (activeBulletin.districts || []).find(
      (d) => d.district.trim().toLowerCase() === targetDist,
    );
    if (!found) return null;
    const highest =
      (found.level_3_red?.length || 0) > 0
        ? 'red'
        : (found.level_2_amber?.length || 0) > 0
          ? 'amber'
          : (found.level_1_yellow?.length || 0) > 0
            ? 'yellow'
            : null;
    if (!highest) return null;
    return { bulletin: activeBulletin, districtData: found, highest };
  }, [selectedDistrict, activeBulletin]);

  const popupKey = districtMatch
    ? `${districtMatch.bulletin.doc_id}:${districtMatch.districtData.district.toLowerCase()}`
    : null;
  const showPopup = Boolean(districtMatch && popupKey && dismissedPopupKey !== popupKey && !suppressPopup);

  return (
    <>
      <section
        id="landslide-alerts"
        aria-label="Landslide Early Warning Announcements"
        className="scroll-mt-24 rounded-2xl bg-white border border-[#E6E1D6] shadow-xs overflow-hidden"
      >
        {/* Header Bar with Animated Landslide & Roadblock Visual */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-[#FAF8F4] via-white to-[#F7F8F5] border-b border-[#E6E1D6] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  activeBulletin
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    activeBulletin ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                  }`}
                />
                {activeBulletin ? 'Current 24-Hour Landslide Announcement' : 'No Active Warning in Last 24 Hours'}
              </span>
              {selectedDistrict && districtMatch && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 border border-red-200 text-red-700">
                  <i className="fas fa-location-dot text-[10px]" />
                  Active Warning in {districtMatch.districtData.district}
                </span>
              )}
            </div>

            <h2 className="text-lg sm:text-xl font-black text-[#0B2340] flex items-center gap-2">
              <i className="fas fa-mountain text-[#B45309]" />
              <span>Landslide Early Warning &amp; Road Safety</span>
            </h2>

            <p className="text-xs text-[#4B5563] leading-relaxed">
              Official bulletins synced from the{' '}
              <strong className="text-[#0B2340]">Disaster Management Centre (DMC)</strong> &amp;{' '}
              <strong className="text-[#0B2340]">National Building Research Institute (NBRO)</strong> alongside{' '}
              <strong className="text-[#0B2340]">Department of Irrigation</strong> flood telemetry.
            </p>
          </div>

          <LandslideRoadblockIllustration active={Boolean(activeBulletin)} />
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-6 space-y-5">
          {loading ? (
            <div className="py-6 text-center text-xs text-slate-500 font-mono">
              Loading official DMC / NBRO landslide announcements...
            </div>
          ) : activeBulletin ? (
            <div className="space-y-4">
              {/* 24-Hour Highlight Strip */}
              <div className="rounded-xl bg-[#FFFBEB] border border-[#FCD34D] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-[#92400E] flex flex-wrap items-center gap-2">
                    <span>{activeBulletin.title}</span>
                    {activeBulletin.metadata?.message_id && (
                      <span className="font-mono px-2 py-0.5 rounded bg-white/80 border border-amber-200 text-[11px]">
                        {activeBulletin.metadata.message_id}
                      </span>
                    )}
                    {activeBulletin.metadata?.update && activeBulletin.metadata.update !== '-' && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-[11px]">
                        {activeBulletin.metadata.update}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#78350F]">
                    Published: <strong>{activeBulletin.published_iso || activeBulletin.analyzed_at}</strong>
                    {activeBulletin.metadata?.validity_period_raw && (
                      <> &bull; Validity: <strong>{activeBulletin.metadata.validity_period_raw}</strong></>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px] font-bold shrink-0">
                  <span className="px-2.5 py-1 rounded-lg bg-red-600 text-white">
                    L3 Red: {activeBulletin.summary?.level_3_red_count ?? 0}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-white">
                    L2 Amber: {activeBulletin.summary?.level_2_amber_count ?? 0}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-yellow-400 text-[#0B2340]">
                    L1 Yellow: {activeBulletin.summary?.level_1_yellow_count ?? 0}
                  </span>
                </div>
              </div>

              {activeBulletin.metadata?.special_attention_areas && (
                <div className="rounded-xl bg-[#FDF2F2] border border-[#FECACA] px-4 py-3 text-xs text-[#991B1B]">
                  <strong>Special Attention Areas:</strong> {activeBulletin.metadata.special_attention_areas}
                </div>
              )}

              {/* District-wise Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(activeBulletin.districts || []).map((d) => {
                  const isSelected =
                    Boolean(selectedDistrict) &&
                    d.district.trim().toLowerCase() === (selectedDistrict || '').trim().toLowerCase();
                  return (
                    <div
                      key={d.district}
                      className={`rounded-xl border p-3.5 space-y-2 text-xs ${
                        isSelected
                          ? 'bg-red-50/50 border-red-300 ring-2 ring-red-100'
                          : 'bg-[#FAF8F4]/70 border-[#E6E1D6]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0B2340] text-sm">{d.district} District</span>
                        {isSelected && (
                          <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">
                            Your Selected District
                          </span>
                        )}
                      </div>
                      {d.level_3_red?.length > 0 && (
                        <div className="text-red-700 leading-relaxed">
                          <span className="font-bold">Level 3 (Red - Evacuate):</span>{' '}
                          {d.level_3_red.map((x) => `${x.marker || ''}${x.dsd}`).join(', ')}
                        </div>
                      )}
                      {d.level_2_amber?.length > 0 && (
                        <div className="text-amber-800 leading-relaxed">
                          <span className="font-bold">Level 2 (Amber - Alert):</span>{' '}
                          {d.level_2_amber.map((x) => `${x.marker || ''}${x.dsd}`).join(', ')}
                        </div>
                      )}
                      {d.level_1_yellow?.length > 0 && (
                        <div className="text-yellow-900 leading-relaxed">
                          <span className="font-bold">Level 1 (Yellow - Watch):</span>{' '}
                          {d.level_1_yellow.map((x) => `${x.marker || ''}${x.dsd}`).join(', ')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* No Last-24-Hour Warning Notice */
            <div className="rounded-xl bg-[#F0F7F4] border border-[#B7DEC9] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <i className="fas fa-circle-check text-[#0E5A64] text-lg mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-[#14532D]">
                    No Active Landslide Warnings Issued in the Last 24 Hours
                  </div>
                  <p className="text-xs text-[#166534]">
                    No new DMC / NBRO landslide early warning announcements have been released in the past 24 hours.
                    {pastReports.length > 0
                      ? ` Below are ${pastReports.length} past landslide warning bulletin(s) for reference.`
                      : ''}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Past Landslide Warnings (Always shown when no 24h warning, or expandable when 24h warning exists) */}
          {pastReports.length > 0 && (
            <div className="pt-2 border-t border-[#E6E1D6] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#4B5563] flex items-center gap-2">
                  <i className="fas fa-clock-rotate-left text-[#0E5A64]" />
                  <span>Past Landslide Warning Announcements ({pastReports.length})</span>
                </h3>
                {activeBulletin && (
                  <button
                    type="button"
                    onClick={() => setShowPast((v) => !v)}
                    className="text-xs font-semibold text-[#087985] hover:underline cursor-pointer"
                  >
                    {showPast ? 'Hide Past Warnings' : 'Show Past Warnings'}
                  </button>
                )}
              </div>

              {(!activeBulletin || showPast) && (
                <div className="space-y-2.5">
                  {pastReports.slice(0, 5).map((r) => (
                    <div
                      key={r.doc_id}
                      className="rounded-xl border border-[#E6E1D6] bg-[#FAF8F4]/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-bold text-[#0B2340] flex flex-wrap items-center gap-2">
                          <span>{r.title}</span>
                          {r.metadata?.message_id && (
                            <span className="font-mono text-[11px] text-slate-500">{r.metadata.message_id}</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Published: <strong>{r.published_iso || r.analyzed_at}</strong> &bull; Districts:{' '}
                          {(r.districts || []).map((d) => d.district).join(', ') || 'None'}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-bold shrink-0">
                        <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                          L3: {r.summary?.level_3_red_count ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          L2: {r.summary?.level_2_amber_count ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-yellow-50 text-yellow-800 border border-yellow-200">
                          L1: {r.summary?.level_1_yellow_count ?? 0}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Official Source Footer */}
          <div className="pt-2 border-t border-[#E6E1D6] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Sources: <strong>Disaster Management Centre (DMC)</strong> &bull;{' '}
              <strong>National Building Research Institute (NBRO)</strong> &bull;{' '}
              <strong>Dept. of Irrigation</strong>
            </span>
            <span className="font-semibold text-[#0B2340]">Emergency Hotline: 117</span>
          </div>
        </div>
      </section>

      {/* District Landslide Warning Popup Modal (triggers like Flood AlertModal when selected district has active warning) */}
      {showPopup && districtMatch && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div
              className={`px-6 py-4 text-white flex items-center justify-between gap-3 ${
                districtMatch.highest === 'red'
                  ? 'bg-gradient-to-r from-red-700 to-red-600'
                  : districtMatch.highest === 'amber'
                    ? 'bg-gradient-to-r from-amber-600 to-orange-600'
                    : 'bg-gradient-to-r from-amber-500 to-yellow-600'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <i className="fas fa-mountain text-lg" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider opacity-90">
                    DMC / NBRO Landslide Warning
                  </div>
                  <h3 className="text-lg font-black leading-tight">
                    {districtMatch.districtData.district} District —{' '}
                    {districtMatch.highest === 'red'
                      ? 'Level 3 (Evacuate)'
                      : districtMatch.highest === 'amber'
                        ? 'Level 2 (Alert)'
                        : 'Level 1 (Watch)'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismissedPopupKey(popupKey)}
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                aria-label="Close landslide warning"
              >
                <i className="fas fa-times" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-700">
              <div className="flex justify-center">
                <LandslideRoadblockIllustration active={true} />
              </div>

              <p className="text-sm text-[#0B2340] leading-relaxed">
                An official <strong>DMC / NBRO Landslide Early Warning</strong> is active for{' '}
                <strong>{districtMatch.districtData.district} District</strong> (
                {districtMatch.bulletin.metadata?.message_id || districtMatch.bulletin.published_iso}). Watch for
                slope failures, rock falls, and roadblocks.
              </p>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                {districtMatch.districtData.level_3_red?.length > 0 && (
                  <div className="text-red-700">
                    <strong>Level 3 (Red - Evacuate Now):</strong>{' '}
                    {districtMatch.districtData.level_3_red.map((x) => `${x.marker || ''}${x.dsd}`).join(', ')}
                  </div>
                )}
                {districtMatch.districtData.level_2_amber?.length > 0 && (
                  <div className="text-amber-800">
                    <strong>Level 2 (Amber - Ready to Evacuate):</strong>{' '}
                    {districtMatch.districtData.level_2_amber.map((x) => `${x.marker || ''}${x.dsd}`).join(', ')}
                  </div>
                )}
                {districtMatch.districtData.level_1_yellow?.length > 0 && (
                  <div className="text-yellow-900">
                    <strong>Level 1 (Yellow - Be Watchful):</strong>{' '}
                    {districtMatch.districtData.level_1_yellow.map((x) => `${x.marker || ''}${x.dsd}`).join(', ')}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-[11px] text-slate-500">
                  Source: DMC &amp; NBRO &bull; Emergency: <strong>117</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setDismissedPopupKey(popupKey)}
                  className="px-5 py-2.5 rounded-xl bg-[#0B2340] hover:bg-[#133357] text-white text-xs font-bold cursor-pointer transition"
                >
                  Acknowledge &amp; Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
