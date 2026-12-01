import type {
  AdminProfile,
  AdminStats,
  AuthResult,
  HistoryPoint,
  LandingData,
  MatrixStation,
  Profile,
  RiverInfo,
  StationInfo,
  StationPredictionNode,
  Zone,
  ZoneData,
} from './types';

// All calls go through Next.js rewrite (/api/* -> Python FastAPI + Firebase Firestore) so session cookies stay same-origin.
const BASE = '/api';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, { cache: 'no-store', credentials: 'include' });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

async function send<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, {
    method,
    credentials: 'include',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

export const api = {
  rivers: () => get<RiverInfo[]>('rivers'),
  landing: (river = '') => get<LandingData>(river ? `landing?river=${encodeURIComponent(river)}` : 'landing'),
  locations: (river = '') => get<Zone[]>(river ? `locations?river=${encodeURIComponent(river)}` : 'locations'),
  zoneData: (gn: string, river = '') =>
    get<ZoneData>(`zone-data?gn_zone=${encodeURIComponent(gn)}${river ? `&river=${encodeURIComponent(river)}` : ''}`),
  stationHistory: (id: number) => get<HistoryPoint[]>(`station-history?station_id=${id}`),
  stations: (river = '') => get<StationInfo[]>(river ? `stations?river=${encodeURIComponent(river)}` : 'stations'),
  analyticsSeries: (range: string, stationId: number | string) =>
    get<{ labels: string[]; values: number[] }>(`analytics-series?range=${range}&station_id=${stationId}`),
  historicalMatrix: (range: string, river = '') =>
    get<MatrixStation[]>(`historical-matrix?range=${range}${river ? `&river=${encodeURIComponent(river)}` : ''}`),
  predictions: (river = '') =>
    get<StationPredictionNode[]>(river ? `predictions?river=${encodeURIComponent(river)}` : 'predictions'),
  runPredictions: () => send<{ success: boolean; predictions_generated: number; generated_at: string }>('POST', 'predictions/run'),
  me: () => get<{ profile: Profile | null }>('auth'),
  auth: (action: 'register' | 'login' | 'update' | 'delete' | 'logout', fields: Record<string, string> = {}) =>
    send<AuthResult>('POST', 'auth', { action, ...fields }),

  adminMe: () => get<{ admin: AdminProfile | null }>('admin/me'),
  adminCreateRiver: (payload: { key: string; name: string; name_si?: string; name_ta?: string; latitude?: number; longitude?: number }) =>
    send<RiverInfo>('POST', 'admin/rivers', payload),
  adminLogin: (username: string, password: string) =>
    send<{ success: boolean; message: string; admin: AdminProfile | null }>('POST', 'admin/login', { username, password }),
  adminLogout: () => send<{ success: boolean }>('POST', 'admin/logout'),
  adminStats: () => get<AdminStats>('admin/stats'),
  adminSubscribers: () => get<Profile[]>('admin/subscribers'),
  adminAddSubscriber: (payload: Record<string, string>) =>
    send<{ success: boolean; message: string }>('POST', 'admin/subscribers', payload),
  adminUpdateSubscriber: (phone: string, payload: Record<string, string>) =>
    send<{ success: boolean; message: string }>('PUT', `admin/subscribers/${encodeURIComponent(phone)}`, payload),
  adminDeleteSubscriber: (phone: string) =>
    send<{ success: boolean; message: string }>('DELETE', `admin/subscribers/${encodeURIComponent(phone)}`),
  adminBroadcast: (recipients: { email: string; name: string }[], subject: string, body: string) =>
    send<{ success: boolean; sent?: number; failed?: number; message?: string; last_error?: string }>(
      'POST',
      'admin/broadcast',
      { recipients, subject, body },
    ),
};
