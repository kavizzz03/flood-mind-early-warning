'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getLocalizedRiverName } from '@/i18n/format';
import type { RiverInfo } from '@/lib/types';
import FloodMindLogo from '@/components/FloodMindLogo';

type StageStatus = 'pending' | 'in_progress' | 'completed' | 'error';

interface StageState {
  river: StageStatus;
  stations: StageStatus;
  forecast: StageStatus;
}

function StageIcon({ status }: { status: StageStatus }) {
  if (status === 'completed') {
    return (
      <span
        aria-hidden="true"
        className="w-7 h-7 rounded-full bg-emerald-500/15 border border-emerald-400/50 text-emerald-400 flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none">
          <path
            d="M4.5 10.5L8.2 14.2L15.8 6.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  if (status === 'in_progress') {
    return (
      <span
        aria-hidden="true"
        className="w-7 h-7 rounded-full bg-[#18B6D2]/15 border border-[#18B6D2]/60 text-[#18B6D2] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none" className="animate-spin">
          <circle cx="10" cy="10" r="7" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.2" />
          <path d="M10 3a7 7 0 017 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  if (status === 'error') {
    return (
      <span
        aria-hidden="true"
        className="w-7 h-7 rounded-full bg-rose-500/15 border border-rose-400/50 text-rose-400 flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none">
          <path
            d="M10 6.5V10.5M10 13.5H10.01"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="w-7 h-7 rounded-full bg-white/[0.04] border border-[#94A3B8]/30 flex items-center justify-center shrink-0"
    >
      <span className="w-2 h-2 rounded-full bg-[#94A3B8]/50" />
    </span>
  );
}

function SplashContent() {
  const router = useRouter();
  const locale = useLocale();
  const tHero = useTranslations('hero');
  const searchParams = useSearchParams();
  const riverKey = (searchParams.get('river') || 'kelani').toLowerCase();

  const [riverInfo, setRiverInfo] = useState<RiverInfo | null>(null);
  const [stages, setStages] = useState<StageState>({
    river: 'completed',
    stations: 'in_progress',
    forecast: 'pending',
  });
  const [stationCount, setStationCount] = useState<number | null>(null);
  const [forecastCount, setForecastCount] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isExiting, setIsExiting] = useState(false);

  const navigatedRef = useRef(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const goToDashboard = useCallback(() => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    setIsExiting(true);
    window.setTimeout(() => {
      router.replace(`/dashboard?river=${encodeURIComponent(riverKey)}`);
    }, 180);
  }, [riverKey, router]);

  useEffect(() => {
    let active = true;
    navigatedRef.current = false;

    if (redirectTimerRef.current) {
      clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }

    const runLoadSequence = async () => {
      setErrorMessage(null);
      setStationCount(null);
      setForecastCount(null);
      setStages({
        river: 'in_progress',
        stations: 'pending',
        forecast: 'pending',
      });

      // Stage 1: Verify river metadata
      try {
        const rows = await api.rivers();
        if (!active) return;
        const match = rows.find((r) => r.key.toLowerCase() === riverKey) ?? rows[0] ?? null;
        if (match) setRiverInfo(match);
      } catch {
        // River key from URL is still valid even if river list lookup fails; continue to station telemetry
      }

      if (!active) return;
      setStages({
        river: 'completed',
        stations: 'in_progress',
        forecast: 'pending',
      });

      // Stage 2: Load live station data (with retry for Render free-tier cold starts)
      try {
        let stationsRes = null;
        for (let retry = 0; retry < 3; retry++) {
          try {
            const [res] = await Promise.all([
              api.stations(riverKey),
              api.landing(riverKey).catch(() => null),
            ]);
            stationsRes = res;
            break;
          } catch (err) {
            if (retry === 2 || !active) throw err;
            await new Promise((r) => setTimeout(r, 3000));
          }
        }
        if (!active) return;
        setStationCount(Array.isArray(stationsRes) ? stationsRes.length : 0);
      } catch {
        if (!active) return;
        setStages({
          river: 'completed',
          stations: 'error',
          forecast: 'pending',
        });
        setErrorMessage(tHero('splashErrorStations'));
        return;
      }

      if (!active) return;
      setStages({
        river: 'completed',
        stations: 'completed',
        forecast: 'in_progress',
      });

      // Stage 3: Load forecast data
      try {
        const preds = await api.predictions(riverKey);
        if (!active) return;
        setForecastCount(Array.isArray(preds) ? preds.length : 0);
      } catch {
        if (!active) return;
        setStages({
          river: 'completed',
          stations: 'completed',
          forecast: 'error',
        });
        setErrorMessage(tHero('splashErrorForecast'));
        return;
      }

      if (!active) return;
      setStages({
        river: 'completed',
        stations: 'completed',
        forecast: 'completed',
      });

      // Brief settle beat so the user sees all 3 completed states before entering the dashboard
      redirectTimerRef.current = setTimeout(() => {
        if (active) goToDashboard();
      }, 350);
    };

    void runLoadSequence();

    return () => {
      active = false;
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, [attempt, goToDashboard, riverKey, tHero]);

  const localizedRiverName = getLocalizedRiverName(
    riverKey,
    locale,
    riverInfo?.name ?? `${riverKey.charAt(0).toUpperCase()}${riverKey.slice(1)} River`,
    riverInfo?.name_si,
    riverInfo?.name_ta
  );

  const stageItems: { key: keyof StageState; label: string; detail: string; status: StageStatus }[] = [
    {
      key: 'river',
      label: tHero('splashStageRiver'),
      detail: localizedRiverName,
      status: stages.river,
    },
    {
      key: 'stations',
      label: tHero('splashStageStations'),
      detail:
        stages.stations === 'completed' && stationCount !== null
          ? tHero('splashStationsConnected', { count: stationCount })
          : stages.stations === 'in_progress'
            ? tHero('splashConnectingStations')
            : stages.stations === 'error'
              ? tHero('splashStageFailed')
              : tHero('splashStageWaiting'),
      status: stages.stations,
    },
    {
      key: 'forecast',
      label: tHero('splashStageForecast'),
      detail:
        stages.forecast === 'completed'
          ? forecastCount !== null && forecastCount > 0
            ? tHero('splashForecastReadyCount', { count: forecastCount })
            : tHero('splashForecastReady')
          : stages.forecast === 'in_progress'
            ? tHero('splashConnectingForecast')
            : stages.forecast === 'error'
              ? tHero('splashStageFailed')
              : tHero('splashStageWaiting'),
      status: stages.forecast,
    },
  ];

  const allCompleted =
    stages.river === 'completed' &&
    stages.stations === 'completed' &&
    stages.forecast === 'completed';

  const statusLine = errorMessage
    ? errorMessage
    : allCompleted
      ? tHero('splashReady')
      : stages.forecast === 'in_progress'
        ? tHero('splashConnectingForecast')
        : stages.stations === 'in_progress'
          ? tHero('splashConnectingStations')
          : tHero('splashPreparingSubtitle');

  const completedStagesCount = [stages.river, stages.stations, stages.forecast].filter(
    (s) => s === 'completed'
  ).length;
  const stageProgressRatio = completedStagesCount / 3;

  return (
    <main
      className={`relative min-h-dvh w-full overflow-hidden bg-[#0B2340] text-[#F7F8F5] flex flex-col items-center justify-between px-4 sm:px-6 py-8 sm:py-12 transition-opacity duration-200 ease-out ${isExiting ? 'opacity-0' : 'opacity-100'
        }`}
    >
      {/* Ambient cyan & teal radial lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 45% at 50% 18%, rgba(24,182,210,0.16) 0%, transparent 70%), radial-gradient(ellipse 50% 40% at 80% 85%, rgba(8,121,133,0.18) 0%, transparent 70%)',
        }}
      />

      {/* Subtle topographic contour lines background */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-40 fm-contour-drift"
        fill="none"
      >
        <g stroke="#18B6D2" strokeOpacity="0.11" strokeWidth="1">
          <path d="M-80 180 C 260 110, 520 260, 880 190 C 1140 140, 1320 210, 1520 150" />
          <path d="M-80 260 C 240 200, 540 330, 900 260 C 1160 210, 1340 280, 1520 220" />
          <path d="M-80 350 C 280 290, 560 410, 920 340 C 1180 290, 1360 360, 1520 300" />
          <path d="M-80 610 C 300 540, 580 680, 960 600 C 1220 550, 1380 620, 1520 570" />
          <path d="M-80 700 C 290 640, 610 760, 980 690 C 1240 640, 1380 710, 1520 660" />
        </g>
      </svg>

      {/* Top Spacer */}
      <div className="h-2 shrink-0" aria-hidden="true" />

      {/* Center Content Card */}
      <section
        aria-live="polite"
        className="relative z-10 w-full max-w-lg flex flex-col items-center text-center"
      >
        {/* FloodMind Brand Symbol */}
        <FloodMindLogo variant="dark" size="lg" showWordmark={false} />

        {/* Selected River Pill */}
        <div className="mt-7 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#087985]/20 border border-[#18B6D2]/30">
          <span className="w-2 h-2 rounded-full bg-[#18B6D2]" />
          <span className="text-xs font-semibold tracking-wide text-[#E2F7FA]">
            {localizedRiverName}
          </span>
        </div>

        {/* Heading & Supporting Text */}
        <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-[-0.025em] text-[#F7F8F5] leading-tight">
          {tHero('splashPreparingTitle', { river: localizedRiverName })}
        </h1>
        <p className="mt-2.5 text-sm sm:text-[15px] text-[#94A3B8] max-w-md leading-relaxed">
          {tHero('splashPreparingSubtitle')}
        </p>

        {/* Glass Progress Panel */}
        <div className="mt-7 w-full rounded-2xl bg-[#0F2C4D]/70 backdrop-blur-md border border-white/10 shadow-[0_24px_60px_rgba(3,10,24,0.45)] p-5 sm:p-6 text-left">
          {/* Real stage-driven progress rail (reflects actual completed stages only) */}
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={3}
            aria-valuenow={completedStagesCount}
            aria-label={tHero('splashPreparingTitle', { river: localizedRiverName })}
            className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mb-5"
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${errorMessage
                ? 'bg-rose-400'
                : allCompleted
                  ? 'bg-emerald-400'
                  : 'bg-gradient-to-r from-[#087985] to-[#18B6D2]'
                }`}
              style={{ width: `${Math.max(8, Math.round(stageProgressRatio * 100))}%` }}
            />
          </div>

          <ol className="space-y-4">
            {stageItems.map((stage, idx) => (
              <li key={stage.key} className="relative flex items-start gap-3.5">
                {/* Vertical connector line */}
                {idx < stageItems.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[13px] top-8 w-[1.5px] h-5 transition-colors duration-300 ${stage.status === 'completed' ? 'bg-emerald-400/50' : 'bg-white/10'
                      }`}
                  />
                )}

                <StageIcon status={stage.status} />

                <div className="flex-1 min-w-0 pt-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-semibold transition-colors ${stage.status === 'pending'
                        ? 'text-[#94A3B8]'
                        : stage.status === 'error'
                          ? 'text-rose-300'
                          : 'text-[#F7F8F5]'
                        }`}
                    >
                      {stage.label}
                    </span>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${stage.status === 'completed'
                        ? 'text-emerald-400'
                        : stage.status === 'in_progress'
                          ? 'text-[#18B6D2]'
                          : stage.status === 'error'
                            ? 'text-rose-400'
                            : 'text-[#94A3B8]/70'
                        }`}
                    >
                      {stage.status === 'completed'
                        ? tHero('splashStateDone')
                        : stage.status === 'in_progress'
                          ? tHero('splashStateActive')
                          : stage.status === 'error'
                            ? tHero('splashStateError')
                            : tHero('splashStatePending')}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#94A3B8] truncate">{stage.detail}</p>
                </div>
              </li>
            ))}
          </ol>

          {/* Subtle live status & subtle animated river wave */}
          <div className="mt-5 pt-4 border-t border-white/10">
            <p className={`text-xs font-medium ${errorMessage ? 'text-rose-300' : 'text-[#CBD5E1]'}`}>
              {statusLine}
            </p>

            {/* Error Recovery Actions */}
            {errorMessage && (
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setAttempt((n) => n + 1)}
                  className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-xl bg-[#18B6D2] hover:bg-[#14A3BD] text-[#0B2340] text-xs font-bold transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span>{tHero('splashRetry')}</span>
                </button>
                <button
                  type="button"
                  onClick={goToDashboard}
                  className="inline-flex items-center justify-center px-4 min-h-[40px] rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-[#F7F8F5] text-xs font-semibold transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
                >
                  {tHero('splashOpenAnyway')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Subtle Continue in Background Action */}
        {!errorMessage && (
          <button
            type="button"
            onClick={goToDashboard}
            className="mt-5 inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl text-xs font-medium text-[#94A3B8] hover:text-[#F7F8F5] hover:bg-white/5 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
          >
            <span>{tHero('splashContinueBg')}</span>
            <span aria-hidden="true">→</span>
          </button>
        )}
      </section>

      {/* Subtle Animated River-Wave Element at Bottom */}
      <div aria-hidden="true" className="relative z-10 w-full max-w-2xl overflow-hidden h-8 opacity-75 shrink-0">
        <div className="flex w-[200%] fm-wave-flow">
          <svg viewBox="0 0 600 32" className="w-1/2 h-8" fill="none" preserveAspectRatio="none">
            <path
              d="M0 16 C 75 6, 150 26, 225 16 C 300 6, 375 26, 450 16 C 525 6, 562 22, 600 16"
              stroke="#18B6D2"
              strokeOpacity="0.45"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <svg viewBox="0 0 600 32" className="w-1/2 h-8" fill="none" preserveAspectRatio="none">
            <path
              d="M0 16 C 75 6, 150 26, 225 16 C 300 6, 375 26, 450 16 C 525 6, 562 22, 600 16"
              stroke="#18B6D2"
              strokeOpacity="0.45"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div className="flex w-[200%] -mt-6 fm-wave-flow-slow">
          <svg viewBox="0 0 600 32" className="w-1/2 h-8" fill="none" preserveAspectRatio="none">
            <path
              d="M0 18 C 100 26, 200 10, 300 18 C 400 26, 500 10, 600 18"
              stroke="#087985"
              strokeOpacity="0.55"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
          <svg viewBox="0 0 600 32" className="w-1/2 h-8" fill="none" preserveAspectRatio="none">
            <path
              d="M0 18 C 100 26, 200 10, 300 18 C 400 26, 500 10, 600 18"
              stroke="#087985"
              strokeOpacity="0.55"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </main>
  );
}

export default function SplashPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-[#0B2340]" />}>
      <SplashContent />
    </Suspense>
  );
}
