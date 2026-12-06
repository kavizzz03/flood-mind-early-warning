'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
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
  normal: '#0E5A64',
  minor: '#D97706',
  major: '#EA580C',
  critical: '#C82333',
};

const BASIN_STATUS_COLORS: Record<FloodStatus, string> = {
  normal: '#22d3ee',
  minor: '#EAB308',
  major: '#EA580C',
  critical: '#C82333',
};

const STATUS_RANK: Record<FloodStatus, number> = {
  normal: 0,
  minor: 1,
  major: 2,
  critical: 3,
};

// Module-level caches so script loading and GeoJSON fetches happen once per session
let mapsLoaderPromise: Promise<google.maps.MapsLibrary> | null = null;
const geojsonCache = new Map<string, GeoJsonObject | null>();
const basinGeojsonCache = new Map<string, GeoJsonObject | null>();

function loadGoogleMapsOnce(apiKey: string): Promise<google.maps.MapsLibrary> {
  if (!mapsLoaderPromise) {
    setOptions({ key: apiKey, v: 'weekly' });
    mapsLoaderPromise = importLibrary('maps');
  }
  return mapsLoaderPromise;
}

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

function extendBoundsWithGeoJson(bounds: google.maps.LatLngBounds, geojson: GeoJsonObject) {
  const addCoord = (coord: number[]) => {
    if (coord.length >= 2 && Number.isFinite(coord[0]) && Number.isFinite(coord[1])) {
      bounds.extend({ lat: coord[1], lng: coord[0] });
    }
  };

  const walkGeometry = (geom: GeoJsonGeometry | null | undefined) => {
    if (!geom) return;
    if (geom.type === 'Point') {
      addCoord(geom.coordinates);
    } else if (geom.type === 'LineString' || geom.type === 'MultiPoint') {
      geom.coordinates.forEach(addCoord);
    } else if (geom.type === 'MultiLineString' || geom.type === 'Polygon') {
      geom.coordinates.forEach((ring) => ring.forEach(addCoord));
    } else if (geom.type === 'MultiPolygon') {
      geom.coordinates.forEach((poly) => poly.forEach((ring) => ring.forEach(addCoord)));
    } else if (geom.type === 'GeometryCollection') {
      geom.geometries.forEach(walkGeometry);
    }
  };

  if (geojson.type === 'FeatureCollection') {
    geojson.features.forEach((f) => walkGeometry(f.geometry));
  } else if (geojson.type === 'Feature') {
    walkGeometry(geojson.geometry);
  } else {
    walkGeometry(geojson);
  }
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

function clearDataLayer(layer: google.maps.Data | null) {
  if (!layer) return;
  layer.forEach((feature) => {
    layer.remove(feature);
  });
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
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const basinLayerRef = useRef<google.maps.Data | null>(null);
  const basinHaloLayerRef = useRef<google.maps.Data | null>(null);
  const activeBasinRef = useRef<GeoJsonObject | null>(null);
  const markersRef = useRef<Map<number, { marker: google.maps.Marker; station: StationInfo }>>(new Map());
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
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
  const [mapMode, setMapMode] = useState<'m' | 'k'>('m');
  const [showRiver, setShowRiver] = useState(true);
  const [showBasin, setShowBasin] = useState(true);
  const showBasinRef = useRef(true);
  const [basinAreaKm2, setBasinAreaKm2] = useState<number | undefined>(undefined);
  const [basinTooltip, setBasinTooltip] = useState<{ x: number; y: number } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapsLoadError, setMapsLoadError] = useState<string | null>(null);

  useEffect(() => {
    showBasinRef.current = showBasin;
  }, [showBasin]);

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  const mapsError = !apiKey
    ? tErrors('mapsNoKey')
    : mapsLoadError;
  const riverLoading = Boolean(riverKey && mapReady && !mapsError && loadedRiverMapKey !== riverKey);
  const missingPathNote = Boolean(riverKey && missingPathRiverKey === riverKey);

  // 1) Load Google Maps JS API and create the map instance ONCE when mounted (inside LazySection)
  useEffect(() => {
    if (!apiKey) return;
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    let cancelled = false;
    const initialMeta = getRiverMapMeta(riverKey, riverName, riverLat, riverLon);

    loadGoogleMapsOnce(apiKey)
      .then((mapsLib) => {
        const el = mapContainerRef.current;
        if (cancelled || !el || !(el instanceof Element) || !el.isConnected || mapInstanceRef.current) return;

        const map = new mapsLib.Map(el, {
          center: initialMeta.fallbackCenter,
          zoom: initialMeta.fallbackZoom,
          mapTypeId: mapMode === 'k' ? 'satellite' : 'roadmap',
          disableDefaultUI: true,
          zoomControl: false,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          gestureHandling: 'greedy',
        });

        const basinHaloLayer = new mapsLib.Data({ map });
        if (mapMode !== 'k') basinHaloLayer.setMap(null);
        basinHaloLayer.setStyle({
          fillOpacity: 0,
          strokeColor: '#FFFFFF',
          strokeWeight: 4,
          strokeOpacity: 0.65,
          zIndex: 0,
          clickable: false,
        });

        const basinLayer = new mapsLib.Data({ map });
        basinLayer.setStyle({
          fillColor: BASIN_STATUS_COLORS.normal,
          fillOpacity: mapMode === 'k' ? 0.16 : 0.12,
          strokeColor: BASIN_STATUS_COLORS.normal,
          strokeWeight: 2,
          strokeOpacity: 0.7,
          zIndex: 1,
          clickable: false,
        });

        map.data.setStyle({
          strokeColor: '#22d3ee',
          strokeWeight: 4,
          strokeOpacity: 0.9,
          zIndex: 5,
          clickable: false,
        });

        map.addListener('mousemove', (e: google.maps.MapMouseEvent) => {
          const basin = activeBasinRef.current;
          if (!showBasinRef.current || !basin || !e.latLng) {
            setBasinTooltip(null);
            return;
          }
          const lat = e.latLng.lat();
          const lng = e.latLng.lng();
          if (!isLatLngInGeoJson(lat, lng, basin)) {
            setBasinTooltip(null);
            return;
          }
          const domEvent = e.domEvent as MouseEvent | undefined;
          const rect = mapContainerRef.current?.getBoundingClientRect();
          if (domEvent && rect) {
            setBasinTooltip({
              x: Math.min(Math.max(domEvent.clientX - rect.left + 12, 8), Math.max(rect.width - 180, 8)),
              y: Math.min(Math.max(domEvent.clientY - rect.top + 12, 8), Math.max(rect.height - 44, 8)),
            });
          }
        });

        map.addListener('mouseout', () => {
          setBasinTooltip(null);
        });

        basinHaloLayerRef.current = basinHaloLayer;
        basinLayerRef.current = basinLayer;
        infoWindowRef.current = new google.maps.InfoWindow();
        mapInstanceRef.current = map;
        setMapReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setMapsLoadError(tErrors('mapsLoadFailed'));
        }
      });

    return () => {
      cancelled = true;
    };
    // Intentionally run once on mount; riverKey/mapMode changes are handled by dedicated effects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  // 2) Sync Map / Satellite toggle, layer visibility, and live basin status tinting without recreating the map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.setMapTypeId(mapMode === 'k' ? 'satellite' : 'roadmap');
    markersRef.current.forEach(({ marker, station }) => {
      const label = marker.getLabel();
      if (label && typeof label === 'object') {
        marker.setLabel({
          ...label,
          text: shortStationName(station.name),
          color: mapMode === 'k' ? '#FFFFFF' : '#111827',
        });
      }
    });
  }, [mapMode]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.data.setMap(showRiver ? map : null);
    basinLayerRef.current?.setMap(showBasin ? map : null);
    basinHaloLayerRef.current?.setMap(showBasin && mapMode === 'k' ? map : null);
  }, [showRiver, showBasin, mapMode, mapReady]);

  useEffect(() => {
    const basinLayer = basinLayerRef.current;
    if (!basinLayer) return;
    const riverStations = loadedKey === riverKey ? stations : [];
    const highestStatus = getHighestBasinStatus(riverStations);
    const color = BASIN_STATUS_COLORS[highestStatus];
    const fillOpacity =
      mapMode === 'k'
        ? highestStatus === 'normal'
          ? 0.16
          : 0.18
        : highestStatus === 'normal'
          ? 0.12
          : 0.14;

    basinLayer.setStyle({
      fillColor: color,
      fillOpacity,
      strokeColor: color,
      strokeWeight: 2,
      strokeOpacity: 0.7,
      zIndex: 1,
      clickable: false,
    });
  }, [stations, loadedKey, riverKey, mapMode, mapReady]);

  // 3) On river change: fetch GeoJSON (cached + AbortController) and stations, redraw layer + markers + fitBounds
  useEffect(() => {
    if (!riverKey) return;
    const controller = new AbortController();
    const meta = getRiverMapMeta(riverKey, riverName, riverLat, riverLon);

    const fetchGeoJson = async (): Promise<GeoJsonObject | null> => {
      if (geojsonCache.has(riverKey)) {
        return geojsonCache.get(riverKey) ?? null;
      }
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
      if (basinGeojsonCache.has(riverKey)) {
        return basinGeojsonCache.get(riverKey) ?? null;
      }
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

    const fetchStations = api.stations(riverKey).catch(() => [] as StationInfo[]);

    Promise.all([fetchGeoJson(), fetchBasinGeoJson(), fetchStations])
      .then(([geojson, basinGeojson, fetchedStations]) => {
        if (controller.signal.aborted) return;

        setStations(fetchedStations);
        setLoadedKey(riverKey);
        setBasinTooltip(null);
        activeBasinRef.current = basinGeojson;
        setBasinAreaKm2(meta.basinAreaKm2 ?? extractBasinAreaKm2(basinGeojson));

        const map = mapInstanceRef.current;
        if (!map) {
          return;
        }

        // Remove previous river and basin features
        clearDataLayer(map.data);
        clearDataLayer(basinLayerRef.current);
        clearDataLayer(basinHaloLayerRef.current);

        // Clear previous markers
        markersRef.current.forEach(({ marker }) => marker.setMap(null));
        markersRef.current.clear();
        infoWindowRef.current?.close();

        const basinBounds = new google.maps.LatLngBounds();
        if (basinGeojson) {
          basinLayerRef.current?.addGeoJson(basinGeojson);
          basinHaloLayerRef.current?.addGeoJson(basinGeojson);
          extendBoundsWithGeoJson(basinBounds, basinGeojson);
        }

        const bounds = new google.maps.LatLngBounds();

        if (geojson) {
          map.data.addGeoJson(geojson);
          extendBoundsWithGeoJson(bounds, geojson);
          setMissingPathRiverKey('');
        } else {
          setMissingPathRiverKey(riverKey);
        }

        // Draw station markers
        fetchedStations.forEach((st: StationInfo) => {
          const lat = parseFloat(st.latitude);
          const lng = parseFloat(st.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

          const pos = { lat, lng };
          bounds.extend(pos);

          const isSelected = stationId !== null ? st.id === stationId : fetchedStations[0]?.id === st.id;
          const color = STATUS_COLORS[getStationStatus(st)];

          const marker = new google.maps.Marker({
            position: pos,
            map,
            title: st.name,
            zIndex: isSelected ? 100 : 10,
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              scale: isSelected ? 11 : 7,
              fillColor: color,
              fillOpacity: 0.95,
              strokeColor: '#FFFFFF',
              strokeWeight: isSelected ? 3 : 2,
              labelOrigin: new google.maps.Point(0, -2.3),
            },
            label: {
              text: shortStationName(st.name),
              color: mapMode === 'k' ? '#FFFFFF' : '#111827',
              fontSize: '11px',
              fontWeight: isSelected ? '700' : '600',
              className: 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]',
            },
          });

          marker.addListener('click', () => {
            onSelectStationRef.current?.(st);
          });

          markersRef.current.set(st.id, { marker, station: st });
        });

        if (!basinBounds.isEmpty()) {
          map.fitBounds(basinBounds, 40);
        } else if (!bounds.isEmpty()) {
          map.fitBounds(bounds, 40);
        } else {
          map.setCenter(meta.fallbackCenter);
          map.setZoom(meta.fallbackZoom);
        }

        // Open InfoWindow on the active station
        const activeTargetId = stationId ?? fetchedStations[0]?.id ?? null;
        if (activeTargetId !== null) {
          const entry = markersRef.current.get(activeTargetId);
          if (entry && infoWindowRef.current) {
            const st = entry.station;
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
            const levelText = Number.isFinite(levelNum) ? `${formatDecimal(levelNum, locale, 2)} ${tCommon('unitMeters')}` : tRead('noReading');
            const minorNum = parseFloat(st.minor_flood_m);
            const minorText = Number.isFinite(minorNum) ? `${formatDecimal(minorNum, locale, 1)} ${tCommon('unitMeters')}` : '';
            infoWindowRef.current.setContent(
              `<div style="font-family:system-ui,sans-serif;padding:4px 6px;color:#0B2340;min-width:150px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <span style="font-weight:700;font-size:12px;">${escapeHtml(getLocalizedStationName(st.name, locale))}</span>
                  <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;background:${statusColor};color:#fff;">${escapeHtml(statusLabel)}</span>
                </div>
                <div style="font-size:11px;color:#334155;margin-top:4px;font-weight:600;">${escapeHtml(tTools('mapWaterLevel', { level: levelText }))}</div>
                ${minorText ? `<div style="font-size:10px;color:#64748B;margin-top:2px;">${escapeHtml(tRead('statusMinorShort'))}: ${escapeHtml(minorText)}</div>` : ''}
              </div>`
            );
            infoWindowRef.current.open({ map, anchor: entry.marker });
          }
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

  // 4) On selected station change (within the same river): highlight marker, open InfoWindow, smooth pan
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady || lastRiverLoadedRef.current !== riverKey) return;

    const targetId = stationId ?? stations[0]?.id ?? null;

    markersRef.current.forEach(({ marker, station }, id) => {
      const isSelected = targetId !== null && id === targetId;
      const color = STATUS_COLORS[getStationStatus(station)];

      marker.setZIndex(isSelected ? 100 : 10);
      marker.setIcon({
        path: google.maps.SymbolPath.CIRCLE,
        scale: isSelected ? 11 : 7,
        fillColor: color,
        fillOpacity: 0.95,
        strokeColor: '#FFFFFF',
        strokeWeight: isSelected ? 3 : 2,
        labelOrigin: new google.maps.Point(0, -2.3),
      });
      marker.setLabel({
        text: shortStationName(station.name),
        color: mapMode === 'k' ? '#FFFFFF' : '#111827',
        fontSize: '11px',
        fontWeight: isSelected ? '700' : '600',
        className: 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]',
      });
    });

    if (targetId !== null) {
      const entry = markersRef.current.get(targetId);
      if (entry) {
        const pos = entry.marker.getPosition();
        if (pos && prevStationIdRef.current !== stationId) {
          map.panTo(pos);
        }
        if (infoWindowRef.current) {
          const st = entry.station;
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
          const levelText = Number.isFinite(levelNum) ? `${formatDecimal(levelNum, locale, 2)} ${tCommon('unitMeters')}` : tRead('noReading');
          const minorNum = parseFloat(st.minor_flood_m);
          const minorText = Number.isFinite(minorNum) ? `${formatDecimal(minorNum, locale, 1)} ${tCommon('unitMeters')}` : '';
          infoWindowRef.current.setContent(
            `<div style="font-family:system-ui,sans-serif;padding:4px 6px;color:#0B2340;min-width:150px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-weight:700;font-size:12px;">${escapeHtml(getLocalizedStationName(st.name, locale))}</span>
                <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;background:${statusColor};color:#fff;">${escapeHtml(statusLabel)}</span>
              </div>
              <div style="font-size:11px;color:#334155;margin-top:4px;font-weight:600;">${escapeHtml(tTools('mapWaterLevel', { level: levelText }))}</div>
              ${minorText ? `<div style="font-size:10px;color:#64748B;margin-top:2px;">${escapeHtml(tRead('statusMinorShort'))}: ${escapeHtml(minorText)}</div>` : ''}
            </div>`
          );
          infoWindowRef.current.open({ map, anchor: entry.marker });
        }
      }
    }

    prevStationIdRef.current = stationId;
    // Intentionally excludes translation helpers/locale so the map isn't re-synced on every language switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stationId, riverKey, mapReady, mapMode, stations]);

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
    <section className="rounded-2xl bg-white border border-[#E6E1D6] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-5 flex flex-col h-full min-h-[300px] sm:min-h-[360px] min-w-0">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[#111827] flex items-center gap-2 truncate">
            <i className="fas fa-location-dot text-[#C82333]" />
            <span className="truncate">{mapTitle}</span>
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            {riverName} · {mapLat.toFixed(4)}°N, {mapLon.toFixed(4)}°E
          </p>
        </div>
        <a
          href={mapsExternalUrl}
          target="_blank"
          rel="noreferrer"
          title={tTools('openGoogleMaps')}
          aria-label={tTools('openGoogleMaps')}
          className="w-11 h-11 rounded-full bg-[#F5F2EB] border border-[#DDD7C9] flex items-center justify-center text-[#0E5A64] hover:bg-[#0E5A64] hover:text-white transition text-xs shrink-0"
        >
          <i className="fas fa-arrow-up-right-from-square" />
        </a>
      </div>

      <div className="relative w-full aspect-[4/3] sm:aspect-auto sm:flex-1 sm:min-h-[260px] rounded-xl overflow-hidden border border-[#E6E1D6] bg-[#F5F2EB]">
        {mapsError ? (
          <div className="w-full h-full min-h-[220px] sm:min-h-[260px] flex flex-col items-center justify-center p-4 text-center text-xs text-[#6B7280]">
            <i className="fas fa-map-location-dot text-lg text-[#9CA3AF] mb-2" />
            <p>{mapsError}</p>
          </div>
        ) : (
          <div ref={mapContainerRef} className="w-full h-full min-h-[220px] sm:min-h-[260px]" aria-label={tTools('mapAria', { title: mapTitle })} />
        )}

        <div className="absolute top-2.5 left-2.5 z-10 flex bg-white/95 border border-[#DDD7C9] rounded-lg p-0.5 shadow-sm text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMapMode('m')}
            className={`px-3 min-h-[36px] rounded-md cursor-pointer transition ${mapMode === 'm' ? 'bg-[#0E5A64] text-white' : 'text-[#374151] hover:bg-[#F5F2EB]'
              }`}
          >
            {tTools('mapModeMap')}
          </button>
          <button
            type="button"
            onClick={() => setMapMode('k')}
            className={`px-3 min-h-[36px] rounded-md cursor-pointer transition ${mapMode === 'k' ? 'bg-[#0E5A64] text-white' : 'text-[#374151] hover:bg-[#F5F2EB]'
              }`}
          >
            {tTools('mapModeSatellite')}
          </button>
        </div>

        <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-3 bg-white/95 border border-[#DDD7C9] rounded-lg px-2.5 py-1.5 shadow-sm text-xs font-semibold text-[#374151]">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showRiver}
              onChange={(e) => setShowRiver(e.target.checked)}
              className="accent-[#0E5A64] cursor-pointer"
            />
            <span className="inline-block w-3 h-0.5 rounded bg-[#22d3ee]" aria-hidden="true" />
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
            className="absolute z-20 pointer-events-none px-2.5 py-1.5 rounded-lg bg-[#111827]/90 text-white text-[11px] font-medium shadow-md whitespace-nowrap"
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
          <div className="absolute inset-0 z-10 bg-white/55 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
            <div className="px-3 py-1.5 rounded-full bg-white border border-[#DDD7C9] shadow-sm text-xs font-semibold text-[#0E5A64] flex items-center gap-2">
              <span className="w-3 h-3 rounded-full border-2 border-[#0E5A64] border-t-transparent animate-spin" />
              <span>{tTools('loadingRiver')}</span>
            </div>
          </div>
        )}

        {missingPathNote && !riverLoading && !mapsError && (
          <div className="absolute bottom-2.5 left-2.5 z-10 px-2.5 py-1 rounded-md bg-white/95 border border-[#DDD7C9] shadow-sm text-xs font-medium text-[#6B7280]">
            {tTools('riverPathUnavailable')}
          </div>
        )}

        <div className="absolute bottom-2.5 right-2.5 z-10 flex flex-col bg-white/95 border border-[#CBD5E1] rounded-lg overflow-hidden shadow-sm text-[#0B2340] font-bold text-base">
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

      {/* Simple Map Legend */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 pt-2.5 text-[11px] text-[#475569]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0E5A64] border border-white shadow-xs" aria-hidden="true" />
            <span>{tRead('statusNormalShort')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] border border-white shadow-xs" aria-hidden="true" />
            <span>{tRead('statusMinorShort')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C] border border-white shadow-xs" aria-hidden="true" />
            <span>{tRead('statusMajorShort')}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C82333] border border-white shadow-xs" aria-hidden="true" />
            <span>{tRead('statusCriticalShort')}</span>
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[#0B2340] font-medium">
          <span className="w-3 h-3 rounded-full bg-[#087985] ring-2 ring-[#18B6D2]/50 border-2 border-white" aria-hidden="true" />
          <span>{tTools('mapLegendSelected')}</span>
        </span>
      </div>
    </section>
  );
}
