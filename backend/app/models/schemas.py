"""Pydantic response and request models aligned with frontend/lib/types.ts."""

from typing import Dict, List, Literal, Optional, Union
from pydantic import BaseModel, Field


class RiverOut(BaseModel):
    id: int
    key: str
    name: str
    name_si: Optional[str] = None
    name_ta: Optional[str] = None
    basin_code: Optional[str] = None
    length_km: Optional[float] = None
    catchment_km2: Optional[float] = None
    latitude: float
    longitude: float
    is_active: bool = True


class RiverCreateIn(BaseModel):
    key: str
    name: str
    name_si: str = ""
    name_ta: str = ""
    basin_code: str = ""
    latitude: float = 6.9481
    longitude: float = 79.96


class ZoneOut(BaseModel):
    district: str
    ds_division: Optional[str] = None
    local_authority: str
    gn_zone: str
    station_id: Optional[int] = None
    river_key: str = "kelani"


class StationInfoOut(BaseModel):
    id: int
    name: str
    river_key: str = "kelani"
    tributary: Optional[str] = None
    latitude: str
    longitude: str
    alert_flood_m: Optional[str] = None
    minor_flood_m: str
    major_flood_m: str
    critical_flood_m: str
    current_water_level: str
    alert_status: Optional[str] = None
    recorded_at: Optional[str] = None


class ZoneCurrentOut(BaseModel):
    district: str
    ds_division: Optional[str] = None
    local_authority: str
    gn_zone: str
    station_id: Optional[int] = None
    station_name: Optional[str] = None
    scaled_depth_meters: Optional[str] = None
    alert_status: Optional[str] = None
    rainfall: Optional[str] = None
    humidity: Optional[int] = None
    temperature: Optional[str] = None
    recorded_at: Optional[str] = None
    alert_flood_m: Optional[str] = None
    minor_flood_m: str
    major_flood_m: str
    critical_flood_m: str


class ForecastDayOut(BaseModel):
    forecast_date: str
    expected_rainfall_mm: Union[str, float]
    expected_temp_c: Union[str, float]
    expected_humidity: Union[str, int]
    is_predicted_fallback: Optional[bool] = None


class ZoneDataOut(BaseModel):
    current: Optional[ZoneCurrentOut] = None
    forecast: List[ForecastDayOut] = Field(default_factory=list)


class HistoryPointOut(BaseModel):
    recorded_at: str
    scaled_depth_meters: str


class AnalyticsSeriesOut(BaseModel):
    labels: List[str]
    values: List[float]


class ProfileOut(BaseModel):
    phone_number: str
    full_name: str
    email: str
    address: str
    river_key: str = "kelani"
    district: str
    local_authority: str
    gn_zone: str
    language: str = "en"
    auth_provider: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class AuthResultOut(BaseModel):
    success: bool
    type: str
    message: str
    profile: Optional[ProfileOut] = None
    needs_registration: bool = False
    google_prefill: Optional[Dict[str, str]] = None


class AuthMeOut(BaseModel):
    profile: Optional[ProfileOut] = None


class AuthActionIn(BaseModel):
    action: str
    phone_number: str = ""
    password: str = ""
    full_name: str = ""
    email: str = ""
    address: str = ""
    river_key: str = ""
    district: str = ""
    local_authority: str = ""
    gn_zone: str = ""
    language: str = "en"
    google_id_token: str = ""


class LandingCurrentOut(BaseModel):
    scaled_depth_meters: Union[str, float]
    recorded_at: str


class LandingForecastOut(BaseModel):
    expected_rainfall_mm: Union[str, float]
    expected_temp_c: Union[str, float]
    expected_humidity: Union[str, int]
    forecast_date: str


class LandingDataOut(BaseModel):
    station_name: str
    current: LandingCurrentOut
    previous: Optional[LandingCurrentOut] = None
    forecast: LandingForecastOut


class MatrixLogOut(BaseModel):
    recorded_at: str
    scaled_depth_meters: Optional[str] = None
    rainfall: Optional[str] = None
    humidity: Optional[str] = None
    temperature: Optional[str] = None


class MatrixStationMetaOut(BaseModel):
    id: int
    name: str
    alert_flood_m: Optional[str] = None
    minor_flood_m: str
    major_flood_m: str
    critical_flood_m: str


