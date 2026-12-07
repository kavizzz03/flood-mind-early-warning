'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import {
  buildGlobalNotifications,
  type GlobalDisasterNotification,
} from '@/lib/warnings';
import {
  formatDateTime,
  formatDecimal,
  formatTimeHHMM,
  getLocalizedStationName,
} from '@/i18n/format';
import { getLocalizedDistrictName } from '@/i18n/zones';
import WarningSeverityBadge from '@/components/WarningSeverityBadge';

const SEEN_IDS_KEY = 'floodmind_global_notif_seen_v1';

function readSeenIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeSeenIds(ids: Set<string>): void {
  try {
    const arr = Array.from(ids).slice(-120);
    window.localStorage.setItem(SEEN_IDS_KEY, JSON.stringify(arr));
  } catch {
    /* ignore */
  }
}

export default function GlobalNotificationCenter() {
  const locale = useLocale();
  const t = useTranslations('notifications');
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [items, setItems] = useState<GlobalDisasterNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [partialError, setPartialError] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [seenIds, setSeenIds] = useState<Set<string>>(() => new Set());
  const [ringing, setRinging] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevIdsRef = useRef<Set<string>>(new Set());
  const initialLoadDoneRef = useRef(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setSeenIds(readSeenIds());
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const fetchFeeds = useCallback(async (isManual = false) => {
    if (isManual) setSyncing(true);
    let landslidesOk = true;
    let stationsOk = true;

    const [landslideRes, stationsRes] = await Promise.all([
      api.publicLandslides(1, 15).catch(() => {
        landslidesOk = false;
        return null;
      }),
      api.stations().catch(() => {
        stationsOk = false;
        return null;
      }),
    ]);

    if (!landslidesOk && !stationsOk) {
      setFetchError(true);
      setPartialError(false);
      setLoading(false);
      setSyncing(false);
      return;
    }

    setFetchError(false);
    setPartialError(!landslidesOk || !stationsOk);

    const nextItems = buildGlobalNotifications(
      landslideRes?.items ?? [],
      stationsRes ?? [],
      Date.now()
    );

    // Detect genuinely new important updates arriving after initial mount
    if (initialLoadDoneRef.current) {
      const hasNewImportant = nextItems.some(
        (n) => n.isRecent24h && !prevIdsRef.current.has(n.id)
      );
      if (hasNewImportant) {
        setRinging(true);
        window.setTimeout(() => setRinging(false), 2200);
      }
    }
    initialLoadDoneRef.current = true;
    prevIdsRef.current = new Set(nextItems.map((n) => n.id));

    setItems(nextItems);
    setLastSyncedAt(new Date());
    setLoading(false);
    setSyncing(false);
  }, []);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void fetchFeeds(false);
    }, 0);
    const interval = window.setInterval(() => {
      void fetchFeeds(false);
    }, 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [fetchFeeds]);

  // Close panel on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const activeItems = useMemo(() => items.filter((n) => n.isRecent24h), [items]);
  const visibleItems = showHistory ? items : activeItems;
  const unreadItems = useMemo(
    () => activeItems.filter((n) => !seenIds.has(n.id)),
    [activeItems, seenIds]
  );
  const unreadCount = unreadItems.length;

  const highestActiveSeverity = useMemo(() => {
    if (activeItems.some((n) => n.severity === 'critical')) return 'critical';
    if (activeItems.some((n) => n.severity === 'major' || n.severity === 'alert')) return 'major';
    if (activeItems.some((n) => n.severity === 'minor')) return 'minor';
    return null;
  }, [activeItems]);

  const hasStaleData = useMemo(() => {
    if (partialError) return true;
    if (items.length > 0 && activeItems.length === 0) return false;
    return false;
  }, [partialError, items.length, activeItems.length]);

  const markAllRead = () => {
    const next = new Set(seenIds);
    for (const n of items) next.add(n.id);
    setSeenIds(next);
    writeSeenIds(next);
  };

  const handleOpenItem = (item: GlobalDisasterNotification) => {
    const next = new Set(seenIds);
    next.add(item.id);
    setSeenIds(next);
    writeSeenIds(next);
    setOpen(false);
    router.push(item.href);
  };

  const getTypeLabel = (type: GlobalDisasterNotification['type']) => {
    if (type === 'flood') return t('typeFlood');
    if (type === 'road_hazard') return t('typeRoadHazard');
    return t('typeLandslide');
  };

  const getSeverityLabel = (sev: GlobalDisasterNotification['severity']) => {
    if (sev === 'critical') return t('severityCritical');
    if (sev === 'major') return t('severityMajor');
    if (sev === 'alert') return t('severityAlert');
    return t('severityMinor');
  };

  const getSourceLabel = (src: GlobalDisasterNotification['source']) =>
    src === 'irrigation' ? t('sourceIrrigation') : t('sourceDmcNbro');

  const formatItemArea = (item: GlobalDisasterNotification) => {
    if (item.type === 'flood' && item.stationName) {
      return getLocalizedStationName(item.stationName, locale);
    }
    if (item.districts && item.districts.length > 0) {
      const localized = item.districts.map((d) => getLocalizedDistrictName(d, locale));
      if (localized.length <= 3) return localized.join(', ');
      return `${localized.slice(0, 3).join(', ')} +${localized.length - 3}`;
    }
    return item.bulletinTitle || t('typeLandslide');
  };

  const formatItemSummary = (item: GlobalDisasterNotification) => {
    if (item.type === 'flood' && item.stationName) {
      return t('floodSummary', {
        station: getLocalizedStationName(item.stationName, locale),
        level: formatDecimal(item.levelM ?? 0, locale, 2),
        threshold: formatDecimal(item.thresholdM ?? 0, locale, 2),
      });
    }
    if (item.type === 'road_hazard' && item.specialAttentionAreas) {
      return t('roadHazardSummary', { areas: item.specialAttentionAreas });
    }
    return t('landslideSummary', {
      districts: item.districtCount ?? 0,
      red: item.redCount ?? 0,
      amber: item.amberCount ?? 0,
      yellow: item.yellowCount ?? 0,
    });
  };

  const syncedLabel = lastSyncedAt
    ? t('syncedAt', { time: formatTimeHHMM(lastSyncedAt, locale) })
    : '';

  const badgeBg =
    highestActiveSeverity === 'critical'
      ? 'bg-[#C82333] text-white'
      : highestActiveSeverity === 'major'
        ? 'bg-[#D97706] text-white'
        : 'bg-[#087985] text-white';

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? t('bellUnreadAria', { count: unreadCount })
            : t('bellAria')
        }
        className={`relative w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#054E56] ${
          open
            ? 'bg-[#054E56] text-white border-[#054E56] shadow-xs'
            : 'bg-white/90 hover:bg-white text-[#061527] border-[#9ACCD8] shadow-[0_1px_2px_rgba(5,78,86,0.05)]'
        }`}
      >
        <i
          className={`fas fa-bell text-[15px] ${ringing ? 'fm-bell-ring' : ''}`}
          aria-hidden="true"
        />
        {unreadCount > 0 && (
          <span
            className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold leading-none flex items-center justify-center shadow-xs ring-2 ring-[#E6F4F7] ${badgeBg}`}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
        {unreadCount === 0 && highestActiveSeverity && (
          <span
            className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
              highestActiveSeverity === 'critical'
                ? 'bg-[#DC2626]'
                : highestActiveSeverity === 'major'
                  ? 'bg-[#D97706]'
                  : 'bg-[#CA8A04]'
            }`}
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('panelTitle')}
          className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-[62px] sm:top-full sm:mt-2 sm:w-[400px] max-w-[calc(100vw-1.5rem)] max-h-[78dvh] flex flex-col rounded-2xl bg-white border border-[#DCE6EC] shadow-2xl overflow-hidden z-[90] text-[#0B2340]"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-[#F7FAFB] border-b border-[#E2E8F0] shrink-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-[#0B2340] leading-snug">
                  {t('panelTitle')}
                </h2>
                <p className="text-[11px] text-[#475569] leading-snug mt-0.5">
                  {t('panelSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('close')}
                className="w-8 h-8 rounded-full hover:bg-[#E6F4F7] text-[#475569] flex items-center justify-center cursor-pointer shrink-0"
              >
                <i className="fas fa-times text-xs" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[#475569]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    fetchError
                      ? 'bg-red-500'
                      : syncing
                        ? 'bg-[#18B6D2] animate-ping'
                        : 'bg-emerald-500'
                  }`}
                  aria-hidden="true"
                />
                <span>{syncing ? t('syncing') : syncedLabel || t('syncing')}</span>
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void fetchFeeds(true)}
                  disabled={syncing}
                  className="font-semibold text-[#087985] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {t('refresh')}
                </button>
                {unreadCount > 0 && (
                  <>
                    <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="font-semibold text-[#087985] hover:underline cursor-pointer"
                    >
                      {t('markAllRead')}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Stale / Partial Feed Warning */}
          {hasStaleData && (
            <div className="px-4 py-2 bg-[#FFFBEB] border-b border-[#FDE68A] text-[11px] text-[#92400E] flex items-start gap-2 shrink-0">
              <i className="fas fa-triangle-exclamation mt-0.5 shrink-0" aria-hidden="true" />
              <span>{t('staleBanner')}</span>
            </div>
          )}

          {/* Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[#EEF2F6]">
            {loading ? (
              <div className="p-6 text-center text-xs text-[#64748B] space-y-2">
                <i className="fas fa-circle-notch fa-spin text-[#087985] text-base" aria-hidden="true" />
                <p>{t('loadingText')}</p>
              </div>
            ) : fetchError ? (
              <div className="p-5 text-center space-y-2.5">
                <div className="w-10 h-10 mx-auto rounded-full bg-red-50 border border-red-200 text-red-600 flex items-center justify-center">
                  <i className="fas fa-wifi" aria-hidden="true" />
                </div>
                <div className="text-xs font-bold text-[#991B1B]">{t('errorTitle')}</div>
                <p className="text-[11px] text-[#64748B] leading-relaxed">{t('errorBody')}</p>
                <button
                  type="button"
                  onClick={() => void fetchFeeds(true)}
                  className="px-3.5 py-1.5 rounded-full bg-[#087985] hover:bg-[#054E56] text-white text-xs font-bold cursor-pointer transition"
                >
                  {t('retry')}
                </button>
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <div className="w-10 h-10 mx-auto rounded-full bg-[#F0F7F4] border border-[#B7DEC9] text-[#0E5A64] flex items-center justify-center">
                  <i className="fas fa-circle-check" aria-hidden="true" />
                </div>
                <div className="text-xs font-bold text-[#0B2340]">{t('emptyTitle')}</div>
                <p className="text-[11px] text-[#64748B] leading-relaxed">{t('emptyBody')}</p>
              </div>
            ) : (
              visibleItems.map((item) => {
                const isUnread = item.isRecent24h && !seenIds.has(item.id);
                const publishedFormatted = item.publishedAtMs
                  ? formatDateTime(item.publishedAtMs, locale, true)
                  : item.publishedRaw;

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 transition hover:bg-[#F8FAFC] ${
                      isUnread ? 'bg-[#F0F9FA]/60' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            item.type === 'flood'
                              ? 'bg-sky-50 text-sky-800 border border-sky-200'
                              : item.type === 'road_hazard'
                                ? 'bg-orange-50 text-orange-800 border border-orange-200'
                                : 'bg-amber-50 text-amber-900 border border-amber-200'
                          }`}
                        >
                          <i
                            className={`fas ${
                              item.type === 'flood'
                                ? 'fa-water'
                                : item.type === 'road_hazard'
                                  ? 'fa-road-barrier'
                                  : 'fa-mountain'
                            } text-[9px]`}
                            aria-hidden="true"
                          />
                          <span>{getTypeLabel(item.type)}</span>
                        </span>
                        <WarningSeverityBadge
                          severity={item.severity}
                          label={getSeverityLabel(item.severity)}
                        />
                        {isUnread && (
                          <span className="px-1.5 py-0.5 rounded bg-[#087985] text-white text-[9px] font-bold">
                            {t('unreadBadge')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-1.5 text-xs font-bold text-[#0B2340] break-words">
                      {formatItemArea(item)}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#334155] leading-relaxed break-words">
                      {formatItemSummary(item)}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#64748B]">
                      <div className="space-y-0.5 min-w-0">
                        <div>
                          {publishedFormatted
                            ? t('publishedAt', { time: publishedFormatted })
                            : null}
                          {' · '}
                          <span className="font-semibold text-[#475569]">
                            {getSourceLabel(item.source)}
                          </span>
                        </div>
                        {item.validityPeriod && (
                          <div className="text-[#475569]">
                            {t('validUntil', { period: item.validityPeriod })}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenItem(item)}
                        className="px-2.5 py-1 rounded-full bg-[#E6F4F7] hover:bg-[#087985] text-[#054E56] hover:text-white text-[11px] font-bold transition cursor-pointer shrink-0"
                      >
                        {t('viewDetails')} &rarr;
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer: Toggle full history */}
          {items.length > activeItems.length && (
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] text-center shrink-0">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="text-xs font-bold text-[#087985] hover:text-[#054E56] hover:underline cursor-pointer"
              >
                {showHistory
                  ? t('hideHistory')
                  : t('showHistory', { count: items.length })}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
