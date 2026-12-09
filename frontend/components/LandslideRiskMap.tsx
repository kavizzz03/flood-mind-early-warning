'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import 'leaflet/dist/leaflet.css';
import type * as LeafletNS from 'leaflet';
import type { GeoJsonObject, Feature, FeatureCollection } from 'geojson';
import { getRiverMapMeta } from '@/lib/rivers';
import { getDistrictHighestLevel, type PublicLandslideItem } from '@/lib/warnings';
import { formatDateTime } from '@/i18n/format';
import { getLocalizedDistrictName, getLocalizedGnZoneName } from '@/i18n/zones';

interface Props {
  bulletin: PublicLandslideItem | null;
  latestPastBulletin?: PublicLandslideItem | null;
  loading?: boolean;
  showSkeleton?: boolean;
  fetchError?: boolean;
  onSelectDistrict?: (district: string) => void;
  onViewDetails?: () => void;
  onRetry?: () => void;
}

type LevelFilter = 'all' | '3' | '2' | '1';
type WarningLevel = 1 | 2 | 3;
type MapSourceMode = 'active' | 'historical';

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

function buildMarkerIconUrl(fill: string): string {
  return (
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 32" width="28" height="25">
        <path d="M18 2 L34 29 Q35 31 32.8 31 L3.2 31 Q1 31 2 29 Z" fill="${fill}" stroke="#FFFFFF" stroke-width="2.4" stroke-linejoin="round"/>
        <rect x="16.5" y="10" width="3" height="10" rx="1.5" fill="#FFFFFF"/>
        <circle cx="18" cy="24.2" r="1.8" fill="#FFFFFF"/>
      </svg>`,
    )
  );
}

const MARKER_ICONS: Record<WarningLevel, string> = {
  3: buildMarkerIconUrl('#DC2626'),
  2: buildMarkerIconUrl('#D97706'),
  1: buildMarkerIconUrl('#CA8A04'),
};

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

const SRI_LANKA_CENTER: [number, number] = [7.87, 80.77];
const SRI_LANKA_DEFAULT_ZOOM = 7.5;

function normalizeDistrictKey(name: string): string {
  return name.toLowerCase().replace(/\s+district$/i, '').trim();
}

function normalizeDivisionKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function levelColor(level: WarningLevel): {
  fill: string;
  stroke: string;
  labelKey: 'mapLegendL3' | 'mapLegendL2' | 'mapLegendL1';
} {
  if (level === 3) return { fill: '#DC2626', stroke: '#991B1B', labelKey: 'mapLegendL3' };
  if (level === 2) return { fill: '#D97706', stroke: '#92400E', labelKey: 'mapLegendL2' };
  return { fill: '#EAB308', stroke: '#A16207', labelKey: 'mapLegendL1' };
}

function createTileLayer(
  L: typeof LeafletNS,
  mapType: 'roadmap' | 'satellite',
  useFallbackRoadmap: boolean,
): LeafletNS.TileLayer {
  if (mapType === 'satellite') {
    return L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 18,
      },
    );
  }
  if (useFallbackRoadmap) {
    return L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 18,
    });
  }
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 18,
  });
}

export default function LandslideRiskMap({
  bulletin,
  latestPastBulletin = null,
  loading = false,
  showSkeleton = false,
  fetchError = false,
  onSelectDistrict,
  onViewDetails,
  onRetry,
}: Props) {
  const locale = useLocale();
  const searchParams = useSearchParams();
  const t = useTranslations('landslides');
  const tTools = useTranslations('tools');

  const mapElRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof LeafletNS | null>(null);
  const mapRef = useRef<LeafletNS.Map | null>(null);
  const tileLayerRef = useRef<LeafletNS.TileLayer | null>(null);
  const appliedTileKeyRef = useRef<string>('');
  const riverLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const districtLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const divisionLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const markerLayerGroupRef = useRef<LeafletNS.LayerGroup | null>(null);
  const districtBoundsMapRef = useRef<Map<string, LeafletNS.LatLngBounds>>(new Map());
  const sriLankaBoundsRef = useRef<LeafletNS.LatLngBounds | null>(null);
  const initialFitDoneRef = useRef(false);

  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [selectedDist, setSelectedDist] = useState<string>('');
  const [expandedDist, setExpandedDist] = useState<string>('');
  const [sourceMode, setSourceMode] = useState<MapSourceMode>('active');

  // Demo mode is NEVER enabled by default in the public UI.
  // It is only activated when explicitly requested via ?demo=1 for verification.
  const demoAllowed = searchParams.get('demo') === '1';
  const [demoDismissed, setDemoDismissed] = useState(false);

  const [mapReady, setMapReady] = useState(false);
  const [tilesLoading, setTilesLoading] = useState(true);
  const [boundariesLoading, setBoundariesLoading] = useState(true);
  const [useFallbackTiles, setUseFallbackTiles] = useState(false);
  const [tileError, setTileError] = useState(false);
  const [mapError, setMapError] = useState('');
  const [boundaryReloadKey, setBoundaryReloadKey] = useState(0);

  const [districtsGeo, setDistrictsGeo] = useState<FeatureCollection | null>(null);
  const [dsdGeo, setDsdGeo] = useState<FeatureCollection | null>(null);

  const hasLiveDistricts = (bulletin?.districts?.length ?? 0) > 0;
  const hasHistoricalDistricts = (latestPastBulletin?.districts?.length ?? 0) > 0;
  const usingDemoData = !hasLiveDistricts && demoAllowed && !demoDismissed;
  const usingHistoricalData = !hasLiveDistricts && !usingDemoData && sourceMode === 'historical' && hasHistoricalDistricts;

  const displayedBulletin = usingHistoricalData ? latestPastBulletin : bulletin;

  const displayedUpdateTime = useMemo(() => {
    if (usingDemoData || !displayedBulletin) return '';
    return displayedBulletin.published_iso
      ? formatDateTime(displayedBulletin.published_iso, locale, true)
      : displayedBulletin.analyzed_at || '';
  }, [displayedBulletin, locale, usingDemoData]);

  const districtWarnings = useMemo<DistrictWarningSummary[]>(() => {
    const sourceDistricts = hasLiveDistricts
      ? bulletin?.districts ?? []
      : usingDemoData
        ? DEMO_DISTRICTS
        : usingHistoricalData
          ? latestPastBulletin?.districts ?? []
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
  }, [bulletin, hasLiveDistricts, latestPastBulletin, usingDemoData, usingHistoricalData]);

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
    return (
      districtWarnings.find(
        (d) => normalizeDistrictKey(d.district) === normalizeDistrictKey(selectedDist),
      ) ?? null
    );
  }, [districtWarnings, selectedDist]);

  // Attach tile layer with load/error tracking and automatic OSM-mirror fallback
  const attachTileLayer = useCallback(
    (L: typeof LeafletNS, map: LeafletNS.Map, nextMapType: 'roadmap' | 'satellite', fallback: boolean) => {
      const key = `${nextMapType}:${fallback ? 'fb' : 'primary'}`;
      if (appliedTileKeyRef.current === key && tileLayerRef.current) return;

      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
      }

      setTilesLoading(true);
      setTileError(false);

      let errorCount = 0;
      let loadedAny = false;

      const layer = createTileLayer(L, nextMapType, fallback);

      layer.on('loading', () => {
        setTilesLoading(true);
      });

      layer.on('tileload', () => {
        loadedAny = true;
        setTileError(false);
      });

      layer.on('load', () => {
        setTilesLoading(false);
      });

      layer.on('tileerror', () => {
        errorCount += 1;
        if (!loadedAny && errorCount >= 4) {
          if (nextMapType === 'roadmap' && !fallback) {
            setUseFallbackTiles(true);
          } else {
            setTilesLoading(false);
            setTileError(true);
          }
        }
      });

      layer.addTo(map);
      layer.bringToBack();
      tileLayerRef.current = layer;
      appliedTileKeyRef.current = key;
    },
    [],
  );

  // Load official Sri Lanka district boundaries (ADM2)
  useEffect(() => {
    let cancelled = false;
    fetch('/geo/sri-lanka-districts.geojson')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json: FeatureCollection) => {
        if (!cancelled && json) {
          setDistrictsGeo(json);
          setBoundariesLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBoundariesLoading(false);
          setMapError(t('mapErrorBoundaries'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [t, boundaryReloadKey]);

  const handleRetryBoundaries = useCallback(() => {
    setBoundariesLoading(true);
    setMapError('');
    setBoundaryReloadKey((k) => k + 1);
  }, []);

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

  // Initialize Leaflet map once + ResizeObserver to prevent blank/stale viewports
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    import('leaflet')
      .then((mod) => {
        if (cancelled || !mapElRef.current) return;
        const L = mod.default;
        leafletRef.current = L;

        const map = L.map(mapElRef.current, {
          center: SRI_LANKA_CENTER,
          zoom: SRI_LANKA_DEFAULT_ZOOM,
          zoomSnap: 0.5,
          minZoom: 7,
          maxZoom: 15,
          zoomControl: true,
        });

        attachTileLayer(L, map, mapType, useFallbackTiles);

        riverLayerGroupRef.current = L.layerGroup().addTo(map);
        districtLayerGroupRef.current = L.layerGroup().addTo(map);
        divisionLayerGroupRef.current = L.layerGroup().addTo(map);
        markerLayerGroupRef.current = L.layerGroup().addTo(map);

        mapRef.current = map;
        setMapReady(true);

        // Ensure Leaflet calculates exact container size after initial layout settles
        window.requestAnimationFrame(() => {
          if (!cancelled && mapRef.current) {
            mapRef.current.invalidateSize({ pan: false });
          }
        });

        if (typeof ResizeObserver !== 'undefined' && mapElRef.current) {
          resizeObserver = new ResizeObserver(() => {
            if (mapRef.current) {
              mapRef.current.invalidateSize({ pan: false });
            }
          });
          resizeObserver.observe(mapElRef.current);
        }
      })
      .catch(() => {
        if (!cancelled) setMapError(t('mapErrorInit'));
      });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        appliedTileKeyRef.current = '';
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch Map / Satellite tile layer only when mapType or fallback changes
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !L || !map) return;
    attachTileLayer(L, map, mapType, useFallbackTiles);
  }, [mapReady, mapType, useFallbackTiles, attachTileLayer]);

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
            color: '#0284C7',
            weight: 1.8,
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
      setExpandedDist(districtName);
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
    setExpandedDist('');
    const map = mapRef.current;
    if (map) {
      if (sriLankaBoundsRef.current) {
        map.fitBounds(sriLankaBoundsRef.current, { padding: [16, 16], maxZoom: 8 });
      } else {
        map.setView(SRI_LANKA_CENTER, SRI_LANKA_DEFAULT_ZOOM);
      }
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

    const iconsByLevel: Record<WarningLevel, LeafletNS.Icon> = {
      3: L.icon({
        iconUrl: MARKER_ICONS[3],
        iconSize: [26, 23],
        iconAnchor: [13, 12],
        popupAnchor: [0, -13],
      }),
      2: L.icon({
        iconUrl: MARKER_ICONS[2],
        iconSize: [26, 23],
        iconAnchor: [13, 12],
        popupAnchor: [0, -13],
      }),
      1: L.icon({
        iconUrl: MARKER_ICONS[1],
        iconSize: [26, 23],
        iconAnchor: [13, 12],
        popupAnchor: [0, -13],
      }),
    };

    const geoLayer = L.geoJSON(districtsGeo, {
      style: (feature?: Feature) => {
        const shapeName = String(feature?.properties?.shapeName || '');
        const key = normalizeDistrictKey(shapeName);
        const warning = warningByDistrictKey.get(key);
        const isSelected = Boolean(selectedDist) && normalizeDistrictKey(selectedDist) === key;

        if (!warning) {
          return {
            color: '#334155',
            weight: 1.3,
            opacity: 0.65,
            fillColor: '#FFFFFF',
            fillOpacity: 0.22,
          };
        }

        const c = levelColor(warning.level);
        return {
          color: isSelected ? '#0B2340' : c.stroke,
          weight: isSelected ? 3 : 1.8,
          opacity: 0.95,
          fillColor: c.fill,
          fillOpacity: isSelected ? 0.34 : 0.45,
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
            const sourceTag = usingDemoData
              ? t('mapSourceDemo')
              : usingHistoricalData
                ? t('mapSourceHistorical')
                : t('mapSourceOfficial');
            const popupHtml = `
              <div style="font-family:sans-serif;font-size:12px;color:#0B2340;min-width:200px">
                <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#64748B;margin-bottom:2px">${sourceTag}</div>
                <div style="font-weight:800;font-size:13px">${distHeading}</div>
                <div style="margin-top:3px">${t('mapPopupWarningLevel')} <strong style="color:${c.stroke}">${levelText}</strong></div>
                <div style="color:#475569;margin-top:2px">${t('mapPopupAffectedAreas', { count: warning.totalAreas })}</div>
                ${
                  sampleNames
                    ? `<div style="color:#64748B;font-size:11px;margin-top:4px">${sampleNames}${
                        warning.divisions.length > 5
                          ? ` ${t('mapPopupMoreAreas', { count: warning.divisions.length - 5 })}`
                          : ''
                      }</div>`
                    : ''
                }
                <div style="color:#087985;font-size:11px;font-weight:700;margin-top:5px">${t('mapPopupClickInspect')}</div>
              </div>
            `;

            layer.bindPopup(popupHtml);
            layer.on('click', () => handleSelectDistrict(warning.district));

            const marker = L.marker(center, {
              icon: iconsByLevel[warning.level],
              title: `${distHeading} (L${warning.level})`,
            }).addTo(markerGroup);
            marker.bindPopup(popupHtml);
            marker.on('click', () => handleSelectDistrict(warning.district));
          } else {
            layer.bindTooltip(getLocalizedDistrictName(shapeName, locale), { sticky: true });
            layer.on('mouseover', () => {
              if ('setStyle' in layer && typeof layer.setStyle === 'function') {
                layer.setStyle({ fillOpacity: 0.34, weight: 1.8 });
              }
            });
            layer.on('mouseout', () => {
              if ('setStyle' in layer && typeof layer.setStyle === 'function') {
                layer.setStyle({ fillOpacity: 0.22, weight: 1.3 });
              }
            });
          }
        }
      },
    });

    geoLayer.addTo(distGroup);

    const allBounds = geoLayer.getBounds();
    if (allBounds.isValid()) {
      sriLankaBoundsRef.current = allBounds;
      if (!initialFitDoneRef.current && !selectedDist) {
        initialFitDoneRef.current = true;
        map.fitBounds(allBounds, { padding: [16, 16], maxZoom: 8 });
      }
    }
  }, [
    mapReady,
    districtsGeo,
    warningByDistrictKey,
    selectedDist,
    handleSelectDistrict,
    locale,
    t,
    usingDemoData,
    usingHistoricalData,
  ]);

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

  const isMapLoading = !mapReady || boundariesLoading || tilesLoading;

  const sourceBadge = usingDemoData
    ? {
        label: t('mapSourceDemo'),
        cls: 'bg-amber-50 border-amber-300 text-amber-900',
      }
    : usingHistoricalData
      ? {
          label: t('mapSourceHistorical'),
          cls: 'bg-slate-100 border-slate-300 text-slate-700',
        }
      : hasLiveDistricts
        ? {
            label: t('mapSourceOfficial'),
            cls: 'bg-red-50 border-red-200 text-red-800',
          }
        : null;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-stretch">
      {/* Left: Landslide Risk Map Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5 flex flex-col min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#E8F4F4] text-[#087985] flex items-center justify-center shrink-0">
              <i className="fas fa-map-location-dot text-sm" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[#0B2340]">{t('mapTitle')}</h2>
              <p className="text-xs text-[#64748B] leading-snug">{t('mapSubtitle')}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedDist && (
              <button
                type="button"
                onClick={handleResetView}
                className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#0B2340] cursor-pointer transition"
              >
                {t('mapResetView')}
              </button>
            )}

            {/* Level Filters */}
            {districtWarnings.length > 0 && (
              <div className="inline-flex flex-wrap items-center gap-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-0.5 text-[11px] font-bold">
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
            )}

            {/* Map / Satellite Toggle */}
            <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setMapType('roadmap')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                  mapType === 'roadmap' ? 'bg-[#0E5A64] text-white' : 'text-[#475569] hover:text-[#0B2340]'
                }`}
              >
                {tTools('mapModeMap')}
              </button>
              <button
                type="button"
                onClick={() => setMapType('satellite')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
                  mapType === 'satellite' ? 'bg-[#0E5A64] text-white' : 'text-[#475569] hover:text-[#0B2340]'
                }`}
              >
                {tTools('mapModeSatellite')}
              </button>
            </div>
          </div>
        </div>

        {/* Map Viewport */}
        <div className="relative w-full rounded-xl overflow-hidden border border-[#CBD5E1] bg-[#E8EFF4] h-[380px] min-h-[380px] lg:h-[440px] lg:min-h-[440px]">
          {mapError ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="w-10 h-10 rounded-full bg-red-50 border border-red-200 text-[#DC2626] flex items-center justify-center">
                <i className="fas fa-triangle-exclamation text-sm" aria-hidden="true" />
              </div>
              <p className="text-xs font-semibold text-[#475569] max-w-xs">{mapError}</p>
              <button
                type="button"
                onClick={handleRetryBoundaries}
                className="px-3.5 py-1.5 rounded-lg bg-[#0E5A64] hover:bg-[#0B4A52] text-white text-xs font-bold cursor-pointer transition"
              >
                {t('mapRetry')}
              </button>
            </div>
          ) : (
            <div ref={mapElRef} className="w-full h-full min-h-[380px] lg:min-h-[440px] z-0" />
          )}

          {/* Subtle Non-Blocking Map Loading Indicator */}
          {!mapError && isMapLoading && (
            <div
              role="status"
              aria-live="polite"
              className="absolute top-3 right-3 z-[500] inline-flex items-center gap-2 rounded-full bg-white/95 backdrop-blur-xs border border-[#CBD5E1] px-3 py-1.5 shadow-sm text-[11px] font-semibold text-[#0B2340]"
            >
              <span
                className="w-2.5 h-2.5 rounded-full border-2 border-[#087985] border-t-transparent animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
              <span>{t('mapLoadingLayers')}</span>
            </div>
          )}

          {/* Subtle Tile Error Notice (boundaries still rendered) */}
          {!mapError && tileError && !isMapLoading && (
            <div className="absolute top-3 right-3 z-[500] max-w-[260px] rounded-xl bg-amber-50/95 border border-amber-300 px-3 py-2 shadow-sm text-[11px] text-amber-900 flex items-center gap-2">
              <i className="fas fa-circle-info text-amber-700 shrink-0" aria-hidden="true" />
              <span className="leading-snug">{t('mapTileError')}</span>
            </div>
          )}

          {/* Legend */}
          <div className="absolute bottom-2.5 left-2.5 z-[500] bg-white/95 backdrop-blur-xs border border-[#CBD5E1] rounded-xl px-3 py-2.5 shadow-sm text-[11px] text-[#334155] space-y-1.5 pointer-events-none">
            <div className="font-extrabold text-[#0B2340] border-b border-slate-200 pb-1">
              {t('mapLegendHeading')}
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs bg-[#DC2626] border border-[#991B1B] inline-block shrink-0" />
              <span>{t('mapLegendL3')}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs bg-[#D97706] border border-[#92400E] inline-block shrink-0" />
              <span>{t('mapLegendL2')}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-xs bg-[#EAB308] border border-[#A16207] inline-block shrink-0" />
              <span>{t('mapLegendL1')}</span>
            </div>
            <div className="flex items-center gap-2 pt-1 border-t border-slate-200">
              <span className="w-3.5 h-2.5 rounded-xs border border-[#334155] bg-white/70 inline-block shrink-0" />
              <span>{t('mapLegendBoundary')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Active Warnings Panel */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-3.5 min-w-0">
        <div className="space-y-3 min-w-0">
          {/* Panel Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-[#0B2340] flex items-center gap-2">
                <i
                  className={`fas ${
                    fetchError
                      ? 'fa-circle-exclamation text-[#DC2626]'
                      : hasLiveDistricts
                        ? 'fa-triangle-exclamation text-[#D97706]'
                        : 'fa-shield-halved text-[#087985]'
                  } text-sm shrink-0`}
                  aria-hidden="true"
                />
                <span>
                  {loading && showSkeleton
                    ? t('loadingInformation')
                    : t('mapActiveWarnings', { count: hasLiveDistricts || usingDemoData || usingHistoricalData ? districtWarnings.length : 0 })}
                </span>
              </h3>
            </div>

            {sourceBadge && !loading && (
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide shrink-0 ${sourceBadge.cls}`}
              >
                {sourceBadge.label}
              </span>
            )}
          </div>

          {/* Active vs Latest Archived switcher (only when no active 24h bulletin, not in error, and historical exists) */}
          {!loading && !fetchError && !hasLiveDistricts && !usingDemoData && hasHistoricalDistricts && (
            <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-[11px] font-bold w-full">
              <button
                type="button"
                onClick={() => {
                  setSourceMode('active');
                  setSelectedDist('');
                  setExpandedDist('');
                }}
                className={`flex-1 px-2.5 py-1.5 rounded-lg cursor-pointer transition ${
                  sourceMode === 'active'
                    ? 'bg-[#0E5A64] text-white shadow-2xs'
                    : 'text-[#475569] hover:text-[#0B2340]'
                }`}
              >
                {t('mapViewModeActive')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceMode('historical');
                  setSelectedDist('');
                  setExpandedDist('');
                }}
                className={`flex-1 px-2.5 py-1.5 rounded-lg cursor-pointer transition ${
                  sourceMode === 'historical'
                    ? 'bg-[#334155] text-white shadow-2xs'
                    : 'text-[#475569] hover:text-[#0B2340]'
                }`}
              >
                {t('mapViewModeHistorical')}
              </button>
            </div>
          )}

          {/* Explicit banner when viewing Sample/Demo data (?demo=1) */}
          {usingDemoData && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] text-amber-900 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <i className="fas fa-flask text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
                <span className="leading-snug font-medium">{t('mapDemoBanner')}</span>
              </div>
              <button
                type="button"
                onClick={() => setDemoDismissed(true)}
                className="text-[10px] font-bold underline shrink-0 cursor-pointer"
              >
                {t('mapDemoHide')}
              </button>
            </div>
          )}

          {/* Explicit banner when viewing Historical Archived bulletin */}
          {usingHistoricalData && (
            <div className="rounded-xl bg-slate-50 border border-slate-300 px-3 py-2 text-[11px] text-slate-700 flex items-start gap-2">
              <i className="fas fa-clock-rotate-left text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
              <span className="leading-snug">
                {t('mapHistoricalBanner', { time: displayedUpdateTime || '—' })}
              </span>
            </div>
          )}

          {/* Loading Skeleton Rows */}
          {loading && showSkeleton ? (
            <div className="space-y-2.5 pt-1" aria-busy="true" aria-label={t('loadingInformation')}>
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="rounded-xl border border-[#E2E8F0] p-3 flex items-center justify-between gap-3 animate-pulse motion-reduce:animate-none"
                >
                  <div className="space-y-2 flex-1">
                    <div className="h-3.5 w-32 rounded bg-slate-200" />
                    <div className="h-2.5 w-24 rounded bg-slate-100" />
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-5 w-8 rounded-md bg-slate-200" />
                    <div className="h-3.5 w-14 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : fetchError && !hasLiveDistricts && !usingDemoData ? (
            /* Error / Unavailable State (never green) */
            <div className="rounded-xl bg-[#FDF2F2] border border-[#FECACA] p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <i className="fas fa-triangle-exclamation text-[#DC2626] mt-0.5 shrink-0" aria-hidden="true" />
                <p className="text-xs text-[#991B1B] leading-relaxed">{t('mapUnavailablePanel')}</p>
              </div>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="px-3.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer transition"
                >
                  {t('retryFetch')}
                </button>
              )}
            </div>
          ) : districtWarnings.length === 0 ? (
            /* Empty / Clear 24h State */
            <div className="rounded-xl bg-[#F0F7F4] border border-[#B7DEC9] p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#14532D]">
                <i className="fas fa-circle-check text-[#0E5A64]" aria-hidden="true" />
                <span>{t('mapEmptyActiveTitle')}</span>
              </div>
              <p className="text-xs text-[#166534] leading-relaxed">{t('mapEmptyActiveBody')}</p>
            </div>
          ) : (
            /* District Warning List with Expandable GN/DS Details */
            <div className="space-y-2 max-h-[370px] overflow-y-auto pr-0.5">
              {districtWarnings.map((d) => {
                const isSelected =
                  Boolean(selectedDist) &&
                  normalizeDistrictKey(selectedDist) === normalizeDistrictKey(d.district);
                const isExpanded =
                  Boolean(expandedDist) &&
                  normalizeDistrictKey(expandedDist) === normalizeDistrictKey(d.district);

                const badgeCls =
                  d.level === 3
                    ? 'bg-[#DC2626] text-white'
                    : d.level === 2
                      ? 'bg-[#D97706] text-white'
                      : 'bg-[#EAB308] text-[#0B2340]';

                return (
                  <div
                    key={d.district}
                    className={`rounded-xl border transition ${
                      isSelected
                        ? 'border-[#087985] bg-[#F2FAFA] shadow-2xs'
                        : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => {
                        if (isExpanded) {
                          setExpandedDist('');
                        } else {
                          handleSelectDistrict(d.district);
                        }
                      }}
                      className="w-full p-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              d.level === 3
                                ? 'bg-[#DC2626]'
                                : d.level === 2
                                  ? 'bg-[#D97706]'
                                  : 'bg-[#EAB308]'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-xs sm:text-sm font-bold text-[#0B2340] truncate">
                            {t('districtCardSuffix', {
                              district: getLocalizedDistrictName(d.district, locale),
                            })}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-4 text-[11px] text-[#64748B]">
                          <span className="tabular-nums font-medium">
                            {t('mapGnAreasCount', { count: d.totalAreas })}
                          </span>
                          {displayedUpdateTime && (
                            <>
                              <span aria-hidden="true">&middot;</span>
                              <span className="truncate">{displayedUpdateTime}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${badgeCls}`}>
                          L{d.level}
                        </span>
                        <i
                          className={`fas fa-chevron-down text-[10px] text-[#64748B] transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="px-3 pb-3 pt-2 border-t border-[#E2E8F0] space-y-2 bg-white/80 rounded-b-xl">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                            {t('affectedDivisions')}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSelectDistrict(d.district)}
                            className="text-[11px] font-bold text-[#087985] hover:underline cursor-pointer"
                          >
                            {t('mapFocusOnMap')}
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                          {d.divisions.map((div) => {
                            const chipCls =
                              div.level === 3
                                ? 'bg-[#FDF2F2] border-[#FECACA] text-[#991B1B]'
                                : div.level === 2
                                  ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                                  : 'bg-[#FEFCE8] border-[#FEF08A] text-[#854D0E]';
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
                );
              })}
            </div>
          )}
        </div>

        {onViewDetails && hasLiveDistricts && (
          <div className="pt-2 border-t border-[#E2E8F0] text-right">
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
