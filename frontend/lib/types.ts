export interface RiverInfo {
  id: number;
  key: string;
  name: string;
  name_si?: string | null;
  name_ta?: string | null;
  basin_code?: string | null;
  length_km?: number | null;
  catchment_km2?: number | null;
  latitude: number;
  longitude: number;
  is_active: boolean;
}

export interface Zone {
  district: string;
  ds_division?: string | null;
  local_authority: string;
  gn_zone: string;
  station_id?: number | null;
  river_key?: string;
}

export interface StationInfo {
  id: number;
  name: string;
  river_key?: string;
  tributary?: string | null;
  latitude: string;
  longitude: string;
  alert_flood_m?: string | null;
  minor_flood_m: string;
  major_flood_m: string;
  critical_flood_m: string;
  current_water_level: string;
  alert_status: string | null;
  recorded_at: string | null;
}

export interface ZoneCurrent {
  district: string;
  ds_division?: string | null;
  local_authority: string;
  gn_zone: string;
  station_id: number | null;
  station_name: string | null;
  scaled_depth_meters: string | null;
  alert_status?: string | null;
  rainfall: string | null;
  humidity: number | null;
  temperature: string | null;
  recorded_at: string | null;
  alert_flood_m?: string | null;
  minor_flood_m: string;
  major_flood_m: string;
  critical_flood_m: string;
}

export interface ForecastDay {
  forecast_date: string;
  expected_rainfall_mm: string | number;
  expected_temp_c: string | number;
  expected_humidity: string | number;
  is_predicted_fallback?: boolean;
}

export interface ZoneData { current: ZoneCurrent | null; forecast: ForecastDay[] }

export interface HistoryPoint { recorded_at: string; scaled_depth_meters: string }

export interface Profile {
  phone_number: string; full_name: string; email: string; address: string;
  river_key?: string;
  district: string; local_authority: string; gn_zone: string;
  language?: 'en' | 'si' | 'ta';
  auth_provider?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface AuthResult {
  success: boolean; type: 'success' | 'error'; message: string; profile: Profile | null;
  needs_registration?: boolean;
  google_prefill?: { full_name?: string; email?: string; google_uid?: string } | null;
}

export interface LandingData {
  station_name: string;
  current: { scaled_depth_meters: string | number; recorded_at: string };
  previous: { scaled_depth_meters: string | number; recorded_at: string } | null;
  forecast: { expected_rainfall_mm: string | number; expected_temp_c: string | number; expected_humidity: string | number; forecast_date: string };
}

export interface MatrixLog {
  recorded_at: string; scaled_depth_meters: string | null; rainfall: string | null;
  humidity: string | null; temperature: string | null;
}
export interface MatrixStation {
  station_metadata: { id: number; name: string; alert_flood_m?: string | null; minor_flood_m: string; major_flood_m: string; critical_flood_m: string };
  timeline_logs: MatrixLog[];
}

export interface StationCurrentTelemetry {
  scaled_depth_meters: number;
  raw_sensor_cm: number;
  alert_status: string;
  temperature: number | null;
  humidity: number | null;
  rainfall: number;
  recorded_at: string;
}

export interface FuturePredictionItem {
  prediction_date: string;
  prediction_day: number;
  predicted_water_level: number;
  predicted_rainfall: number;
  flood_status: string;
  model_name: string;
  generated_at: string;
}

export interface StationPredictionNode {
  id: number;
  name: string;
  latitude: string;
  longitude: string;
  alert_flood_m?: number | null;
  minor_flood_m: number;
  major_flood_m: number;
  critical_flood_m: number;
  current: StationCurrentTelemetry;
  predictions: FuturePredictionItem[];
}

export interface AdminProfile {
  id: number;
  username: string;
  full_name: string;
  email: string;
}

export interface AdminStats {
  total_subscribers: number;
  total_stations: number;
  active_alerts: number;
  critical_alerts: number;
  total_predictions: number;
  total_logs: number;
}

export interface MLAlertMailSummary {
  enabled: boolean;
  scope: 'all' | 'selected' | string;
  rivers: string[];
  risk_stations: number;
  risk_station_names: string[];
  matched_subscribers: number;
  sent: number;
  failed: number;
  message: string;
}

export interface MLRunResult {
  success: boolean;
  river_key: string;
  stations_processed: number;
  predictions_generated: number;
  generated_at: string;
  timezone: string;
  alert_mail?: MLAlertMailSummary | null;
}

export interface MLSchedulerLogItem {
  executed_at: string;
  river_key: string;
  trigger: string;
  predictions_generated: number;
  status: string;
}

export interface MLSchedulerStatus {
  enabled: boolean;
  interval_key: string;
  interval_label: string;
  interval_minutes: number;
  river_key: string;
  include_landslide_sync?: boolean;
  auto_send_alert_emails?: boolean;
  alert_email_scope?: 'all' | 'selected' | string;
  alert_email_rivers?: string[];
  last_alert_mail?: MLAlertMailSummary | null;
  timezone: string;
  current_sl_time: string;
  last_run_at: string | null;
  next_run_at: string | null;
  last_run_status: string | null;
  last_predictions_generated: number;
  history: MLSchedulerLogItem[];
}

export interface StationAccuracyItem {
  station_id: number;
  station_name: string;
  station_slug: string;
  river_key: string;
  actual_level_m: number;
  actual_recorded_at: string;
  actual_status: string;
  predicted_level_m: number;
  prediction_target_date: string;
  prediction_day: number;
  predicted_status: string;
  abs_error_m: number;
  live_accuracy_pct: number;
  validation_accuracy_pct: number;
  mae_m: number;
  rmse_m: number;
  r2_score: number;
  status_match: boolean;
  model_name: string;
}

export interface PredictionAccuracyReport {
  river_key: string;
  include_landslide_sync?: boolean;
  timezone: string;
  evaluated_at: string;
  model_trained_at: string | null;
  overall_live_accuracy_pct: number;
  overall_validation_accuracy_pct: number;
  kelani_accuracy_pct: number;
  kalu_accuracy_pct: number;
  nilwala_accuracy_pct?: number;
  mahaweli_accuracy_pct?: number;
  stations_evaluated: number;
  stations: StationAccuracyItem[];
}

export interface TranslationFeedbackItem {
  id: string;
  page_url: string;
  language: 'en' | 'si' | 'ta';
  original_text: string;
  suggested_text: string;
  message_key?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  reviewed_at?: string | null;
}

export interface WeatherProviderConfig {
  provider: 'open-meteo' | 'google';
  auto_fallback: boolean;
  google_key_configured: boolean;
  updated_at: string | null;
  last_used_provider: string | null;
  last_fallback_reason: string | null;
}

export interface AdminDirectoryUser {
  id: string;
  source: 'both' | 'firestore' | 'firebase_auth';
  uid: string;
  phone_number: string;
  full_name: string;
  email: string;
  address: string;
  river_key: string;
  district: string;
  local_authority: string;
  gn_zone: string;
  language: string;
  auth_provider: string;
  providers: string[];
  email_verified: boolean;
  disabled: boolean;
  created_at: string;
  updated_at: string;
  last_sign_in_at: string;
}

