'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import 'leaflet/dist/leaflet.css';
import type * as LeafletNS from 'leaflet';
import type { GeoJsonObject as LeafletGeoJsonObject } from 'geojson';
import { api } from '@/lib/api';
import { getRiverMapMeta } from '@/lib/rivers';
import { formatDecimal, getLocalizedStationName } from '@/i18n/format';
import type { StationInfo } from '@/lib/types';

interface Props {
  riverKey: string;
  riverName: string;
  riverLat: number;
  riverLon: number;
  stationId: number | null;
  onSelectStation?: (station: StationInfo) => void;
}

type FloodStatus = 'normal' | 'minor' | 'major' | 'critical';

type GeoJsonGeometry =
  | { type: 'Point'; coordinates: number[] }
  | { type: 'LineString' | 'MultiPoint'; coordinates: number[][] }
  | { type: 'MultiLineString' | 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] }
  | { type: 'GeometryCollection'; geometries: GeoJsonGeometry[] };

type GeoJsonFeature = {
  type: 'Feature';
  properties?: Record<string, unknown> | null;
  geometry: GeoJsonGeometry | null;
};

type GeoJsonObject =
  | { type: 'FeatureCollection'; features: GeoJsonFeature[] }
  | GeoJsonFeature
  | GeoJsonGeometry;

const STATUS_COLORS: Record<FloodStatus, string> = {
  normal: '#16A34A',
  minor: '#F59E0B',
  major: '#EA580C',
  critical: '#DC2626',
};

type StationTrend = 'rising' | 'falling' | 'steady';

function createHexStationIcon(
  L: typeof LeafletNS,
  color: string,
  isSelected: boolean,
  trend: StationTrend = 'steady',
): LeafletNS.DivIcon {
  const size = isSelected ? 34 : 24;
  const cx = size / 2;
  const r = isSelected ? 11 : 9.5;
  const ring = isSelected
    ? `<circle cx="${cx}" cy="${cx}" r="15.5" fill="rgba(24,182,210,0.22)" stroke="#18B6D2" stroke-width="2"/>`
    : '';
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cx + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');

  const arrowHtml =
    trend === 'rising'
      ? `<span style="position:absolute;top:-5px;right:-7px;display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:999px;background:#16A34A;color:#FFFFFF;font-size:10px;font-weight:900;border:1.5px solid #FFFFFF;box-shadow:0 1px 2px rgba(0,0,0,0.4);line-height:1;">↑</span>`
      : trend === 'falling'
        ? `<span style="position:absolute;top:-5px;right:-7px;display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:999px;background:#DC2626;color:#FFFFFF;font-size:10px;font-weight:900;border:1.5px solid #FFFFFF;box-shadow:0 1px 2px rgba(0,0,0,0.4);line-height:1;">↓</span>`
        : '';

  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [cx, cx],
    popupAnchor: [0, -cx],
    html: `<div style="position:relative;width:${size}px;height:${size}px;">
      <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.45));">
        ${ring}
        <polygon points="${pts}" fill="${color}" stroke="#FFFFFF" stroke-width="${isSelected ? 2.4 : 1.8}" stroke-linejoin="round"/>
        <path d="M${cx - 3.5} ${cx + 2} L${cx - 1} ${cx - 0.5} L${cx + 1} ${cx + 1} L${cx + 3.8} ${cx - 2.2}" fill="none" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      ${arrowHtml}
    </div>`,
  });
}

const BASIN_STATUS_COLORS: Record<FloodStatus, { fill: string; stroke: string }> = {
  normal: { fill: '#93C5FD', stroke: '#0B2E59' },
  minor: { fill: '#FDE047', stroke: '#92400E' },
  major: { fill: '#FDBA74', stroke: '#9A3412' },
  critical: { fill: '#FCA5A5', stroke: '#991B1B' },
};

const STATUS_RANK: Record<FloodStatus, number> = {
  normal: 0,
  minor: 1,
  major: 2,
  critical: 3,
};

const geojsonCache = new Map<string, GeoJsonObject | null>();
const basinGeojsonCache = new Map<string, GeoJsonObject | null>();
let districtsGeoCache: GeoJsonObject | null = null;

