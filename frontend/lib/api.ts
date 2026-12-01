import type {
  AuthResult, HistoryPoint, LandingData, MatrixStation, Profile, StationInfo, Zone, ZoneData,
} from './types';

// All calls go through the Next.js rewrite (/php/* -> PHP backend/api/*) so session cookies stay same-origin.
const BASE = '/php';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, { cache: 'no-store', credentials: 'include' });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

export const api = {
  landing: () => get<LandingData>('landing.php'),
  locations: () => get<Zone[]>('locations.php'),
  zoneData: (gn: string) => get<ZoneData>(`zone_data.php?gn_zone=${encodeURIComponent(gn)}`),
  stationHistory: (id: number) => get<HistoryPoint[]>(`station_history.php?station_id=${id}`),
  stations: () => get<StationInfo[]>('stations.php'),
  analyticsSeries: (range: string, stationId: number | string) =>
    get<{ labels: string[]; values: number[] }>(`analytics_series.php?range=${range}&station_id=${stationId}`),
  historicalMatrix: (range: string) => get<MatrixStation[]>(`historical_matrix.php?range=${range}`),
  me: () => get<{ profile: Profile | null }>('auth.php'),
  auth: (action: 'register' | 'login' | 'update' | 'delete' | 'logout', fields: Record<string, string> = {}) =>
    post<AuthResult>('auth.php', { action, ...fields }),
};
