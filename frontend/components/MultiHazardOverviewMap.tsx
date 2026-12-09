'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import type * as LeafletNS from 'leaflet';
import type { Feature, FeatureCollection, GeoJsonObject } from 'geojson';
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

function normalizeDistrictKey(name: string): string {
  return name.toLowerCase().replace(/\s+district$/i, '').trim();
}

function normalizeDivisionKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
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
  const leafletRef = useRef<typeof LeafletNS | null>(null);
  const mapRef = useRef<LeafletNS.Map | null>(null);
  const tileLayerRef = useRef<LeafletNS.TileLayer | null>(null);
  const riverGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const districtGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const divisionGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const overlayGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const markerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const districtBoundsRef = useRef<Map<string, LeafletNS.LatLngBounds>>(new Map());

  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [filter, setFilter] = useState<HazardFilter>('all');
  const [selectedStation, setSelectedStation] = useState<StationInfo | null>(null);
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [stationTrend, setStationTrend] = useState<{ label: string; delta: number } | null>(null);
  const [weatherInfo, setWeatherInfo] = useState<{ rainMm: number; tempC: number; humPct: number } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');
  const [districtsGeo, setDistrictsGeo] = useState<FeatureCollection | null>(null);
  const [dsdGeo, setDsdGeo] = useState<FeatureCollection | null>(null);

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

  // Load official Sri Lanka district boundaries (ADM2)
  useEffect(() => {
    let cancelled = false;
    fetch('/geo/sri-lanka-districts.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: FeatureCollection | null) => {
        if (!cancelled && json) setDistrictsGeo(json);
      })
      .catch(() => {
        if (!cancelled) setMapError('Could not load Sri Lanka district boundaries.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Lazily load official Sri Lanka DS/GN division boundaries (ADM3) when a district is clicked
  useEffect(() => {
    if (!selectedDistrict || dsdGeo) return;
    let cancelled = false;
    fetch('/geo/sri-lanka-dsd.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: FeatureCollection | null) => {
        if (!cancelled && json) setDsdGeo(json);
      })
      .catch(() => {
        /* non-fatal */
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDistrict, dsdGeo]);

  // Initialize Leaflet map (no Google Maps watermark)
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    let cancelled = false;

    import('leaflet')
      .then((mod) => {
        if (cancelled || !mapElRef.current) return;
        const L = mod.default;
        leafletRef.current = L;

        const map = L.map(mapElRef.current, {
          center: [7.02, 80.35],
          zoom: 8,
          minZoom: 7,
          maxZoom: 15,
          zoomControl: true,
        });

        const tileUrl =
          mapType === 'satellite'
            ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
            : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
        const attribution =
          mapType === 'satellite'
            ? 'Tiles &copy; Esri'
            : '&copy; OpenStreetMap contributors';

        tileLayerRef.current = L.tileLayer(tileUrl, { attribution, maxZoom: 18 }).addTo(map);
        districtGroupRef.current = L.layerGroup().addTo(map);
        divisionGroupRef.current = L.layerGroup().addTo(map);
        overlayGroupRef.current = L.layerGroup().addTo(map);
        riverGroupRef.current = L.layerGroup().addTo(map);
        markerGroupRef.current = L.layerGroup().addTo(map);

        mapRef.current = map;
        setMapReady(true);
      })
      .catch(() => {
        if (!cancelled) setMapError('Could not initialize map.');
      });

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch Map / Satellite tile layer
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !L || !map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const tileUrl =
      mapType === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      mapType === 'satellite'
        ? 'Tiles &copy; Esri'
        : '&copy; OpenStreetMap contributors';
    tileLayerRef.current = L.tileLayer(tileUrl, { attribution, maxZoom: 18 }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [mapReady, mapType]);

  // Render blue river network
  useEffect(() => {
    const L = leafletRef.current;
    const group = riverGroupRef.current;
    if (!mapReady || !L || !group) return;

    group.clearLayers();
    const showRivers = filter === 'all' || filter === 'flood' || filter === 'stations';
    if (!showRivers) return;

    const keys = Array.from(new Set(rivers.map((r) => r.key.toLowerCase())));
    keys.forEach(async (rk) => {
      try {
        const meta = getRiverMapMeta(rk);
        const res = await fetch(meta.geojsonUrl);
        if (!res.ok) return;
        const geo = (await res.json()) as GeoJsonObject;
        if (!riverGroupRef.current) return;
        L.geoJSON(geo, {
          style: {
            color: '#2563EB',
            weight: 3,
            opacity: 0.85,
          },
          interactive: false,
        }).addTo(riverGroupRef.current);
      } catch {
        /* ignore */
      }
    });
  }, [mapReady, rivers, filter]);

  const handleSelectDistrict = useCallback((districtName: string) => {
    setSelectedDistrict(districtName);
    const map = mapRef.current;
    const bounds = districtBoundsRef.current.get(normalizeDistrictKey(districtName));
    if (map && bounds) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 11 });
    }
  }, []);

  const handleResetView = useCallback(() => {
    setSelectedDistrict('');
    if (mapRef.current) {
      mapRef.current.setView([7.02, 80.35], 8);
    }
  }, []);

  // Group landslide items by normalized district
  const landslidesByDistrict = useMemo(() => {
    const map = new Map<string, { district: string; maxLevel: number; items: OverviewLandslideItem[] }>();
    for (const ls of landslides) {
      const key = normalizeDistrictKey(ls.district || '');
      if (!key) continue;
      const existing = map.get(key);
      const lvl = Number(ls.level || 1);
      if (!existing) {
        map.set(key, { district: ls.district || '', maxLevel: lvl, items: [ls] });
      } else {
        existing.items.push(ls);
        if (lvl > existing.maxLevel) existing.maxLevel = lvl;
      }
    }
    return map;
  }, [landslides]);

  // Render District Boundaries + Risk Overlay + Flood/Weather Overlays + Markers
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const distGroup = districtGroupRef.current;
    const overlayGroup = overlayGroupRef.current;
    const markerGroup = markerGroupRef.current;
    if (!mapReady || !L || !map || !distGroup || !overlayGroup || !markerGroup) return;

    distGroup.clearLayers();
    overlayGroup.clearLayers();
    markerGroup.clearLayers();
    districtBoundsRef.current.clear();

    const showStations = filter === 'all' || filter === 'flood' || filter === 'stations';
    const showFloodZones = filter === 'all' || filter === 'flood';
    const showLandslides = filter === 'all' || filter === 'landslide';
    const showWeather = filter === 'all' || filter === 'weather';

    // 1. Official Sri Lanka District Boundaries + Landslide Risk Fill
    if (districtsGeo) {
      const warningIcon = L.icon({
        iconUrl: LANDSLIDE_TRIANGLE_ICON_URL,
        iconSize: [28, 25],
        iconAnchor: [14, 13],
        popupAnchor: [0, -14],
      });

      L.geoJSON(districtsGeo, {
        style: (feature?: Feature) => {
          const shapeName = String(feature?.properties?.shapeName || '');
          const key = normalizeDistrictKey(shapeName);
          const lsGroup = showLandslides ? landslidesByDistrict.get(key) : undefined;
          const isSelected = selectedDistrict && normalizeDistrictKey(selectedDistrict) === key;

          if (!lsGroup) {
            return {
              color: '#64748B',
              weight: 1,
              opacity: 0.45,
              dashArray: '4 3',
              fillColor: '#F8FAFC',
              fillOpacity: 0.05,
            };
          }

          const lvl = lsGroup.maxLevel;
          const fill = lvl >= 3 ? '#EF4444' : lvl === 2 ? '#F97316' : '#FACC15';
          const stroke = isSelected ? '#0F294A' : lvl >= 3 ? '#DC2626' : lvl === 2 ? '#EA580C' : '#CA8A04';
          return {
            color: stroke,
            weight: isSelected ? 3 : 1.8,
            opacity: 0.92,
            fillColor: fill,
            fillOpacity: isSelected ? 0.25 : lvl >= 3 ? 0.4 : 0.35,
          };
        },
        onEachFeature: (feature, layer) => {
          const shapeName = String(feature?.properties?.shapeName || '');
          const key = normalizeDistrictKey(shapeName);
          if (!('getBounds' in layer) || typeof layer.getBounds !== 'function') return;

          const bounds = layer.getBounds();
          districtBoundsRef.current.set(key, bounds);

          const lsGroup = showLandslides ? landslidesByDistrict.get(key) : undefined;
          if (lsGroup) {
            const center = bounds.getCenter();
            const lvl = lsGroup.maxLevel;
            const divs = Array.from(new Set(lsGroup.items.map((i) => i.ds_division).filter(Boolean))).join(', ');
            const popupHtml = `
              <div style="font-family:sans-serif;font-size:12px;color:#0F294A;min-width:190px">
                <div style="font-weight:800;font-size:13px">${lsGroup.district} Landslide Risk (L${lvl})</div>
                ${divs ? `<div style="color:#475569;font-size:11px;margin-top:3px">${divs}</div>` : ''}
                <div style="color:#2563EB;font-size:11px;font-weight:700;margin-top:4px">Click to inspect DS/GN divisions</div>
              </div>
            `;
            layer.bindPopup(popupHtml);
            layer.on('click', () => handleSelectDistrict(lsGroup.district));

            const marker = L.marker(center, {
              icon: warningIcon,
              title: `${lsGroup.district} Landslide (L${lvl})`,
            }).addTo(markerGroup);
            marker.bindPopup(popupHtml);
            marker.on('click', () => handleSelectDistrict(lsGroup.district));
          } else {
            layer.bindTooltip(shapeName, { sticky: true });
          }
        },
      }).addTo(distGroup);
    }

    // 2. Flood shaded overlays
    if (showFloodZones) {
      stations.forEach((s) => {
        const lat = parseFloat(s.latitude);
        const lng = parseFloat(s.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        const cls = classifyStation(s);
        if (cls === 'normal' && s.id > 2) return;
        L.circle([lat, lng], {
          radius: cls === 'critical' ? 9500 : cls === 'major' ? 7500 : 5500,
          fillColor: '#3B82F6',
          fillOpacity: cls === 'normal' ? 0.14 : 0.25,
          color: '#2563EB',
          opacity: 0.45,
          weight: 1,
          interactive: false,
        }).addTo(overlayGroup);
      });
    }

    // 3. Weather rainfall shading overlays
    if (showWeather) {
      stations.slice(0, 6).forEach((s) => {
        const lat = parseFloat(s.latitude);
        const lng = parseFloat(s.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        L.circle([lat + 0.04, lng + 0.04], {
          radius: 12000,
          fillColor: '#0EA5E9',
          fillOpacity: 0.1,
          color: '#0284C7',
          opacity: 0.25,
          weight: 1,
          interactive: false,
        }).addTo(overlayGroup);
      });
    }

    // 4. Station markers
    if (showStations) {
      stations.forEach((s) => {
        const lat = parseFloat(s.latitude);
        const lng = parseFloat(s.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const cls = classifyStation(s);
        const color = stationMarkerColor(cls);
        const isSelected = activeStation?.id === s.id;
        const badge = stationBadgeStyle(cls);

        const cm = L.circleMarker([lat, lng], {
          radius: isSelected ? 9 : 7,
          fillColor: color,
          fillOpacity: 1,
          color: '#FFFFFF',
          weight: isSelected ? 3 : 2,
        }).addTo(markerGroup);

        cm.bindPopup(
          `<div style="font-family:sans-serif;font-size:12px;color:#0F294A;min-width:170px">
            <div style="font-weight:800;font-size:13px">${s.name} (S${s.id})</div>
            <div style="margin-top:4px">Water Level: <strong>${parseFloat(s.current_water_level || '0').toFixed(2)} m</strong></div>
            <div>Status: <strong>${badge.label}</strong></div>
            <div style="color:#64748B;font-size:11px;margin-top:2px">Updated: ${s.recorded_at || 'N/A'}</div>
          </div>`,
        );
        cm.on('click', () => setSelectedStation(s));
      });
    }
  }, [
    mapReady,
    districtsGeo,
    landslidesByDistrict,
    stations,
    filter,
    activeStation,
    selectedDistrict,
    handleSelectDistrict,
  ]);

  // Layer 3b: Highlight affected DS/GN divisions inside selected district
  useEffect(() => {
    const L = leafletRef.current;
    const divGroup = divisionGroupRef.current;
    if (!mapReady || !L || !divGroup) return;

    divGroup.clearLayers();
    const showLandslides = filter === 'all' || filter === 'landslide';
    if (!showLandslides || !selectedDistrict || !dsdGeo) return;

    const dKey = normalizeDistrictKey(selectedDistrict);
    const lsGroup = landslidesByDistrict.get(dKey);
    const districtBounds = districtBoundsRef.current.get(dKey);
    if (!lsGroup || !districtBounds) return;

    const divTokens = lsGroup.items
      .flatMap((i) => (i.ds_division || '').split(/[,;/]+/))
      .map((s) => normalizeDivisionKey(s))
      .filter(Boolean);

    if (!divTokens.length) return;

    for (const f of dsdGeo.features) {
      const shapeName = String(f.properties?.shapeName || '');
      const normShape = normalizeDivisionKey(shapeName);
      if (!normShape) continue;

      const temp = L.geoJSON(f);
      const center = temp.getBounds().getCenter();
      if (!districtBounds.pad(0.05).contains(center)) continue;

      const matched = divTokens.some((tok) => normShape.includes(tok) || tok.includes(normShape));
      if (!matched) continue;

      const lvl = lsGroup.maxLevel;
      const fill = lvl >= 3 ? '#EF4444' : lvl === 2 ? '#F97316' : '#FACC15';
      const layer = L.geoJSON(f, {
        style: {
          color: '#0F294A',
          weight: 2,
          opacity: 0.95,
          fillColor: fill,
          fillOpacity: 0.6,
        },
      });
      layer.bindTooltip(`${shapeName} (${lsGroup.district} L${lvl})`, { sticky: true });
      layer.addTo(divGroup);
    }
  }, [mapReady, dsdGeo, selectedDistrict, landslidesByDistrict, filter]);

  const activeBadge = activeStation ? stationBadgeStyle(classifyStation(activeStation)) : null;
  const activeRiverName =
    rivers.find((r) => r.key.toLowerCase() === (activeStation?.river_key || 'kelani').toLowerCase())?.name ||
    activeStation?.river_key ||
    'Kelani River';

  const nearbyLandslide = useMemo(() => {
    if (!landslides.length) return null;
    return landslides.reduce(
      (best, cur) => (Number(cur.level || 0) > Number(best?.level || 0) ? cur : best),
      landslides[0],
    );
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
              Official Sri Lanka boundaries, river network, flood zones, DMC/NBRO landslides &amp; stations.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedDistrict && (
            <button
              type="button"
              onClick={handleResetView}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#0F294A] cursor-pointer transition"
            >
              Reset View
            </button>
          )}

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
        <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 h-[380px] min-h-[380px]">
          {mapError ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500 p-4 text-center">
              {mapError}
            </div>
          ) : (
            <div ref={mapElRef} className="w-full h-full min-h-[380px] z-0" />
          )}

          {/* Weather Pill Overlay */}
          {(filter === 'all' || filter === 'weather') && weatherInfo && (
            <div className="absolute top-2.5 right-2.5 z-[500] bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-2 text-[11px]">
              <i className="fas fa-cloud-rain text-blue-600" />
              <div>
                <div className="text-[10px] text-slate-500 leading-none">Rainfall</div>
                <div className="font-extrabold text-[#0F294A]">{weatherInfo.rainMm.toFixed(1)} mm</div>
              </div>
            </div>
          )}

          {/* Compact 2-Column Legend */}
          <div className="absolute bottom-2.5 left-2.5 z-[500] bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3 py-2 shadow-md text-[10px] text-slate-700 pointer-events-none">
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
                          const z = Math.max(mapRef.current.getZoom() || 8, 10);
                          mapRef.current.setView([lat, lng], z);
                        }
                      }
                    }}
                    className="w-full min-w-0 max-w-full truncate bg-white border border-slate-200 rounded-xl px-2.5 min-h-[44px] sm:min-h-0 py-2 sm:py-1.5 text-base sm:text-xs font-semibold text-[#0F294A] focus:outline-none focus:border-blue-600"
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
