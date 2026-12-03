'use client';

export interface FloodAlert { title: string; message: string; action: string }

interface Current {
  scaled_depth_meters: string | null;
  alert_flood_m?: string | null;
  minor_flood_m: string;
  major_flood_m: string;
  critical_flood_m: string;
  station_name: string | null;
}

export function evaluateAlert(c: Current): FloodAlert | null {
  const level = parseFloat(c.scaled_depth_meters ?? '') || 0;
  const alertLvl = c.alert_flood_m ? parseFloat(c.alert_flood_m) || Infinity : Infinity;
  const minor = parseFloat(c.minor_flood_m) || Infinity;
  const major = parseFloat(c.major_flood_m) || Infinity;
  const critical = parseFloat(c.critical_flood_m) || Infinity;
  const station = c.station_name || 'Unknown Station';

  if (level >= critical) return {
    title: 'CRITICAL FLOOD WARNING',
    message: `Water level at ${station} has exceeded the CRITICAL threshold (${critical.toFixed(2)} m). Immediate life-threatening danger.`,
    action: 'Evacuate to higher ground immediately. Do not attempt to cross flooded roads. Seek shelter on upper floors.',
  };
  if (level >= major) return {
    title: 'MAJOR FLOOD ALERT',
    message: `Water level at ${station} has surpassed the MAJOR threshold (${major.toFixed(2)} m). Significant flooding expected.`,
    action: 'Prepare for evacuation. Move valuables to higher levels. Monitor official updates.',
  };
  if (level >= minor) return {
    title: 'MINOR FLOOD ADVISORY',
    message: `Water level at ${station} is approaching the MINOR threshold (${minor.toFixed(2)} m). Caution advised.`,
    action: 'Stay alert for further rise. Avoid low-lying areas. Keep emergency kit ready.',
  };
  if (level >= alertLvl) return {
    title: '⚡ FLOOD ALERT — RISING WATER LEVEL',
    message: `Water level at ${station} (${level.toFixed(2)} m) has crossed the official ALERT threshold (${alertLvl.toFixed(2)} m).`,
    action: 'Stay vigilant along low-lying causeways, culverts, and riverbanks. Monitor DDMCU and Divisional Secretariat advisories.',
  };
  return null;
}

export default function AlertModal({ alert, onClose }: { alert: FloodAlert; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[100dvh] sm:max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white border border-[#E5989B] shadow-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[#111827] animate-fadeIn">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#FDF2F2] border border-[#E5989B] flex items-center justify-center shrink-0 text-xl text-[#C82333]">
            <i className="fas fa-exclamation-triangle" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-extrabold text-[#991B1B]">{alert.title}</h3>
            <p className="text-sm text-[#374151] mt-1 leading-relaxed">{alert.message}</p>
            <div className="mt-3 bg-[#FAF8F4] p-3.5 rounded-xl border border-[#E6E1D6] text-xs text-[#374151] leading-relaxed">
              <strong className="text-[#111827]">Recommended Actions:</strong><br />
              <span>{alert.action}</span>
            </div>
            <div className="mt-4 space-y-1.5">
              <p className="text-[10px] font-mono uppercase tracking-wider text-[#6B7280]">Emergency Contacts</p>
              <div className="flex flex-wrap gap-2">
                <a href="tel:1990" className="px-2.5 py-1 rounded-full bg-[#F0F7F4] border border-[#B7DEC9] text-[#14532D] font-mono text-xs font-semibold inline-flex items-center gap-1.5">
                  <i className="fas fa-phone-alt" /> Suwasariya 1990
                </a>
                <a href="tel:117" className="px-2.5 py-1 rounded-full bg-[#FDF2F2] border border-[#E5989B] text-[#991B1B] font-mono text-xs font-semibold inline-flex items-center gap-1.5">
                  <i className="fas fa-phone-alt" /> DMC 117
                </a>
                <a href="tel:119" className="px-2.5 py-1 rounded-full bg-[#F5F2EB] border border-[#DDD7C9] text-[#111827] font-mono text-xs font-semibold inline-flex items-center gap-1.5">
                  <i className="fas fa-phone-alt" /> Police 119
                </a>
                <a href="tel:110" className="px-2.5 py-1 rounded-full bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E] font-mono text-xs font-semibold inline-flex items-center gap-1.5">
                  <i className="fas fa-phone-alt" /> Fire 110
                </a>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full bg-[#0E5A64] hover:bg-[#0B4A53] text-xs font-bold py-2.5 rounded-xl text-white transition-all cursor-pointer tracking-wider uppercase"
            >
              <i className="fas fa-check-circle mr-1" /> Acknowledge &amp; Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
