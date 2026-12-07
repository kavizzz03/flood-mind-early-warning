import type { StationInfo } from './types';
import type { api } from './api';
import { evaluateAlert, type FloodAlert } from '@/components/AlertModal';

export type PublicLandslideItem = Awaited<ReturnType<typeof api.publicLandslides>>['items'][number];
export type LandslideDistrictEntry = NonNullable<PublicLandslideItem['districts']>[number];
export type LandslideLevel = 'red' | 'amber' | 'yellow';

export type UnifiedSeverity = 'critical' | 'major' | 'minor' | 'alert';

export interface GlobalDisasterNotification {
  id: string;
  type: 'flood' | 'landslide' | 'road_hazard';
  severity: UnifiedSeverity;
  isRecent24h: boolean;
  publishedAtMs: number;
  publishedRaw: string;
  validityPeriod?: string | null;
  source: 'dmc_nbro' | 'irrigation';
  /** Raw identifiers for localization at render time */
  stationName?: string;
  riverKey?: string;
  levelM?: number;
  thresholdM?: number;
  districts?: string[];
  districtCount?: number;
  redCount?: number;
  amberCount?: number;
  yellowCount?: number;
  bulletinTitle?: string;
  messageId?: string | null;
  specialAttentionAreas?: string | null;
  href: string;
}

export interface LocationLandslideMatch {
  bulletin: PublicLandslideItem;
  districtData: LandslideDistrictEntry;
  highestLevel: LandslideLevel;
  matchedAreaLevel: LandslideLevel | null;
  matchedAreaName: string | null;
}

export interface LocationWarningCheckResult {
  district: string;
  area: string;
  landslide: LocationLandslideMatch | null;
  flood: FloodAlert | null;
  dataUnavailable: boolean;
  checkedAt: number;
}

