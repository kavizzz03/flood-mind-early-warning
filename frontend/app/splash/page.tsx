'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { api } from '@/lib/api';
import type { LandingData, RiverInfo } from '@/lib/types';
import splashBg from '@/image/splash_bg.png';
import riverIsland from '@/image/river_island.jpg';

const DURATION = 6000;

const FALLBACK: LandingData = {
  station_name: 'Kelani Ganga',
  current: { scaled_depth_meters: 1.85, recorded_at: '' },
  previous: null,
  forecast: { expected_rainfall_mm: 12.5, expected_temp_c: 28.5, expected_humidity: 82, forecast_date: '' },
};

const FORECAST_BARS = [10, 14, 18, 24, 30, 38, 48, 60, 76, 98];

function WaveBadgeIcon({ size = 40 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className="shrink-0 drop-shadow-[0_0_10px_rgba(34,211,238,0.65)]"
      fill="none"
    >
      <defs>
        <linearGradient id="waveFill" x1="24" y1="6" x2="24" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="20" fill="url(#waveFill)" fillOpacity="0.22" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.45" />
      <path
        d="M11 26c3-7 9-12 16-11 2.5.4 4.5 1.8 5.2 3.5-2.6-1-5.8-.4-7.2 1.8-1.1 1.7-.4 4 1.6 4.7 2.8 1 6.4-.4 9.4-2.5 1.4 3.4 1.2 7.2-.8 10-3 4.2-8.2 6-14 5.2-6-.8-10.6-5.2-10.2-12.7z"
        fill="url(#waveFill)"
      />
      <path d="M12 31c3.5-2.2 7-2.2 10.5 0s7 2.2 10.5 0" stroke="#e0f2fe" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M15 36c3-1.8 6-1.8 9 0s6 1.8 9 0" stroke="#7dd3fc" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
    </svg>
  );
}

