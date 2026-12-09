'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import type * as LeafletNS from 'leaflet';
import type { GeoJsonObject } from 'geojson';
import { getRiverMapMeta } from '@/lib/rivers';
import type { RiverInfo, StationInfo, Zone } from '@/lib/types';

interface Props {
  rivers: RiverInfo[];
  stations: StationInfo[];
  zones: Zone[];
  selectedZone: Zone | null;
  onSelectZone: (zone: Zone) => void;
  riverFilter: string;
  onRiverFilterChange: (riverKey: string) => void;
  districtFilter: string;
  onDistrictFilterChange: (district: string) => void;
  districts: string[];
}

const DISTRICT_PALETTE = [
  { fill: '#A855F7', stroke: '#7E22CE', swatch: 'bg-purple-400 border-purple-600' },
  { fill: '#22C55E', stroke: '#15803D', swatch: 'bg-emerald-400 border-emerald-600' },
  { fill: '#F59E0B', stroke: '#B45309', swatch: 'bg-amber-400 border-amber-600' },
  { fill: '#0EA5E9', stroke: '#0369A1', swatch: 'bg-sky-400 border-sky-600' },
  { fill: '#EC4899', stroke: '#BE185D', swatch: 'bg-pink-400 border-pink-600' },
  { fill: '#6366F1', stroke: '#4338CA', swatch: 'bg-indigo-400 border-indigo-600' },
];

const riverGeoJsonCache = new Map<string, GeoJsonObject | null>();
let districtsGeoCache: GeoJsonObject | null = null;

function zoneId(z: Zone): string {
  return `${z.district}::${z.local_authority}::${z.gn_zone}`;
}

function buildZoneGeoJsonFeature(
  zone: Zone,
  indexInStation: number,
  totalInStation: number,
  stationLat: number,
  stationLng: number,
  colorIndex: number,
) {
  const angle = (2 * Math.PI * indexInStation) / Math.max(1, totalInStation);
  const ringDist = totalInStation > 1 ? 0.018 + (indexInStation % 3) * 0.008 : 0.004;
  const centerLat = stationLat + Math.sin(angle) * ringDist * 0.72;
  const centerLng = stationLng + Math.cos(angle) * ringDist;
  const radius = 0.011;

  const coords: number[][] = [];
  const sides = 7;
  for (let i = 0; i < sides; i += 1) {
    const a = (2 * Math.PI * i) / sides + (indexInStation % 5) * 0.25;
    const wobble = 0.85 + (((i * 7 + indexInStation * 3) % 5) * 0.07);
    const lat = centerLat + Math.sin(a) * radius * wobble * 0.82;
    const lng = centerLng + Math.cos(a) * radius * wobble;
    coords.push([lng, lat]);
  }
  coords.push([coords[0][0], coords[0][1]]);

  return {
    type: 'Feature' as const,
    properties: {
      kind: 'gn_zone',
      zoneId: zoneId(zone),
      gn_zone: zone.gn_zone,
      district: zone.district,
      local_authority: zone.local_authority,
      station_id: zone.station_id ?? null,
      river_key: zone.river_key || 'kelani',
      colorIndex,
    },
    geometry: {
      type: 'Polygon' as const,
      coordinates: [coords],
    },
  };
}

