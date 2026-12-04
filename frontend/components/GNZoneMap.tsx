'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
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

let mapsLoaderPromise: Promise<google.maps.MapsLibrary> | null = null;
const riverGeoJsonCache = new Map<string, object | null>();

function loadGoogleMapsOnce(apiKey: string): Promise<google.maps.MapsLibrary> {
  if (!mapsLoaderPromise) {
    setOptions({ key: apiKey, v: 'weekly' });
    mapsLoaderPromise = importLibrary('maps');
  }
  return mapsLoaderPromise;
}

function zoneId(z: Zone): string {
  return `${z.district}::${z.local_authority}::${z.gn_zone}`;
}

/**
 * Generate a deterministic GeoJSON Polygon boundary around a zone's linked station
 * so each GN Zone has a distinct clickable boundary on the Google Map.
 */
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
  const mapRef = useRef<google.maps.Map | null>(null);
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  const stationMarkersRef = useRef<google.maps.Marker[]>([]);
  const riverLayerRef = useRef<google.maps.Data | null>(null);
  const zoneLayerRef = useRef<google.maps.Data | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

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

      // Cap per-station polygons to keep map responsive when "All Rivers" is selected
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

  // Initialize Google Map once
  useEffect(() => {
    if (!apiKey) {
      setMapError('Google Maps API key (NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) is not configured.');
      return;
    }
    if (!mapElRef.current || mapRef.current) return;

    let cancelled = false;
    loadGoogleMapsOnce(apiKey)
      .then((mapsLib) => {
        if (cancelled || !mapElRef.current) return;
        const map = new mapsLib.Map(mapElRef.current, {
          center: { lat: 6.9481, lng: 79.96 },
          zoom: 11,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
          styles: [
            { featureType: 'poi', stylers: [{ visibility: 'off' }] },
          ],
        });

        mapRef.current = map;
        infoWindowRef.current = new google.maps.InfoWindow();
        riverLayerRef.current = new google.maps.Data({ map });
        zoneLayerRef.current = new google.maps.Data({ map });

        setMapReady(true);
      })
      .catch(() => {
        if (!cancelled) setMapError('Could not load Google Maps JavaScript API.');
      });

    return () => {
      cancelled = true;
    };
  }, [apiKey]);

  // Render blue river lines
  useEffect(() => {
    const map = mapRef.current;
    const riverLayer = riverLayerRef.current;
    if (!mapReady || !map || !riverLayer) return;

    riverLayer.forEach((f) => riverLayer.remove(f));
    riverLayer.setStyle({
      strokeColor: '#2563EB',
      strokeWeight: 3.5,
      strokeOpacity: 0.9,
      clickable: false,
      zIndex: 3,
    });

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
          geo = res.ok ? ((await res.json()) as object) : null;
        } catch {
          geo = null;
        }
        riverGeoJsonCache.set(meta.geojsonUrl, geo ?? null);
      }
      if (geo && riverLayerRef.current) {
        riverLayerRef.current.addGeoJson(geo);
      }
    });
  }, [mapReady, riverFilter, rivers]);

  // Render colored GN Zone polygons + handle click & highlight
  useEffect(() => {
    const map = mapRef.current;
    const zoneLayer = zoneLayerRef.current;
    const infoWindow = infoWindowRef.current;
    if (!mapReady || !map || !zoneLayer) return;

    zoneLayer.forEach((f) => zoneLayer.remove(f));
    zoneLayer.addGeoJson(zoneGeoJsonCollection);

    const selectedId = selectedZone ? zoneId(selectedZone) : '';

    zoneLayer.setStyle((feature) => {
      const fid = String(feature.getProperty('zoneId') || '');
      const cIdx = Number(feature.getProperty('colorIndex') || 0);
      const pal = DISTRICT_PALETTE[cIdx % DISTRICT_PALETTE.length];
      const isSelected = Boolean(selectedId && fid === selectedId);
      return {
        fillColor: pal.fill,
        fillOpacity: isSelected ? 0.52 : 0.24,
        strokeColor: isSelected ? '#1D4ED8' : pal.stroke,
        strokeWeight: isSelected ? 3 : 1.25,
        strokeOpacity: isSelected ? 1 : 0.75,
        zIndex: isSelected ? 10 : 1,
        clickable: true,
      };
    });

    const clickListener = zoneLayer.addListener('click', (event: google.maps.Data.MouseEvent) => {
      const f = event.feature;
      const gn = String(f.getProperty('gn_zone') || '');
      const dist = String(f.getProperty('district') || '');
      const la = String(f.getProperty('local_authority') || '');
      const matched = zones.find(
        (z) => z.gn_zone === gn && z.district === dist && z.local_authority === la,
      );
      if (matched) onSelectZone(matched);

      if (infoWindow && event.latLng) {
        infoWindow.setContent(
          `<div style="font-family:sans-serif;font-size:12px;color:#0F294A;min-width:170px">
            <div style="font-weight:800;font-size:13px;margin-bottom:2px">${gn}</div>
            <div style="color:#475569">${la}</div>
            <div style="color:#64748B;font-size:11px;margin-top:2px">District: <strong>${dist}</strong></div>
          </div>`,
        );
        infoWindow.setPosition(event.latLng);
        infoWindow.open(map);
      }
    });

    // Pan to selected GN Zone if present
    if (selectedId) {
      let targetFeature: google.maps.Data.Feature | null = null;
      zoneLayer.forEach((f) => {
        if (String(f.getProperty('zoneId') || '') === selectedId) targetFeature = f;
      });
      if (targetFeature) {
        const bounds = new google.maps.LatLngBounds();
        (targetFeature as google.maps.Data.Feature).getGeometry()?.forEachLatLng((ll) => bounds.extend(ll));
        if (!bounds.isEmpty()) {
          map.panTo(bounds.getCenter());
          if ((map.getZoom() || 10) < 12) map.setZoom(12);
        }
      }
    }

    return () => {
      google.maps.event.removeListener(clickListener);
    };
  }, [mapReady, zoneGeoJsonCollection, selectedZone, zones, onSelectZone]);

  // Render blue monitoring station markers
  useEffect(() => {
    const map = mapRef.current;
    const infoWindow = infoWindowRef.current;
    if (!mapReady || !map) return;

    stationMarkersRef.current.forEach((m) => m.setMap(null));
    stationMarkersRef.current = [];

    const bounds = new google.maps.LatLngBounds();

    visibleStations.forEach((s) => {
      const lat = parseFloat(s.latitude);
      const lng = parseFloat(s.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const pos = { lat, lng };
      bounds.extend(pos);

      const marker = new google.maps.Marker({
        position: pos,
        map,
        title: `${s.name} (S${s.id})`,
        zIndex: 20,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 7,
          fillColor: '#2563EB',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
        },
      });

      marker.addListener('click', () => {
        if (!infoWindow) return;
        const level = parseFloat(s.current_water_level || '0').toFixed(2);
        const status = s.alert_status || 'NORMAL';
        infoWindow.setContent(
          `<div style="font-family:sans-serif;font-size:12px;color:#0F294A;min-width:170px">
            <div style="font-weight:800;font-size:13px">${s.name} <span style="color:#64748B">(S${s.id})</span></div>
            <div style="margin-top:4px">Water Level: <strong style="color:#2563EB">${level} m</strong></div>
            <div style="font-size:11px;color:#475569;margin-top:2px">Status: <strong>${status}</strong></div>
          </div>`,
        );
        infoWindow.open(map, marker);
      });

      stationMarkersRef.current.push(marker);
    });

    if (!selectedZone && !bounds.isEmpty()) {
      map.fitBounds(bounds, 48);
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

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={riverFilter}
            onChange={(e) => onRiverFilterChange(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-[#0F294A] focus:outline-none focus:border-blue-600"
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
            className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-[#0F294A] focus:outline-none focus:border-blue-600"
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
          <div ref={mapElRef} className="w-full h-full" />
        )}

        {/* Map Legend Overlay */}
        <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3 py-2.5 shadow-md text-[11px] text-slate-700 space-y-1.5 pointer-events-none">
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
