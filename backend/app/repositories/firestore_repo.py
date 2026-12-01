"""Firestore repository layer replacing all MySQL PDO & mysqli queries."""

from collections import defaultdict
from datetime import date, datetime, timedelta
import json
from pathlib import Path
import urllib.request
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from google.cloud.firestore_v1 import Client as FirestoreClient
from google.cloud.firestore_v1.base_query import FieldFilter

from app.core.config import BASE_DIR, get_settings


def _now_colombo() -> datetime:
    """Return current naive datetime in Asia/Colombo."""
    tz = ZoneInfo(get_settings().timezone)
    return datetime.now(tz).replace(tzinfo=None)


def _parse_dt(value: Any) -> Optional[datetime]:
    """Parse ISO or MySQL datetime string into naive datetime."""
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=None)
    text = str(value).strip()
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d"):
        try:
            return datetime.strptime(text[:19], fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(text.replace("Z", "")).replace(tzinfo=None)
    except ValueError:
        return None


def _fmt_decimal(value: Any, places: int = 2) -> Optional[str]:
    if value is None:
        return None
    return f"{float(value):.{places}f}"


def _all_station_logs(db: FirestoreClient, station_id: int) -> List[Dict[str, Any]]:
    logs = [
        doc.to_dict()
        for doc in db.collection("water_level_logs")
        .where(filter=FieldFilter("station_id", "==", station_id))
        .stream()
    ]
    logs.sort(key=lambda r: str(r.get("recorded_at", "")))
    return logs


def _window_logs(logs_asc: List[Dict[str, Any]], delta: timedelta) -> List[Dict[str, Any]]:
    """Filter ascending logs by [now - delta], falling back to [latest_recorded - delta] when historical."""
    if not logs_asc:
        return []
    now = _now_colombo()
    since_now = (now - delta).strftime("%Y-%m-%d %H:%M:%S")
    recent = [r for r in logs_asc if str(r.get("recorded_at", "")) >= since_now]
    if recent:
        return recent

    latest_dt = _parse_dt(logs_asc[-1].get("recorded_at")) or now
    since_latest = (latest_dt - delta).strftime("%Y-%m-%d %H:%M:%S")
    return [r for r in logs_asc if str(r.get("recorded_at", "")) >= since_latest]


def _latest_predictions_for_station(preds: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Return deduplicated Day 1..4 predictions from the latest generation batch."""
    if not preds:
        return []
    # Sort newest generated_at & highest id first so first seen per prediction_day wins
    sorted_preds = sorted(
        preds,
        key=lambda p: (str(p.get("generated_at", "")), int(p.get("id", 0) or 0)),
        reverse=True,
    )
    by_day: Dict[int, Dict[str, Any]] = {}
    for p in sorted_preds:
        day = int(p.get("prediction_day", 0) or 0)
        if 1 <= day <= 4 and day not in by_day:
            by_day[day] = p
        if len(by_day) == 4:
            break
    return [by_day[d] for d in sorted(by_day.keys())]


class FirestoreRepository:
    """Encapsulates all Firestore read/write operations for FloodMind Kelani."""

    def __init__(self, db: FirestoreClient):
        self.db = db

    # ------------------------------------------------------------------
    # Rivers
    # ------------------------------------------------------------------
    def list_rivers(self, only_active: bool = True) -> List[Dict[str, Any]]:
        docs = [doc.to_dict() for doc in self.db.collection("rivers").stream()]
        if not docs:
            docs = [{
                "id": 1,
                "key": "kelani",
                "name": "Kelani River",
                "name_si": "කැලණි ගඟ (Kelani River)",
                "name_ta": "களனி நதி (Kelani River)",
                "latitude": 6.9481,
                "longitude": 79.96,
                "is_active": True,
            }]
        if only_active:
            docs = [r for r in docs if bool(r.get("is_active", True))]
        docs.sort(key=lambda r: int(r.get("id", 0)))
        return [
            {
                "id": int(r.get("id", 1)),
                "key": str(r.get("key", "kelani")).lower(),
                "name": str(r.get("name", "Kelani River")),
                "name_si": r.get("name_si") or str(r.get("name", "Kelani River")),
                "name_ta": r.get("name_ta") or str(r.get("name", "Kelani River")),
                "latitude": float(r.get("latitude") or 6.9481),
                "longitude": float(r.get("longitude") or 79.96),
                "is_active": bool(r.get("is_active", True)),
            }
            for r in docs
        ]

    def create_river(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        key = str(payload["key"]).strip().lower()
        existing = self.list_rivers(only_active=False)
        next_id = max((r["id"] for r in existing), default=0) + 1
        doc = {
            "id": next_id,
            "key": key,
            "name": str(payload["name"]).strip(),
            "name_si": str(payload.get("name_si") or payload["name"]).strip(),
            "name_ta": str(payload.get("name_ta") or payload["name"]).strip(),
            "latitude": float(payload.get("latitude") or 6.9481),
            "longitude": float(payload.get("longitude") or 79.96),
            "is_active": True,
        }
        self.db.collection("rivers").document(key).set(doc)
        return doc

    def _filter_stations_by_river(self, stations: List[Dict[str, Any]], river_key: Optional[str]) -> List[Dict[str, Any]]:
        if not river_key:
            return stations
        rk = river_key.strip().lower()
        return [s for s in stations if str(s.get("river_key") or "kelani").lower() == rk]

    # ------------------------------------------------------------------
    # Stations & Telemetry Logs
    # ------------------------------------------------------------------
    def list_stations_with_latest(self, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        stations = [doc.to_dict() for doc in self.db.collection("stations").stream()]
        stations = self._filter_stations_by_river(stations, river_key)
        stations.sort(key=lambda s: int(s.get("id", 0)))

        latest_by_station: Dict[int, Dict[str, Any]] = {}
        for doc in self.db.collection("water_level_logs").stream():
            row = doc.to_dict()
            sid = int(row.get("station_id", 0))
            prev = latest_by_station.get(sid)
            if prev is None or str(row.get("recorded_at", "")) > str(prev.get("recorded_at", "")):
                latest_by_station[sid] = row

        result: List[Dict[str, Any]] = []
        for s in stations:
            sid = int(s["id"])
            latest = latest_by_station.get(sid)
            result.append({
                "id": sid,
                "name": s["name"],
                "river_key": str(s.get("river_key") or "kelani").lower(),
                "latitude": _fmt_decimal(s.get("latitude", 0), 7) or "0.0000000",
                "longitude": _fmt_decimal(s.get("longitude", 0), 7) or "0.0000000",
                "minor_flood_m": _fmt_decimal(s.get("minor_flood_m", 0), 2) or "0.00",
                "major_flood_m": _fmt_decimal(s.get("major_flood_m", 0), 2) or "0.00",
                "critical_flood_m": _fmt_decimal(s.get("critical_flood_m", 0), 2) or "0.00",
                "current_water_level": _fmt_decimal(latest.get("scaled_depth_meters", 0), 2) if latest else "0.00",
                "alert_status": latest.get("alert_status") if latest else None,
                "recorded_at": latest.get("recorded_at") if latest else None,
            })
        return result

    def get_landing_summary(self, river_key: Optional[str] = None) -> Dict[str, Any]:
        now = _now_colombo()
        today_str = now.strftime("%Y-%m-%d")

        stations = [doc.to_dict() for doc in self.db.collection("stations").stream()]
        stations = self._filter_stations_by_river(stations, river_key)
        stations.sort(key=lambda s: int(s.get("id", 0)))

        station_name = "Kelani Ganga"
        current = None
        previous = None
        forecast = None

        if stations:
            station = stations[0]
            sid = int(station["id"])
            station_name = station["name"]

            logs = _all_station_logs(self.db, sid)
            logs.reverse()
            if logs:
                current = {
                    "scaled_depth_meters": _fmt_decimal(logs[0].get("scaled_depth_meters", 0), 2),
                    "recorded_at": logs[0].get("recorded_at"),
                }
            if len(logs) > 1:
                previous = {
                    "scaled_depth_meters": _fmt_decimal(logs[1].get("scaled_depth_meters", 0), 2),
                    "recorded_at": logs[1].get("recorded_at"),
                }

            forecasts = [
                doc.to_dict()
                for doc in self.db.collection("weather_forecast_logs")
                .where(filter=FieldFilter("station_id", "==", sid))
                .stream()
            ]
            upcoming = [f for f in forecasts if str(f.get("forecast_date", "")) >= today_str]
            upcoming.sort(key=lambda f: str(f.get("forecast_date", "")))
            if upcoming:
                f0 = upcoming[0]
                forecast = {
                    "expected_rainfall_mm": _fmt_decimal(f0.get("expected_rainfall_mm", 0), 2),
                    "expected_temp_c": _fmt_decimal(f0.get("expected_temp_c", 0), 1),
                    "expected_humidity": int(f0.get("expected_humidity") or 0),
                    "forecast_date": f0.get("forecast_date"),
                }
            else:
                # Pull Day 1 prediction from future_predictions in Firestore if present
                preds = [
                    doc.to_dict()
                    for doc in self.db.collection("future_predictions")
                    .where(filter=FieldFilter("station_id", "==", sid))
                    .stream()
                ]
                latest_preds = _latest_predictions_for_station(preds)
                if latest_preds:
                    p0 = latest_preds[0]
                    latest_log = logs[0] if logs else {}
                    forecast = {
                        "expected_rainfall_mm": _fmt_decimal(p0.get("predicted_rainfall", 0), 2) or "0.00",
                        "expected_temp_c": _fmt_decimal(latest_log.get("temperature") or 28.2, 1) or "28.2",
                        "expected_humidity": int(latest_log.get("humidity") or 80),
                        "forecast_date": str(p0.get("prediction_date", "")),
                    }

        if not current:
            current = {
                "scaled_depth_meters": 1.85,
                "recorded_at": now.strftime("%Y-%m-%d %H:%M:%S"),
            }
        if not forecast:
            forecast = {
                "expected_rainfall_mm": 12.5,
                "expected_temp_c": 28.5,
                "expected_humidity": 82,
                "forecast_date": (now + timedelta(days=1)).strftime("%Y-%m-%d"),
            }

        return {
            "station_name": station_name,
            "current": current,
            "previous": previous,
            "forecast": forecast,
        }

    def get_station_history(self, station_id: int, days: int = 7) -> List[Dict[str, Any]]:
        logs_asc = _all_station_logs(self.db, station_id)
        logs = _window_logs(logs_asc, timedelta(days=days))
        return [
            {
                "recorded_at": str(r.get("recorded_at", "")),
                "scaled_depth_meters": _fmt_decimal(r.get("scaled_depth_meters", 0), 2) or "0.00",
            }
            for r in logs
        ]

    def get_analytics_series(self, range_key: str, station_id: int) -> Dict[str, Any]:
        days_map = {"24h": 1, "4d": 4, "7d": 7, "30d": 30}
        days = days_map.get(range_key, 1)
        logs_asc = _all_station_logs(self.db, station_id)
        logs = _window_logs(logs_asc, timedelta(days=days))

        labels: List[str] = []
        values: List[float] = []
        for log in logs:
            dt = _parse_dt(log.get("recorded_at"))
            if dt is None:
                continue
            labels.append(dt.strftime("%H:%M") if range_key == "24h" else dt.strftime("%b %d %H:%M"))
            values.append(float(log.get("scaled_depth_meters") or 0.0))

        return {"labels": labels, "values": values}

    def get_historical_matrix(self, range_key: str, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        now = _now_colombo()
        delta_map = {
            "6h": (timedelta(hours=6), "raw"),
            "24h": (timedelta(hours=24), "raw"),
            "2d": (timedelta(days=2), "hourly"),
            "4d": (timedelta(days=4), "hourly"),
            "7d": (timedelta(days=7), "hourly"),
            "2w": (timedelta(days=14), "hourly"),
            "1m": (timedelta(days=30), "hourly"),
            "6m": (timedelta(days=180), "daily"),
            "1y": (timedelta(days=365), "daily"),
        }
        delta, mode = delta_map.get(range_key, delta_map["24h"])

        stations = [doc.to_dict() for doc in self.db.collection("stations").stream()]
        stations = self._filter_stations_by_river(stations, river_key)
        stations.sort(key=lambda s: str(s.get("name", "")))

        all_logs = [doc.to_dict() for doc in self.db.collection("water_level_logs").stream()]
        since_now = (now - delta).strftime("%Y-%m-%d %H:%M:%S")
        has_live = any(str(r.get("recorded_at", "")) >= since_now for r in all_logs)
        if has_live:
            since_str = since_now
        elif all_logs:
            max_recorded = max(str(r.get("recorded_at", "")) for r in all_logs)
            ref_dt = _parse_dt(max_recorded) or now
            since_str = (ref_dt - delta).strftime("%Y-%m-%d %H:%M:%S")
        else:
            since_str = since_now

        logs_by_station: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
        for row in all_logs:
            if str(row.get("recorded_at", "")) >= since_str:
                logs_by_station[int(row.get("station_id", 0))].append(row)

        output: List[Dict[str, Any]] = []
        for st in stations:
            sid = int(st["id"])
            st_logs = logs_by_station.get(sid, [])
            st_logs.sort(key=lambda r: str(r.get("recorded_at", "")))

            if mode == "raw":
                timeline = [
                    {
                        "recorded_at": str(r.get("recorded_at", "")),
                        "scaled_depth_meters": _fmt_decimal(r.get("scaled_depth_meters"), 2),
                        "rainfall": _fmt_decimal(r.get("rainfall"), 2),
                        "humidity": str(int(r["humidity"])) if r.get("humidity") is not None else None,
                        "temperature": _fmt_decimal(r.get("temperature"), 1),
                    }
                    for r in st_logs
                ]
            else:
                buckets: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
                for r in st_logs:
                    dt = _parse_dt(r.get("recorded_at"))
                    if not dt:
                        continue
                    key = dt.strftime("%Y-%m-%d %H:00") if mode == "hourly" else dt.strftime("%Y-%m-%d")
                    buckets[key].append(r)

                timeline = []
                for key in sorted(buckets.keys()):
                    group = buckets[key]
                    depths = [float(x["scaled_depth_meters"]) for x in group if x.get("scaled_depth_meters") is not None]
                    rains = [float(x["rainfall"]) for x in group if x.get("rainfall") is not None]
                    hums = [float(x["humidity"]) for x in group if x.get("humidity") is not None]
                    temps = [float(x["temperature"]) for x in group if x.get("temperature") is not None]

                    timeline.append({
                        "recorded_at": key,
                        "scaled_depth_meters": f"{sum(depths) / len(depths):.2f}" if depths else None,
                        "rainfall": f"{sum(rains):.2f}" if rains else None,
                        "humidity": f"{round(sum(hums) / len(hums)):.0f}" if hums else None,
                        "temperature": f"{sum(temps) / len(temps):.1f}" if temps else None,
                    })

            output.append({
                "station_metadata": {
                    "id": sid,
                    "name": st["name"],
                    "minor_flood_m": _fmt_decimal(st.get("minor_flood_m", 0), 2) or "0.00",
                    "major_flood_m": _fmt_decimal(st.get("major_flood_m", 0), 2) or "0.00",
                    "critical_flood_m": _fmt_decimal(st.get("critical_flood_m", 0), 2) or "0.00",
                },
                "timeline_logs": timeline,
            })
        return output

    def insert_water_level_log(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        sid = int(payload["station_id"])
        station_doc = self.db.collection("stations").document(str(sid)).get()
        if not station_doc.exists:
            raise ValueError(f"Unknown station_id: {sid}")
        station = station_doc.to_dict()

        depth = float(payload["scaled_depth_meters"])
        status = payload.get("alert_status")
        if not status:
            if depth >= float(station["critical_flood_m"]):
                status = "CRITICAL"
            elif depth >= float(station["major_flood_m"]):
                status = "MAJOR FLOOD"
            elif depth >= float(station["minor_flood_m"]):
                status = "MINOR FLOOD"
            else:
                status = "NORMAL"

        recorded_at = payload.get("recorded_at") or _now_colombo().strftime("%Y-%m-%d %H:%M:%S")
        record = {
            "station_id": sid,
            "raw_sensor_cm": float(payload["raw_sensor_cm"]),
            "scaled_depth_meters": depth,
            "alert_status": status,
            "temperature": payload.get("temperature"),
            "humidity": payload.get("humidity"),
            "rainfall": payload.get("rainfall"),
            "recorded_at": recorded_at,
        }
        doc_ref = self.db.collection("water_level_logs").document()
        record["id"] = doc_ref.id
        doc_ref.set(record)
        return record

    # ------------------------------------------------------------------
    # Future Predictions & Python ML Forecast Runner
    # ------------------------------------------------------------------
    def get_predictions_overview(self, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        """Return all stations with latest telemetry + latest 4-day XGBoost predictions."""
        stations = [doc.to_dict() for doc in self.db.collection("stations").stream()]
        stations = self._filter_stations_by_river(stations, river_key)
        stations.sort(key=lambda s: int(s.get("id", 0)))

        latest_log_by_station: Dict[int, Dict[str, Any]] = {}
        for doc in self.db.collection("water_level_logs").stream():
            row = doc.to_dict()
            sid = int(row.get("station_id", 0))
            prev = latest_log_by_station.get(sid)
            if prev is None or str(row.get("recorded_at", "")) > str(prev.get("recorded_at", "")):
                latest_log_by_station[sid] = row

        preds_by_station: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
        for doc in self.db.collection("future_predictions").stream():
            p = doc.to_dict()
            preds_by_station[int(p.get("station_id", 0))].append(p)

        result: List[Dict[str, Any]] = []
        for s in stations:
            sid = int(s["id"])
            latest = latest_log_by_station.get(sid)
            cur_obj = (
                {
                    "scaled_depth_meters": float(latest.get("scaled_depth_meters") or 0.0),
                    "raw_sensor_cm": float(latest.get("raw_sensor_cm") or 0.0),
                    "alert_status": str(latest.get("alert_status") or "NORMAL"),
                    "temperature": float(latest["temperature"]) if latest.get("temperature") is not None else None,
                    "humidity": int(latest["humidity"]) if latest.get("humidity") is not None else None,
                    "rainfall": float(latest.get("rainfall") or 0.0),
                    "recorded_at": str(latest.get("recorded_at") or "N/A"),
                }
                if latest
                else {
                    "scaled_depth_meters": 0.0,
                    "raw_sensor_cm": 0.0,
                    "alert_status": "No Data",
                    "temperature": None,
                    "humidity": None,
                    "rainfall": 0.0,
                    "recorded_at": "N/A",
                }
            )
            station_preds = _latest_predictions_for_station(preds_by_station.get(sid, []))
            preds_out = [
                {
                    "prediction_date": str(p.get("prediction_date", "")),
                    "prediction_day": int(p.get("prediction_day", 1)),
                    "predicted_water_level": float(p.get("predicted_water_level") or 0.0),
                    "predicted_rainfall": float(p.get("predicted_rainfall") or 0.0),
                    "flood_status": str(p.get("flood_status") or "Normal"),
                    "model_name": str(p.get("model_name") or "XGBoost"),
                    "generated_at": str(p.get("generated_at") or ""),
                }
                for p in station_preds
            ]

            result.append({
                "id": sid,
                "name": s["name"],
                "latitude": _fmt_decimal(s.get("latitude", 0), 7) or "0.0000000",
                "longitude": _fmt_decimal(s.get("longitude", 0), 7) or "0.0000000",
                "minor_flood_m": float(s.get("minor_flood_m") or 0.0),
                "major_flood_m": float(s.get("major_flood_m") or 0.0),
                "critical_flood_m": float(s.get("critical_flood_m") or 0.0),
                "current": cur_obj,
                "predictions": preds_out,
            })
        return result

    def run_ml_forecast(self) -> Dict[str, Any]:
        """Run 4-day XGBoost models on latest Firestore logs and store updated future_predictions."""
        import joblib
        import pandas as pd

        project_root = BASE_DIR.parent
        models_dir = project_root / "ml" / "models"
        if not models_dir.exists():
            models_dir = project_root / "models"

        feature_columns = [
            "current_level_m", "previous_level_m", "water_change", "water_acceleration",
            "rainfall_mm", "rain_sum_24h", "rain_sum_48h", "rain_sum_72h",
            "level_lag_1", "level_lag_2", "level_lag_3", "level_lag_4",
            "rain_lag_1", "rain_lag_2", "rain_lag_3", "rain_lag_4",
            "level_roll_mean_3", "level_roll_std_3",
        ]

        stations = [doc.to_dict() for doc in self.db.collection("stations").stream()]
        stations.sort(key=lambda s: int(s.get("id", 0)))

        now = _now_colombo()
        now_str = now.strftime("%Y-%m-%d %H:%M:%S")
        today = now.date()
        batch = self.db.batch()
        written = 0

        for st in stations:
            sid = int(st["id"])
            st_name = str(st["name"]).split(" - ")[-1]
            st_clean = st_name.lower().replace(" ", "_")

            logs = _all_station_logs(self.db, sid)
            logs.reverse()
            history = logs[:6]
            if not history:
                continue
            while len(history) < 6:
                history.append({"scaled_depth_meters": history[-1].get("scaled_depth_meters", 0.0), "rainfall": 0.0})

            levels = [float(h.get("scaled_depth_meters") or 0.0) for h in history]
            rains = [float(h.get("rainfall") or 0.0) for h in history]

            curr_level, prev_level = levels[0], levels[1]
            w_change = curr_level - prev_level
            w_accel = w_change - (levels[1] - levels[2])
            rain_24h, rain_48h, rain_72h = sum(rains[:2]), sum(rains[:4]), sum(rains[:6])
            roll_mean_3 = sum(levels[:3]) / 3.0
            std_val = float(pd.Series(levels[:3]).std())
            roll_std_3 = 0.0 if pd.isna(std_val) else std_val

            # Fetch Open-Meteo 4-day precipitation & temp/humidity forecast
            rain_forecast = [0.0, 0.0, 0.0, 0.0]
            temp_forecast = [28.0, 28.0, 28.0, 28.0]
            hum_forecast = [82, 82, 82, 82]
            try:
                lat, lon = float(st["latitude"]), float(st["longitude"])
                url = (
                    f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
                    "&daily=rain_sum,temperature_2m_max,relative_humidity_2m_max&timezone=Asia%2FColombo&forecast_days=4"
                )
                with urllib.request.urlopen(url, timeout=6) as resp:
                    meteo = json.loads(resp.read().decode())
                    daily = meteo.get("daily", {})
                    if daily.get("rain_sum"):
                        rain_forecast = [float(x or 0.0) for x in daily["rain_sum"][:4]]
                    if daily.get("temperature_2m_max"):
                        temp_forecast = [float(x or 28.0) for x in daily["temperature_2m_max"][:4]]
                    if daily.get("relative_humidity_2m_max"):
                        hum_forecast = [int(x or 80) for x in daily["relative_humidity_2m_max"][:4]]
            except Exception:
                pass

            minor = float(st["minor_flood_m"])
            major = float(st["major_flood_m"])
            critical = float(st["critical_flood_m"])

            for day in range(1, 5):
                f_rain = round(rain_forecast[day - 1], 2)
                model_path = models_dir / f"{st_clean}_day{day}_model.pkl"
                if not model_path.exists():
                    continue
                model = joblib.load(model_path)
                feat = {
                    "current_level_m": curr_level,
                    "previous_level_m": prev_level,
                    "water_change": w_change,
                    "water_acceleration": w_accel,
                    "rainfall_mm": f_rain,
                    "rain_sum_24h": rain_24h,
                    "rain_sum_48h": rain_48h,
                    "rain_sum_72h": rain_72h,
                    "level_lag_1": levels[1],
                    "level_lag_2": levels[2],
                    "level_lag_3": levels[3],
                    "level_lag_4": levels[4],
                    "rain_lag_1": rains[1],
                    "rain_lag_2": rains[2],
                    "rain_lag_3": rains[3],
                    "rain_lag_4": rains[4],
                    "level_roll_mean_3": roll_mean_3,
                    "level_roll_std_3": roll_std_3,
                }
                x_df = pd.DataFrame([feat], columns=feature_columns)
                pred_delta = float(model.predict(x_df)[0])
                pred_level = round(max(0.0, curr_level + pred_delta), 2)

                if pred_level >= critical:
                    f_status = "Critical Flood"
                elif pred_level >= major:
                    f_status = "Major Flood"
                elif pred_level >= minor:
                    f_status = "Minor Flood"
                else:
                    f_status = "Normal"

                target_date = (today + timedelta(days=day)).strftime("%Y-%m-%d")
                doc_id = f"live_{sid}_day{day}"
                batch.set(
                    self.db.collection("future_predictions").document(doc_id),
                    {
                        "id": 100000 + sid * 10 + day,
                        "station_id": sid,
                        "prediction_date": target_date,
                        "prediction_day": day,
                        "predicted_water_level": pred_level,
                        "predicted_rainfall": f_rain,
                        "flood_status": f_status,
                        "model_name": "XGBoost",
                        "generated_at": now_str,
                    },
                )
                batch.set(
                    self.db.collection("weather_forecast_logs").document(f"{sid}_{target_date}"),
                    {
                        "station_id": sid,
                        "forecast_date": target_date,
                        "expected_rainfall_mm": f_rain,
                        "expected_temp_c": round(temp_forecast[day - 1], 1),
                        "expected_humidity": hum_forecast[day - 1],
                        "updated_at": now_str,
                    },
                )
                written += 1

        if written:
            batch.commit()
        return {"success": True, "predictions_generated": written, "generated_at": now_str}

    # ------------------------------------------------------------------
    # Administrative Zones & Zone Forecast
    # ------------------------------------------------------------------
    def list_locations(self, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        zones = [doc.to_dict() for doc in self.db.collection("administrative_zones").stream()]
        if river_key:
            rk = river_key.strip().lower()
            zones = [z for z in zones if str(z.get("river_key") or "kelani").lower() == rk]
        zones.sort(key=lambda z: (z.get("district", ""), z.get("local_authority", ""), z.get("gn_zone", "")))
        return [
            {
                "district": z["district"],
                "local_authority": z["local_authority"],
                "gn_zone": z["gn_zone"],
                "station_id": int(z["station_id"]) if z.get("station_id") is not None else None,
                "river_key": str(z.get("river_key") or "kelani").lower(),
            }
            for z in zones
        ]

    def get_zone_data(self, gn_zone: str, river_key: Optional[str] = None) -> Dict[str, Any]:
        matches = [
            doc.to_dict()
            for doc in self.db.collection("administrative_zones")
            .where(filter=FieldFilter("gn_zone", "==", gn_zone))
            .stream()
        ]
        if river_key:
            rk = river_key.strip().lower()
            matches = [z for z in matches if str(z.get("river_key") or "kelani").lower() == rk]
        if not matches:
            return {"current": None, "forecast": []}

        az = matches[0]
        sid = int(az["station_id"])
        st_doc = self.db.collection("stations").document(str(sid)).get()
        if not st_doc.exists:
            return {"current": None, "forecast": []}
        st = st_doc.to_dict()

        logs = _all_station_logs(self.db, sid)
        latest = logs[-1] if logs else None
        current = {
            "district": az["district"],
            "local_authority": az["local_authority"],
            "gn_zone": az["gn_zone"],
            "station_id": sid,
            "station_name": st["name"],
            "scaled_depth_meters": _fmt_decimal(latest.get("scaled_depth_meters"), 2) if latest else None,
            "rainfall": _fmt_decimal(latest.get("rainfall"), 2) if latest else None,
            "humidity": int(latest["humidity"]) if (latest and latest.get("humidity") is not None) else None,
            "temperature": _fmt_decimal(latest.get("temperature"), 1) if latest else None,
            "recorded_at": latest.get("recorded_at") if latest else None,
            "minor_flood_m": _fmt_decimal(st.get("minor_flood_m", 0), 2) or "0.00",
            "major_flood_m": _fmt_decimal(st.get("major_flood_m", 0), 2) or "0.00",
            "critical_flood_m": _fmt_decimal(st.get("critical_flood_m", 0), 2) or "0.00",
        }

        now = _now_colombo()
        today_str = now.strftime("%Y-%m-%d")
        forecasts = [
            doc.to_dict()
            for doc in self.db.collection("weather_forecast_logs")
            .where(filter=FieldFilter("station_id", "==", sid))
            .stream()
        ]
        upcoming = [f for f in forecasts if str(f.get("forecast_date", "")) >= today_str]
        upcoming.sort(key=lambda f: str(f.get("forecast_date", "")))

        forecast_out: List[Dict[str, Any]] = [
            {
                "forecast_date": str(f.get("forecast_date", "")),
                "expected_rainfall_mm": _fmt_decimal(f.get("expected_rainfall_mm", 0), 2) or "0.00",
                "expected_temp_c": _fmt_decimal(f.get("expected_temp_c", 0), 1) or "0.0",
                "expected_humidity": int(f.get("expected_humidity") or 0),
            }
            for f in upcoming[:4]
        ]

        # If weather_forecast_logs doesn't have 4 rows yet, fill from Firestore future_predictions!
        if len(forecast_out) < 4:
            preds = [
                doc.to_dict()
                for doc in self.db.collection("future_predictions")
                .where(filter=FieldFilter("station_id", "==", sid))
                .stream()
            ]
            latest_preds = _latest_predictions_for_station(preds)
            base_temp = float(latest["temperature"]) if (latest and latest.get("temperature") is not None) else 27.5
            base_hum = int(latest["humidity"]) if (latest and latest.get("humidity") is not None) else 84
            for p in latest_preds[len(forecast_out):4]:
                forecast_out.append({
                    "forecast_date": str(p.get("prediction_date", "")),
                    "expected_rainfall_mm": _fmt_decimal(p.get("predicted_rainfall", 0), 2) or "0.00",
                    "expected_temp_c": f"{base_temp:.1f}",
                    "expected_humidity": base_hum,
                    "is_predicted_fallback": True,
                })

        return {"current": current, "forecast": forecast_out}

    # ------------------------------------------------------------------
    # Subscribers & Admin Operations
    # ------------------------------------------------------------------
    def get_subscriber(self, phone_number: str) -> Optional[Dict[str, Any]]:
        doc = self.db.collection("user_subscribers").document(phone_number).get()
        return doc.to_dict() if doc.exists else None

    def list_subscribers(self) -> List[Dict[str, Any]]:
        subs = [doc.to_dict() for doc in self.db.collection("user_subscribers").stream()]
        subs.sort(key=lambda u: str(u.get("created_at", "")), reverse=True)
        return [
            {
                "phone_number": str(u.get("phone_number", "")),
                "full_name": str(u.get("full_name", "")),
                "email": str(u.get("email", "")),
                "address": str(u.get("address", "")),
                "river_key": str(u.get("river_key") or "kelani").lower(),
                "district": str(u.get("district", "")),
                "local_authority": str(u.get("local_authority", "")),
                "gn_zone": str(u.get("gn_zone", "")),
                "created_at": str(u.get("created_at", "")),
                "updated_at": str(u.get("updated_at", "")),
            }
            for u in subs
        ]

    def get_public_profile(self, phone_number: Optional[str]) -> Optional[Dict[str, Any]]:
        if not phone_number:
            return None
        user = self.get_subscriber(phone_number)
        if not user:
            return None
        return {
            "phone_number": user["phone_number"],
            "full_name": user["full_name"],
            "email": user["email"],
            "address": user["address"],
            "river_key": str(user.get("river_key") or "kelani").lower(),
            "district": user["district"],
            "local_authority": user["local_authority"],
            "gn_zone": user["gn_zone"],
            "created_at": user.get("created_at"),
            "updated_at": user.get("updated_at"),
        }

    def create_subscriber(self, data: Dict[str, str]) -> None:
        now_str = _now_colombo().strftime("%Y-%m-%d %H:%M:%S")
        payload = {**data, "created_at": now_str, "updated_at": now_str}
        self.db.collection("user_subscribers").document(data["phone_number"]).set(payload)

    def update_subscriber(self, phone_number: str, updates: Dict[str, str]) -> None:
        updates["updated_at"] = _now_colombo().strftime("%Y-%m-%d %H:%M:%S")
        self.db.collection("user_subscribers").document(phone_number).update(updates)

    def delete_subscriber(self, phone_number: str) -> None:
        self.db.collection("user_subscribers").document(phone_number).delete()

    def get_admin(self, username: str) -> Optional[Dict[str, Any]]:
        doc = self.db.collection("admins").document(username).get()
        if doc.exists:
            return doc.to_dict()
        matches = list(
            self.db.collection("admins")
            .where(filter=FieldFilter("username", "==", username))
            .limit(1)
            .stream()
        )
        return matches[0].to_dict() if matches else None

    def get_admin_stats(self) -> Dict[str, int]:
        subs = list(self.db.collection("user_subscribers").stream())
        stations = self.list_stations_with_latest()
        all_logs = list(self.db.collection("water_level_logs").stream())
        all_preds = list(self.db.collection("future_predictions").stream())

        active_alerts = 0
        critical_alerts = 0
        for s in stations:
            level = float(s.get("current_water_level") or 0.0)
            minor = float(s.get("minor_flood_m") or 0.0)
            crit = float(s.get("critical_flood_m") or 0.0)
            if level >= minor:
                active_alerts += 1
            if level >= crit:
                critical_alerts += 1

        return {
            "total_subscribers": len(subs),
            "total_stations": len(stations),
            "active_alerts": active_alerts,
            "critical_alerts": critical_alerts,
            "total_predictions": len(all_preds),
            "total_logs": len(all_logs),
        }