export function parseLandslidePublishedMs(item: PublicLandslideItem): number {
  const datePart = (item.published_date || '').trim();
  const timePart = (item.published_time || '00:00').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    const t = /^\d{2}:\d{2}$/.test(timePart) ? timePart : '00:00';
    const ms = Date.parse(`${datePart}T${t}:00+05:30`);
    if (Number.isFinite(ms)) return ms;
  }
  if (item.published_iso) {
    const iso = item.published_iso.includes('T')
      ? item.published_iso
      : item.published_iso.replace(' ', 'T');
    const ms = Date.parse(iso);
    if (Number.isFinite(ms)) return ms;
  }
  if (item.analyzed_at) {
    const ms = Date.parse(item.analyzed_at.replace(' ', 'T') + '+05:30');
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

export function isLandslideWithin24Hours(item: PublicLandslideItem, nowMs: number = Date.now()): boolean {
  const ms = parseLandslidePublishedMs(item);
  if (!ms) return false;
  const diff = nowMs - ms;
  return diff >= -3600 * 1000 && diff <= 24 * 60 * 60 * 1000;
}

export function getDistrictHighestLevel(d: LandslideDistrictEntry): LandslideLevel | null {
  if ((d.level_3_red?.length || 0) > 0) return 'red';
  if ((d.level_2_amber?.length || 0) > 0) return 'amber';
  if ((d.level_1_yellow?.length || 0) > 0) return 'yellow';
  return null;
}

export function landslideLevelToUnified(level: LandslideLevel): UnifiedSeverity {
  if (level === 'red') return 'critical';
  if (level === 'amber') return 'major';
  return 'minor';
}

export function severityRank(sev: UnifiedSeverity): number {
  switch (sev) {
    case 'critical':
      return 4;
    case 'major':
      return 3;
    case 'alert':
      return 2;
    case 'minor':
      return 1;
  }
}

function normalizeName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(dsd|gn|pradeshiya sabha|municipal council|urban council|district)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchLandslideForLocation(
  bulletin: PublicLandslideItem | null,
  district: string,
  area: string
): LocationLandslideMatch | null {
  if (!bulletin || !district.trim()) return null;
  const targetDist = district.trim().toLowerCase();
  const districtData = (bulletin.districts || []).find(
    (d) => d.district.trim().toLowerCase() === targetDist
  );
  if (!districtData) return null;

  const highestLevel = getDistrictHighestLevel(districtData);
  if (!highestLevel) return null;

  const normArea = normalizeName(area);
  let matchedAreaLevel: LandslideLevel | null = null;
  let matchedAreaName: string | null = null;

  if (normArea) {
    const checkList = (
      list: Array<{ dsd: string; marker?: string }> | undefined,
      lvl: LandslideLevel
    ) => {
      if (matchedAreaLevel || !list) return;
      const hit = list.find((entry) => {
        const n = normalizeName(entry.dsd);
        return n === normArea || n.includes(normArea) || normArea.includes(n);
      });
      if (hit) {
        matchedAreaLevel = lvl;
        matchedAreaName = hit.dsd;
      }
    };
    checkList(districtData.level_3_red, 'red');
    checkList(districtData.level_2_amber, 'amber');
    checkList(districtData.level_1_yellow, 'yellow');
  }

  return {
    bulletin,
    districtData,
    highestLevel,
    matchedAreaLevel,
    matchedAreaName,
  };
}

export function evaluateStationFloodAlert(station: StationInfo): FloodAlert | null {
  return evaluateAlert(
    {
      scaled_depth_meters: station.current_water_level ?? null,
      alert_flood_m: station.alert_flood_m ?? null,
      minor_flood_m: station.minor_flood_m,
      major_flood_m: station.major_flood_m,
      critical_flood_m: station.critical_flood_m,
      station_name: station.name,
      recorded_at: station.recorded_at ?? null,
      station_id: station.id,
    },
    station.river_key
  );
}

export function buildGlobalNotifications(
  landslides: PublicLandslideItem[],
  stations: StationInfo[],
  nowMs: number = Date.now()
): GlobalDisasterNotification[] {
  const items: GlobalDisasterNotification[] = [];

  // 1. Live Flood Warnings across ALL rivers (Department of Irrigation)
  for (const st of stations) {
    const floodAlert = evaluateStationFloodAlert(st);
    if (!floodAlert) continue;

    const rawTime = st.recorded_at || '';
    const parsedMs = rawTime
      ? Date.parse(rawTime.includes('T') ? rawTime : rawTime.replace(' ', 'T'))
      : 0;
    const validMs = Number.isFinite(parsedMs) ? parsedMs : 0;
    const isRecent24h = validMs > 0 ? nowMs - validMs <= 24 * 60 * 60 * 1000 : true;

    items.push({
      id: `flood:${st.id}:${floodAlert.severity}:${rawTime || 'live'}`,
      type: 'flood',
      severity: floodAlert.severity,
      isRecent24h,
      publishedAtMs: validMs,
      publishedRaw: rawTime,
      source: 'irrigation',
      stationName: st.name,
      riverKey: st.river_key || 'kelani',
      levelM: floodAlert.level,
      thresholdM: floodAlert.threshold,
      href: st.river_key
        ? `/water-monitor?river=${encodeURIComponent(st.river_key)}`
        : '/water-monitor',
    });
  }

  // 2. Official Landslide & Road Hazard Bulletins (DMC & NBRO)
  for (const rep of landslides) {
    const publishedAtMs = parseLandslidePublishedMs(rep);
    const isRecent24h = isLandslideWithin24Hours(rep, nowMs);
    const red = rep.summary?.level_3_red_count ?? 0;
    const amber = rep.summary?.level_2_amber_count ?? 0;
    const yellow = rep.summary?.level_1_yellow_count ?? 0;
    const districts = (rep.districts || []).map((d) => d.district).filter(Boolean);

    const severity: UnifiedSeverity =
      red > 0 ? 'critical' : amber > 0 ? 'major' : 'minor';

    items.push({
      id: `landslide:${rep.doc_id}`,
      type: 'landslide',
      severity,
      isRecent24h,
      publishedAtMs,
      publishedRaw: rep.published_iso || rep.analyzed_at || '',
      validityPeriod: rep.metadata?.validity_period_raw || null,
      source: 'dmc_nbro',
      districts,
      districtCount: districts.length,
      redCount: red,
      amberCount: amber,
      yellowCount: yellow,
      bulletinTitle: rep.title,
      messageId: rep.metadata?.message_id || null,
      href: '/landslides',
    });

    // If the bulletin includes active special attention / road safety areas (within 24h), surface road hazard entry
    const specialAreas = rep.metadata?.special_attention_areas?.trim();
    if (isRecent24h && specialAreas) {
      items.push({
        id: `road:${rep.doc_id}`,
        type: 'road_hazard',
        severity: red > 0 ? 'critical' : 'major',
        isRecent24h: true,
        publishedAtMs: publishedAtMs > 0 ? publishedAtMs - 1 : 0,
        publishedRaw: rep.published_iso || rep.analyzed_at || '',
        validityPeriod: rep.metadata?.validity_period_raw || null,
        source: 'dmc_nbro',
        districts,
        specialAttentionAreas: specialAreas,
        messageId: rep.metadata?.message_id || null,
        href: '/landslides',
      });
    }
  }

  // Chronological order (newest first), tie-breaking by severity
  items.sort((a, b) => {
    if (b.publishedAtMs !== a.publishedAtMs) {
      return b.publishedAtMs - a.publishedAtMs;
    }
    return severityRank(b.severity) - severityRank(a.severity);
  });

  return items;
}