function DarkFloodMindLogo() {
  return (
    <div className="flex items-center justify-center gap-3 select-none">
      <svg viewBox="0 0 64 74" width={50} height={58} className="drop-shadow-[0_0_18px_rgba(34,211,238,0.55)]" fill="none">
        <defs>
          <linearGradient id="dropGrad" x1="32" y1="4" x2="32" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="60%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#0369a1" />
          </linearGradient>
        </defs>
        <path
          d="M32 4C32 4 6 33.5 6 48.5C6 62.6 17.6 71 32 71C46.4 71 58 62.6 58 48.5C58 33.5 32 4 32 4Z"
          fill="url(#dropGrad)"
          fillOpacity="0.28"
          stroke="#38bdf8"
          strokeWidth="3"
        />
        <path d="M17 44V35.5L25 29L33 35.5V44H27.5V38.5H22.5V44H17Z" fill="#ffffff" />
        <path d="M43 26L52 43H34L43 26Z" fill="#ef4444" stroke="#fbbf24" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M43 32V37" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="43" cy="40" r="1.2" fill="#ffffff" />
        <path d="M13 52c4-2.8 8-2.8 12 0s8 2.8 12 0 8-2.8 14 0" stroke="#7dd3fc" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M16 59c3.5-2.4 7-2.4 10.5 0s7 2.4 10.5 0 7-2.4 11 0" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" />
      </svg>

      <div className="flex flex-col items-center">
        <div className="text-3xl sm:text-4xl font-black tracking-tight leading-none">
          <span className="text-white">Flood</span>
          <span className="text-cyan-400">Mind</span>
        </div>
        <svg viewBox="0 0 210 22" width={190} height={18} className="mt-0.5" fill="none">
          <path
            d="M2 11 H86 L92 11 L97 3 L103 19 L109 5 L114 15 L119 11 H208"
            stroke="#22d3ee"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

function SplashContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const riverKey = (searchParams.get('river') || 'kelani').toLowerCase();
  const [riverInfo, setRiverInfo] = useState<RiverInfo | null>(null);

  const [data, setData] = useState<LandingData>(FALLBACK);
  const [progress, setProgress] = useState(0);
  const done = useRef(false);

  useEffect(() => {
    api.rivers().then((rows) => {
      const match = rows.find((r) => r.key === riverKey) ?? rows[0] ?? null;
      setRiverInfo(match);
    }).catch(() => undefined);
    api.landing(riverKey).then(setData).catch(() => undefined);
  }, [riverKey]);

  const river = { full: riverInfo?.name ?? 'Kelani River' };

  useEffect(() => {
    let raf = 0;
    let start = 0;
    const go = () => {
      if (done.current) return;
      done.current = true;
      router.push(`/dashboard?river=${encodeURIComponent(riverKey)}`);
    };
    const tick = () => {
      const pct = Math.min(((Date.now() - start) / DURATION) * 100, 100);
      setProgress(Math.floor(pct));
      if (pct < 100) raf = requestAnimationFrame(tick);
      else go();
    };
    const t = setTimeout(() => { start = Date.now(); tick(); }, 300);
    return () => { clearTimeout(t); cancelAnimationFrame(raf); };
  }, [router, riverKey]);

  const level = Number(data.current.scaled_depth_meters);
  const prev = data.previous ? Number(data.previous.scaled_depth_meters) : null;
  const diff = prev !== null ? level - prev : 0;
  const trend =
    diff > 0.01
      ? { icon: '↑', color: 'text-rose-400', val: `+${diff.toFixed(2)} m`, sub: '(last 1 hour)' }
      : diff < -0.01
        ? { icon: '↓', color: 'text-emerald-400', val: `${diff.toFixed(2)} m`, sub: '(last 1 hour)' }
        : { icon: '→', color: 'text-cyan-300', val: '0.00 m', sub: '(stable)' };

  const fDate = data.forecast.forecast_date
    ? new Date(data.forecast.forecast_date.replace(' ', 'T')).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : '--';
  const fillPct = Math.min(Math.max((level / 8) * 100, 18), 100);

  const skip = () => {
    if (done.current) return;
    done.current = true;
    router.push(`/dashboard?river=${encodeURIComponent(riverKey)}`);
  };

  const glassCardStyle: React.CSSProperties = {
    background: 'rgba(4, 20, 50, 0.65)',
    border: '1px solid rgba(34, 211, 238, 0.6)',
    boxShadow: '0 0 26px rgba(34, 211, 238, 0.25), inset 0 0 20px rgba(56, 189, 248, 0.12)',
    backdropFilter: 'blur(12px)',
  };

  return (
    <main className="relative min-h-dvh w-full overflow-hidden flex flex-col items-center justify-between px-4 sm:px-8 py-4 sm:py-6 pb-[calc(1rem+env(safe-area-inset-bottom))] text-white">
      {/* Moonlit river night background (splash_bg.png) */}
      <Image
        src={splashBg}
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover object-center -z-20"
      />
      {/* Soft cyan center aura behind the floating 3D island */}
      <div
        className="absolute inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 48% 36% at 50% 52%, rgba(34,211,238,0.16) 0%, transparent 72%)',
        }}
      />

      {/* Top Brand Header */}
      <header className="relative z-10 flex flex-col items-center text-center w-full max-w-5xl shrink-0">
        <DarkFloodMindLogo />

        <div className="mt-2 flex items-center justify-center gap-4 w-full">
          <span className="hidden md:block h-[1.5px] w-20 bg-gradient-to-r from-transparent via-cyan-400/70 to-cyan-300 shrink-0" />
          <h1 className="text-lg sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
            Welcome to the <span className="text-cyan-400">{river.full}</span> Flood Monitoring Hub
          </h1>
          <span className="hidden md:block h-[1.5px] w-20 bg-gradient-to-l from-transparent via-cyan-400/70 to-cyan-300 shrink-0" />
        </div>
        <p className="mt-0.5 text-xs sm:text-base text-slate-200 font-medium drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]">
          Loading live hydrological data and models...
        </p>
      </header>

      {/* Main 3-Column Stage: Left Card | Center 3D River Island | Right Card */}
      <section className="relative z-10 w-full max-w-6xl flex-1 flex flex-col md:flex-row items-center justify-center gap-4 my-1">
        {/* Left Card: Current Water Level */}
        <div
          className="rounded-2xl p-5 w-full md:w-[255px] shrink-0 relative z-20 md:[transform:perspective(900px)_rotateY(10deg)]"
          style={glassCardStyle}
        >
          <div className="flex items-start gap-3.5">
            <div className="flex flex-col items-center gap-2.5 pt-0.5">
              <WaveBadgeIcon size={38} />
              <div
                className="relative rounded-b-lg rounded-t-sm border border-cyan-300/75 bg-slate-950/75 overflow-hidden shadow-[0_0_12px_rgba(34,211,238,0.3)]"
                style={{ width: 20, height: 62 }}
              >
                <div
                  className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-sky-600 via-cyan-400 to-cyan-200 transition-all duration-1000"
                  style={{ height: `${fillPct}%` }}
                />
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-slate-200">Current Water Level</div>
              <div className="mt-1.5 text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-none">
                {level.toFixed(2)} <span className="text-2xl lg:text-3xl font-bold">m</span>
              </div>
              <div className="mt-2.5 text-xs font-semibold flex flex-wrap items-center gap-1">
                <span className={trend.color}>{trend.icon} {trend.val}</span>
                <span className="text-slate-300 font-normal">{trend.sub}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center: 3D Floating River Basin (river_island.jpg) + Floating Badge */}
        <div className="relative flex-1 min-w-0 w-full flex flex-col items-center justify-center">
          <div
            className="relative w-full max-w-[820px] float-island flex items-center justify-center h-[240px] sm:h-[340px] md:h-[clamp(300px,54dvh,520px)]"
          >
            <Image
              src={riverIsland}
              alt={`${river.full} 3D River Basin`}
              fill
              priority
              sizes="(max-width: 768px) 98vw, 65vw"
              className="object-contain select-none pointer-events-none"
              style={{
                mixBlendMode: 'lighten',
                maskImage: 'radial-gradient(ellipse 47% 49% at 50% 50%, #000 62%, transparent 95%)',
                WebkitMaskImage: 'radial-gradient(ellipse 47% 49% at 50% 50%, #000 62%, transparent 95%)',
              }}
            />
            {/* Animated cyan radar ripple over central GPS pin */}
            <div
              className="pointer-events-none absolute rounded-full border border-cyan-300/70 animate-ping opacity-40"
              style={{ top: '44%', left: '50%', width: 64, height: 30, transform: 'translate(-50%, -50%)' }}
            />
          </div>

          {/* River Label Badge overlapping front rings */}
          <div
            className="rounded-2xl px-6 py-2.5 flex items-center gap-3 relative z-30"
            style={{ ...glassCardStyle, marginTop: -38 }}
          >
            <WaveBadgeIcon size={34} />
            <div className="leading-tight text-left">
              <div className="text-base lg:text-lg font-bold text-white">{river.full}</div>
              <div className="text-xs text-slate-300">Real-time Monitoring</div>
            </div>
          </div>
        </div>

        {/* Right Card: 24h Forecast */}
        <div
          className="rounded-2xl p-5 w-full md:w-[255px] shrink-0 relative z-20 md:[transform:perspective(900px)_rotateY(-10deg)]"
          style={glassCardStyle}
        >
          <div className="flex items-start gap-3">
            <svg viewBox="0 0 48 44" width={42} height={38} className="shrink-0 drop-shadow-[0_0_12px_rgba(56,189,248,0.55)]" fill="none">
              <defs>
                <linearGradient id="cloudGrad" x1="24" y1="4" x2="24" y2="28" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#e0f2fe" />
                  <stop offset="100%" stopColor="#38bdf8" />
                </linearGradient>
              </defs>
              <path
                d="M13 28a8 8 0 01-.5-15.98A11 11 0 0133.4 13.5 7.5 7.5 0 0135 28H13z"
                fill="url(#cloudGrad)"
              />
              <path d="M15 33l-1.5 4M22 33l-1.5 4M29 33l-1.5 4M35 33l-1.5 4" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
            <div>
              <div className="text-sm font-semibold text-slate-200">24h Forecast</div>
              <div className="mt-0.5 text-3xl font-extrabold text-cyan-300 leading-tight">
                {Number(data.forecast.expected_rainfall_mm).toFixed(1)}{' '}
                <span className="text-xl font-bold">mm</span>
              </div>
              <div className="text-xs text-slate-300 mt-0.5">{fDate}</div>
            </div>
          </div>

          <div
            className="mt-4 pt-1 border-b border-cyan-400/50 flex items-end gap-1.5 px-1"
            style={{ height: 54 }}
          >
            {FORECAST_BARS.map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-t-sm bg-gradient-to-t from-sky-600 via-cyan-400 to-cyan-200 shadow-[0_0_8px_rgba(34,211,238,0.45)]"
                style={{ height: `${h}%`, opacity: 0.5 + i * 0.055 }}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Loading Progress Bar */}
      <footer className="relative z-10 w-full max-w-2xl pb-1 shrink-0">
        <div className="flex justify-between items-center text-base sm:text-lg font-bold text-white mb-1.5 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]">
          <span>Loading...</span>
          <span className="tabular-nums">{progress}%</span>
        </div>
        <div className="h-3.5 rounded-full border border-cyan-400/65 bg-[#041028]/75 p-[2px] shadow-[0_0_18px_rgba(34,211,238,0.28)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-300 to-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.95)] transition-[width] duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={skip}
            className="text-xs font-mono px-4 min-h-[44px] rounded-xl text-cyan-200/85 hover:text-white bg-cyan-400/10 hover:bg-cyan-400/20 border border-cyan-400/30 transition cursor-pointer"
          >
            Skip →
          </button>
        </div>
      </footer>
    </main>
  );
}

export default function SplashPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#020818]" />}>
      <SplashContent />
    </Suspense>
  );
}