class MatrixStationOut(BaseModel):
    station_metadata: MatrixStationMetaOut
    timeline_logs: List[MatrixLogOut]


class SensorReadingIn(BaseModel):
    station_id: int
    raw_sensor_cm: float
    scaled_depth_meters: float
    alert_status: Optional[str] = None
    temperature: Optional[float] = None
    humidity: Optional[int] = None
    rainfall: Optional[float] = None
    recorded_at: Optional[str] = None


# ---- Future Predictions (replaces get_dashboard_data.php) ----
class StationCurrentTelemetryOut(BaseModel):
    scaled_depth_meters: float
    raw_sensor_cm: float
    alert_status: str
    temperature: Optional[float] = None
    humidity: Optional[int] = None
    rainfall: float
    recorded_at: str


class FuturePredictionItemOut(BaseModel):
    prediction_date: str
    prediction_day: int
    predicted_water_level: float
    predicted_rainfall: float
    flood_status: str
    model_name: str
    generated_at: str


class StationPredictionNodeOut(BaseModel):
    id: int
    name: str
    latitude: str
    longitude: str
    alert_flood_m: Optional[float] = None
    minor_flood_m: float
    major_flood_m: float
    critical_flood_m: float
    current: StationCurrentTelemetryOut
    predictions: List[FuturePredictionItemOut]


# ---- Admin Portal (replaces admin/*.php & user_operations.php & send_broadcast.php) ----
class AdminProfileOut(BaseModel):
    id: int
    username: str
    full_name: str
    email: str


class AdminMeOut(BaseModel):
    admin: Optional[AdminProfileOut] = None
    session_expires_at: Optional[int] = None
    session_max_age_seconds: int = 21600


class AdminLoginIn(BaseModel):
    username: str
    password: str


class AdminAuthResultOut(BaseModel):
    success: bool
    message: str
    admin: Optional[AdminProfileOut] = None
    session_expires_at: Optional[int] = None
    session_max_age_seconds: int = 21600


class AdminStatsOut(BaseModel):
    total_subscribers: int
    total_stations: int
    active_alerts: int
    critical_alerts: int
    total_predictions: int
    total_logs: int


class WeatherProviderConfigIn(BaseModel):
    provider: Literal["open-meteo", "google"] = "open-meteo"
    auto_fallback: bool = True


class WeatherProviderConfigOut(BaseModel):
    provider: Literal["open-meteo", "google"] = "open-meteo"
    auto_fallback: bool = True
    google_key_configured: bool = False
    updated_at: Optional[str] = None
    last_used_provider: Optional[str] = None
    last_fallback_reason: Optional[str] = None


class AdminSubscriberIn(BaseModel):
    phone_number: str
    full_name: str
    email: str
    address: str = ""
    river_key: str = ""
    district: str
    local_authority: str
    gn_zone: str
    language: str = "en"
    password: str = ""


class AdminDirectoryUserIn(BaseModel):
    target: Literal["both", "firestore", "firebase_auth"] = "both"
    uid: str = ""
    phone_number: str = ""
    original_phone_number: str = ""
    full_name: str = ""
    email: str = ""
    address: str = ""
    river_key: str = ""
    district: str = ""
    local_authority: str = ""
    gn_zone: str = ""
    language: str = "en"
    password: str = ""
    disabled: Optional[bool] = None
    email_verified: Optional[bool] = None


class AdminDirectoryUserOut(BaseModel):
    id: str
    source: Literal["both", "firestore", "firebase_auth"]
    uid: str = ""
    phone_number: str = ""
    full_name: str = ""
    email: str = ""
    address: str = ""
    river_key: str = ""
    district: str = ""
    local_authority: str = ""
    gn_zone: str = ""
    language: str = "en"
    auth_provider: str = ""
    providers: List[str] = Field(default_factory=list)
    email_verified: bool = False
    disabled: bool = False
    created_at: str = ""
    updated_at: str = ""
    last_sign_in_at: str = ""


class BroadcastRecipientIn(BaseModel):
    email: str
    name: str = "Subscriber"
    language: str = "en"


