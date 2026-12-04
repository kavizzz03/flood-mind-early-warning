'use client';

import { Suspense, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import type { StationInfo } from '@/lib/types';
import { formatDateTime, formatDecimal, formatTimeHHMM, getLocalizedStationName } from '@/i18n/format';
import { RiverProvider, useRiver } from '@/components/RiverContext';
import AppHeader from '@/components/AppHeader';
import ZoneContextBar from '@/components/ZoneContextBar';
import Footer from '@/components/Footer';
import { PageShellSkeleton } from '@/components/LazySection';

function WaterMonitorContent() {
  const locale = useLocale();
  const tZone = useTranslations('stationTargeting');
  const tRead = useTranslations('readings');
  const tThresh = useTranslations('thresholds');
  const tCharts = useTranslations('charts');
  const tErr = useTranslations('errors');
  const tCommon = useTranslations('common');

  const { rivers, selectedRiverId, activeRiver, setSelectedRiverId } = useRiver();
  const [stations, setStations] = useState<StationInfo[] | null>(null);
  const [loadedRiver, setLoadedRiver] = useState('');
  const [error, setError] = useState(false);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('');

  const status = (level: number, minor: number, major: number, critical: number) => {
    if (critical > 0 && level >= critical) return { text: tRead('statusCritical'), color: 'text-[#991B1B] bg-[#FDF2F2] border-[#E5989B]', bar: 'bg-[#C82333]' };
    if (major > 0 && level >= major) return { text: tRead('statusMajor'), color: 'text-[#9A3412] bg-[#FFF5EB] border-[#F5B076]', bar: 'bg-[#EA580C]' };
    if (minor > 0 && level >= minor) return { text: tRead('statusMinor'), color: 'text-[#92400E] bg-[#FFFBEB] border-[#FCD34D]', bar: 'bg-[#D97706]' };
    return { text: tRead('statusNormal'), color: 'text-[#14532D] bg-[#F0F7F4] border-[#B7DEC9]', bar: 'bg-[#0E5A64]' };
  };

  useEffect(() => {
    const rKey = selectedRiverId;
    let active = true;
    const load = () =>
      api
        .stations(rKey)
        .then((s) => {
          if (!active) return;
          setStations(s);
          setLoadedRiver(rKey);
          setError(false);
          setLastUpdatedLabel(formatTimeHHMM(new Date(), locale));
        })
        .catch(() => {
          if (active) {
            setLoadedRiver(rKey);
            setError(true);
          }
        });
    load();
    const t = setInterval(load, 30000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [locale, selectedRiverId]);

  const loading = loadedRiver !== selectedRiverId;
  const visibleStations = loading ? [] : stations ?? [];
  const unitM = tCommon('unitMeters');

  return (
    <div className="min-h-dvh bg-[#FAF8F4] text-[#111827] flex flex-col overflow-x-hidden">
      <AppHeader selectedRiverId={selectedRiverId} />

      <ZoneContextBar
        rivers={rivers}
        selectedRiverId={selectedRiverId}
        activeRiver={activeRiver}
        onRiverChange={setSelectedRiverId}
        lastUpdatedLabel={lastUpdatedLabel}
        subtitleOverride={tZone('subtitleLiveMonitor')}
      />

      <main className="max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {error && (
          <div className="text-xs text-[#7F1D1D] font-medium p-4 bg-[#FDF2F2] border border-[#E5989B] rounded-2xl">
            {tErr('telemetryOffline', { river: activeRiver.name })}
          </div>
        )}
        {loading && !error && (
          <div className="rounded-2xl bg-white border border-[#E6E1D6] text-center py-12 text-[#6B7280] text-xs animate-pulse">
            {tCharts('loadingStations', { river: activeRiver.name })}
          </div>
        )}
        {!loading && !error && visibleStations.length === 0 && (
          <div className="rounded-2xl bg-white border border-[#E6E1D6] text-center py-12 text-[#6B7280] text-xs">
            {tCharts('noLiveStations', { river: activeRiver.name })}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 font-mono">
          {visibleStations.map((n) => {
            const level = parseFloat(n.current_water_level) || 0;
            const minor = parseFloat(n.minor_flood_m);
            const major = parseFloat(n.major_flood_m);
            const critical = parseFloat(n.critical_flood_m);
            const st = status(level, minor, major, critical);
            const pct = critical > 0 ? Math.min((level / critical) * 100, 100) : 0;
            return (
              <div key={n.id} className="bg-white border border-[#E6E1D6] rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold font-sans text-[#111827] break-words">
                        {getLocalizedStationName(n.name, locale)}
                      </h3>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">
                        {tThresh('summaryCompact', {
                          minor: formatDecimal(minor, locale, 2),
                          major: formatDecimal(major, locale, 2),
                          critical: formatDecimal(critical, locale, 2),
                        })}
                      </p>
                    </div>
                    <span className={`text-[10px] px-2.5 py-1 rounded-full border font-sans font-bold shrink-0 ${st.color}`}>
                      {st.text}
                    </span>
                  </div>

                  <div className="mt-4 bg-[#FAF8F4] p-4 rounded-xl border border-[#E6E1D6] flex justify-between items-baseline">
                    <span className="text-[11px] text-[#6B7280] uppercase tracking-wider">{tRead('gaugeHeight')}</span>
                    <div>
                      <span className="text-3xl font-extrabold text-[#111827] tabular-nums">{formatDecimal(level, locale, 2)}</span>
                      <span className="text-xs font-bold text-[#6B7280] ml-1">{unitM}</span>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="flex justify-between text-[10px] text-[#6B7280] mb-1">
                      <span>{tThresh('baselineShort')}</span>
                      <span>{tThresh('criticalCapParens', { value: formatDecimal(critical, locale, 2) })}</span>
                    </div>
                    <div className="w-full bg-[#F5F2EB] h-2 rounded-full overflow-hidden border border-[#E6E1D6]">
                      <div className={`h-full ${st.bar} transition-all duration-500`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-[#EFECE4] flex justify-between text-[10px] text-[#6B7280]">
                  <span>{activeRiver.name}</span>
                  <span>{n.recorded_at ? formatDateTime(n.recorded_at, locale, false) : tRead('noActiveFeed')}</span>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function WaterMonitorPage() {
  return (
    <Suspense fallback={<PageShellSkeleton />}>
      <RiverProvider>
        <WaterMonitorContent />
      </RiverProvider>
    </Suspense>
  );
}
