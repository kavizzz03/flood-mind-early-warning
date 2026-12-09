export interface RiverMapMeta {
  id: string;
  name: string;
  names: { en: string; si: string; ta: string };
  geojsonUrl: string;
  basinGeojsonUrl: string;
  basinAreaKm2?: number;
  fallbackCenter: { lat: number; lng: number };
  fallbackZoom: number;
}

export const RIVERS_MAP_META: Record<string, RiverMapMeta> = {
  mahaweli: {
    id: 'mahaweli',
    name: 'Mahaweli River',
    names: { en: 'Mahaweli River', si: 'මහවැලි ගඟ', ta: 'மகாவலி கங்கை' },
    geojsonUrl: '/rivers/mahaweli.geojson',
    basinGeojsonUrl: '/basins/mahaweli.geojson',
    fallbackCenter: { lat: 7.2906, lng: 80.6337 },
    fallbackZoom: 9,
  },
  kelani: {
    id: 'kelani',
    name: 'Kelani River',
    names: { en: 'Kelani River', si: 'කැලණි ගඟ', ta: 'களனி கங்கை' },
    geojsonUrl: '/rivers/kelani.geojson',
    basinGeojsonUrl: '/basins/kelani.geojson',
    fallbackCenter: { lat: 6.9481, lng: 80.15 },
    fallbackZoom: 10,
  },
  kalu: {
    id: 'kalu',
    name: 'Kalu River',
    names: { en: 'Kalu River', si: 'කළු ගඟ', ta: 'களு கங்கை' },
    geojsonUrl: '/rivers/kalu.geojson',
    basinGeojsonUrl: '/basins/kalu.geojson',
    fallbackCenter: { lat: 6.64, lng: 80.22 },
    fallbackZoom: 10,
  },
  nilwala: {
    id: 'nilwala',
    name: 'Nilwala River',
    names: { en: 'Nilwala River', si: 'නිල්වලා ගඟ', ta: 'நில்வளா கங்கை' },
    geojsonUrl: '/rivers/nilwala.geojson',
    basinGeojsonUrl: '/basins/nilwala.geojson',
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
  const label = fallbackName || key;
  return {
    id: key,
    name: label,
    names: { en: label, si: label, ta: label },
    geojsonUrl: `/rivers/${encodeURIComponent(key)}.geojson`,
    basinGeojsonUrl: `/basins/${encodeURIComponent(key)}.geojson`,
    fallbackCenter: {
      lat: typeof fallbackLat === 'number' && Number.isFinite(fallbackLat) ? fallbackLat : 6.9481,
      lng: typeof fallbackLon === 'number' && Number.isFinite(fallbackLon) ? fallbackLon : 79.96,
    },
    fallbackZoom: 10,
  };
}
