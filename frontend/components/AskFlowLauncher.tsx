'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '@/components/LanguageContext';
import { api } from '@/lib/api';
import { getLocalizedRiverName } from '@/i18n/format';
import type { StationInfo } from '@/lib/types';
import FlowChat from '@/components/flow-chat/FlowChat';
import { MOCK_STATIONS, type StationStatusData, type StationStatusLevel } from '@/components/flow-chat/types';

const CHAT_GREETED_KEY = 'floodmind_flow_greeted';

/** Gentle 2-tone water-droplet chime synthesized with Web Audio API (no external audio assets). */
function playFlowPopChime(): boolean {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.close();
      return false;
    }
    const now = ctx.currentTime;
    const notes = [
      { freq: 587.33, start: 0, dur: 0.12 }, // D5
      { freq: 880.0, start: 0.09, dur: 0.18 }, // A5
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.08, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
    window.setTimeout(() => void ctx.close(), 500);
    return true;
  } catch {
    return false;
  }
}

interface AskFlowLauncherProps {
  riverKey?: string;
  riverName?: string;
  stationName?: string | null;
  sectionName: string;
}

function mapStationToStatus(
  st: StationInfo,
  fallbackRiverKey: string,
  lang: string
): StationStatusData {
  const level = Number.parseFloat(st.current_water_level);
  const waterLevelM = Number.isFinite(level) ? level : 0;
  const minorM = Number.parseFloat(st.minor_flood_m) || 1.5;
  const majorM = Number.parseFloat(st.major_flood_m) || 2.1;
  const parsedAlert = st.alert_flood_m ? Number.parseFloat(st.alert_flood_m) : Number.NaN;
  const alertM = Number.isFinite(parsedAlert) && parsedAlert > 0 ? parsedAlert : +(minorM * 0.8).toFixed(2);

  let status: StationStatusLevel = 'normal';
  if (waterLevelM >= majorM) status = 'major';
  else if (waterLevelM >= minorM) status = 'minor';
  else if (waterLevelM >= alertM) status = 'alert';

  const rk = (st.river_key || fallbackRiverKey || 'kelani').toLowerCase();

  return {
    id: st.id,
    name: st.name,
    riverKey: rk,
    riverName: getLocalizedRiverName(rk, lang),
    waterLevelM,
    trendDirection: 'steady',
    trendRateMPerHr: 0,
    status,
    thresholds: {
      alertM,
      minorM,
      majorM,
    },
    updatedAtIso: st.recorded_at || undefined,
    isMock: false,
  };
}

export default function AskFlowLauncher({
  riverKey = 'kelani',
  riverName = 'Kelani River',
  stationName = null,
  sectionName,
}: AskFlowLauncherProps) {
  const { lang, setLang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [rawStations, setRawStations] = useState<StationInfo[]>([]);

  // On initial dashboard load, play Flow's gentle greeting chime once per session
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(CHAT_GREETED_KEY) === '1') {
        return;
      }
    } catch {
      return;
    }

    let pendingSoundCleanup: (() => void) | null = null;
    const popTimer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(CHAT_GREETED_KEY, '1');
      } catch {
        /* ignore */
      }
      const played = playFlowPopChime();
      if (!played) {
        // If browser autoplay policy blocked sound before interaction, play gently on first user interaction
        const onFirstGesture = () => {
          playFlowPopChime();
          window.removeEventListener('pointerdown', onFirstGesture);
          window.removeEventListener('keydown', onFirstGesture);
        };
        window.addEventListener('pointerdown', onFirstGesture, { once: true });
        window.addEventListener('keydown', onFirstGesture, { once: true });
        pendingSoundCleanup = () => {
          window.removeEventListener('pointerdown', onFirstGesture);
          window.removeEventListener('keydown', onFirstGesture);
        };
      }
    }, 900);

    return () => {
      window.clearTimeout(popTimer);
      pendingSoundCleanup?.();
    };
  }, []);

  // Fetch live station telemetry for the status card & station picker
  useEffect(() => {
    let active = true;
    api
      .stations()
      .then((rows) => {
        if (active && Array.isArray(rows) && rows.length > 0) {
          setRawStations(rows);
        }
      })
      .catch(() => {
        /* falls back to MOCK_STATIONS in FlowChat */
      });
    return () => {
      active = false;
    };
  }, []);

  const mappedStations = useMemo<StationStatusData[]>(() => {
    if (rawStations.length === 0) return MOCK_STATIONS;
    const all = rawStations.map((st) => mapStationToStatus(st, riverKey, lang));
    // Prioritize stations belonging to the currently selected river first
    const rk = riverKey.toLowerCase();
    return [...all].sort((a, b) => {
      const aMatch = a.riverKey === rk ? 0 : 1;
      const bMatch = b.riverKey === rk ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [rawStations, riverKey, lang]);

  return (
    <>
      <FlowChat
        open={open}
        onClose={() => setOpen(false)}
        sectionName={sectionName}
        riverKey={riverKey}
        riverName={riverName}
        stations={mappedStations}
        initialStationName={stationName}
        defaultLang={lang}
        onLangChange={setLang}
      />

      {/* Floating Launcher Button (hidden while full-screen mobile chat is open) */}
      {!open && (
        <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-3 sm:bottom-6 sm:right-6 z-[60]">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open Flow Assistant"
            title="Open Flow Assistant"
            className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#0B7A87] hover:bg-[#096570] text-white shadow-[0_10px_28px_rgba(11,122,135,0.38)] border border-white/20 flex items-center justify-center transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87] focus-visible:ring-offset-2"
          >
            <svg
              viewBox="0 0 28 28"
              width="24"
              height="24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d="M14 4C8.48 4 4 8.03 4 13C4 15.63 5.26 17.99 7.26 19.63L6.2 23.8L10.63 21.74C11.7 21.91 12.83 22 14 22C19.52 22 24 17.97 24 13C24 8.03 19.52 4 14 4Z"
                fill="currentColor"
                fillOpacity="0.18"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path
                d="M14 8.3C14 8.3 10.6 12.1 10.6 14.5C10.6 16.4 12.12 17.9 14 17.9C15.88 17.9 17.4 16.4 17.4 14.5C17.4 12.1 14 8.3 14 8.3Z"
                fill="currentColor"
              />
            </svg>
          </button>
        </div>
      )}
    </>
  );
}
