import type {
  AdminProfile,
  AdminStats,
  AuthResult,
  HistoryPoint,
  LandingData,
  MatrixStation,
  MLRunResult,
  MLSchedulerStatus,
  PredictionAccuracyReport,
  Profile,
  RiverInfo,
  StationInfo,
  StationPredictionNode,
  TranslationFeedbackItem,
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

async function send<T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, {
    method,
    credentials: 'include',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

export const api = {
  rivers: () => get<RiverInfo[]>('rivers'),
  landing: (river = '') => get<LandingData>(river ? `landing?river=${encodeURIComponent(river)}` : 'landing'),
  locations: (river = '') => get<Zone[]>(river ? `locations?river=${encodeURIComponent(river)}` : 'locations'),
  zoneData: (gn: string, river = '', district = '', localAuthority = '') => {
    const params = new URLSearchParams({ gn_zone: gn });
    if (river) params.set('river', river);
    if (district) params.set('district', district);
    if (localAuthority) params.set('local_authority', localAuthority);
    return get<ZoneData>(`zone-data?${params.toString()}`);
  },
  stationHistory: (id: number, opts?: { days?: number; end?: string }) => {
    const params = new URLSearchParams({ station_id: String(id) });
    if (opts?.days) params.set('days', String(opts.days));
    if (opts?.end) params.set('end', opts.end);
    return get<HistoryPoint[]>(`station-history?${params.toString()}`);
  },
  stations: (river = '') => get<StationInfo[]>(river ? `stations?river=${encodeURIComponent(river)}` : 'stations'),
  analyticsSeries: (range: string, stationId: number | string) =>
    get<{ labels: string[]; values: number[] }>(`analytics-series?range=${range}&station_id=${stationId}`),
  historicalMatrix: (range: string, river = '') =>
    get<MatrixStation[]>(`historical-matrix?range=${range}${river ? `&river=${encodeURIComponent(river)}` : ''}`),
  predictions: (river = '') =>
    get<StationPredictionNode[]>(river ? `predictions?river=${encodeURIComponent(river)}` : 'predictions'),
  runPredictions: (riverKey = 'all') =>
    send<MLRunResult>('POST', 'predictions/run', { river_key: riverKey }),
  predictionAccuracy: (river = '') =>
    get<PredictionAccuracyReport>(river ? `predictions/accuracy?river=${encodeURIComponent(river)}` : 'predictions/accuracy'),
  me: () => get<{ profile: Profile | null }>('auth'),
  auth: (
    action: 'register' | 'login' | 'google_login' | 'update' | 'delete' | 'logout',
    fields: Record<string, string> = {}
  ) => send<AuthResult>('POST', 'auth', { action, ...fields }),

  adminMe: () => get<{ admin: AdminProfile | null }>('admin/me'),
  adminCreateRiver: (payload: { key: string; name: string; name_si?: string; name_ta?: string; latitude?: number; longitude?: number }) =>
    send<RiverInfo>('POST', 'admin/rivers', payload),
  adminLogin: (username: string, password: string) =>
    send<{ success: boolean; message: string; admin: AdminProfile | null }>('POST', 'admin/login', { username, password }),
  adminLogout: () => send<{ success: boolean }>('POST', 'admin/logout'),
  adminStats: () => get<AdminStats>('admin/stats'),
  adminGetScheduler: () => get<MLSchedulerStatus>('admin/ml-scheduler'),
  adminUpdateScheduler: (payload: { enabled: boolean; interval_key: string; river_key: string }) =>
    send<MLSchedulerStatus>('POST', 'admin/ml-scheduler', payload),
  adminSubscribers: () => get<Profile[]>('admin/subscribers'),
  adminAddSubscriber: (payload: Record<string, string>) =>
    send<{ success: boolean; message: string }>('POST', 'admin/subscribers', payload),
  adminUpdateSubscriber: (phone: string, payload: Record<string, string>) =>
    send<{ success: boolean; message: string }>('PUT', `admin/subscribers/${encodeURIComponent(phone)}`, payload),
  adminDeleteSubscriber: (phone: string) =>
    send<{ success: boolean; message: string }>('DELETE', `admin/subscribers/${encodeURIComponent(phone)}`),
  adminBroadcast: (recipients: { email: string; name: string; language?: string }[], subject: string, body: string) =>
    send<{ success: boolean; sent?: number; failed?: number; message?: string; last_error?: string }>(
      'POST',
      'admin/broadcast',
      { recipients, subject, body },
    ),
  adminMailStatus: () =>
    get<{
      smtp_configured: boolean;
      smtp_host: string;
      smtp_port: number;
      smtp_user_masked: string;
      smtp_from_email: string;
      admin_email: string;
      active_alert_stations: number;
      alert_station_names: string[];
      affected_subscribers: number;
    }>('admin/mail-status'),
  adminMailTest: (to_email?: string) =>
    send<{ success: boolean; sent?: number; failed?: number; message?: string; last_error?: string }>(
      'POST',
      'admin/mail-test',
      to_email ? { to_email } : {},
    ),
  adminDispatchAlerts: (river_key?: string) =>
    send<{
      success: boolean;
      alert_stations?: number;
      affected_subscribers?: number;
      sent?: number;
      failed?: number;
      message?: string;
      last_error?: string;
    }>('POST', 'admin/alerts/dispatch', { river_key: river_key || '', notify_admin: true }),
  adminMailRecipients: () =>
    get<
      Array<{
        email: string;
        name: string;
        phone_number: string;
        river_key: string;
        district: string;
        local_authority: string;
        gn_zone: string;
        language: string;
        source: 'both' | 'firestore' | 'firebase_auth';
        uid: string;
        email_verified: boolean;
        disabled: boolean;
        providers: string[];
      }>
    >('admin/mail-recipients'),
  adminAuthMailAction: (
    email_or_uid: string,
    action: 'send_verification' | 'send_password_reset' | 'enable_user' | 'disable_user',
  ) =>
    send<{ success: boolean; message?: string; last_error?: string; sent?: number; disabled?: boolean }>(
      'POST',
      'admin/auth-mail-action',
      { email_or_uid, action },
    ),
  submitTranslationFeedback: (payload: {
    page_url: string;
    language: 'en' | 'si' | 'ta';
    original_text: string;
    suggested_text: string;
    message_key?: string;
  }) => send<TranslationFeedbackItem>('POST', 'translation-feedback', payload),
  adminListTranslationFeedback: (status?: string) =>
    get<TranslationFeedbackItem[]>(
      status ? `admin/translation-feedback?status=${encodeURIComponent(status)}` : 'admin/translation-feedback'
    ),
  adminUpdateTranslationFeedback: (
    id: string,
    payload: { status: 'pending' | 'approved' | 'rejected'; message_key?: string; suggested_text?: string }
  ) => send<TranslationFeedbackItem>('PATCH', `admin/translation-feedback/${encodeURIComponent(id)}`, payload),
};
