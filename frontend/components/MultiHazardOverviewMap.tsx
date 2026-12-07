'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
import { api } from '@/lib/api';
import { getRiverMapMeta } from '@/lib/rivers';
import type { RiverInfo, StationInfo } from '@/lib/types';

export interface OverviewLandslideItem {
  id?: string;
  district?: string;
  ds_division?: string;
  level?: number;
  risk_label?: string;
  issued_at?: string;
}

type HazardFilter = 'all' | 'flood' | 'landslide' | 'weather' | 'stations';
type StationLevelStatus = 'normal' | 'minor' | 'major' | 'critical';

interface Props {
  rivers: RiverInfo[];
  stations: StationInfo[];
  landslides: OverviewLandslideItem[];
  onViewStationDetails?: () => void;
}

const DISTRICT_COORDS: Record<string, { lat: number; lng: number }> = {
  colombo: { lat: 6.9271, lng: 79.8612 },
  gampaha: { lat: 7.084, lng: 80.0098 },
  kalutara: { lat: 6.5854, lng: 79.9607 },
  ratnapura: { lat: 6.6828, lng: 80.3992 },
  kegalle: { lat: 7.2513, lng: 80.3464 },
  kandy: { lat: 7.2906, lng: 80.6337 },
  matale: { lat: 7.4675, lng: 80.6234 },
  'nuwara eliya': { lat: 6.9497, lng: 80.7891 },
  badulla: { lat: 6.9934, lng: 81.055 },
  monaragala: { lat: 6.8728, lng: 81.3507 },
  matara: { lat: 5.9549, lng: 80.555 },
  galle: { lat: 6.0535, lng: 80.221 },
  hambantota: { lat: 6.1429, lng: 81.1212 },
  kurunegala: { lat: 7.4863, lng: 80.3647 },
};

let mapsLoaderPromise: Promise<google.maps.MapsLibrary> | null = null;
const geoCache = new Map<string, object | null>();

function loadGoogleMapsOnce(apiKey: string): Promise<google.maps.MapsLibrary> {
  if (!mapsLoaderPromise) {
    setOptions({ key: apiKey, v: 'weekly' });
    mapsLoaderPromise = importLibrary('maps');
  }
  return mapsLoaderPromise;
}

function classifyStation(s: StationInfo): StationLevelStatus {
  const status = (s.alert_status || '').toUpperCase();
  if (status.includes('CRITICAL')) return 'critical';
  if (status.includes('MAJOR')) return 'major';
  if (status.includes('MINOR') || status.includes('ALERT') || status.includes('WARN')) return 'minor';

  const level = parseFloat(s.current_water_level || '0');
  const crit = parseFloat(s.critical_flood_m || '999');
  const maj = parseFloat(s.major_flood_m || '999');
  const min = parseFloat(s.minor_flood_m || '999');
  if (level >= crit) return 'critical';
  if (level >= maj) return 'major';
  if (level >= min) return 'minor';
  return 'normal';
}

function stationMarkerColor(st: StationLevelStatus): string {
  if (st === 'critical') return '#DC2626';
  if (st === 'major') return '#EA580C';
  if (st === 'minor') return '#EAB308';
  return '#16A34A';
}

function stationBadgeStyle(st: StationLevelStatus): { label: string; cls: string } {
  if (st === 'critical') return { label: 'Critical', cls: 'bg-red-100 text-red-700' };
  if (st === 'major') return { label: 'Major', cls: 'bg-orange-100 text-orange-800' };
  if (st === 'minor') return { label: 'Warning', cls: 'bg-yellow-100 text-yellow-800' };
  return { label: 'Normal', cls: 'bg-emerald-100 text-emerald-700' };
}

function buildDistrictPolygon(lat: number, lng: number, seed: number): Array<{ lat: number; lng: number }> {
  const pts: Array<{ lat: number; lng: number }> = [];
  const sides = 11;
  const radius = 0.2;
  for (let i = 0; i < sides; i += 1) {
    const a = (2 * Math.PI * i) / sides + (seed % 4) * 0.18;
    const wobble = 0.78 + (((i * 5 + seed * 3) % 5) * 0.085);
    pts.push({
      lat: lat + Math.sin(a) * radius * wobble * 0.82,
      lng: lng + Math.cos(a) * radius * wobble,
    });
  }
  return pts;
}

