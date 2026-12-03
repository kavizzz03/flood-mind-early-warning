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
    title: '🚨 CRITICAL FLOOD WARNING',
    message: `Water level at ${station} has exceeded the CRITICAL threshold (${critical.toFixed(2)} m). Immediate life‑threatening danger.`,
    action: 'Evacuate to higher ground immediately. Do not attempt to cross flooded roads. Seek shelter on upper floors.',
  };
  if (level >= major) return {
    title: '⚠️ MAJOR FLOOD ALERT',
    message: `Water level at ${station} has surpassed the MAJOR threshold (${major.toFixed(2)} m). Significant flooding expected.`,
    action: 'Prepare for evacuation. Move valuables to higher levels. Monitor official updates.',
  };
  if (level >= minor) return {
    title: 'ℹ️ MINOR FLOOD ADVISORY',
    message: `Water level at ${station} has crossed the MINOR flood threshold (${minor.toFixed(2)} m). Caution advised.`,
    action: 'Stay alert for further rise. Avoid low‑lying areas. Keep emergency kit ready.',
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
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal-box">
        <div className="flex items-start gap-4">
          <div className="text-4xl"><i className="fas fa-exclamation-triangle text-rose-400" /></div>
          <div className="flex-1">
            <h3 className="text-xl font-bold text-rose-400">{alert.title}</h3>
            <p className="text-sm text-slate-300 mt-1 leading-relaxed">{alert.message}</p>
            <div className="mt-3 bg-slate-900/60 p-3 rounded-xl border border-slate-700 text-xs text-slate-200">
              <strong>Recommended Actions:</strong><br />
              <span>{alert.action}</span>
            </div>
            <div className="mt-4 space-y-1.5">
              <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Emergency Contacts</p>
              <div className="flex flex-wrap gap-2">
                <span className="contact-badge text-emerald-400 border-emerald-800"><i className="fas fa-phone-alt" /> Suwasariya 1990</span>
                <span className="contact-badge text-blue-400 border-blue-800"><i className="fas fa-phone-alt" /> DMC 117</span>
                <span className="contact-badge text-amber-400 border-amber-800"><i className="fas fa-phone-alt" /> Police 119</span>
                <span className="contact-badge text-red-400 border-red-800"><i className="fas fa-phone-alt" /> Fire 110</span>
              </div>
              <p className="text-[9px] text-slate-500 mt-2">For additional support, contact your local Disaster Management Unit.</p>
            </div>
            <button onClick={onClose} className="mt-4 w-full bg-slate-800 hover:bg-slate-700 text-xs font-bold py-2.5 rounded-xl border border-slate-700 text-slate-300 transition-all cursor-pointer tracking-wider uppercase">
              <i className="fas fa-check-circle mr-1" /> Acknowledge &amp; Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
