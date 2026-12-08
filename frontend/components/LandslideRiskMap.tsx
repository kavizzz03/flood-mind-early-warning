'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import 'leaflet/dist/leaflet.css';
import type * as LeafletNS from 'leaflet';
import type { GeoJsonObject, Feature, FeatureCollection } from 'geojson';
import { getRiverMapMeta } from '@/lib/rivers';
import { getDistrictHighestLevel, type PublicLandslideItem } from '@/lib/warnings';
import { getLocalizedDistrictName, getLocalizedGnZoneName } from '@/i18n/zones';

interface Props {
  bulletin: PublicLandslideItem | null;
  onSelectDistrict?: (district: string) => void;
  onViewDetails?: () => void;
}

type LevelFilter = 'all' | '3' | '2' | '1';
type WarningLevel = 1 | 2 | 3;

interface DivisionWarning {
  dsd: string;
  level: WarningLevel;
}

interface DistrictWarningSummary {
  district: string;
  level: WarningLevel;
  totalAreas: number;
  l3Count: number;
  l2Count: number;
  l1Count: number;
  divisions: DivisionWarning[];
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

const DEMO_DISTRICTS: NonNullable<PublicLandslideItem['districts']> = [
  {
    district: 'Kandy',
    level_3_red: [
      { dsd: 'Udapalatha' },
      { dsd: 'Pasbage Korale' },
      { dsd: 'Ganga Ihala Korale' },
      { dsd: 'Yatinuwara' },
      { dsd: 'Udunuwara' },
      { dsd: 'Pathadumbara' },
      { dsd: 'Kundasale' },
      { dsd: 'Medadumbara' },
      { dsd: 'Minipe' },
      { dsd: 'Harispattuwa' },
    ],
    level_2_amber: [],
    level_1_yellow: [],
  },
  {
    district: 'Nuwara Eliya',
    level_3_red: [
      { dsd: 'Ambagamuwa' },
      { dsd: 'Walapane' },
      { dsd: 'Hanguranketha' },
      { dsd: 'Kotmale' },
      { dsd: 'Nuwara Eliya' },
    ],
    level_2_amber: [
      { dsd: 'Kothmale West' },
      { dsd: 'Nildandahinna' },
      { dsd: 'Mathurata' },
    ],
    level_1_yellow: [],
  },
  {
    district: 'Matale',
    level_3_red: [
      { dsd: 'Rattota' },
      { dsd: 'Ukuwela' },
      { dsd: 'Laggala-Pallegama' },
      { dsd: 'Wilgamuwa' },
    ],
    level_2_amber: [],
    level_1_yellow: [],
  },
  {
    district: 'Badulla',
    level_3_red: [],
    level_2_amber: [
      { dsd: 'Haldummulla' },
      { dsd: 'Passara' },
      { dsd: 'Ella' },
      { dsd: 'Badulla' },
      { dsd: 'Hali-Ela' },
      { dsd: 'Uva Paranagama' },
      { dsd: 'Bandarawela' },
    ],
    level_1_yellow: [],
  },
  {
    district: 'Kegalle',
    level_3_red: [],
    level_2_amber: [
      { dsd: 'Aranayake' },
      { dsd: 'Bulathkohupitiya' },
      { dsd: 'Yatiyantota' },
      { dsd: 'Dehiowita' },
      { dsd: 'Deraniyagala' },
    ],
    level_1_yellow: [],
  },
  {
    district: 'Kurunegala',
    level_3_red: [],
    level_2_amber: [],
    level_1_yellow: [
      { dsd: 'Rideegama' },
      { dsd: 'Mawathagama' },
      { dsd: 'Mallawapitiya' },
      { dsd: 'Polgahawela' },
      { dsd: 'Alawwa' },
      { dsd: 'Narammala' },
      { dsd: 'Weerambugedara' },
      { dsd: 'Ibbagamuwa' },
      { dsd: 'Kurunegala' },
      { dsd: 'Maspotha' },
      { dsd: 'Pannala' },
    ],
  },
];

function normalizeDistrictKey(name: string): string {
  return name.toLowerCase().replace(/\s+district$/i, '').trim();
}

function normalizeDivisionKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function levelColor(level: WarningLevel): { fill: string; stroke: string; labelKey: 'mapLegendL3' | 'mapLegendL2' | 'mapLegendL1' } {
  if (level === 3) return { fill: '#EF4444', stroke: '#B91C1C', labelKey: 'mapLegendL3' };
  if (level === 2) return { fill: '#F97316', stroke: '#C2410C', labelKey: 'mapLegendL2' };
  return { fill: '#FACC15', stroke: '#A16207', labelKey: 'mapLegendL1' };
}

export default function LandslideRiskMap({ bulletin, onSelectDistrict, onViewDetails }: Props) {
  const locale = useLocale();
  const t = useTranslations('landslides');
  const tTools = useTranslations('tools');
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof LeafletNS | null>(null);
  const mapRef = useRef<LeafletNS.Map | null>(null);
  const tileLayerRef = useRef<LeafletNS.TileLayer | null>(null);
  const riverLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const districtLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const divisionLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const markerLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const districtBoundsMapRef = useRef<Map<string, LeafletNS.LatLngBounds>>(new Map());

  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [selectedDist, setSelectedDist] = useState<string>('');
  const [showDemo, setShowDemo] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');

  const [districtsGeo, setDistrictsGeo] = useState<FeatureCollection | null>(null);
  const [dsdGeo, setDsdGeo] = useState<FeatureCollection | null>(null);

  const hasLiveDistricts = (bulletin?.districts?.length ?? 0) > 0;
  const usingDemoData = !hasLiveDistricts && showDemo;

  const districtWarnings = useMemo<DistrictWarningSummary[]>(() => {
    const sourceDistricts = hasLiveDistricts
      ? bulletin?.districts ?? []
      : showDemo
      ? DEMO_DISTRICTS
      : [];

    const rows = sourceDistricts.map((d) => {
      const rawLevel = getDistrictHighestLevel(d);
      const level: WarningLevel = rawLevel === 'red' ? 3 : rawLevel === 'amber' ? 2 : 1;
      const l3 = d.level_3_red ?? [];
      const l2 = d.level_2_amber ?? [];
      const l1 = d.level_1_yellow ?? [];
      const divisions: DivisionWarning[] = [
        ...l3.map((a) => ({ dsd: a.dsd, level: 3 as const })),
        ...l2.map((a) => ({ dsd: a.dsd, level: 2 as const })),
        ...l1.map((a) => ({ dsd: a.dsd, level: 1 as const })),
      ];
      return {
        district: d.district,
        level,
        totalAreas: divisions.length,
        l3Count: l3.length,
        l2Count: l2.length,
        l1Count: l1.length,
        divisions,
      };
    });
    return rows.sort((a, b) => b.level - a.level || b.totalAreas - a.totalAreas);
  }, [bulletin, hasLiveDistricts, showDemo]);

  const filteredDistricts = useMemo(() => {
    if (levelFilter === 'all') return districtWarnings;
    const target = Number(levelFilter);
    return districtWarnings.filter((d) => d.level === target);
  }, [districtWarnings, levelFilter]);

  const warningByDistrictKey = useMemo(() => {
    const map = new Map<string, DistrictWarningSummary>();
    for (const d of filteredDistricts) {
      map.set(normalizeDistrictKey(d.district), d);
    }
    return map;
  }, [filteredDistricts]);

  const selectedWarning = useMemo(() => {
    if (!selectedDist) return null;
    return districtWarnings.find(
      (d) => normalizeDistrictKey(d.district) === normalizeDistrictKey(selectedDist),
    ) ?? null;
  }, [districtWarnings, selectedDist]);

  // Load official Sri Lanka district boundaries (ADM2)
  useEffect(() => {
    let cancelled = false;
    fetch('/geo/sri-lanka-districts.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: FeatureCollection | null) => {
        if (!cancelled && json) setDistrictsGeo(json);
      })
      .catch(() => {
        if (!cancelled) setMapError(t('mapErrorBoundaries'));
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  // Lazily load official Sri Lanka DS/GN division boundaries (ADM3) when a district is selected
  useEffect(() => {
    if (!selectedDist || dsdGeo) return;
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
  }, [selectedDist, dsdGeo]);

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
          center: [7.25, 80.65],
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
        riverLayerGroupRef.current = L.layerGroup().addTo(map);
        districtLayerGroupRef.current = L.layerGroup().addTo(map);
        divisionLayerGroupRef.current = L.layerGroup().addTo(map);
        markerLayerGroupRef.current = L.layerGroup().addTo(map);

        mapRef.current = map;
        setMapReady(true);
      })
      .catch(() => {
        if (!cancelled) setMapError(t('mapErrorInit'));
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

  // Layer 0: Subtle Sri Lanka river lines for geographic context
  useEffect(() => {
    const L = leafletRef.current;
    const group = riverLayerGroupRef.current;
    if (!mapReady || !L || !group) return;

    group.clearLayers();
    ['kelani', 'kalu', 'mahaweli', 'nilwala'].forEach(async (rk) => {
      try {
        const meta = getRiverMapMeta(rk);
        const res = await fetch(meta.geojsonUrl);
        if (!res.ok) return;
        const geo = (await res.json()) as GeoJsonObject;
        if (!riverLayerGroupRef.current) return;
        L.geoJSON(geo, {
          style: {
            color: '#2563EB',
            weight: 2,
            opacity: 0.45,
          },
          interactive: false,
        }).addTo(riverLayerGroupRef.current);
      } catch {
        /* ignore */
      }
    });
  }, [mapReady]);

  const handleSelectDistrict = useCallback(
    (districtName: string) => {
      setSelectedDist(districtName);
      onSelectDistrict?.(districtName);
      const map = mapRef.current;
      const bounds = districtBoundsMapRef.current.get(normalizeDistrictKey(districtName));
      if (map && bounds) {
        map.fitBounds(bounds, { padding: [32, 32], maxZoom: 11 });
      }
    },
    [onSelectDistrict],
  );

  const handleResetView = useCallback(() => {
    setSelectedDist('');
    const map = mapRef.current;
    if (map) {
      map.setView([7.25, 80.65], 8);
    }
  }, []);

  // Layers 1, 2, 4: Official District Boundaries + Risk Overlay + Warning Markers
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const distGroup = districtLayerGroupRef.current;
    const markerGroup = markerLayerGroupRef.current;
    if (!mapReady || !L || !map || !distGroup || !markerGroup || !districtsGeo) return;

    distGroup.clearLayers();
    markerGroup.clearLayers();
    districtBoundsMapRef.current.clear();

    const warningIcon = L.icon({
      iconUrl: LANDSLIDE_TRIANGLE_ICON_URL,
      iconSize: [28, 25],
      iconAnchor: [14, 13],
      popupAnchor: [0, -14],
    });

    const geoLayer = L.geoJSON(districtsGeo, {
      style: (feature?: Feature) => {
        const shapeName = String(feature?.properties?.shapeName || '');
        const key = normalizeDistrictKey(shapeName);
        const warning = warningByDistrictKey.get(key);
        const isSelected = selectedDist && normalizeDistrictKey(selectedDist) === key;

        if (!warning) {
          return {
            color: '#64748B',
            weight: 1.1,
            opacity: 0.55,
            dashArray: '4 3',
            fillColor: '#F8FAFC',
            fillOpacity: 0.08,
          };
        }

        const c = levelColor(warning.level);
        return {
          color: isSelected ? '#0B2340' : c.stroke,
          weight: isSelected ? 3 : 1.8,
          opacity: 0.95,
          fillColor: c.fill,
          fillOpacity: isSelected ? 0.28 : 0.42,
        };
      },
      onEachFeature: (feature, layer) => {
        const shapeName = String(feature?.properties?.shapeName || '');
        const key = normalizeDistrictKey(shapeName);
        const warning = warningByDistrictKey.get(key);

        if ('getBounds' in layer && typeof layer.getBounds === 'function') {
          const bounds = layer.getBounds();
          districtBoundsMapRef.current.set(key, bounds);

          if (warning) {
            const center = bounds.getCenter();
            const c = levelColor(warning.level);
            const localizedDist = getLocalizedDistrictName(warning.district, locale);
            const distHeading = t('districtCardSuffix', { district: localizedDist });
            const levelText = t(c.labelKey);
            const sampleNames = warning.divisions
              .slice(0, 5)
              .map((d) => getLocalizedGnZoneName(d.dsd, locale))
              .join(', ');
            const popupHtml = `
              <div style="font-family:sans-serif;font-size:12px;color:#0B2340;min-width:200px">
                <div style="font-weight:800;font-size:13px">${distHeading}</div>
                <div style="margin-top:3px">${t('mapPopupWarningLevel')} <strong>${levelText}</strong></div>
                <div style="color:#475569;margin-top:2px">${t('mapPopupAffectedAreas', { count: warning.totalAreas })}</div>
                ${
                  sampleNames
                    ? `<div style="color:#64748B;font-size:11px;margin-top:4px">${sampleNames}${
                        warning.divisions.length > 5 ? ` ${t('mapPopupMoreAreas', { count: warning.divisions.length - 5 })}` : ''
                      }</div>`
                    : ''
                }
                <div style="color:#087985;font-size:11px;font-weight:700;margin-top:5px">${t('mapPopupClickInspect')}</div>
              </div>
            `;

            layer.bindPopup(popupHtml);
            layer.on('click', () => handleSelectDistrict(warning.district));

            const marker = L.marker(center, {
              icon: warningIcon,
              title: `${distHeading} (L${warning.level})`,
            }).addTo(markerGroup);
            marker.bindPopup(popupHtml);
            marker.on('click', () => handleSelectDistrict(warning.district));
          } else {
            layer.bindTooltip(getLocalizedDistrictName(shapeName, locale), { sticky: true });
          }
        }
      },
    });

    geoLayer.addTo(distGroup);
  }, [mapReady, districtsGeo, warningByDistrictKey, selectedDist, handleSelectDistrict, locale, t]);

  // Layer 3: Affected GN / DS Division polygons when a district is selected
  useEffect(() => {
    const L = leafletRef.current;
    const divGroup = divisionLayerGroupRef.current;
    if (!mapReady || !L || !divGroup) return;

    divGroup.clearLayers();
    if (!selectedWarning || !dsdGeo) return;

    const districtKey = normalizeDistrictKey(selectedWarning.district);
    const districtBounds = districtBoundsMapRef.current.get(districtKey);
    if (!districtBounds) return;

    const divLevelByKey = new Map<string, DivisionWarning>();
    for (const d of selectedWarning.divisions) {
      divLevelByKey.set(normalizeDivisionKey(d.dsd), d);
    }

    const matchedFeatures: Array<{ feature: Feature; div: DivisionWarning }> = [];
    for (const f of dsdGeo.features) {
      const shapeName = String(f.properties?.shapeName || '');
      const normShape = normalizeDivisionKey(shapeName);
      if (!normShape) continue;

      // Check geographic containment inside selected district bounds first
      const tempLayer = L.geoJSON(f);
      const center = tempLayer.getBounds().getCenter();
      if (!districtBounds.pad(0.05).contains(center)) continue;

      let matched = divLevelByKey.get(normShape);
      if (!matched) {
        for (const [k, v] of divLevelByKey.entries()) {
          if (normShape.includes(k) || k.includes(normShape)) {
            matched = v;
            break;
          }
        }
      }
      if (matched) {
        matchedFeatures.push({ feature: f, div: matched });
      }
    }

    matchedFeatures.forEach(({ feature, div }) => {
      const c = levelColor(div.level);
      const shapeName = String(feature.properties?.shapeName || div.dsd);
      const layer = L.geoJSON(feature, {
        style: {
          color: '#0B2340',
          weight: 2,
          opacity: 0.95,
          fillColor: c.fill,
          fillOpacity: 0.62,
        },
      });
      const localizedDist = getLocalizedDistrictName(selectedWarning.district, locale);
      const localizedDivName = getLocalizedGnZoneName(shapeName, locale);
      layer.bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;color:#0B2340">
          <div style="font-weight:800">${localizedDivName}</div>
          <div style="color:#475569;font-size:11px">${t('districtCardSuffix', { district: localizedDist })}</div>
          <div style="margin-top:3px;font-weight:700;color:${c.stroke}">${t(c.labelKey)}</div>
        </div>`,
      );
      layer.bindTooltip(`${localizedDivName} (L${div.level})`, { sticky: true });
      layer.addTo(divGroup);
    });
  }, [mapReady, dsdGeo, selectedWarning, locale, t]);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-stretch">
      {/* Left: Landslide Risk Map Card */}
      <div className="bg-white border border-[#E6E1D6] rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E8F4F4] text-[#087985] flex items-center justify-center shrink-0">
              <i className="fas fa-map-location-dot text-sm" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0B2340]">{t('mapTitle')}</h2>
              <p className="text-xs text-[#64748B]">
                {t('mapSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedDist && (
              <button
                type="button"
                onClick={handleResetView}
                className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#0B2340] cursor-pointer transition"
              >
                {t('mapResetView')}
              </button>
            )}

            {/* Level Filters */}
            <div className="inline-flex flex-wrap items-center gap-1 bg-[#FAF8F4] border border-[#E6E1D6] rounded-xl p-1 text-[11px] font-bold">
              {[
                { key: 'all' as const, label: t('mapFilterAll'), activeCls: 'bg-[#0E5A64] text-white' },
                { key: '3' as const, label: t('mapFilterL3'), activeCls: 'bg-[#DC2626] text-white' },
                { key: '2' as const, label: t('mapFilterL2'), activeCls: 'bg-[#D97706] text-white' },
                { key: '1' as const, label: t('mapFilterL1'), activeCls: 'bg-[#CA8A04] text-white' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setLevelFilter(opt.key)}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                    levelFilter === opt.key ? opt.activeCls : 'text-[#475569] hover:text-[#0B2340]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Map / Satellite Toggle */}
            <div className="inline-flex rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setMapType('roadmap')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                  mapType === 'roadmap' ? 'bg-[#0E5A64] text-white' : 'text-[#475569]'
                }`}
              >
                {tTools('mapModeMap')}
              </button>
              <button
                type="button"
                onClick={() => setMapType('satellite')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                  mapType === 'satellite' ? 'bg-[#0E5A64] text-white' : 'text-[#475569]'
                }`}
              >
                {tTools('mapModeSatellite')}
              </button>
            </div>
          </div>
        </div>

        {/* Map Viewport */}
        <div className="relative w-full rounded-xl overflow-hidden border border-[#E6E1D6] bg-slate-100 h-[380px] min-h-[380px] lg:h-[430px] lg:min-h-[430px]">
          {mapError ? (
            <div className="h-full flex items-center justify-center p-6 text-center text-xs text-[#64748B]">
              {mapError}
            </div>
          ) : (
            <div ref={mapElRef} className="w-full h-full min-h-[380px] lg:min-h-[430px] z-0" />
          )}

          {/* Legend */}
          <div className="absolute bottom-2.5 left-2.5 z-[500] bg-white/95 backdrop-blur-xs border border-[#E6E1D6] rounded-xl px-3 py-2.5 shadow-md text-[11px] text-[#334155] space-y-1.5 pointer-events-none">
            <div className="font-extrabold text-[#0B2340] border-b border-slate-200 pb-1">
              {t('mapLegendHeading')}
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs bg-red-500 border border-red-700 inline-block" />
              <span>{t('mapLegendL3')}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs bg-orange-400 border border-orange-600 inline-block" />
              <span>{t('mapLegendL2')}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs bg-yellow-300 border border-yellow-600 inline-block" />
              <span>{t('mapLegendL1')}</span>
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-slate-200">
              <span className="w-3.5 h-2.5 rounded-xs border border-dashed border-slate-500 inline-block" />
              <span>{t('mapLegendBoundary')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Active Warnings List + Selected District GN/DS Divisions */}
      <div className="bg-white border border-[#E6E1D6] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3.5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-[#0B2340] flex items-center gap-2">
              <i className="fas fa-triangle-exclamation text-[#D97706] text-sm" aria-hidden="true" />
              <span>{t('mapActiveWarnings', { count: districtWarnings.length })}</span>
            </h3>
            {!hasLiveDistricts && (
              <button
                type="button"
                onClick={() => setShowDemo((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                  usingDemoData
                    ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
                title={t('mapDemoToggleTitle')}
              >
                {usingDemoData ? t('mapDemoHide') : t('mapDemoShow')}
              </button>
            )}
          </div>

          {districtWarnings.length === 0 ? (
            <div className="rounded-xl bg-[#F0F7F4] border border-[#B7DEC9] p-4 text-xs text-[#166534]">
              {t('mapNoActiveDistricts')}
            </div>
          ) : (
            <div className="divide-y divide-[#EFECE4]">
              {districtWarnings.map((d) => {
                const isSelected =
                  selectedDist && normalizeDistrictKey(selectedDist) === normalizeDistrictKey(d.district);
                const badgeCls =
                  d.level === 3
                    ? 'bg-[#DC2626] text-white'
                    : d.level === 2
                    ? 'bg-[#F59E0B] text-white'
                    : 'bg-[#EAB308] text-[#0B2340]';

                return (
                  <button
                    key={d.district}
                    type="button"
                    onClick={() => handleSelectDistrict(d.district)}
                    className={`w-full py-2.5 px-2.5 -mx-2.5 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer transition ${
                      isSelected ? 'bg-[#E8F4F4]' : 'hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <i className="fas fa-location-dot text-[#087985] text-xs shrink-0" aria-hidden="true" />
                      <span className="text-xs sm:text-sm font-bold text-[#0B2340] truncate">
                        {t('districtCardSuffix', { district: getLocalizedDistrictName(d.district, locale) })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${badgeCls}`}>
                        L{d.level}
                      </span>
                      <span className="text-xs text-[#64748B] font-medium tabular-nums">
                        {t('mapGnAreasCount', { count: d.totalAreas })}
                      </span>
                      <i className="fas fa-chevron-right text-[10px] text-[#94A3B8]" aria-hidden="true" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Layer 3 Detail Strip: Affected GN/DS Divisions for Selected District */}
          {selectedWarning && (
            <div className="rounded-xl bg-[#FAF8F4] border border-[#E6E1D6] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#0B2340]">
                  {t('mapSelectedAffected', { district: getLocalizedDistrictName(selectedWarning.district, locale) })}
                </span>
                <span className="text-[10px] font-bold text-[#087985]">
                  {t('mapAreasCount', { count: selectedWarning.divisions.length })}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {selectedWarning.divisions.map((div) => {
                  const chipCls =
                    div.level === 3
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : div.level === 2
                      ? 'bg-orange-50 border-orange-200 text-orange-800'
                      : 'bg-yellow-50 border-yellow-200 text-yellow-800';
                  return (
                    <span
                      key={`${div.level}-${div.dsd}`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${chipCls}`}
                    >
                      <span>{getLocalizedGnZoneName(div.dsd, locale)}</span>
                      <span className="font-black">L{div.level}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {onViewDetails && (
          <div className="pt-2 border-t border-[#EFECE4] text-right">
            <button
              type="button"
              onClick={onViewDetails}
              className="text-xs font-bold text-[#087985] hover:underline cursor-pointer"
            >
              {t('mapViewDistrictDetails')}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