const LANDSLIDE_TRIANGLE_ICON_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 36" width="32" height="29">
      <path d="M20 2 L38 33 Q39 35 36.5 35 L3.5 35 Q1 35 2 33 Z" fill="#DC2626" stroke="#FFFFFF" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M10 30 L10 21 L15 15 L19 15 L19 30 Z" fill="#FFFFFF"/>
      <circle cx="18.5" cy="11.2" r="1.8" fill="#FFFFFF"/>
      <circle cx="22.5" cy="17.5" r="1.4" fill="#FFFFFF"/>
      <circle cx="22" cy="22" r="1.1" fill="#FFFFFF"/>
      <circle cx="24.5" cy="27.5" r="2.2" fill="#FFFFFF"/>
      <circle cx="28.2" cy="29" r="1.1" fill="#FFFFFF"/>
    </svg>`,
  );

export default function MultiHazardOverviewMap({
  rivers,
  stations,
  landslides,
  onViewStationDetails,
}: Props) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  const markersRef = useRef<google.maps.Marker[]>([]);
  const polygonsRef = useRef<google.maps.Polygon[]>([]);
  const circlesRef = useRef<google.maps.Circle[]>([]);
  const riverLayerRef = useRef<google.maps.Data | null>(null);

  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [filter, setFilter] = useState<HazardFilter>('all');
  const [selectedStation, setSelectedStation] = useState<StationInfo | null>(null);
  const [stationTrend, setStationTrend] = useState<{ label: string; delta: number } | null>(null);
  const [weatherInfo, setWeatherInfo] = useState<{ rainMm: number; tempC: number; humPct: number } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

  // Default selected station: highest alert station or first station
  const activeStation = useMemo(() => {
    if (selectedStation) return selectedStation;
    const priority = stations.find((s) => classifyStation(s) !== 'normal');
    return priority || stations[0] || null;
  }, [selectedStation, stations]);

  // Fetch recent trend & weather for selected station
  useEffect(() => {
    if (!activeStation) return;
    let cancelled = false;
    api
      .stationHistory(activeStation.id)
      .then((pts) => {
        if (cancelled || !pts || pts.length < 2) {
          if (!cancelled) setStationTrend(null);
          return;
        }
        const latest = parseFloat(pts[pts.length - 1].scaled_depth_meters || '0');
        const prev = parseFloat(pts[pts.length - 2].scaled_depth_meters || '0');
        const delta = latest - prev;
        const label = delta > 0.02 ? 'Rising' : delta < -0.02 ? 'Falling' : 'Steady';
        setStationTrend({ label, delta });
      })
      .catch(() => {
        if (!cancelled) setStationTrend(null);
      });

    api
      .predictions(activeStation.river_key || 'kelani')
      .then((nodes) => {
        if (cancelled) return;
        const node = nodes.find((n) => n.id === activeStation.id) || nodes[0];
        if (node?.current) {
          setWeatherInfo({
            rainMm: parseFloat(String(node.current.rainfall ?? 0)) || 0,
            tempC: parseFloat(String(node.current.temperature ?? 28.2)) || 28.2,
            humPct: Number(node.current.humidity ?? 79) || 79,
          });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeStation]);

  // Initialize Google Map once
  useEffect(() => {
    if (!apiKey) {
      setMapError('Google Maps API key not configured.');
      return;
    }
    if (!mapElRef.current || mapRef.current) return;

    let cancelled = false;
    loadGoogleMapsOnce(apiKey)
      .then((mapsLib) => {
        if (cancelled || !mapElRef.current) return;
        const map = new mapsLib.Map(mapElRef.current, {
          center: { lat: 6.98, lng: 80.32 },
          zoom: 9,
          mapTypeId: mapType,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          styles: [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }],
        });
        mapRef.current = map;
        infoWindowRef.current = new google.maps.InfoWindow();
        riverLayerRef.current = new google.maps.Data({ map });
        setMapReady(true);
      })
      .catch(() => {
        if (!cancelled) setMapError('Could not load Google Maps.');
      });

    return () => {
      cancelled = true;
    };
  }, [apiKey, mapType]);

  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.setMapTypeId(mapType);
    }
  }, [mapType]);

  // Render blue river lines
  useEffect(() => {
    const layer = riverLayerRef.current;
    if (!mapReady || !layer) return;

    layer.forEach((f) => layer.remove(f));
    const showRivers = filter === 'all' || filter === 'flood' || filter === 'stations';
    if (!showRivers) return;

    layer.setStyle({
      strokeColor: '#2563EB',
      strokeWeight: 3.5,
      strokeOpacity: 0.9,
      clickable: false,
      zIndex: 4,
    });

    const keys = Array.from(new Set(rivers.map((r) => r.key.toLowerCase())));
    keys.forEach(async (rk) => {
      const meta = getRiverMapMeta(rk);
      let geo = geoCache.get(meta.geojsonUrl);
      if (geo === undefined) {
        try {
          const res = await fetch(meta.geojsonUrl);
          geo = res.ok ? ((await res.json()) as object) : null;
        } catch {
          geo = null;
        }
        geoCache.set(meta.geojsonUrl, geo ?? null);
      }
      if (geo && riverLayerRef.current) {
        riverLayerRef.current.addGeoJson(geo);
      }
    });
  }, [mapReady, rivers, filter]);

  // Render stations, flood zones, landslide polygons, and weather overlays
  useEffect(() => {
    const map = mapRef.current;
    const iw = infoWindowRef.current;
    if (!mapReady || !map) return;

    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    polygonsRef.current.forEach((p) => p.setMap(null));
    polygonsRef.current = [];
    circlesRef.current.forEach((c) => c.setMap(null));
    circlesRef.current = [];

    const showStations = filter === 'all' || filter === 'flood' || filter === 'stations';
    const showFloodZones = filter === 'all' || filter === 'flood';
    const showLandslides = filter === 'all' || filter === 'landslide';
    const showWeather = filter === 'all' || filter === 'weather';

    // 1. Flood shaded overlays around flood-alert / lower-basin stations
    if (showFloodZones) {
      stations.forEach((s) => {
        const lat = parseFloat(s.latitude);
        const lng = parseFloat(s.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        const cls = classifyStation(s);
        if (cls === 'normal' && s.id > 2) return;
        const circle = new google.maps.Circle({
          map,
          center: { lat, lng },
          radius: cls === 'critical' ? 9500 : cls === 'major' ? 7500 : 5500,
          fillColor: '#3B82F6',
          fillOpacity: cls === 'normal' ? 0.14 : 0.25,
          strokeColor: '#2563EB',
          strokeOpacity: 0.45,
          strokeWeight: 1,
          clickable: false,
          zIndex: 1,
        });
        circlesRef.current.push(circle);
      });
    }

    // 2. Weather rainfall shading overlays
    if (showWeather) {
      stations.slice(0, 6).forEach((s) => {
        const lat = parseFloat(s.latitude);
        const lng = parseFloat(s.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        const wxCircle = new google.maps.Circle({
          map,
          center: { lat: lat + 0.04, lng: lng + 0.04 },
          radius: 12000,
          fillColor: '#0EA5E9',
          fillOpacity: 0.1,
          strokeColor: '#0284C7',
          strokeOpacity: 0.25,
          strokeWeight: 1,
          clickable: false,
          zIndex: 1,
        });
        circlesRef.current.push(wxCircle);
      });
    }

    // 3. Landslide risk polygons + markers (L3 Red, L2 Orange, L1 Yellow)
    if (showLandslides) {
      const seenDistricts = new Map<string, OverviewLandslideItem>();
      for (const ls of landslides) {
        const dKey = (ls.district || '').trim().toLowerCase();
        if (!dKey) continue;
        const existing = seenDistricts.get(dKey);
        if (!existing || Number(ls.level || 1) > Number(existing.level || 1)) {
          seenDistricts.set(dKey, ls);
        }
      }

      let idx = 0;
      seenDistricts.forEach((ls, dKey) => {
        idx += 1;
        const coords = DISTRICT_COORDS[dKey];
        if (!coords) return;
        const lvl = Number(ls.level || 1);
        const fill = lvl >= 3 ? '#EF4444' : lvl === 2 ? '#F97316' : '#FACC15';
        const stroke = lvl >= 3 ? '#DC2626' : lvl === 2 ? '#EA580C' : '#CA8A04';
        const opacity = lvl >= 3 ? 0.45 : lvl === 2 ? 0.4 : 0.38;

        const poly = new google.maps.Polygon({
          map,
          paths: buildDistrictPolygon(coords.lat, coords.lng, idx),
          fillColor: fill,
          fillOpacity: opacity,
          strokeColor: stroke,
          strokeOpacity: 0.9,
          strokeWeight: 1.8,
          zIndex: 2,
        });
        polygonsRef.current.push(poly);

        const marker = new google.maps.Marker({
          position: coords,
          map,
          title: `${ls.district} Landslide (L${lvl})`,
          zIndex: 9,
          icon: {
            url: LANDSLIDE_TRIANGLE_ICON_URL,
            scaledSize: new google.maps.Size(30, 27),
            anchor: new google.maps.Point(15, 14),
          },
        });
        marker.addListener('click', () => {
          if (!iw) return;
          iw.setContent(
            `<div style="font-family:sans-serif;font-size:12px;color:#0F294A">
              <strong>${ls.district} Landslide Risk (L${lvl})</strong><br/>
              ${ls.ds_division || ''}<br/>
              Status: <strong>${ls.risk_label || `Level ${lvl}`}</strong>
            </div>`,
          );
          iw.open(map, marker);
        });
        markersRef.current.push(marker);
      });
    }

    // 4. Station markers (Green = Normal, Yellow = Minor/Warning, Orange = Major, Red = Critical)
    if (showStations) {
      stations.forEach((s) => {
        const lat = parseFloat(s.latitude);
        const lng = parseFloat(s.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const cls = classifyStation(s);
        const color = stationMarkerColor(cls);
        const isSelected = activeStation?.id === s.id;

        const marker = new google.maps.Marker({
          position: { lat, lng },
          map,
          title: `${s.name} (S${s.id})`,
          zIndex: isSelected ? 20 : 12,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: isSelected ? 9 : 7,
            fillColor: color,
            fillOpacity: 1,
            strokeColor: '#FFFFFF',
            strokeWeight: isSelected ? 3 : 2,
          },
        });

        marker.addListener('click', () => {
          setSelectedStation(s);
          if (!iw) return;
          const badge = stationBadgeStyle(cls);
          iw.setContent(
            `<div style="font-family:sans-serif;font-size:12px;color:#0F294A;min-width:170px">
              <div style="font-weight:800;font-size:13px">${s.name} (S${s.id})</div>
              <div style="margin-top:4px">Water Level: <strong>${parseFloat(s.current_water_level || '0').toFixed(2)} m</strong></div>
              <div>Status: <strong>${badge.label}</strong></div>
              <div style="color:#64748B;font-size:11px;margin-top:2px">Updated: ${s.recorded_at || 'N/A'}</div>
            </div>`,
          );
          iw.open(map, marker);
        });

        markersRef.current.push(marker);
      });
    }
  }, [mapReady, stations, landslides, filter, activeStation]);

  const activeBadge = activeStation ? stationBadgeStyle(classifyStation(activeStation)) : null;
  const activeRiverName =
    rivers.find((r) => r.key.toLowerCase() === (activeStation?.river_key || 'kelani').toLowerCase())?.name ||
    activeStation?.river_key ||
    'Kelani River';

  const nearbyLandslide = useMemo(() => {
    if (!landslides.length) return null;
    return landslides.reduce((best, cur) => (Number(cur.level || 0) > Number(best?.level || 0) ? cur : best), landslides[0]);
  }, [landslides]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
      {/* Header & Layer Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <i className="fas fa-bullseye text-blue-600 text-sm" />
          <div>
            <h3 className="text-sm font-extrabold text-[#0F294A]">Multi-Hazard Situation Overview</h3>
            <p className="text-[11px] text-slate-500">
              Live river network, flood zones, DMC/NBRO landslides, weather &amp; stations.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
            {[
              { key: 'all' as const, label: 'All Hazards' },
              { key: 'flood' as const, label: 'Flood' },
              { key: 'landslide' as const, label: 'Landslide' },
              { key: 'weather' as const, label: 'Weather' },
              { key: 'stations' as const, label: 'Stations' },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                  filter === f.key ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setMapType('roadmap')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                mapType === 'roadmap' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Map
            </button>
            <button
              type="button"
              onClick={() => setMapType('satellite')}
              className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                mapType === 'satellite' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Satellite
            </button>
          </div>
        </div>
      </div>

      {/* Map + Selected Location Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_265px] gap-3.5 items-stretch">
        <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 h-[360px]">
          {mapError ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500 p-4 text-center">
              {mapError}
            </div>
          ) : (
            <div ref={mapElRef} className="w-full h-full" />
          )}

          {/* Weather Pill Overlay */}
          {(filter === 'all' || filter === 'weather') && weatherInfo && (
            <div className="absolute top-2.5 right-2.5 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-2 text-[11px]">
              <i className="fas fa-cloud-rain text-blue-600" />
              <div>
                <div className="text-[10px] text-slate-500 leading-none">Rainfall</div>
                <div className="font-extrabold text-[#0F294A]">{weatherInfo.rainMm.toFixed(1)} mm</div>
              </div>
            </div>
          )}

          {/* Compact 2-Column Legend */}
          <div className="absolute bottom-2.5 left-2.5 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3 py-2 shadow-md text-[10px] text-slate-700 pointer-events-none">
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <div className="font-extrabold text-[#0F294A] col-span-1">Stations</div>
              <div className="font-extrabold text-[#0F294A] col-span-1">Landslide (DMC)</div>

              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block shrink-0" />
                <span>Normal</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-xs bg-red-400 border border-red-600 inline-block shrink-0" />
                <span>L3 High</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-yellow-400 inline-block shrink-0" />
                <span>Minor</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-xs bg-orange-300 border border-orange-500 inline-block shrink-0" />
                <span>L2 Moderate</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-orange-500 inline-block shrink-0" />
                <span>Major</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-xs bg-yellow-300 border border-yellow-500 inline-block shrink-0" />
                <span>L1 Watch</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-600 inline-block shrink-0" />
                <span>Critical</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-xs bg-sky-200 border border-blue-500 inline-block shrink-0" />
                <span>Flood Zone</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Drawer: Selected Location */}
        <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between space-y-3">
          {activeStation ? (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#0F294A] border-b border-slate-200 pb-2">
                  <span className="flex items-center gap-1.5">
                    <i className="fas fa-location-dot text-blue-600" />
                    <span>Selected Location</span>
                  </span>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                    Select Monitoring Station
                  </label>
                  <select
                    value={activeStation.id}
                    onChange={(e) => {
                      const chosen = stations.find((s) => s.id === Number(e.target.value));
                      if (chosen) {
                        setSelectedStation(chosen);
                        const lat = parseFloat(chosen.latitude);
                        const lng = parseFloat(chosen.longitude);
                        if (mapRef.current && Number.isFinite(lat) && Number.isFinite(lng)) {
                          mapRef.current.panTo({ lat, lng });
                          if ((mapRef.current.getZoom() || 9) < 10) mapRef.current.setZoom(10);
                        }
                      }
                    }}
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#0F294A] focus:outline-none focus:border-blue-600"
                  >
                    {stations.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} (S{s.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="text-sm font-black text-[#0F294A]">
                    {activeStation.name} (S{activeStation.id})
                  </div>
                  <div className="text-[11px] text-slate-500 capitalize">{activeRiverName}</div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Water Level</span>
                    <strong className="font-mono text-[#0F294A]">
                      {parseFloat(activeStation.current_water_level || '0').toFixed(2)} m
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Status</span>
                    {activeBadge && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${activeBadge.cls}`}>
                        {activeBadge.label}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Trend</span>
                    <span className="font-semibold text-[#0F294A]">
                      {stationTrend
                        ? `${stationTrend.label} (${stationTrend.delta >= 0 ? '+' : ''}${stationTrend.delta.toFixed(2)} m)`
                        : 'Steady'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Last Updated</span>
                    <span className="font-mono text-[10px] text-slate-700 truncate">
                      {activeStation.recorded_at || 'N/A'}
                    </span>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-2.5 space-y-1.5 text-xs">
                  <div className="font-bold text-[#0F294A]">Nearby Hazards</div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600">Landslide Risk</span>
                    <span className="px-2 py-0.5 rounded-md bg-orange-100 text-orange-800 font-bold text-[10px]">
                      {nearbyLandslide
                        ? `L${nearbyLandslide.level || 1} – ${nearbyLandslide.district || 'Active'}`
                        : 'None'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600">Flood Alert</span>
                    <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-bold text-[10px]">
                      {activeBadge?.label || 'Normal'}
                    </span>
                  </div>
                </div>

                {weatherInfo && (
                  <div className="border-t border-slate-200 pt-2.5 text-[11px] space-y-1">
                    <div className="font-bold text-[#0F294A]">Weather (Current)</div>
                    <div className="text-slate-600">
                      {weatherInfo.tempC.toFixed(1)}°C &bull; Humidity {weatherInfo.humPct}% &bull; Rain{' '}
                      {weatherInfo.rainMm.toFixed(1)} mm
                    </div>
                  </div>
                )}
              </div>

              {onViewStationDetails && (
                <button
                  type="button"
                  onClick={onViewStationDetails}
                  className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition"
                >
                  View Station Details →
                </button>
              )}
            </>
          ) : (
            <div className="text-xs text-slate-500 text-center py-8">Select a station on the map.</div>
          )}
        </div>
      </div>
    </div>
  );
}
