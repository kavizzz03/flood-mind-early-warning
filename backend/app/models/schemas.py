"""Pydantic response and request models aligned with frontend/lib/types.ts."""

from typing import List, Optional, Union
from pydantic import BaseModel, Field


class RiverOut(BaseModel):
    id: int
    key: str
    name: str
    name_si: Optional[str] = None
    name_ta: Optional[str] = None
    latitude: float
    longitude: float
    is_active: bool = True


class RiverCreateIn(BaseModel):
    key: str
    name: str
    name_si: str = ""
    name_ta: str = ""
    latitude: float = 6.9481
    longitude: float = 79.96


class ZoneOut(BaseModel):
    district: str
    local_authority: str
    gn_zone: str
    station_id: Optional[int] = None
    river_key: str = "kelani"


class StationInfoOut(BaseModel):
    id: int
    name: str
    river_key: str = "kelani"
    latitude: str
    longitude: str
    minor_flood_m: str
    major_flood_m: str
    critical_flood_m: str
    current_water_level: str
    alert_status: Optional[str] = None
    recorded_at: Optional[str] = None


class ZoneCurrentOut(BaseModel):
    district: str
    local_authority: str
    gn_zone: str
    station_id: Optional[int] = None
    station_name: Optional[str] = None
    scaled_depth_meters: Optional[str] = None
    rainfall: Optional[str] = None
    humidity: Optional[int] = None
    temperature: Optional[str] = None
    recorded_at: Optional[str] = None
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
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class AuthResultOut(BaseModel):
    success: bool
    type: str
    message: str
    profile: Optional[ProfileOut] = None


class AuthMeOut(BaseModel):
    profile: Optional[ProfileOut] = None


class AuthActionIn(BaseModel):
    action: str
    phone_number: str = ""
    password: str = ""
    full_name: str = ""
    email: str = ""
    address: str = ""
    river_key: str = "kelani"
    district: str = ""
    local_authority: str = ""
    gn_zone: str = ""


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


class AdminLoginIn(BaseModel):
    username: str
    password: str


class AdminAuthResultOut(BaseModel):
    success: bool
    message: str
    admin: Optional[AdminProfileOut] = None


class AdminStatsOut(BaseModel):
    total_subscribers: int
    total_stations: int
    active_alerts: int
    critical_alerts: int
    total_predictions: int
    total_logs: int


class AdminSubscriberIn(BaseModel):
    phone_number: str
    full_name: str
    email: str
    address: str = ""
    river_key: str = "kelani"
    district: str
    local_authority: str
    gn_zone: str
    password: str = ""


class BroadcastRecipientIn(BaseModel):
    email: str
    name: str = "Subscriber"


class BroadcastIn(BaseModel):
    recipients: List[BroadcastRecipientIn]
    subject: str
    body: str