class BroadcastIn(BaseModel):
    recipients: List[BroadcastRecipientIn]
    subject: str = ""
    body: str = ""
    severity: Optional[str] = None
    station_name: Optional[str] = None
    water_level_m: Optional[float] = None
    threshold_m: Optional[float] = None


class MLAlertMailSummaryOut(BaseModel):
    enabled: bool = False
    scope: str = "all"
    rivers: List[str] = Field(default_factory=list)
    risk_stations: int = 0
    risk_station_names: List[str] = Field(default_factory=list)
    matched_subscribers: int = 0
    sent: int = 0
    failed: int = 0
    message: str = ""


class MLRunRequestIn(BaseModel):
    river_key: Optional[str] = None
    send_alert_emails: bool = False
    alert_email_scope: str = "all"
    alert_email_rivers: List[str] = Field(default_factory=list)


class MLRunResultOut(BaseModel):
    success: bool
    river_key: str = "all"
    stations_processed: int = 0
    predictions_generated: int
    generated_at: str
    timezone: str = "Asia/Colombo"
    alert_mail: Optional[MLAlertMailSummaryOut] = None


class MLSchedulerConfigIn(BaseModel):
    enabled: bool
    interval_key: str
    river_key: str = "all"
    include_landslide_sync: bool = True
    auto_send_alert_emails: bool = False
    alert_email_scope: str = "all"
    alert_email_rivers: List[str] = Field(default_factory=list)


class MLSchedulerLogItemOut(BaseModel):
    executed_at: str
    river_key: str
    trigger: str
    predictions_generated: int
    status: str


class MLSchedulerStatusOut(BaseModel):
    enabled: bool
    interval_key: str
    interval_label: str
    interval_minutes: int
    river_key: str
    include_landslide_sync: bool = True
    auto_send_alert_emails: bool = False
    alert_email_scope: str = "all"
    alert_email_rivers: List[str] = Field(default_factory=list)
    last_alert_mail: Optional[MLAlertMailSummaryOut] = None
    timezone: str = "Asia/Colombo"
    current_sl_time: str
    last_run_at: Optional[str] = None
    next_run_at: Optional[str] = None
    last_run_status: Optional[str] = None
    last_predictions_generated: int = 0
    history: List[MLSchedulerLogItemOut] = Field(default_factory=list)


class StationAccuracyItemOut(BaseModel):
    station_id: int
    station_name: str
    station_slug: str
    river_key: str
    actual_level_m: float
    actual_recorded_at: str
    actual_status: str
    predicted_level_m: float
    prediction_target_date: str
    prediction_day: int
    predicted_status: str
    abs_error_m: float
    live_accuracy_pct: float
    validation_accuracy_pct: float
    mae_m: float
    rmse_m: float
    r2_score: float
    status_match: bool
    model_name: str


class PredictionAccuracyReportOut(BaseModel):
    river_key: str
    include_landslide_sync: bool = True
    timezone: str = "Asia/Colombo"
    evaluated_at: str
    model_trained_at: Optional[str] = None
    overall_live_accuracy_pct: float
    overall_validation_accuracy_pct: float
    kelani_accuracy_pct: float
    kalu_accuracy_pct: float
    nilwala_accuracy_pct: float = 0.0
    mahaweli_accuracy_pct: float = 0.0
    stations_evaluated: int
    stations: List[StationAccuracyItemOut] = Field(default_factory=list)


class TranslationFeedbackIn(BaseModel):
    page_url: str = Field(..., min_length=1, max_length=500)
    language: str = Field(..., pattern="^(en|si|ta)$")
    original_text: str = Field(..., min_length=1, max_length=500)
    suggested_text: str = Field(..., min_length=1, max_length=500)
    message_key: Optional[str] = Field(default=None, max_length=200)


class TranslationFeedbackPatchIn(BaseModel):
    status: str = Field(..., pattern="^(pending|approved|rejected)$")
    message_key: Optional[str] = Field(default=None, max_length=200)
    suggested_text: Optional[str] = Field(default=None, min_length=1, max_length=500)


class TranslationFeedbackOut(BaseModel):
    id: str
    page_url: str
    language: str
    original_text: str
    suggested_text: str
    message_key: Optional[str] = None
    status: str = "pending"
    created_at: str
    reviewed_at: Optional[str] = None