function getStationStatus(station: StationInfo): FloodStatus {
  const level = parseFloat(station.current_water_level);
  if (!Number.isFinite(level)) return 'normal';
  const minor = parseFloat(station.minor_flood_m) || 0;
  const major = parseFloat(station.major_flood_m) || 0;
  const critical = parseFloat(station.critical_flood_m) || 0;

  if (critical > 0 && level >= critical) return 'critical';
  if (major > 0 && level >= major) return 'major';
  if (minor > 0 && level >= minor) return 'minor';
  return 'normal';
}

function shortStationName(name: string): string {
  return name.replace(/^Station\s+\d+\s*[-–·]\s*/i, '').trim() || name;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(lng: number, lat: number, rings: number[][][]): boolean {
  if (rings.length === 0 || !pointInRing(lng, lat, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(lng, lat, rings[i])) return false;
  }
  return true;
}

function isLatLngInGeoJson(lat: number, lng: number, geojson: GeoJsonObject): boolean {
  const checkGeom = (geom: GeoJsonGeometry | null | undefined): boolean => {
    if (!geom) return false;
    if (geom.type === 'Polygon') return pointInPolygonCoords(lng, lat, geom.coordinates);
    if (geom.type === 'MultiPolygon') return geom.coordinates.some((poly) => pointInPolygonCoords(lng, lat, poly));
    if (geom.type === 'GeometryCollection') return geom.geometries.some(checkGeom);
    return false;
  };
  if (geojson.type === 'FeatureCollection') return geojson.features.some((f) => checkGeom(f.geometry));
  if (geojson.type === 'Feature') return checkGeom(geojson.geometry);
  return checkGeom(geojson);
}

function extractBasinAreaKm2(geojson: GeoJsonObject | null): number | undefined {
  if (!geojson) return undefined;
  const readProps = (props?: Record<string, unknown> | null): number | undefined => {
    if (!props) return undefined;
    const raw = props.area_km2 ?? props.AREA_KM2 ?? props.areaKm2;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : undefined;
  };
  if (geojson.type === 'Feature') return readProps(geojson.properties);
  if (geojson.type === 'FeatureCollection') {
    for (const f of geojson.features) {
      const area = readProps(f.properties);
      if (area !== undefined) return area;
    }
  }
  return undefined;
}

function getHighestBasinStatus(stations: StationInfo[]): FloodStatus {
  let best: FloodStatus = 'normal';
  for (const st of stations) {
    const s = getStationStatus(st);
    if (STATUS_RANK[s] > STATUS_RANK[best]) best = s;
  }
  return best;
}

export default function StationMapCard({
  riverKey,
  riverName,
  riverLat,
  riverLon,
  stationId,
  onSelectStation,
}: Props) {
  const locale = useLocale();
  const tTools = useTranslations('tools');
  const tErrors = useTranslations('errors');
  const tRead = useTranslations('readings');
  const tCommon = useTranslations('common');

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof LeafletNS | null>(null);
  const mapInstanceRef = useRef<LeafletNS.Map | null>(null);
  const tileLayerRef = useRef<LeafletNS.TileLayer | null>(null);
  const districtLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const basinLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const riverLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const markerLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const activeBasinRef = useRef<GeoJsonObject | null>(null);
  const basinGeoLayerRef = useRef<LeafletNS.GeoJSON | null>(null);
  const markersRef = useRef<Map<number, { marker: LeafletNS.Marker; station: StationInfo; trend: StationTrend }>>(new Map());
  const onSelectStationRef = useRef(onSelectStation);

  useEffect(() => {
    onSelectStationRef.current = onSelectStation;
  }, [onSelectStation]);

  const lastRiverLoadedRef = useRef<string>('');
  const prevStationIdRef = useRef<number | null>(stationId);

  const [stations, setStations] = useState<StationInfo[]>([]);
  const [loadedKey, setLoadedKey] = useState('');
  const [loadedRiverMapKey, setLoadedRiverMapKey] = useState('');
  const [missingPathRiverKey, setMissingPathRiverKey] = useState('');
  const [mapMode, setMapMode] = useState<'m' | 'k'>('k');
  const [statusFilter, setStatusFilter] = useState<'all' | 'normal' | 'warning'>('all');
  const [showRiver, setShowRiver] = useState(true);
  const [showBasin, setShowBasin] = useState(true);
  const showBasinRef = useRef(true);
  const [basinAreaKm2, setBasinAreaKm2] = useState<number | undefined>(undefined);
  const [basinTooltip, setBasinTooltip] = useState<{ x: number; y: number } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapsError, setMapsError] = useState<string | null>(null);

  useEffect(() => {
    showBasinRef.current = showBasin;
  }, [showBasin]);

  const riverLoading = Boolean(riverKey && mapReady && !mapsError && loadedRiverMapKey !== riverKey);
  const missingPathNote = Boolean(riverKey && missingPathRiverKey === riverKey);

  // 1) Initialize Leaflet map ONCE (no Google Maps watermark)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    let cancelled = false;
    const initialMeta = getRiverMapMeta(riverKey, riverName, riverLat, riverLon);

    import('leaflet')
      .then(async (mod) => {
        const el = mapContainerRef.current;
        if (cancelled || !el || !(el instanceof Element) || !el.isConnected || mapInstanceRef.current) return;

        const L = mod.default;
        leafletRef.current = L;

        const map = L.map(el, {
          center: [initialMeta.fallbackCenter.lat, initialMeta.fallbackCenter.lng],
          zoom: initialMeta.fallbackZoom,
          minZoom: 7,
          maxZoom: 16,
          zoomControl: false,
        });

        const tileUrl =
          mapMode === 'k'
            ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
            : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
        const attribution =
          mapMode === 'k'
            ? 'Tiles &copy; Esri'
            : '&copy; OpenStreetMap contributors';

        tileLayerRef.current = L.tileLayer(tileUrl, { attribution, maxZoom: 18 }).addTo(map);
        districtLayerGroupRef.current = L.layerGroup().addTo(map);
        basinLayerGroupRef.current = L.layerGroup().addTo(map);
        riverLayerGroupRef.current = L.layerGroup().addTo(map);
        markerLayerGroupRef.current = L.layerGroup().addTo(map);

        // Load official Sri Lanka District Boundaries once
        if (!districtsGeoCache) {
          try {
            const res = await fetch('/geo/sri-lanka-districts.geojson');
            if (res.ok) {
              districtsGeoCache = (await res.json()) as GeoJsonObject;
            }
          } catch {
            /* non-fatal */
          }
        }
        if (districtsGeoCache && districtLayerGroupRef.current && !cancelled) {
          L.geoJSON(districtsGeoCache as LeafletGeoJsonObject, {
            style: {
              color: '#64748B',
              weight: 1,
              opacity: 0.45,
              dashArray: '4 3',
              fillColor: '#F8FAFC',
              fillOpacity: 0.04,
            },
            interactive: false,
          }).addTo(districtLayerGroupRef.current);
        }

        map.on('mousemove', (e: LeafletNS.LeafletMouseEvent) => {
          const basin = activeBasinRef.current;
          if (!showBasinRef.current || !basin || !e.latlng) {
            setBasinTooltip(null);
            return;
          }
          if (!isLatLngInGeoJson(e.latlng.lat, e.latlng.lng, basin)) {
            setBasinTooltip(null);
            return;
          }
          const rect = mapContainerRef.current?.getBoundingClientRect();
          const orig = e.originalEvent;
          if (orig && rect) {
            setBasinTooltip({
              x: Math.min(Math.max(orig.clientX - rect.left + 12, 8), Math.max(rect.width - 180, 8)),
              y: Math.min(Math.max(orig.clientY - rect.top + 12, 8), Math.max(rect.height - 44, 8)),
            });
          }
        });

        map.on('mouseout', () => {
          setBasinTooltip(null);
        });

        mapInstanceRef.current = map;
        setMapReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setMapsError(tErrors('mapsLoadFailed'));
        }
      });

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2) Sync Map / Satellite toggle
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    if (!mapReady || !L || !map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const tileUrl =
      mapMode === 'k'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      mapMode === 'k'
        ? 'Tiles &copy; Esri'
        : '&copy; OpenStreetMap contributors';
    tileLayerRef.current = L.tileLayer(tileUrl, { attribution, maxZoom: 18 }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [mapMode, mapReady]);

  // Toggle River / Basin visibility
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;
    if (riverLayerGroupRef.current) {
      if (showRiver) riverLayerGroupRef.current.addTo(map);
      else map.removeLayer(riverLayerGroupRef.current);
    }
    if (basinLayerGroupRef.current) {
      if (showBasin) basinLayerGroupRef.current.addTo(map);
      else map.removeLayer(basinLayerGroupRef.current);
    }
  }, [showRiver, showBasin, mapReady]);

  // Tint basin polygon by highest flood status with clear catchment boundary + subtle blue/teal fill
  useEffect(() => {
    const basinLayer = basinGeoLayerRef.current;
    if (!basinLayer) return;
    const riverStations = loadedKey === riverKey ? stations : [];
    const highestStatus = getHighestBasinStatus(riverStations);
    const styleColors = BASIN_STATUS_COLORS[highestStatus];
    const fillOpacity = mapMode === 'k' ? 0.62 : 0.35;

    basinLayer.setStyle({
      fillColor: styleColors.fill,
      fillOpacity,
      color: styleColors.stroke,
      weight: 3.2,
      opacity: 0.95,
    });
  }, [stations, loadedKey, riverKey, mapMode, mapReady]);

  const buildStationPopupHtml = (st: StationInfo) => {
    const status = getStationStatus(st);
    const statusLabel =
      status === 'critical'
        ? tRead('statusCriticalShort')
        : status === 'major'
          ? tRead('statusMajorShort')
          : status === 'minor'
            ? tRead('statusMinorShort')
            : tRead('statusNormalShort');
    const statusColor = STATUS_COLORS[status];
    const levelNum = parseFloat(st.current_water_level);
    const levelText = Number.isFinite(levelNum)
      ? `${formatDecimal(levelNum, locale, 2)} ${tCommon('unitMeters')}`
      : tRead('noReading');
    const minorNum = parseFloat(st.minor_flood_m);
    const minorText = Number.isFinite(minorNum)
      ? `${formatDecimal(minorNum, locale, 1)} ${tCommon('unitMeters')}`
      : '';
    return `<div style="font-family:system-ui,sans-serif;padding:2px 4px;color:#0B2340;min-width:155px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <span style="font-weight:700;font-size:12px;">${escapeHtml(getLocalizedStationName(st.name, locale))}</span>
        <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;background:${statusColor};color:#fff;">${escapeHtml(statusLabel)}</span>
      </div>
      <div style="font-size:11px;color:#334155;margin-top:4px;font-weight:600;">${escapeHtml(tTools('mapWaterLevel', { level: levelText }))}</div>
      ${minorText ? `<div style="font-size:10px;color:#64748B;margin-top:2px;">${escapeHtml(tRead('statusMinorShort'))}: ${escapeHtml(minorText)}</div>` : ''}
    </div>`;
  };

  // 3) On river change: fetch river GeoJSON, basin GeoJSON, and stations, then render layers & fitBounds
  useEffect(() => {
    if (!riverKey || !mapReady) return;
    const controller = new AbortController();
    const meta = getRiverMapMeta(riverKey, riverName, riverLat, riverLon);

    const fetchGeoJson = async (): Promise<GeoJsonObject | null> => {
      if (geojsonCache.has(riverKey)) return geojsonCache.get(riverKey) ?? null;
      try {
        const res = await fetch(meta.geojsonUrl, { signal: controller.signal });
        if (!res.ok) {
          geojsonCache.set(riverKey, null);
          return null;
        }
        const data = (await res.json()) as GeoJsonObject;
        geojsonCache.set(riverKey, data);
        return data;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
        geojsonCache.set(riverKey, null);
        return null;
      }
    };

    const fetchBasinGeoJson = async (): Promise<GeoJsonObject | null> => {
      if (basinGeojsonCache.has(riverKey)) return basinGeojsonCache.get(riverKey) ?? null;
      try {
        const res = await fetch(meta.basinGeojsonUrl, { signal: controller.signal });
        if (!res.ok) {
          basinGeojsonCache.set(riverKey, null);
          return null;
        }
        const data = (await res.json()) as GeoJsonObject;
        basinGeojsonCache.set(riverKey, data);
        return data;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
        basinGeojsonCache.set(riverKey, null);
        return null;
      }
    };

    const fetchStationsWithTrends = api
      .stations(riverKey)
      .then(async (list) => {
        const trendEntries = await Promise.all(
          list.map(async (st): Promise<[number, StationTrend]> => {
            try {
              const pts = await api.stationHistory(st.id);
              if (pts && pts.length >= 2) {
                const latest = parseFloat(pts[pts.length - 1].scaled_depth_meters || '0');
                const prevIdx = Math.max(0, pts.length - 4);
                const prev = parseFloat(pts[prevIdx].scaled_depth_meters || '0');
                const delta = latest - prev;
                if (delta > 0.005) return [st.id, 'rising'];
                if (delta < -0.005) return [st.id, 'falling'];
              }
            } catch {
              /* ignore */
            }
            return [st.id, 'steady'];
          }),
        );
        return { list, trendMap: new Map<number, StationTrend>(trendEntries) };
      })
      .catch(() => ({ list: [] as StationInfo[], trendMap: new Map<number, StationTrend>() }));

    Promise.all([fetchGeoJson(), fetchBasinGeoJson(), fetchStationsWithTrends])
      .then(([geojson, basinGeojson, { list: fetchedStations, trendMap }]) => {
        if (controller.signal.aborted) return;

        setStations(fetchedStations);
        setLoadedKey(riverKey);
        setBasinTooltip(null);
        activeBasinRef.current = basinGeojson;
        setBasinAreaKm2(meta.basinAreaKm2 ?? extractBasinAreaKm2(basinGeojson));

        const L = leafletRef.current;
        const map = mapInstanceRef.current;
        if (!L || !map) return;

        basinLayerGroupRef.current?.clearLayers();
        riverLayerGroupRef.current?.clearLayers();
        markerLayerGroupRef.current?.clearLayers();
        basinGeoLayerRef.current = null;
        markersRef.current.clear();

        let basinBounds: LeafletNS.LatLngBounds | null = null;
        if (basinGeojson && basinLayerGroupRef.current) {
          const highestStatus = getHighestBasinStatus(fetchedStations);
          const styleColors = BASIN_STATUS_COLORS[highestStatus];
          const bLayer = L.geoJSON(basinGeojson as LeafletGeoJsonObject, {
            style: {
              fillColor: styleColors.fill,
              fillOpacity: mapMode === 'k' ? 0.62 : 0.35,
              color: styleColors.stroke,
              weight: 3.2,
              opacity: 0.95,
            },
            interactive: false,
          }).addTo(basinLayerGroupRef.current);
          basinGeoLayerRef.current = bLayer;
          const b = bLayer.getBounds();
          if (b.isValid()) basinBounds = b;
        }

        const bounds = L.latLngBounds([]);
        if (geojson && riverLayerGroupRef.current) {
          const rLayer = L.geoJSON(geojson as LeafletGeoJsonObject, {
            style: (feature) => {
              const ord = Number(feature?.properties?.ORD_STRA ?? 3);
              if (ord >= 4) {
                return { color: '#0B2E59', weight: 3.4, opacity: 0.96 };
              }
              if (ord === 3) {
                return { color: '#0B3B6E', weight: 2.2, opacity: 0.88 };
              }
              return { color: '#1E40AF', weight: 1.25, opacity: 0.78 };
            },
            interactive: false,
          }).addTo(riverLayerGroupRef.current);
          const rb = rLayer.getBounds();
          if (rb.isValid()) bounds.extend(rb);
          setMissingPathRiverKey('');
        } else {
          setMissingPathRiverKey(riverKey);
        }

        // Draw hexagonal station markers + highlighted selected station
        if (markerLayerGroupRef.current) {
          fetchedStations.forEach((st: StationInfo) => {
            const lat = parseFloat(st.latitude);
            const lng = parseFloat(st.longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

            bounds.extend([lat, lng]);
            const isSelected = stationId !== null ? st.id === stationId : fetchedStations[0]?.id === st.id;
            const color = STATUS_COLORS[getStationStatus(st)];
            const trend = trendMap.get(st.id) ?? 'steady';

            const cm = L.marker([lat, lng], {
              icon: createHexStationIcon(L, color, isSelected, trend),
              zIndexOffset: isSelected ? 500 : 100,
            }).addTo(markerLayerGroupRef.current!);

            cm.bindTooltip(shortStationName(st.name), {
              direction: 'top',
              offset: [0, -12],
            });
            cm.bindPopup(buildStationPopupHtml(st));
            cm.on('click', () => {
              onSelectStationRef.current?.(st);
            });

            markersRef.current.set(st.id, { marker: cm, station: st, trend });
          });
        }

        if (basinBounds && basinBounds.isValid()) {
          map.fitBounds(basinBounds, { padding: [28, 28] });
        } else if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [28, 28] });
        } else {
          map.setView([meta.fallbackCenter.lat, meta.fallbackCenter.lng], meta.fallbackZoom);
        }

        const activeTargetId = stationId ?? fetchedStations[0]?.id ?? null;
        if (activeTargetId !== null) {
          const entry = markersRef.current.get(activeTargetId);
          entry?.marker.openPopup();
        }

        lastRiverLoadedRef.current = riverKey;
        setLoadedRiverMapKey(riverKey);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError' || controller.signal.aborted) return;
        setLoadedRiverMapKey(riverKey);
      });

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [riverKey, mapReady]);

  // 4) On selected station change (within the same river): highlight marker, open popup, smooth pan
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady || lastRiverLoadedRef.current !== riverKey) return;

    const targetId = stationId ?? stations[0]?.id ?? null;

    const L = leafletRef.current;
    markersRef.current.forEach(({ marker, station, trend }, id) => {
      const stStatus = getStationStatus(station);
      const matchesFilter =
        statusFilter === 'all' ||
        (statusFilter === 'normal' ? stStatus === 'normal' : stStatus !== 'normal');
      const isSelected = targetId !== null && id === targetId;
      const color = STATUS_COLORS[stStatus];
      if (L) {
        marker.setIcon(createHexStationIcon(L, color, isSelected, trend));
      }
      marker.setOpacity(matchesFilter ? 1 : 0.22);
      marker.setZIndexOffset(isSelected ? 500 : matchesFilter ? 150 : 50);
    });

    if (targetId !== null) {
      const entry = markersRef.current.get(targetId);
      if (entry) {
        if (prevStationIdRef.current !== stationId) {
          const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
          map.panTo(entry.marker.getLatLng(), { animate: !prefersReduced, duration: 0.45 });
        }
        entry.marker.setPopupContent(buildStationPopupHtml(entry.station));
        entry.marker.openPopup();
      }
    }

    prevStationIdRef.current = stationId;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stationId, riverKey, mapReady, mapMode, stations, locale, statusFilter]);

  const currentStations = loadedKey === riverKey ? stations : [];
  const assignedStation = stationId
    ? currentStations.find((s) => s.id === stationId) ?? null
    : currentStations[0] ?? null;

  const mapLat = assignedStation ? parseFloat(assignedStation.latitude) : riverLat;
  const mapLon = assignedStation ? parseFloat(assignedStation.longitude) : riverLon;
  const mapTitle = assignedStation ? getLocalizedStationName(assignedStation.name, locale) : riverName;

  const mapsExternalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${mapLat},${mapLon}`)}`;

  const handleZoom = (delta: number) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const current = map.getZoom() ?? 10;
    const next = Math.min(Math.max(current + delta, 7), 16);
    map.setZoom(next);
  };

  return (
    <section className="fm-card rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_1px_3px_rgba(11,35,64,0.04)] p-4 sm:p-5 flex flex-col h-full min-h-[300px] sm:min-h-[360px] min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[#0B2340] flex items-center gap-2 truncate">
            <i className="fas fa-location-dot text-[#087985]" aria-hidden="true" />
            <span className="truncate">{mapTitle}</span>
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            {riverName} · {mapLat.toFixed(4)}°N, {mapLon.toFixed(4)}°E
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center rounded-full bg-[#F4FAFC] border border-[#DCE9EE] p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: 'all', label: tTools('layerBasin') },
                { id: 'normal', label: tRead('statusNormalShort') },
                { id: 'warning', label: tRead('statusAlert') },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-2.5 py-1 rounded-full transition cursor-pointer ${
                  statusFilter === f.id
                    ? f.id === 'warning'
                      ? 'bg-[#D97706] text-white shadow-xs'
                      : 'bg-[#087985] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#0B2340]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <a
            href={mapsExternalUrl}
            target="_blank"
            rel="noreferrer"
            title={tTools('openGoogleMaps')}
            aria-label={tTools('openGoogleMaps')}
            className="w-9 h-9 rounded-full bg-[#F4FAFC] border border-[#CBE3EA] flex items-center justify-center text-[#087985] hover:bg-[#087985] hover:text-white active:scale-[0.96] transition text-xs shrink-0"
          >
            <i className="fas fa-arrow-up-right-from-square" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="relative w-full aspect-[4/3] sm:aspect-auto sm:flex-1 sm:min-h-[260px] rounded-xl overflow-hidden border border-[#E6E1D6] bg-[#F5F2EB]">
        {mapsError ? (
          <div className="w-full h-full min-h-[220px] sm:min-h-[260px] flex flex-col items-center justify-center p-4 text-center text-xs text-[#6B7280]">
            <i className="fas fa-map-location-dot text-lg text-[#9CA3AF] mb-2" />
            <p>{mapsError}</p>
          </div>
        ) : (
          <div ref={mapContainerRef} className="w-full h-full min-h-[220px] sm:min-h-[260px] z-0" aria-label={tTools('mapAria', { title: mapTitle })} />
        )}

        <div className="absolute top-2.5 left-2.5 z-[500] flex bg-white/95 border border-[#DDD7C9] rounded-lg p-0.5 shadow-sm text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMapMode('m')}
            className={`px-3 min-h-[36px] rounded-md cursor-pointer transition ${mapMode === 'm' ? 'bg-[#0E5A64] text-white' : 'text-[#374151] hover:bg-[#F5F2EB]'}`}
          >
            {tTools('mapModeMap')}
          </button>
          <button
            type="button"
            onClick={() => setMapMode('k')}
            className={`px-3 min-h-[36px] rounded-md cursor-pointer transition ${mapMode === 'k' ? 'bg-[#0E5A64] text-white' : 'text-[#374151] hover:bg-[#F5F2EB]'}`}
          >
            {tTools('mapModeSatellite')}
          </button>
        </div>

        <div className="absolute top-2.5 right-2.5 z-[500] flex items-center gap-3 bg-white/95 border border-[#DDD7C9] rounded-lg px-2.5 py-1.5 shadow-sm text-xs font-semibold text-[#374151]">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showRiver}
              onChange={(e) => setShowRiver(e.target.checked)}
              className="accent-[#0E5A64] cursor-pointer"
            />
            <span className="inline-block w-3 h-0.5 rounded bg-[#0284C7]" aria-hidden="true" />
            <span>{tTools('layerRiver')}</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showBasin}
              onChange={(e) => {
                const checked = e.target.checked;
                setShowBasin(checked);
                if (!checked) setBasinTooltip(null);
              }}
              className="accent-[#0E5A64] cursor-pointer"
            />
            <span className="inline-block w-2.5 h-2.5 rounded-xs border border-[#22d3ee] bg-[#22d3ee]/20" aria-hidden="true" />
            <span>{tTools('layerBasin')}</span>
          </label>
        </div>

        {showBasin && basinTooltip && !mapsError && (
          <div
            className="absolute z-[500] pointer-events-none px-2.5 py-1.5 rounded-lg bg-[#111827]/90 text-white text-[11px] font-medium shadow-md whitespace-nowrap"
            style={{ left: basinTooltip.x, top: basinTooltip.y }}
          >
            <span>{tTools('basinTooltipName', { river: riverName })}</span>
            {basinAreaKm2 !== undefined && (
              <span className="text-[#A5F3FC]">
                {' · '}
                {tTools('basinAreaKm2', { area: formatDecimal(basinAreaKm2, locale, 0) })}
              </span>
            )}
          </div>
        )}

        {riverLoading && !mapsError && (
          <div className="absolute inset-0 z-[500] bg-white/55 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
            <div className="px-3 py-1.5 rounded-full bg-white border border-[#DDD7C9] shadow-sm text-xs font-semibold text-[#0E5A64] flex items-center gap-2">
              <span className="w-3 h-3 rounded-full border-2 border-[#0E5A64] border-t-transparent animate-spin" />
              <span>{tTools('loadingRiver')}</span>
            </div>
          </div>
        )}

        {missingPathNote && !riverLoading && !mapsError && (
          <div className="absolute bottom-2.5 left-2.5 z-[500] px-2.5 py-1 rounded-md bg-white/95 border border-[#DDD7C9] shadow-sm text-xs font-medium text-[#6B7280]">
            {tTools('riverPathUnavailable')}
          </div>
        )}

        <div className="absolute bottom-2.5 right-2.5 z-[500] flex flex-col bg-white/95 border border-[#CBD5E1] rounded-lg overflow-hidden shadow-sm text-[#0B2340] font-bold text-base">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            className="w-10 h-10 hover:bg-[#F1F5F9] border-b border-[#E2E8F0] cursor-pointer"
            aria-label={tTools('zoomIn')}
          >
            +
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            className="w-10 h-10 hover:bg-[#F1F5F9] cursor-pointer"
            aria-label={tTools('zoomOut')}
          >
            −
          </button>
        </div>
      </div>

      {/* FloodMind Map Legend */}
      <div className="pt-2.5 border-t border-[#EFECE4] grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-[11px] text-[#334155]">
        <span className="inline-flex items-center gap-1.5">
          <svg width="13" height="13" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
            <polygon points="8,1 14.5,4.5 14.5,11.5 8,15 1.5,11.5 1.5,4.5" fill="#16A34A" stroke="#FFFFFF" strokeWidth="1.2" />
          </svg>
          <span>{tTools('legendNormalWater')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="13" height="13" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
            <polygon points="8,1 14.5,4.5 14.5,11.5 8,15 1.5,11.5 1.5,4.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.2" />
          </svg>
          <span>{tTools('legendMinorRisk')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="13" height="13" viewBox="0 0 16 16" className="shrink-0" aria-hidden="true">
            <polygon points="8,1 14.5,4.5 14.5,11.5 8,15 1.5,11.5 1.5,4.5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.2" />
          </svg>
          <span>{tTools('legendCriticalRisk')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex items-center font-bold text-[#16A34A] shrink-0" aria-hidden="true">🟢 ↑</span>
          <span>{tTools('legendWaterRising')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex items-center font-bold text-[#DC2626] shrink-0" aria-hidden="true">🔴 ↓</span>
          <span>{tTools('legendWaterFalling')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-1 rounded-full bg-[#0B2E59] inline-block shrink-0" aria-hidden="true" />
          <span>{tTools('legendMainRiver')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-0.5 rounded-full bg-[#1E40AF] inline-block shrink-0" aria-hidden="true" />
          <span>{tTools('legendTributary')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-2.5 rounded-xs border-2 border-[#0B2E59] bg-[#93C5FD]/40 inline-block shrink-0" aria-hidden="true" />
          <span>{tTools('legendBasinBoundary')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="fas fa-chart-line text-[#087985] text-xs shrink-0" aria-hidden="true" />
          <span>{tTools('legendWaterTrend')}</span>
        </span>
      </div>
    </section>
  );
}
