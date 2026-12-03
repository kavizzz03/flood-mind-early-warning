export interface RiverMapMeta {
  id: string;
  name: string;
  geojsonUrl: string;
  fallbackCenter: { lat: number; lng: number };
  fallbackZoom: number;
}

export const RIVERS_MAP_META: Record<string, RiverMapMeta> = {
  mahaweli: {
    id: 'mahaweli',
    name: 'Mahaweli River',
    geojsonUrl: '/rivers/mahaweli.geojson',
    fallbackCenter: { lat: 7.2906, lng: 80.6337 },
    fallbackZoom: 9,
  },
  kelani: {
    id: 'kelani',
    name: 'Kelani River',
    geojsonUrl: '/rivers/kelani.geojson',
    fallbackCenter: { lat: 6.9481, lng: 80.15 },
    fallbackZoom: 10,
  },
  kalu: {
    id: 'kalu',
    name: 'Kalu River',
    geojsonUrl: '/rivers/kalu.geojson',
    fallbackCenter: { lat: 6.64, lng: 80.22 },
    fallbackZoom: 10,
  },
  nilwala: {
    id: 'nilwala',
    name: 'Nilwala River',
    geojsonUrl: '/rivers/nilwala.geojson',
    fallbackCenter: { lat: 6.08, lng: 80.54 },
    fallbackZoom: 10,
  },
};

export function getRiverMapMeta(
  riverId: string,
  fallbackName?: string,
  fallbackLat?: number,
  fallbackLon?: number
): RiverMapMeta {
  const key = riverId.toLowerCase();
  const existing = RIVERS_MAP_META[key];
  if (existing) return existing;
  return {
    id: key,
    name: fallbackName || key,
    geojsonUrl: `/rivers/${encodeURIComponent(key)}.geojson`,
    fallbackCenter: {
      lat: typeof fallbackLat === 'number' && Number.isFinite(fallbackLat) ? fallbackLat : 6.9481,
      lng: typeof fallbackLon === 'number' && Number.isFinite(fallbackLon) ? fallbackLon : 79.96,
    },
    fallbackZoom: 10,
  };
}
