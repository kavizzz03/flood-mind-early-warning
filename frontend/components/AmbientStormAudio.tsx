'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

interface AmbientStormAudioProps {
  lightningSignal: number;
}

interface StormAudioEngine {
  ctx: AudioContext;
  masterGain: GainNode;
  noiseBuffer: AudioBuffer;
  thunderTimer: ReturnType<typeof setTimeout> | null;
}

let sharedEngine: StormAudioEngine | null = null;
let sharedEnabled = true;
const enabledListeners = new Set<(val: boolean) => void>();

function setSharedEnabled(val: boolean) {
  sharedEnabled = val;
  enabledListeners.forEach((cb) => cb(val));
}

function createPinkNoiseBuffer(ctx: AudioContext, durationSeconds = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * durationSeconds;
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const output = buffer.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
  }

  return buffer;
}

export default function AmbientStormAudio({ lightningSignal }: AmbientStormAudioProps) {
  const tHero = useTranslations('hero');
  const [enabled, setEnabled] = useState(sharedEnabled);
  const [volume, setVolume] = useState(0.45);
  const [showVolume, setShowVolume] = useState(false);

  const engineRef = useRef<StormAudioEngine | null>(sharedEngine);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const thunderDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const sync = (val: boolean) => {
      setEnabled(val);
      engineRef.current = sharedEngine;
    };
    enabledListeners.add(sync);
    return () => {
      enabledListeners.delete(sync);
    };
  }, []);

  const triggerDistantThunder = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.ctx.state === 'suspended') {
      void engine.ctx.resume().catch(() => {});
    }
    if (engine.ctx.state !== 'running') return;

    const { ctx, masterGain, noiseBuffer } = engine;
    const now = ctx.currentTime;

    // 1. Subtle mid-frequency thunder crack so it is audible on laptop & mobile speakers
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = noiseBuffer;
    crackSrc.loop = true;

    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'lowpass';
    crackFilter.frequency.setValueAtTime(780, now);
    crackFilter.frequency.exponentialRampToValueAtTime(160, now + 0.9);

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.0001, now);
    crackGain.gain.linearRampToValueAtTime(1.15, now + 0.08);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

    crackSrc.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(masterGain);

    crackSrc.start(now, Math.random() * 2);
    crackSrc.stop(now + 1.2);

    // 2. Deep rolling thunder rumble
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = noiseBuffer;
    rumbleSrc.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(280, now);
    lowpass.frequency.exponentialRampToValueAtTime(85, now + 3.8);

    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.0001, now);
    rumbleGain.gain.linearRampToValueAtTime(1.6, now + 0.25);
    rumbleGain.gain.exponentialRampToValueAtTime(0.75, now + 1.35);
    rumbleGain.gain.linearRampToValueAtTime(1.1, now + 1.9);
    rumbleGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);

    rumbleSrc.connect(lowpass);
    lowpass.connect(rumbleGain);
    rumbleGain.connect(masterGain);

    rumbleSrc.start(now, Math.random() * 2);
    rumbleSrc.stop(now + 4.6);
  }, []);

  const stopEngine = useCallback((immediate = false) => {
    if (thunderDelayRef.current) {
      clearTimeout(thunderDelayRef.current);
      thunderDelayRef.current = null;
    }

    const engine = sharedEngine ?? engineRef.current;
    if (!engine) return;
    sharedEngine = null;
    engineRef.current = null;

    if (engine.thunderTimer) {
      clearTimeout(engine.thunderTimer);
    }

    const { ctx, masterGain } = engine;
    if (ctx.state === 'closed') return;
    const safeClose = () => {
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    };
    try {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
      if (immediate) {
        masterGain.gain.setValueAtTime(0.0001, now);
        safeClose();
      } else {
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        setTimeout(safeClose, 400);
      }
    } catch {
      safeClose();
    }
  }, []);

  const startEngine = useCallback(
    (initialVol: number) => {
      if (typeof window === 'undefined') return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const noiseBuffer = createPinkNoiseBuffer(ctx, 4);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      masterGain.gain.linearRampToValueAtTime(Math.max(0.001, initialVol * 0.55), ctx.currentTime + 0.6);
      masterGain.connect(ctx.destination);

      // Layer 1: Soft rainfall bed
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuffer;
      rainSrc.loop = true;

      const rainLowpass = ctx.createBiquadFilter();
      rainLowpass.type = 'lowpass';
      rainLowpass.frequency.setValueAtTime(1250, ctx.currentTime);

      const rainHighpass = ctx.createBiquadFilter();
      rainHighpass.type = 'highpass';
      rainHighpass.frequency.setValueAtTime(220, ctx.currentTime);

      // Subtle breeze LFO modulating rain filter cutoff
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.08, ctx.currentTime);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(220, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(rainLowpass.frequency);

      const rainGain = ctx.createGain();
      rainGain.gain.setValueAtTime(0.75, ctx.currentTime);

      rainSrc.connect(rainHighpass);
      rainHighpass.connect(rainLowpass);
      rainLowpass.connect(rainGain);
      rainGain.connect(masterGain);

      // Layer 2: Warm low-frequency river/rain ambience
      const riverSrc = ctx.createBufferSource();
      riverSrc.buffer = noiseBuffer;
      riverSrc.loop = true;

      const riverLowpass = ctx.createBiquadFilter();
      riverLowpass.type = 'lowpass';
      riverLowpass.frequency.setValueAtTime(320, ctx.currentTime);

      const riverGain = ctx.createGain();
      riverGain.gain.setValueAtTime(0.35, ctx.currentTime);

      riverSrc.connect(riverLowpass);
      riverLowpass.connect(riverGain);
      riverGain.connect(masterGain);

      rainSrc.start();
      riverSrc.start(0, 1.3);
      lfo.start();

      const created: StormAudioEngine = { ctx, masterGain, noiseBuffer, thunderTimer: null };
      sharedEngine = created;
      engineRef.current = created;
    },
    []
  );

  // Start audio engine by default on mount and resume on first user gesture if browser suspends autoplay
  useEffect(() => {
    if (!enabled) return;
    if (!sharedEngine) {
      startEngine(volume);
    } else {
      engineRef.current = sharedEngine;
    }
    const resumeIfSuspended = () => {
      const engine = sharedEngine ?? engineRef.current;
      if (engine && engine.ctx.state === 'suspended') {
        void engine.ctx.resume().catch(() => {});
      }
    };
    document.addEventListener('pointerdown', resumeIfSuspended, { once: true });
    document.addEventListener('keydown', resumeIfSuspended, { once: true });
    return () => {
      document.removeEventListener('pointerdown', resumeIfSuspended);
      document.removeEventListener('keydown', resumeIfSuspended);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  // Sync volume slider changes smoothly
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !enabled) return;
    const now = engine.ctx.currentTime;
    engine.masterGain.gain.cancelScheduledValues(now);
    engine.masterGain.gain.setTargetAtTime(Math.max(0.0001, volume * 0.55), now, 0.08);
  }, [volume, enabled]);

  // Trigger thunder synced closely with the homepage lightning flash when audio is enabled
  useEffect(() => {
    if (!enabled || lightningSignal === 0) return;
    const delay = 180 + Math.random() * 260;
    thunderDelayRef.current = setTimeout(() => {
      triggerDistantThunder();
    }, delay);
    return () => {
      if (thunderDelayRef.current) {
        clearTimeout(thunderDelayRef.current);
        thunderDelayRef.current = null;
      }
    };
  }, [enabled, lightningSignal, triggerDistantThunder]);

  // Close volume popover on outside click / Escape
  useEffect(() => {
    if (!showVolume) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowVolume(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowVolume(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showVolume]);

  // Fade out & clean up audio whenever user leaves the homepage
  useEffect(() => {
    return () => {
      stopEngine(false);
    };
  }, [stopEngine]);

  const handleToggle = () => {
    if (enabled) {
      setSharedEnabled(false);
      setShowVolume(false);
      stopEngine(false);
    } else {
      startEngine(volume);
      setSharedEnabled(true);
    }
  };

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleToggle}
        aria-pressed={enabled}
        aria-label={enabled ? tHero('audioMuteAria') : tHero('audioEnableAria')}
        title={enabled ? tHero('audioOnLabel') : tHero('audioOffLabel')}
        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] rounded-full border text-xs font-semibold transition cursor-pointer backdrop-blur-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2] ${
          enabled
            ? 'bg-[#087985]/35 border-[#18B6D2]/60 text-[#F7F8F5] shadow-[0_0_16px_rgba(24,182,210,0.2)]'
            : 'bg-[#0B2340]/65 border-white/15 text-[#CBD5E1] hover:text-white hover:border-white/30'
        }`}
      >
        {enabled ? (
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true" className="text-[#18B6D2] shrink-0">
            <path
              d="M3.5 7.5H6.5L10.5 4.2V15.8L6.5 12.5H3.5V7.5Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M13.3 7.3C14.3 8.2 14.8 9.1 14.8 10C14.8 10.9 14.3 11.8 13.3 12.7"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M15.4 5.4C17 6.8 17.8 8.3 17.8 10C17.8 11.7 17 13.2 15.4 14.6"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeOpacity="0.65"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true" className="text-[#94A3B8] shrink-0">
            <path
              d="M3.5 7.5H6.5L10.5 4.2V15.8L6.5 12.5H3.5V7.5Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M13.5 7.5L17.5 12.5M17.5 7.5L13.5 12.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        )}
        <span className="hidden md:inline whitespace-nowrap">
          {enabled ? tHero('audioOnLabel') : tHero('audioOffLabel')}
        </span>
      </button>

      {/* Compact volume adjuster toggle shown only when sound is enabled */}
      {enabled && (
        <button
          type="button"
          onClick={() => setShowVolume((v) => !v)}
          aria-expanded={showVolume}
          aria-label={tHero('audioVolumeAria')}
          className="w-9 h-9 rounded-full border border-white/15 bg-[#0B2340]/65 hover:bg-[#0B2340]/85 text-[#CBD5E1] hover:text-white flex items-center justify-center transition cursor-pointer backdrop-blur-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
        >
          <svg viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden="true">
            <path d="M4 6h12M4 10h12M4 14h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="8" cy="6" r="1.6" fill="#18B6D2" />
            <circle cx="13" cy="10" r="1.6" fill="#18B6D2" />
            <circle cx="9" cy="14" r="1.6" fill="#18B6D2" />
          </svg>
        </button>
      )}

      {enabled && showVolume && (
        <div className="absolute left-0 lg:left-auto lg:right-0 top-full mt-2 w-48 max-w-[calc(100vw-1.5rem)] rounded-xl bg-[#0B2340]/95 backdrop-blur-md border border-white/15 shadow-xl p-3 z-50">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#CBD5E1] mb-2">
            <span>{tHero('audioVolumeLabel')}</span>
            <span className="tabular-nums text-[#18B6D2]">{Math.round(volume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label={tHero('audioVolumeAria')}
            className="w-full accent-[#18B6D2] cursor-pointer h-1.5 rounded-lg"
          />
        </div>
      )}
    </div>
  );
}
