export interface Zone { district: string; local_authority: string; gn_zone: string }

export interface StationInfo {
  id: number;
  name: string;
  latitude: string;
  longitude: string;
  minor_flood_m: string;
  major_flood_m: string;
  critical_flood_m: string;
  current_water_level: string;
  alert_status: string | null;
  recorded_at: string | null;
}

export interface ZoneCurrent {
  district: string; local_authority: string; gn_zone: string;
  station_id: number | null; station_name: string | null;
  scaled_depth_meters: string | null; rainfall: string | null;
  humidity: number | null; temperature: string | null; recorded_at: string | null;
  minor_flood_m: string; major_flood_m: string; critical_flood_m: string;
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
  district: string; local_authority: string; gn_zone: string;
}

export interface AuthResult {
  success: boolean; type: 'success' | 'error'; message: string; profile: Profile | null;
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
  station_metadata: { id: number; name: string; minor_flood_m: string; major_flood_m: string; critical_flood_m: string };
  timeline_logs: MatrixLog[];
}