export default function GNZoneMap({
  rivers,
  stations,
  zones,
  selectedZone,
  onSelectZone,
  riverFilter,
  onRiverFilterChange,
  districtFilter,
  onDistrictFilterChange,
  districts,
}: Props) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof LeafletNS | null>(null);
  const mapRef = useRef<LeafletNS.Map | null>(null);
  const districtGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const riverGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const zoneGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const markerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');

  const districtColorMap = useMemo(() => {
    const map = new Map<string, number>();
    districts.forEach((d, idx) => map.set(d, idx % DISTRICT_PALETTE.length));
    return map;
  }, [districts]);

  const visibleStations = useMemo(() => {
    const allowedStationIds = new Set(zones.map((z) => z.station_id).filter(Boolean));
    return stations.filter((s) => {
      const rk = (s.river_key || 'kelani').toLowerCase();
      if (riverFilter !== 'all' && rk !== riverFilter.toLowerCase()) return false;
      if (districtFilter && !allowedStationIds.has(s.id)) return false;
      return true;
    });
  }, [stations, zones, riverFilter, districtFilter]);

  const zoneGeoJsonCollection = useMemo(() => {
    const stationMap = new Map(stations.map((s) => [s.id, s]));
    const byStation = new Map<number, Zone[]>();

    for (const z of zones) {
      const sid = z.station_id || 1;
      const arr = byStation.get(sid) || [];
      arr.push(z);
      byStation.set(sid, arr);
    }

    const features: ReturnType<typeof buildZoneGeoJsonFeature>[] = [];
    for (const [sid, group] of byStation.entries()) {
      const st = stationMap.get(sid);
      const baseLat = st ? parseFloat(st.latitude) : 6.9481;
      const baseLng = st ? parseFloat(st.longitude) : 79.96;
      if (!Number.isFinite(baseLat) || !Number.isFinite(baseLng)) continue;

      const capped = group.slice(0, 30);
      capped.forEach((z, idx) => {
        const cIdx = districtColorMap.get(z.district) ?? 0;
        features.push(buildZoneGeoJsonFeature(z, idx, capped.length, baseLat, baseLng, cIdx));
      });
    }

    return {
      type: 'FeatureCollection' as const,
      features,
    };
  }, [zones, stations, districtColorMap]);

  // Initialize Leaflet map once (no Google Maps watermark)
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    let cancelled = false;

    import('leaflet')
      .then(async (mod) => {
        if (cancelled || !mapElRef.current) return;
        const L = mod.default;
        leafletRef.current = L;

        const map = L.map(mapElRef.current, {
          center: [6.9481, 79.96],
          zoom: 11,
          minZoom: 7,
          maxZoom: 16,
          zoomControl: true,
        });

        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 18,
        }).addTo(map);

        districtGroupRef.current = L.layerGroup().addTo(map);
        riverGroupRef.current = L.layerGroup().addTo(map);
        zoneGroupRef.current = L.layerGroup().addTo(map);
        markerGroupRef.current = L.layerGroup().addTo(map);

        if (!districtsGeoCache) {
          try {
            const res = await fetch('/geo/sri-lanka-districts.geojson');
            if (res.ok) districtsGeoCache = (await res.json()) as GeoJsonObject;
          } catch {
            /* non-fatal */
          }
        }
        if (districtsGeoCache && districtGroupRef.current && !cancelled) {
          L.geoJSON(districtsGeoCache, {
            style: {
              color: '#64748B',
              weight: 1,
              opacity: 0.45,
              dashArray: '4 3',
              fillColor: '#F8FAFC',
              fillOpacity: 0.04,
            },
            interactive: false,
          }).addTo(districtGroupRef.current);
        }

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
  }, []);

  // Render blue river lines
  useEffect(() => {
    const L = leafletRef.current;
    const group = riverGroupRef.current;
    if (!mapReady || !L || !group) return;

    group.clearLayers();
    const targetKeys =
      riverFilter === 'all'
        ? Array.from(new Set(rivers.map((r) => r.key.toLowerCase())))
        : [riverFilter.toLowerCase()];

    targetKeys.forEach(async (rk) => {
      const meta = getRiverMapMeta(rk);
      let geo = riverGeoJsonCache.get(meta.geojsonUrl);
      if (geo === undefined) {
        try {
          const res = await fetch(meta.geojsonUrl);
          geo = res.ok ? ((await res.json()) as GeoJsonObject) : null;
        } catch {
          geo = null;
        }
        riverGeoJsonCache.set(meta.geojsonUrl, geo ?? null);
      }
      if (geo && riverGroupRef.current) {
        L.geoJSON(geo, {
          style: {
            color: '#2563EB',
            weight: 3.5,
            opacity: 0.9,
          },
          interactive: false,
        }).addTo(riverGroupRef.current);
      }
    });
  }, [mapReady, riverFilter, rivers]);

  // Render colored GN Zone polygons + handle click & highlight
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = zoneGroupRef.current;
    if (!mapReady || !L || !map || !group) return;

    group.clearLayers();
    const selectedId = selectedZone ? zoneId(selectedZone) : '';
    let selectedLayer: LeafletNS.Layer | null = null;

    L.geoJSON(zoneGeoJsonCollection as GeoJsonObject, {
      style: (feature) => {
        const fid = String(feature?.properties?.zoneId || '');
        const cIdx = Number(feature?.properties?.colorIndex || 0);
        const pal = DISTRICT_PALETTE[cIdx % DISTRICT_PALETTE.length];
        const isSelected = Boolean(selectedId && fid === selectedId);
        return {
          fillColor: pal.fill,
          fillOpacity: isSelected ? 0.52 : 0.24,
          color: isSelected ? '#1D4ED8' : pal.stroke,
          weight: isSelected ? 3 : 1.25,
          opacity: isSelected ? 1 : 0.75,
        };
      },
      onEachFeature: (feature, layer) => {
        const fid = String(feature?.properties?.zoneId || '');
        const gn = String(feature?.properties?.gn_zone || '');
        const dist = String(feature?.properties?.district || '');
        const la = String(feature?.properties?.local_authority || '');

        if (selectedId && fid === selectedId) {
          selectedLayer = layer;
        }

        layer.bindPopup(
          `<div style="font-family:sans-serif;font-size:12px;color:#0F294A;min-width:170px">
            <div style="font-weight:800;font-size:13px;margin-bottom:2px">${gn}</div>
            <div style="color:#475569">${la}</div>
            <div style="color:#64748B;font-size:11px;margin-top:2px">District: <strong>${dist}</strong></div>
          </div>`,
        );

        layer.on('click', () => {
          const matched = zones.find(
            (z) => z.gn_zone === gn && z.district === dist && z.local_authority === la,
          );
          if (matched) onSelectZone(matched);
        });
      },
    }).addTo(group);

    if (selectedLayer && 'getBounds' in selectedLayer && typeof (selectedLayer as LeafletNS.Polygon).getBounds === 'function') {
      const b = (selectedLayer as LeafletNS.Polygon).getBounds();
      if (b.isValid()) {
        map.panTo(b.getCenter());
        if ((map.getZoom() || 10) < 12) map.setZoom(12);
      }
    }
  }, [mapReady, zoneGeoJsonCollection, selectedZone, zones, onSelectZone]);

  // Render blue monitoring station markers
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = markerGroupRef.current;
    if (!mapReady || !L || !map || !group) return;

    group.clearLayers();
    const bounds = L.latLngBounds([]);

    visibleStations.forEach((s) => {
      const lat = parseFloat(s.latitude);
      const lng = parseFloat(s.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      bounds.extend([lat, lng]);
      const level = parseFloat(s.current_water_level || '0').toFixed(2);
      const status = s.alert_status || 'NORMAL';

      const cm = L.circleMarker([lat, lng], {
        radius: 7,
        fillColor: '#2563EB',
        fillOpacity: 1,
        color: '#FFFFFF',
        weight: 2.5,
      }).addTo(group);

      cm.bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;color:#0F294A;min-width:170px">
          <div style="font-weight:800;font-size:13px">${s.name} <span style="color:#64748B">(S${s.id})</span></div>
          <div style="margin-top:4px">Water Level: <strong style="color:#2563EB">${level} m</strong></div>
          <div style="font-size:11px;color:#475569;margin-top:2px">Status: <strong>${status}</strong></div>
        </div>`,
      );
    });

    if (!selectedZone && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36] });
    }
  }, [mapReady, visibleStations, selectedZone]);

  const legendDistricts = districts.slice(0, 4);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3 flex flex-col">
      {/* Map Header & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <i className="fas fa-location-dot text-blue-600 text-base" />
          <h3 className="text-base font-extrabold text-[#0F294A]">GN Zone Map</h3>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 text-xs w-full sm:w-auto min-w-0">
          <select
            value={riverFilter}
            onChange={(e) => onRiverFilterChange(e.target.value)}
            className="w-full sm:w-auto min-w-0 max-w-full truncate bg-white border border-slate-200 rounded-xl px-3 min-h-[44px] sm:min-h-0 py-2 sm:py-1.5 text-base sm:text-xs font-semibold text-[#0F294A] focus:outline-none focus:border-blue-600"
          >
            <option value="all">River: All Rivers</option>
            {rivers.map((r) => (
              <option key={r.key} value={r.key}>
                River: {r.name}
              </option>
            ))}
          </select>

          <select
            value={districtFilter}
            onChange={(e) => onDistrictFilterChange(e.target.value)}
            className="w-full sm:w-auto min-w-0 max-w-full truncate bg-white border border-slate-200 rounded-xl px-3 min-h-[44px] sm:min-h-0 py-2 sm:py-1.5 text-base sm:text-xs font-semibold text-[#0F294A] focus:outline-none focus:border-blue-600"
          >
            <option value="">District: All Districts</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                District: {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Map Canvas */}
      <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 h-[440px]">
        {mapError ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center text-xs text-slate-600 space-y-2">
            <i className="fas fa-map-location-dot text-2xl text-blue-500" />
            <div className="font-semibold text-[#0F294A]">{mapError}</div>
          </div>
        ) : (
          <div ref={mapElRef} className="w-full h-full z-0" />
        )}

        {/* Map Legend Overlay */}
        <div className="absolute bottom-3 left-3 z-[500] bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3 py-2.5 shadow-md text-[11px] text-slate-700 space-y-1.5 pointer-events-none">
          <div className="flex items-center gap-2 font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600 border border-white shadow-xs inline-block" />
            <span>Station</span>
          </div>
          <div className="flex items-center gap-2 font-semibold">
            <span className="w-3.5 h-1 rounded-full bg-blue-600 inline-block" />
            <span>River Line</span>
          </div>
          {legendDistricts.map((d) => {
            const pal = DISTRICT_PALETTE[(districtColorMap.get(d) ?? 0) % DISTRICT_PALETTE.length];
            return (
              <div key={d} className="flex items-center gap-2">
                <span className={`w-3 h-2.5 rounded-xs border inline-block ${pal.swatch}`} />
                <span>GN Zone ({d})</span>
              </div>
            );
          })}
          <div className="flex items-center gap-2 pt-0.5 border-t border-slate-200">
            <span className="w-3 h-2.5 rounded-xs border border-slate-400 bg-white inline-block" />
            <span>GN Zone Boundary</span>
          </div>
        </div>
      </div>
    </div>
  );
}
