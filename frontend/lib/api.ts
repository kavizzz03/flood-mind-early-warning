import type {
  AdminDirectoryUser,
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
  WeatherProviderConfig,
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
  if (!res.ok) {
    let detail = `Request failed: ${res.status}`;
    try {
      const errJson = (await res.json()) as { detail?: string; message?: string; error?: string };
      const msg = errJson.detail || errJson.message || errJson.error;
      if (msg) detail = String(msg);
    } catch {
      // keep default status message
    }
    throw new Error(detail);
  }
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
  runPredictions: (
    riverKey = 'all',
    opts?: {
      send_alert_emails?: boolean;
      alert_email_scope?: 'all' | 'selected';
      alert_email_rivers?: string[];
    }
  ) =>
    send<MLRunResult>('POST', 'predictions/run', {
      river_key: riverKey,
      send_alert_emails: Boolean(opts?.send_alert_emails),
      alert_email_scope: opts?.alert_email_scope ?? 'all',
      alert_email_rivers: opts?.alert_email_rivers ?? [],
    }),
  predictionAccuracy: (river = '') =>
    get<PredictionAccuracyReport>(river ? `predictions/accuracy?river=${encodeURIComponent(river)}` : 'predictions/accuracy'),
  me: () => get<{ profile: Profile | null }>('auth'),
  auth: (
    action: 'register' | 'login' | 'google_login' | 'update' | 'delete' | 'logout',
    fields: Record<string, string> = {}
  ) => send<AuthResult>('POST', 'auth', { action, ...fields }),

  adminMe: () =>
    get<{ admin: AdminProfile | null; session_expires_at?: number | null; session_max_age_seconds?: number }>('admin/me'),
  adminCreateRiver: (payload: { key: string; name: string; name_si?: string; name_ta?: string; latitude?: number; longitude?: number }) =>
    send<RiverInfo>('POST', 'admin/rivers', payload),
  adminLogin: (username: string, password: string) =>
    send<{
      success: boolean;
      message: string;
      admin: AdminProfile | null;
      session_expires_at?: number | null;
      session_max_age_seconds?: number;
    }>('POST', 'admin/login', { username, password }),
  adminLogout: () => send<{ success: boolean }>('POST', 'admin/logout'),
  adminStats: () => get<AdminStats>('admin/stats'),
  adminGetScheduler: () => get<MLSchedulerStatus>('admin/ml-scheduler'),
  adminUpdateScheduler: (payload: {
    enabled: boolean;
    interval_key: string;
    river_key: string;
    include_landslide_sync?: boolean;
    auto_send_alert_emails?: boolean;
    alert_email_scope?: 'all' | 'selected';
    alert_email_rivers?: string[];
  }) =>
    send<MLSchedulerStatus>('POST', 'admin/ml-scheduler', payload),
  adminGetWeatherProvider: () => get<WeatherProviderConfig>('admin/weather-provider'),
  adminUpdateWeatherProvider: (payload: { provider: 'open-meteo' | 'google'; auto_fallback: boolean }) =>
    send<WeatherProviderConfig>('POST', 'admin/weather-provider', payload),
  adminSubscribers: () => get<Profile[]>('admin/subscribers'),
  adminAddSubscriber: (payload: Record<string, string>) =>
    send<{ success: boolean; message: string }>('POST', 'admin/subscribers', payload),
  adminUpdateSubscriber: (phone: string, payload: Record<string, string>) =>
    send<{ success: boolean; message: string }>('PUT', `admin/subscribers/${encodeURIComponent(phone)}`, payload),
  adminDeleteSubscriber: (phone: string) =>
    send<{ success: boolean; message: string }>('DELETE', `admin/subscribers/${encodeURIComponent(phone)}`),
  adminUsersDirectory: () => get<AdminDirectoryUser[]>('admin/users-directory'),
  adminCreateDirectoryUser: (payload: {
    target: 'both' | 'firestore' | 'firebase_auth';
    phone_number?: string;
    full_name: string;
    email: string;
    address?: string;
    river_key?: string;
    district?: string;
    local_authority?: string;
    gn_zone?: string;
    language?: string;
    password: string;
    email_verified?: boolean;
  }) => send<{ success: boolean; message: string; uid?: string; phone_number?: string }>('POST', 'admin/users-directory', payload),
  adminUpdateDirectoryUser: (payload: {
    target: 'both' | 'firestore' | 'firebase_auth';
    uid?: string;
    phone_number?: string;
    original_phone_number?: string;
    full_name?: string;
    email?: string;
    address?: string;
    river_key?: string;
    district?: string;
    local_authority?: string;
    gn_zone?: string;
    language?: string;
    password?: string;
    disabled?: boolean;
    email_verified?: boolean;
  }) => send<{ success: boolean; message: string }>('PUT', 'admin/users-directory', payload),
  adminDeleteDirectoryUser: (params: {
    phone_number?: string;
    uid?: string;
    scope?: 'both' | 'firestore' | 'firebase_auth';
  }) => {
    const qs = new URLSearchParams();
    if (params.phone_number) qs.set('phone_number', params.phone_number);
    if (params.uid) qs.set('uid', params.uid);
    if (params.scope) qs.set('scope', params.scope);
    return send<{ success: boolean; message: string }>('DELETE', `admin/users-directory?${qs.toString()}`);
  },
  adminBroadcast: (recipients: { email: string; name: string; language?: string }[], subject: string, body: string) =>
    send<{ success: boolean; sent?: number; failed?: number; message?: string; last_error?: string }>(
      'POST',
      'admin/broadcast',
      { recipients, subject, body },
    ),
  adminMailStatus: () =>
    get<{
      smtp_configured: boolean;
      mail_transport?: string;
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
  adminListLandslides: (params: {
    page?: number;
    page_size?: number;
    search?: string;
    district?: string;
    level?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.page_size) qs.set('page_size', String(params.page_size));
    if (params.search) qs.set('search', params.search);
    if (params.district) qs.set('district', params.district);
    if (params.level) qs.set('level', params.level);
    return get<{
      items: Array<{
        doc_id: string;
        title: string;
        published_date: string;
        published_time: string;
        published_iso: string;
        pdf_filename?: string;
        pdf_url?: string;
        is_active: boolean;
        source_type?: string;
        analyzed_at?: string;
        notes?: string;
        metadata?: {
          message_id?: string | null;
          update?: string | null;
          validity_period_raw?: string | null;
          special_attention_areas?: string | null;
        };
        summary?: {
          total_affected_districts: number;
          total_affected_dsds: number;
          level_3_red_count: number;
          level_2_amber_count: number;
          level_1_yellow_count: number;
        };
        districts?: Array<{
          district: string;
          level_1_yellow: Array<{ dsd: string; marker?: string; change_code?: string }>;
          level_2_amber: Array<{ dsd: string; marker?: string; change_code?: string }>;
          level_3_red: Array<{ dsd: string; marker?: string; change_code?: string }>;
        }>;
      }>;
      total: number;
      page: number;
      page_size: number;
      total_pages: number;
      available_districts: string[];
      summary: {
        total_reports: number;
        active_reports: number;
        latest_red: number;
        latest_amber: number;
        latest_yellow: number;
        latest_published?: string | null;
      };
    }>(`admin/landslides?${qs.toString()}`);
  },
  adminSyncLandslides: (limit = 5, only_new = true) =>
    send<{
      success: boolean;
      checked: number;
      newly_saved: number;
      skipped_existing: number;
      deleted_pdfs: number;
      errors: string[];
      synced_at: string;
    }>('POST', 'admin/landslides/sync', { limit, only_new }),
  adminCreateLandslide: (payload: Record<string, unknown>) =>
    send<{ success: boolean; item: unknown }>('POST', 'admin/landslides', payload),
  adminUpdateLandslide: (docId: string, payload: Record<string, unknown>) =>
    send<{ success: boolean; item: unknown }>('PUT', `admin/landslides/${encodeURIComponent(docId)}`, payload),
  adminDeleteLandslide: (docId: string) =>
    send<{ success: boolean; message: string }>('DELETE', `admin/landslides/${encodeURIComponent(docId)}`),
  publicLandslides: (page = 1, page_size = 15) =>
    get<{
      items: Array<{
        doc_id: string;
        title: string;
        published_date: string;
        published_time: string;
        published_iso: string;
        pdf_url?: string;
        is_active: boolean;
        source_type?: string;
        analyzed_at?: string;
        notes?: string;
        metadata?: {
          message_id?: string | null;
          update?: string | null;
          validity_period_raw?: string | null;
          issuing_authority?: string | null;
          special_attention_areas?: string | null;
        };
        summary?: {
          total_affected_districts: number;
          total_affected_dsds: number;
          level_3_red_count: number;
          level_2_amber_count: number;
          level_1_yellow_count: number;
        };
        districts?: Array<{
          district: string;
          level_1_yellow: Array<{ dsd: string; marker?: string; change_code?: string }>;
          level_2_amber: Array<{ dsd: string; marker?: string; change_code?: string }>;
          level_3_red: Array<{ dsd: string; marker?: string; change_code?: string }>;
        }>;
      }>;
      total: number;
      summary: {
        total_reports: number;
        active_reports: number;
        latest_red: number;
        latest_amber: number;
        latest_yellow: number;
        latest_published?: string | null;
      };
    }>(`landslides?page=${page}&page_size=${page_size}`),
};
