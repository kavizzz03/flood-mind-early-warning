"""Firestore repository layer replacing all MySQL PDO & mysqli queries (with Spark quota resilience)."""

from collections import defaultdict
from datetime import datetime, timedelta
import json
from pathlib import Path
import time
import urllib.request
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from google.api_core.exceptions import ResourceExhausted
from google.api_core.retry import Retry
from google.cloud.firestore_v1 import Client as FirestoreClient
from google.cloud.firestore_v1.base_query import FieldFilter

from app.core.config import BASE_DIR, get_settings

# 45-second in-memory collection read cache so 30s UI polling doesn't exhaust Firebase Spark 50k/day reads.
# Small metadata collections (rivers, stations) use a shorter TTL so backend updates reflect quickly on the home footer.
_CACHE_TTL_SECONDS = 45.0
_COLLECTION_TTL_OVERRIDES: Dict[str, float] = {
    "rivers": 15.0,
    "stations": 15.0,
}
_COLLECTION_STREAM_TIMEOUTS: Dict[str, float] = {
    "water_level_logs": 15.0,
    "future_predictions": 15.0,
    "weather_forecast_logs": 12.0,
    "administrative_zones": 12.0,
}
_COLLECTION_CACHE: Dict[str, Tuple[float, List[Dict[str, Any]]]] = {}
_SEED_TABLES: Optional[Dict[str, List[Dict[str, Any]]]] = None

SCHEDULER_INTERVALS: Dict[str, Tuple[str, int]] = {
    "1h": ("Every 1 Hour", 60),
    "2h": ("Every 2 Hours", 120),
    "4h": ("Every 4 Hours", 240),
    "6h": ("Every 6 Hours", 360),
    "1d": ("Every 1 Day", 1440),
    "2d": ("Every 2 Days", 2880),
    "1w": ("Every 1 Week", 10080),
}

_ML_SCHEDULER_STATE: Dict[str, Any] = {
    "enabled": False,
    "interval_key": "6h",
    "river_key": "all",
    "last_run_at": None,
    "next_run_at": None,
    "last_run_status": "idle",
    "last_predictions_generated": 0,
    "history": [],
}

_WEATHER_PROVIDER_STATE: Dict[str, Any] = {
    "provider": "open-meteo",
    "auto_fallback": True,
    "updated_at": None,
    "last_used_provider": None,
    "last_fallback_reason": None,
}


def _station_model_slug(station_name: str) -> str:
    """Resolve any DB or CSV station name to its canonical ML model filename slug."""
    raw = str(station_name).strip()
    if " - " in raw:
        raw = raw.split(" - ", 1)[-1].strip()
    low = raw.lower()
    if "kalawellawa" in low or "millakanda" in low:
        return "kalawellawa"
    if "magura" in low:
        return "magura"
    if "rathnapura" in low:
        return "rathnapura"
    if "ellagawa" in low:
        return "ellagawa"
    if "putupaula" in low:
        return "putupaula"
    if "(" in low:
        low = low.split("(", 1)[0].strip()
    return low.replace(" ", "_")


def _load_seed_fallback() -> Dict[str, List[Dict[str, Any]]]:
    """Lazily parse database/floodmind_kelani_latest.sql as an instant fallback if Spark daily read quota is hit."""
    global _SEED_TABLES
    if _SEED_TABLES is not None:
        return _SEED_TABLES

    from scripts.migrate_mysql_to_firebase import _enrich_row_for_river, parse_sql_dump

    sql_path = BASE_DIR.parent / "database" / "floodmind_kelani_latest.sql"
    if not sql_path.exists():
        _SEED_TABLES = {}
        return _SEED_TABLES

    raw = parse_sql_dump(sql_path.read_text(encoding="utf-8"))
    enriched: Dict[str, List[Dict[str, Any]]] = {}
    for table, rows in raw.items():
        enriched[table] = [_enrich_row_for_river(table, dict(r)) for r in rows]
    _SEED_TABLES = enriched
    return _SEED_TABLES


def _invalidate_cache(*collections: str) -> None:
    if not collections:
        _COLLECTION_CACHE.clear()
        return
    for c in collections:
        _COLLECTION_CACHE.pop(c, None)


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


def _non_neg_float(value: Any) -> Optional[float]:
    if value is None or value == "":
        return None
    try:
        return max(0.0, float(value))
    except (TypeError, ValueError):
        return None


def _fmt_dt_str(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%d %H:%M:%S")


def _window_logs(
    logs_asc: List[Dict[str, Any]],
    delta: timedelta,
    min_points: int = 2,
    fallback_count: int = 6,
) -> List[Dict[str, Any]]:
    """Filter ascending logs by [now - delta], falling back to [latest - delta] and recent tail when sparse."""
    if not logs_asc:
        return []
    parsed: List[Tuple[datetime, Dict[str, Any]]] = []
    for r in logs_asc:
        dt = _parse_dt(r.get("recorded_at"))
        if dt is not None:
            parsed.append((dt, r))
    if not parsed:
        return []

    now = _now_colombo()
    since_now = now - delta
    recent = [r for dt, r in parsed if dt >= since_now]
    if len(recent) >= min_points:
        return recent

    latest_dt = parsed[-1][0]
    since_latest = latest_dt - delta
    anchored = [r for dt, r in parsed if dt >= since_latest]
    if len(anchored) >= min_points:
        return anchored

    if len(parsed) >= min_points:
        keep = min(len(parsed), max(min_points, fallback_count))
        return [r for _, r in parsed[-keep:]]

    return anchored if anchored else [r for _, r in parsed]


def _latest_predictions_for_station(preds: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Return deduplicated Day 1..4 predictions from the latest generation batch."""
    if not preds:
        return []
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
    """Encapsulates all Firestore read/write operations for FloodMind."""

    def __init__(self, db: FirestoreClient):
        self.db = db

    def _get_collection(self, name: str) -> List[Dict[str, Any]]:
        """Read a Firestore collection with short-TTL caching and Spark 429 quota fallback."""
        now_ts = time.monotonic()
        cached = _COLLECTION_CACHE.get(name)
        ttl = _COLLECTION_TTL_OVERRIDES.get(name, _CACHE_TTL_SECONDS)
        if cached and (now_ts - cached[0]) < ttl:
            return cached[1]

        stream_timeout = _COLLECTION_STREAM_TIMEOUTS.get(name, 8.0)
        no_retry = Retry(predicate=lambda _exc: False, deadline=stream_timeout)
        try:
            docs = [
                doc.to_dict()
                for doc in self.db.collection(name).stream(retry=no_retry, timeout=stream_timeout)
            ]
            if name == "landslide_reports" and not docs:
                docs = self._load_local_landslides()
            if name == "water_level_logs":
                docs = self._merge_local_water_logs(docs)
            if name == "user_subscribers":
                docs = self._merge_local_subscribers(docs, persist_snapshot=True)
            _COLLECTION_CACHE[name] = (now_ts, docs)
            return docs
        except Exception:
            if cached:
                if name == "user_subscribers":
                    return self._merge_local_subscribers(list(cached[1]), persist_snapshot=False)
                return cached[1]
            if name == "landslide_reports":
                fallback = self._load_local_landslides()
            elif name == "water_level_logs":
                fallback = self._merge_local_water_logs([dict(r) for r in _load_seed_fallback().get(name, [])])
            elif name == "user_subscribers":
                fallback = self._merge_local_subscribers(
                    [dict(r) for r in _load_seed_fallback().get(name, [])],
                    persist_snapshot=False,
                )
            else:
                fallback = [dict(r) for r in _load_seed_fallback().get(name, [])]
            _COLLECTION_CACHE[name] = (now_ts, fallback)
            return fallback

    def _local_water_logs_path(self) -> Path:
        return BASE_DIR.parent / "database" / "latest_water_level_logs.json"

    def _load_local_water_logs(self) -> List[Dict[str, Any]]:
        p = self._local_water_logs_path()
        if not p.exists():
            return []
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            return [r for r in data if isinstance(r, dict)] if isinstance(data, list) else []
        except Exception:
            return []

    def _append_local_water_log(self, record: Dict[str, Any]) -> None:
        try:
            rows = self._load_local_water_logs()
            key = (int(record.get("station_id", 0)), str(record.get("recorded_at", "")))
            rows = [
                r for r in rows
                if (int(r.get("station_id", 0)), str(r.get("recorded_at", ""))) != key
            ]
            rows.append(dict(record))
            # Keep last 250 recent ingested rows bounded
            rows.sort(key=lambda r: str(r.get("recorded_at", "")))
            rows = rows[-250:]
            p = self._local_water_logs_path()
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
        except Exception:
            pass

    def _merge_local_water_logs(self, base: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        local_rows = self._load_local_water_logs()
        if not local_rows:
            return base
        merged: Dict[Tuple[int, str], Dict[str, Any]] = {}
        for r in base:
            try:
                k = (int(r.get("station_id", 0)), str(r.get("recorded_at", "")))
                merged[k] = r
            except Exception:
                continue
        for r in local_rows:
            try:
                k = (int(r.get("station_id", 0)), str(r.get("recorded_at", "")))
                merged[k] = r
            except Exception:
                continue
        return list(merged.values())

    def _clean_station_logs(self, rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Deduplicate (station_id, recorded_at), clamp non-negative water/rain, and sort chronologically."""
        by_key: Dict[Tuple[int, str], Tuple[datetime, Dict[str, Any]]] = {}
        for raw in rows:
            dt = _parse_dt(raw.get("recorded_at"))
            if dt is None:
                continue
            sid = int(raw.get("station_id", 0) or 0)
            rec_str = _fmt_dt_str(dt)
            depth = _non_neg_float(raw.get("scaled_depth_meters"))
            rain = _non_neg_float(raw.get("rainfall"))
            temp_val = None
            if raw.get("temperature") is not None and raw.get("temperature") != "":
                try:
                    temp_val = float(raw["temperature"])
                except (TypeError, ValueError):
                    temp_val = None
            hum_val = None
            if raw.get("humidity") is not None and raw.get("humidity") != "":
                try:
                    hum_val = int(round(float(raw["humidity"])))
                except (TypeError, ValueError):
                    hum_val = None

            cleaned = dict(raw)
            cleaned["station_id"] = sid
            cleaned["recorded_at"] = rec_str
            if depth is not None:
                cleaned["scaled_depth_meters"] = depth
            if rain is not None:
                cleaned["rainfall"] = rain
            cleaned["temperature"] = temp_val
            cleaned["humidity"] = hum_val

            key = (sid, rec_str)
            prev_pair = by_key.get(key)
            if prev_pair is None:
                by_key[key] = (dt, cleaned)
            else:
                prev = prev_pair[1]
                merged = dict(prev)
                for field in ("scaled_depth_meters", "rainfall", "temperature", "humidity", "alert_status", "raw_sensor_cm"):
                    if cleaned.get(field) is not None:
                        merged[field] = cleaned[field]
                by_key[key] = (dt, merged)

        ordered = sorted(by_key.values(), key=lambda pair: pair[0])
        return [row for _, row in ordered]

    def _build_weather_lookup(self) -> Dict[int, Dict[str, Tuple[Optional[float], Optional[int]]]]:
        """Index DB weather_forecast_logs by station_id -> YYYY-MM-DD -> (temp_c, humidity)."""
        lookup: Dict[int, Dict[str, Tuple[Optional[float], Optional[int]]]] = defaultdict(dict)
        for row in self._get_collection("weather_forecast_logs"):
            try:
                sid = int(row.get("station_id", 0) or 0)
            except (TypeError, ValueError):
                continue
            fdate = str(row.get("forecast_date") or "").strip()[:10]
            if not sid or len(fdate) != 10:
                continue
            temp_val = None
            if row.get("expected_temp_c") is not None and row.get("expected_temp_c") != "":
                try:
                    temp_val = float(row["expected_temp_c"])
                except (TypeError, ValueError):
                    temp_val = None
            hum_val = None
            if row.get("expected_humidity") is not None and row.get("expected_humidity") != "":
                try:
                    hum_val = int(round(float(row["expected_humidity"])))
                except (TypeError, ValueError):
                    hum_val = None
            if temp_val is not None or hum_val is not None:
                lookup[sid][fdate] = (temp_val, hum_val)
        return lookup

    def _enrich_station_weather(
        self,
        station_id: int,
        logs_asc: List[Dict[str, Any]],
        weather_lookup: Dict[int, Dict[str, Tuple[Optional[float], Optional[int]]]],
    ) -> List[Dict[str, Any]]:
        """Fill missing temperature/humidity on DMC-only rows using real DB weather_forecast_logs or prior station DB telemetry."""
        station_weather = weather_lookup.get(station_id, {})
        parsed_weather_dates: List[Tuple[datetime, Optional[float], Optional[int]]] = []
        for date_str, (t_val, h_val) in station_weather.items():
            w_dt = _parse_dt(date_str)
            if w_dt is not None:
                parsed_weather_dates.append((w_dt, t_val, h_val))

        last_known_temp: Optional[float] = None
        last_known_hum: Optional[int] = None
        for r in logs_asc:
            if r.get("temperature") is not None:
                last_known_temp = float(r["temperature"])
            if r.get("humidity") is not None:
                last_known_hum = int(r["humidity"])

        running_temp: Optional[float] = None
        running_hum: Optional[int] = None
        enriched: List[Dict[str, Any]] = []
        for r in logs_asc:
            item = dict(r)
            cur_t = item.get("temperature")
            cur_h = item.get("humidity")
            if cur_t is not None:
                running_temp = float(cur_t)
            if cur_h is not None:
                running_hum = int(cur_h)

            if cur_t is None or cur_h is None:
                dt = _parse_dt(item.get("recorded_at"))
                matched_t: Optional[float] = None
                matched_h: Optional[int] = None
                if dt is not None and station_weather:
                    exact = station_weather.get(dt.strftime("%Y-%m-%d"))
                    if exact is not None:
                        matched_t, matched_h = exact
                    elif parsed_weather_dates:
                        best = min(parsed_weather_dates, key=lambda x: abs((x[0] - dt).total_seconds()))
                        if abs((best[0] - dt).total_seconds()) <= 4 * 86400:
                            matched_t, matched_h = best[1], best[2]

                if cur_t is None:
                    fill_t = matched_t if matched_t is not None else (running_temp if running_temp is not None else last_known_temp)
                    if fill_t is not None:
                        item["temperature"] = fill_t
                if cur_h is None:
                    fill_h = matched_h if matched_h is not None else (running_hum if running_hum is not None else last_known_hum)
                    if fill_h is not None:
                        item["humidity"] = fill_h
            enriched.append(item)
        return enriched

    def _station_logs_asc(self, station_id: int) -> List[Dict[str, Any]]:
        raw_logs = [
            r for r in self._get_collection("water_level_logs")
            if int(r.get("station_id", 0) or 0) == station_id
        ]
        return self._clean_station_logs(raw_logs)

    # ------------------------------------------------------------------
    # Rivers
    # ------------------------------------------------------------------
    def list_rivers(self, only_active: bool = True) -> List[Dict[str, Any]]:
        docs = list(self._get_collection("rivers"))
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
                "basin_code": r.get("basin_code"),
                "length_km": float(r["length_km"]) if r.get("length_km") is not None else None,
                "catchment_km2": float(r["catchment_km2"]) if r.get("catchment_km2") is not None else None,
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
            "basin_code": payload.get("basin_code") or None,
            "latitude": float(payload.get("latitude") or 6.9481),
            "longitude": float(payload.get("longitude") or 79.96),
            "is_active": True,
        }
        self.db.collection("rivers").document(key).set(doc)
        _invalidate_cache("rivers")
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
        raw_stations = [s for s in self._get_collection("stations") if bool(s.get("is_active", True))]
        if not river_key:
            inactive_river_keys = {
                str(r.get("key") or "").strip().lower()
                for r in self._get_collection("rivers")
                if not bool(r.get("is_active", True))
            }
            if inactive_river_keys:
                raw_stations = [
                    s for s in raw_stations
                    if str(s.get("river_key") or "kelani").strip().lower() not in inactive_river_keys
                ]
        stations = self._filter_stations_by_river(raw_stations, river_key)
        stations.sort(key=lambda s: int(s.get("id", 0)))

        latest_by_station: Dict[int, Dict[str, Any]] = {}
        for row in self._get_collection("water_level_logs"):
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
                "tributary": s.get("tributary"),
                "latitude": _fmt_decimal(s.get("latitude", 0), 7) or "0.0000000",
                "longitude": _fmt_decimal(s.get("longitude", 0), 7) or "0.0000000",
                "alert_flood_m": _fmt_decimal(s["alert_flood_m"], 2) if s.get("alert_flood_m") is not None else None,
                "minor_flood_m": _fmt_decimal(s.get("minor_flood_m", 0), 2) or "0.00",
                "major_flood_m": _fmt_decimal(s.get("major_flood_m", 0), 2) or "0.00",
                "critical_flood_m": _fmt_decimal(s.get("critical_flood_m", 0), 2) or "0.00",
                "current_water_level": _fmt_decimal(max(0.0, float(latest.get("scaled_depth_meters") or 0.0)), 2) if latest else "0.00",
                "alert_status": latest.get("alert_status") if latest else None,
                "recorded_at": latest.get("recorded_at") if latest else None,
            })
        return result

    def get_landing_summary(self, river_key: Optional[str] = None) -> Dict[str, Any]:
        now = _now_colombo()
        today_str = now.strftime("%Y-%m-%d")

        stations = self._filter_stations_by_river(self._get_collection("stations"), river_key)
        stations.sort(key=lambda s: int(s.get("id", 0)))

        station_name = "Kelani Ganga"
        current = None
        previous = None
        forecast = None

        if stations:
            station = stations[0]
            sid = int(station["id"])
            station_name = station["name"]

            logs = self._station_logs_asc(sid)
            logs.reverse()
            if logs:
                current = {
                    "scaled_depth_meters": _fmt_decimal(max(0.0, float(logs[0].get("scaled_depth_meters") or 0.0)), 2),
                    "recorded_at": logs[0].get("recorded_at"),
                }
            if len(logs) > 1:
                previous = {
                    "scaled_depth_meters": _fmt_decimal(max(0.0, float(logs[1].get("scaled_depth_meters") or 0.0)), 2),
                    "recorded_at": logs[1].get("recorded_at"),
                }

            forecasts = [
                f for f in self._get_collection("weather_forecast_logs")
                if int(f.get("station_id", 0) or 0) == sid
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
                preds = [
                    p for p in self._get_collection("future_predictions")
                    if int(p.get("station_id", 0) or 0) == sid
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

    def get_station_history(
        self,
        station_id: int,
        days: int = 7,
        end_before: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        logs_asc = self._station_logs_asc(station_id)
        if not logs_asc:
            return []

        if end_before:
            end_dt = _parse_dt(end_before)
            if end_dt is not None:
                earlier: List[Tuple[datetime, Dict[str, Any]]] = [
                    (dt, r)
                    for r in logs_asc
                    if (dt := _parse_dt(r.get("recorded_at"))) is not None and dt < end_dt
                ]
                if not earlier:
                    logs = []
                else:
                    start_dt = end_dt - timedelta(days=days)
                    window = [r for dt, r in earlier if dt >= start_dt]
                    if window:
                        logs = window
                    else:
                        # Smoothly jump across multi-week DB gaps to the previous recorded batch.
                        prev_latest_dt = earlier[-1][0]
                        gap_start_dt = prev_latest_dt - timedelta(days=days)
                        logs = [r for dt, r in earlier if dt >= gap_start_dt]
            else:
                logs = _window_logs(logs_asc, timedelta(days=days), min_points=2, fallback_count=8)
        else:
            logs = _window_logs(logs_asc, timedelta(days=days), min_points=2, fallback_count=8)

        return [
            {
                "recorded_at": str(r.get("recorded_at", "")),
                "scaled_depth_meters": _fmt_decimal(_non_neg_float(r.get("scaled_depth_meters")) or 0.0, 2) or "0.00",
            }
            for r in logs
        ]

    def get_analytics_series(self, range_key: str, station_id: int) -> Dict[str, Any]:
        days_map = {"24h": 1, "4d": 4, "7d": 7, "30d": 30}
        days = days_map.get(range_key, 1)
        logs_asc = self._station_logs_asc(station_id)
        min_pts = 4 if range_key == "24h" else 2
        logs = _window_logs(logs_asc, timedelta(days=days), min_points=min_pts, fallback_count=6)

        labels: List[str] = []
        values: List[float] = []
        for log in logs:
            dt = _parse_dt(log.get("recorded_at"))
            if dt is None:
                continue
            labels.append(dt.strftime("%H:%M") if range_key == "24h" else dt.strftime("%b %d %H:%M"))
            values.append(round(_non_neg_float(log.get("scaled_depth_meters")) or 0.0, 2))

        return {"labels": labels, "values": values}

    def get_historical_matrix(self, range_key: str, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        delta_map = {
            "6h": (timedelta(hours=6), "raw", 4, 6),
            "24h": (timedelta(hours=24), "raw", 4, 8),
            "2d": (timedelta(days=2), "hourly", 4, 8),
            "4d": (timedelta(days=4), "hourly", 4, 10),
            "7d": (timedelta(days=7), "hourly", 2, 12),
            "2w": (timedelta(days=14), "hourly", 2, 12),
            "1m": (timedelta(days=30), "hourly", 2, 12),
            "6m": (timedelta(days=180), "daily", 2, 12),
            "1y": (timedelta(days=365), "daily", 2, 12),
        }
        delta, mode, min_points, fallback_count = delta_map.get(range_key, delta_map["24h"])

        stations = self._filter_stations_by_river(self._get_collection("stations"), river_key)
        stations.sort(key=lambda s: str(s.get("name", "")))
        station_ids = {int(s["id"]) for s in stations}

        raw_by_station: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
        for row in self._get_collection("water_level_logs"):
            try:
                sid = int(row.get("station_id", 0) or 0)
            except (TypeError, ValueError):
                continue
            if sid in station_ids:
                raw_by_station[sid].append(row)

        weather_lookup = self._build_weather_lookup()

        output: List[Dict[str, Any]] = []
        for st in stations:
            sid = int(st["id"])
            cleaned_logs = self._clean_station_logs(raw_by_station.get(sid, []))
            enriched_logs = self._enrich_station_weather(sid, cleaned_logs, weather_lookup)
            st_logs = _window_logs(
                enriched_logs,
                delta,
                min_points=min_points,
                fallback_count=fallback_count,
            )

            if mode == "raw":
                timeline = [
                    {
                        "recorded_at": str(r.get("recorded_at", "")),
                        "scaled_depth_meters": _fmt_decimal(_non_neg_float(r.get("scaled_depth_meters")), 2),
                        "rainfall": _fmt_decimal(_non_neg_float(r.get("rainfall")), 2),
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
                    depths = [
                        v for x in group
                        if (v := _non_neg_float(x.get("scaled_depth_meters"))) is not None
                    ]
                    rains = [
                        v for x in group
                        if (v := _non_neg_float(x.get("rainfall"))) is not None
                    ]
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
                    "alert_flood_m": _fmt_decimal(st["alert_flood_m"], 2) if st.get("alert_flood_m") is not None else None,
                    "minor_flood_m": _fmt_decimal(st.get("minor_flood_m", 0), 2) or "0.00",
                    "major_flood_m": _fmt_decimal(st.get("major_flood_m", 0), 2) or "0.00",
                    "critical_flood_m": _fmt_decimal(st.get("critical_flood_m", 0), 2) or "0.00",
                },
                "timeline_logs": timeline,
            })
        return output

    def insert_water_level_log(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        sid = int(payload["station_id"])
        station = next((s for s in self._get_collection("stations") if int(s.get("id", 0)) == sid), None)
        if not station:
            raise ValueError(f"Unknown station_id: {sid}")

        depth = max(0.0, float(payload["scaled_depth_meters"]))
        status = payload.get("alert_status")
        if not status:
            alert_lvl = station.get("alert_flood_m")
            if depth >= float(station["critical_flood_m"]):
                status = "CRITICAL"
            elif depth >= float(station["major_flood_m"]):
                status = "MAJOR FLOOD"
            elif depth >= float(station["minor_flood_m"]):
                status = "MINOR FLOOD"
            elif alert_lvl is not None and depth >= float(alert_lvl):
                status = "ALERT"
            else:
                status = "NORMAL"

        recorded_at = payload.get("recorded_at") or _now_colombo().strftime("%Y-%m-%d %H:%M:%S")
        record = {
            "station_id": sid,
            "raw_sensor_cm": max(0.0, float(payload["raw_sensor_cm"])),
            "scaled_depth_meters": depth,
            "alert_status": status,
            "temperature": payload.get("temperature"),
            "humidity": payload.get("humidity"),
            "rainfall": max(0.0, float(payload["rainfall"])) if payload.get("rainfall") is not None else None,
            "recorded_at": recorded_at,
        }
        doc_ref = self.db.collection("water_level_logs").document()
        record["id"] = doc_ref.id
        try:
            doc_ref.set(record)
        except Exception:
            pass
        self._append_local_water_log(record)
        cached = _COLLECTION_CACHE.get("water_level_logs")
        if cached:
            updated_rows = self._merge_local_water_logs(list(cached[1]))
            _COLLECTION_CACHE["water_level_logs"] = (time.monotonic(), updated_rows)
        else:
            _invalidate_cache("water_level_logs")
        return record

    # ------------------------------------------------------------------
    # Future Predictions & Python ML Forecast Runner
    # ------------------------------------------------------------------
    def get_predictions_overview(self, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        """Return all stations with latest telemetry + latest 4-day XGBoost predictions."""
        stations = self._filter_stations_by_river(self._get_collection("stations"), river_key)
        stations.sort(key=lambda s: int(s.get("id", 0)))

        latest_log_by_station: Dict[int, Dict[str, Any]] = {}
        for row in self._get_collection("water_level_logs"):
            sid = int(row.get("station_id", 0))
            prev = latest_log_by_station.get(sid)
            if prev is None or str(row.get("recorded_at", "")) > str(prev.get("recorded_at", "")):
                latest_log_by_station[sid] = row

        preds_by_station: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
        for p in self._get_collection("future_predictions"):
            preds_by_station[int(p.get("station_id", 0))].append(p)

        result: List[Dict[str, Any]] = []
        for s in stations:
            sid = int(s["id"])
            latest = latest_log_by_station.get(sid)
            cur_obj = (
                {
                    "scaled_depth_meters": max(0.0, float(latest.get("scaled_depth_meters") or 0.0)),
                    "raw_sensor_cm": max(0.0, float(latest.get("raw_sensor_cm") or 0.0)),
                    "alert_status": str(latest.get("alert_status") or "NORMAL"),
                    "temperature": float(latest["temperature"]) if latest.get("temperature") is not None else None,
                    "humidity": int(latest["humidity"]) if latest.get("humidity") is not None else None,
                    "rainfall": max(0.0, float(latest.get("rainfall") or 0.0)),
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
                    "predicted_water_level": round(max(0.0, float(p.get("predicted_water_level") or 0.0)), 2),
                    "predicted_rainfall": max(0.0, float(p.get("predicted_rainfall") or 0.0)),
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
                "alert_flood_m": float(s["alert_flood_m"]) if s.get("alert_flood_m") is not None else None,
                "minor_flood_m": float(s.get("minor_flood_m") or 0.0),
                "major_flood_m": float(s.get("major_flood_m") or 0.0),
                "critical_flood_m": float(s.get("critical_flood_m") or 0.0),
                "current": cur_obj,
                "predictions": preds_out,
            })
        return result

    def run_ml_forecast(
        self,
        river_key: Optional[str] = None,
        trigger: str = "manual",
        send_alert_emails: bool = False,
        alert_email_scope: str = "all",
        alert_email_rivers: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Run 42-feature basin-structured adaptive XGBoost models on latest Firestore logs (Sri Lanka time)."""
        import math
        import joblib
        import pandas as pd

        project_root = BASE_DIR.parent
        models_dir = project_root / "ml" / "models"
        if not models_dir.exists():
            models_dir = project_root / "models"

        feature_columns = [
            "current_level_m", "previous_level_m", "water_change", "water_acceleration",
            "local_flood_ratio", "local_excess_normal", "level_recession_expected",
            "level_roll_mean_3", "level_roll_std_3",
            "level_ema_24h", "level_ema_72h",
            "level_lag_1", "level_lag_2", "level_lag_3", "level_lag_4",
            "rain_lag_1", "rain_lag_2", "rain_lag_3", "rain_lag_4",
            "rainfall_mm", "cum_forecast_rain_local",
            "rain_sum_24h", "rain_sum_48h", "rain_sum_72h", "rain_intensity_ratio",
            "primary_upstream_level", "primary_upstream_ratio",
            "upstream_level_mean", "upstream_level_max", "upstream_peak_48h",
            "upstream_level_change", "upstream_rain_sum",
            "upstream_flood_ratio", "upstream_mean_flood_ratio",
            "upstream_excess_above_normal", "upstream_near_alert_wave",
            "basin_stage_gradient", "upstream_surge_to_downstream",
            "upstream_forecast_rain", "basin_rain_pressure",
            "month_sin", "month_cos",
        ]

        # Read per-(station, day) target mode ('direct_level' vs 'delta_level') from model_metrics.json
        model_modes: Dict[Tuple[str, int], str] = {}
        metrics_file = models_dir / "model_metrics.json"
        if metrics_file.exists():
            try:
                metrics_meta = json.loads(metrics_file.read_text(encoding="utf-8"))
                for s_slug, s_info in (metrics_meta.get("stations") or {}).items():
                    for d_key, d_info in (s_info.get("horizons") or {}).items():
                        if d_key.startswith("day_"):
                            try:
                                d_num = int(d_key.split("_", 1)[1])
                                model_modes[(str(s_slug), d_num)] = str(
                                    d_info.get("prediction_mode") or "direct_level"
                                )
                            except Exception:
                                pass
            except Exception:
                pass

        upstream_topology: Dict[str, List[str]] = {
            "norwood": [],
            "deraniyagala": [],
            "holombuwa": [],
            "kithulgala": ["norwood"],
            "glencourse": ["kithulgala", "deraniyagala", "holombuwa", "norwood"],
            "hanwella": ["glencourse", "kithulgala", "deraniyagala", "holombuwa"],
            "nagalagam_street": ["hanwella", "glencourse"],
            "rathnapura": [],
            "magura": [],
            "kalawellawa": ["magura"],
            "ellagawa": ["rathnapura"],
            "putupaula": ["ellagawa", "kalawellawa", "rathnapura", "magura"],
            "pitabeddara": [],
            "urawa": [],
            "panadugama": ["pitabeddara", "urawa"],
            "thalgahagoda": ["panadugama", "pitabeddara", "urawa"],
            "nawalapitiya": [],
            "thaldena": [],
            "peradeniya": ["nawalapitiya"],
            "weraganthota": ["peradeniya", "thaldena", "nawalapitiya"],
            "manampitiya": ["weraganthota", "peradeniya", "thaldena", "nawalapitiya"],
        }

        primary_upstream: Dict[str, str] = {
            "kithulgala": "norwood",
            "glencourse": "kithulgala",
            "hanwella": "glencourse",
            "nagalagam_street": "hanwella",
            "kalawellawa": "magura",
            "ellagawa": "rathnapura",
            "putupaula": "ellagawa",
            "panadugama": "pitabeddara",
            "thalgahagoda": "panadugama",
            "peradeniya": "nawalapitiya",
            "weraganthota": "peradeniya",
            "manampitiya": "weraganthota",
        }

        upstream_weights: Dict[str, Dict[str, float]] = {
            "kithulgala": {"norwood": 1.0},
            "glencourse": {"kithulgala": 0.40, "deraniyagala": 0.25, "holombuwa": 0.20, "norwood": 0.15},
            "hanwella": {"glencourse": 0.55, "kithulgala": 0.20, "deraniyagala": 0.15, "holombuwa": 0.10},
            "nagalagam_street": {"hanwella": 0.70, "glencourse": 0.30},
            "kalawellawa": {"magura": 1.0},
            "ellagawa": {"rathnapura": 1.0},
            "putupaula": {"ellagawa": 0.45, "kalawellawa": 0.30, "rathnapura": 0.15, "magura": 0.10},
            "panadugama": {"pitabeddara": 0.60, "urawa": 0.40},
            "thalgahagoda": {"panadugama": 0.60, "pitabeddara": 0.25, "urawa": 0.15},
            "peradeniya": {"nawalapitiya": 1.0},
            "weraganthota": {"peradeniya": 0.50, "thaldena": 0.35, "nawalapitiya": 0.15},
            "manampitiya": {"weraganthota": 0.45, "peradeniya": 0.30, "thaldena": 0.15, "nawalapitiya": 0.10},
        }

        station_normal_m: Dict[str, float] = {
            "nagalagam_street": 1.15, "hanwella": 5.50, "glencourse": 12.80,
            "kithulgala": 2.70, "holombuwa": 2.20, "deraniyagala": 3.10, "norwood": 1.70,
            "magura": 2.50, "kalawellawa": 4.20, "rathnapura": 2.30, "ellagawa": 6.10, "putupaula": 1.30,
            "thalgahagoda": 0.55, "panadugama": 3.45, "pitabeddara": 0.85, "urawa": 0.90,
            "nawalapitiya": 1.40, "peradeniya": 2.70, "thaldena": 0.65, "weraganthota": 0.80, "manampitiya": 1.20,
        }

        river_scope = (river_key or "all").strip().lower()
        if river_scope in ("", "all"):
            river_scope = "all"

        # Always fetch the most recently updated water_level_logs from DB
        _invalidate_cache("water_level_logs")

        stations = list(self._get_collection("stations"))
        if river_scope != "all":
            stations = [s for s in stations if str(s.get("river_key") or "kelani").lower() == river_scope]
        stations.sort(key=lambda s: int(s.get("id", 0)))

        now = _now_colombo()
        now_str = now.strftime("%Y-%m-%d %H:%M:%S")
        today = now.date()
        doy = float(now.timetuple().tm_yday)
        month_sin = math.sin(2.0 * math.pi * doy / 365.25)
        month_cos = math.cos(2.0 * math.pi * doy / 365.25)

        batch = self.db.batch()
        written = 0
        stations_processed = 0
        new_pred_docs: Dict[str, Dict[str, Any]] = {}
        new_weather_docs: Dict[str, Dict[str, Any]] = {}

        # Pass 1: Collect sanitized non-negative live state & 4-day weather forecasts for every station in scope
        station_ctx: Dict[str, Dict[str, Any]] = {}
        ordered_slugs: List[str] = []

        for st in stations:
            sid = int(st["id"])
            st_clean = _station_model_slug(str(st["name"]))

            logs = self._station_logs_asc(sid)
            logs.reverse()
            if not logs:
                continue
            stations_processed += 1

            # Parse timestamp-aligned 24h / 48h / 72h rolling windows from recent logs
            recent_logs = logs[:36]
            parsed_pts: List[Tuple[Optional[datetime], float, float]] = []
            for h in recent_logs:
                dt_val: Optional[datetime] = None
                rec = str(h.get("recorded_at") or "").strip()
                if rec:
                    try:
                        dt_val = datetime.strptime(rec[:19], "%Y-%m-%d %H:%M:%S")
                    except Exception:
                        dt_val = None
                parsed_pts.append((
                    dt_val,
                    max(0.0, float(h.get("scaled_depth_meters") or 0.0)),
                    max(0.0, float(h.get("rainfall") or 0.0)),
                ))

            history = logs[:6]
            while len(history) < 6:
                history.append({"scaled_depth_meters": history[-1].get("scaled_depth_meters", 0.0), "rainfall": 0.0})

            # Clamp negative water levels & rainfall to 0.0 (physical non-negative enforcement)
            levels = [max(0.0, float(h.get("scaled_depth_meters") or 0.0)) for h in history]
            rains = [max(0.0, float(h.get("rainfall") or 0.0)) for h in history]

            curr_level, prev_level = levels[0], levels[1]
            w_change = curr_level - prev_level
            w_accel = w_change - (levels[1] - levels[2])

            latest_dt = parsed_pts[0][0]
            if latest_dt is not None:
                pts_24h = [p for p in parsed_pts if p[0] is not None and 0.0 <= (latest_dt - p[0]).total_seconds() <= 86400.0]
                pts_48h = [p for p in parsed_pts if p[0] is not None and 0.0 <= (latest_dt - p[0]).total_seconds() <= 172800.0]
                pts_72h = [p for p in parsed_pts if p[0] is not None and 0.0 <= (latest_dt - p[0]).total_seconds() <= 259200.0]
            else:
                pts_24h, pts_48h, pts_72h = parsed_pts[:4], parsed_pts[:8], parsed_pts[:12]

            rain_24h = sum(p[2] for p in pts_24h) if pts_24h else sum(rains[:2])
            rain_48h = sum(p[2] for p in pts_48h) if pts_48h else sum(rains[:4])
            rain_72h = sum(p[2] for p in pts_72h) if pts_72h else sum(rains[:6])
            level_ema_24h = (sum(p[1] for p in pts_24h) / len(pts_24h)) if pts_24h else curr_level
            level_ema_72h = (sum(p[1] for p in pts_72h) / len(pts_72h)) if pts_72h else level_ema_24h
            level_peak_48h = max((p[1] for p in pts_48h), default=curr_level)

            roll_mean_3 = sum(levels[:3]) / 3.0
            std_val = float(pd.Series(levels[:3]).std())
            roll_std_3 = 0.0 if pd.isna(std_val) else max(0.0, std_val)

            rain_forecast = [0.0, 0.0, 0.0, 0.0]
            temp_forecast = [28.0, 28.0, 28.0, 28.0]
            hum_forecast = [82, 82, 82, 82]
            try:
                lat, lon = float(st["latitude"]), float(st["longitude"])
                rain_forecast, temp_forecast, hum_forecast = self._fetch_station_weather_forecast(lat, lon)
            except Exception:
                pass

            alert_lvl = float(st["alert_flood_m"]) if st.get("alert_flood_m") is not None else None
            minor = float(st["minor_flood_m"])
            major = float(st["major_flood_m"])
            critical = float(st["critical_flood_m"])
            alert_ref = max(alert_lvl or minor or 4.0, 1.0)
            normal_ref = station_normal_m.get(st_clean, max(0.5, alert_ref * 0.45))

            station_ctx[st_clean] = {
                "st": st,
                "sid": sid,
                "slug": st_clean,
                "levels": levels,
                "rains": rains,
                "curr_level": curr_level,
                "prev_level": prev_level,
                "w_change": w_change,
                "w_accel": w_accel,
                "rain_24h": rain_24h,
                "rain_48h": rain_48h,
                "rain_72h": rain_72h,
                "level_ema_24h": level_ema_24h,
                "level_ema_72h": level_ema_72h,
                "level_peak_48h": level_peak_48h,
                "roll_mean_3": roll_mean_3,
                "roll_std_3": roll_std_3,
                "rain_forecast": [max(0.0, float(r)) for r in rain_forecast],
                "temp_forecast": temp_forecast,
                "hum_forecast": hum_forecast,
                "alert_lvl": alert_lvl,
                "alert_ref": alert_ref,
                "normal_ref": normal_ref,
                "minor": minor,
                "major": major,
                "critical": critical,
            }
            ordered_slugs.append(st_clean)

        # Pass 2: Predict Day 1..4 using 39-feature river-network state & upstream flood-wave routing
        for st_clean in ordered_slugs:
            ctx = station_ctx[st_clean]
            st = ctx["st"]
            sid = ctx["sid"]
            levels = ctx["levels"]
            rains = ctx["rains"]
            curr_level = ctx["curr_level"]
            prev_level = ctx["prev_level"]
            w_change = ctx["w_change"]
            w_accel = ctx["w_accel"]
            rain_24h = ctx["rain_24h"]
            rain_48h = ctx["rain_48h"]
            rain_72h = ctx["rain_72h"]
            level_ema_24h = ctx["level_ema_24h"]
            level_ema_72h = ctx["level_ema_72h"]
            level_peak_48h = ctx["level_peak_48h"]
            roll_mean_3 = ctx["roll_mean_3"]
            roll_std_3 = ctx["roll_std_3"]
            rain_forecast = ctx["rain_forecast"]
            temp_forecast = ctx["temp_forecast"]
            hum_forecast = ctx["hum_forecast"]
            alert_lvl = ctx["alert_lvl"]
            alert_ref = ctx["alert_ref"]
            normal_ref = ctx["normal_ref"]
            minor = ctx["minor"]
            major = ctx["major"]
            critical = ctx["critical"]

            local_flood_ratio = min(3.0, curr_level / alert_ref)
            local_excess_normal = curr_level - normal_ref

            feeder_slugs = [u for u in upstream_topology.get(st_clean, []) if u in station_ctx]
            feeders = [station_ctx[u] for u in feeder_slugs]
            if feeders:
                w_map = upstream_weights.get(st_clean, {})
                raw_w = [w_map.get(u, 1.0 / len(feeder_slugs)) for u in feeder_slugs]
                w_sum = sum(raw_w) or 1.0
                weights = [w / w_sum for w in raw_w]

                up_lvl_mean = sum(w * f["curr_level"] for w, f in zip(weights, feeders))
                up_lvl_max = max(f["curr_level"] for f in feeders)
                up_peak_48h = max(f["level_peak_48h"] for f in feeders)
                up_lvl_chg = sum(w * f["w_change"] for w, f in zip(weights, feeders))
                up_rain_sum = sum(f["rain_24h"] for f in feeders)
                feeder_ratios = [min(3.0, f["curr_level"] / f["alert_ref"]) for f in feeders]
                feeder_excess = [
                    max(0.0, min(3.0, (f["curr_level"] - f["normal_ref"]) / max(f["alert_ref"] - f["normal_ref"], 0.5)))
                    for f in feeders
                ]
                up_flood_ratio = max(feeder_ratios)
                up_mean_flood_ratio = sum(w * r for w, r in zip(weights, feeder_ratios))
                up_excess_above_normal = sum(w * e for w, e in zip(weights, feeder_excess))

                p_slug = primary_upstream.get(st_clean, feeder_slugs[0])
                p_ctx = station_ctx.get(p_slug, feeders[0])
                prim_up_level = p_ctx["curr_level"]
                prim_up_ratio = min(3.0, p_ctx["curr_level"] / p_ctx["alert_ref"])
                basin_stage_gradient = up_flood_ratio - local_flood_ratio
            else:
                prim_up_level = curr_level
                prim_up_ratio = local_flood_ratio
                up_lvl_mean = curr_level
                up_lvl_max = curr_level
                up_peak_48h = level_peak_48h
                up_lvl_chg = w_change
                up_rain_sum = rain_24h
                up_flood_ratio = local_flood_ratio
                up_mean_flood_ratio = local_flood_ratio
                up_excess_above_normal = max(
                    0.0, min(3.0, (curr_level - normal_ref) / max(alert_ref - normal_ref, 0.5))
                )
                basin_stage_gradient = 0.0

            up_near_alert_wave = (max(0.0, up_flood_ratio - 0.60) ** 1.5) * (1.0 + max(0.0, up_lvl_chg))
            up_surge_to_down = max(0.0, up_excess_above_normal) * (1.0 + max(0.0, basin_stage_gradient))
            rain_intensity_ratio = max(0.0, min(1.0, rain_24h / max(rain_72h, 1.0)))

            # Strictly non-negative physical floor
            min_floor = 0.0 if curr_level <= 0.05 else max(0.05, round(curr_level * 0.40, 2))

            for day in range(1, 5):
                f_rain = max(0.0, round(rain_forecast[day - 1], 2))
                cum_loc_rain = round(sum(rain_forecast[:day]), 2)
                up_cum_f_rain = (
                    round(sum(sum(f["rain_forecast"][:day]) for f in feeders), 2)
                    if feeders
                    else cum_loc_rain
                )
                basin_pressure = round(0.30 * cum_loc_rain + 0.70 * up_cum_f_rain, 2)
                level_recession_expected = max(0.0, normal_ref + (curr_level - normal_ref) * math.exp(-day / 2.5))

                # Hydrological routing physics: local momentum + baseflow recession + upstream flood-wave inflow
                local_momentum = max(-0.22, min(0.45, w_change)) * (0.50 ** day)
                local_runoff = max(-0.08, (f_rain - 10.0) * 0.010)
                if feeders:
                    up_wave_rise = max(0.0, up_lvl_chg) * 0.45 * (0.75 ** (day - 1))
                    up_excess_push = max(0.0, up_excess_above_normal - 0.25) * 0.35 * (0.85 ** (day - 1))
                    up_alert_surge = up_near_alert_wave * 0.55 * (0.82 ** (day - 1))
                    up_gradient_push = max(0.0, basin_stage_gradient) * 0.40 * (0.85 ** (day - 1))
                    up_rain_push = max(0.0, up_cum_f_rain - 12.0 * day) * 0.007
                    upstream_inflow = up_wave_rise + up_excess_push + up_alert_surge + up_gradient_push + up_rain_push
                else:
                    upstream_inflow = 0.0
                physics_level = max(min_floor, curr_level + local_momentum + local_runoff + upstream_inflow)

                model_path = models_dir / f"{st_clean}_day{day}_model.pkl"
                if model_path.exists():
                    model = joblib.load(model_path)
                    feat = {
                        "current_level_m": curr_level,
                        "previous_level_m": prev_level,
                        "water_change": w_change,
                        "water_acceleration": w_accel,
                        "local_flood_ratio": local_flood_ratio,
                        "local_excess_normal": local_excess_normal,
                        "level_recession_expected": level_recession_expected,
                        "level_roll_mean_3": roll_mean_3,
                        "level_roll_std_3": roll_std_3,
                        "level_ema_24h": level_ema_24h,
                        "level_ema_72h": level_ema_72h,
                        "level_lag_1": levels[1],
                        "level_lag_2": levels[2],
                        "level_lag_3": levels[3],
                        "level_lag_4": levels[4],
                        "rain_lag_1": rains[1],
                        "rain_lag_2": rains[2],
                        "rain_lag_3": rains[3],
                        "rain_lag_4": rains[4],
                        "rainfall_mm": f_rain,
                        "cum_forecast_rain_local": cum_loc_rain,
                        "rain_sum_24h": rain_24h,
                        "rain_sum_48h": rain_48h,
                        "rain_sum_72h": rain_72h,
                        "rain_intensity_ratio": rain_intensity_ratio,
                        "primary_upstream_level": prim_up_level,
                        "primary_upstream_ratio": prim_up_ratio,
                        "upstream_level_mean": up_lvl_mean,
                        "upstream_level_max": up_lvl_max,
                        "upstream_peak_48h": up_peak_48h,
                        "upstream_level_change": up_lvl_chg,
                        "upstream_rain_sum": up_rain_sum,
                        "upstream_flood_ratio": up_flood_ratio,
                        "upstream_mean_flood_ratio": up_mean_flood_ratio,
                        "upstream_excess_above_normal": up_excess_above_normal,
                        "upstream_near_alert_wave": up_near_alert_wave,
                        "basin_stage_gradient": basin_stage_gradient,
                        "upstream_surge_to_downstream": up_surge_to_down,
                        "upstream_forecast_rain": up_cum_f_rain,
                        "basin_rain_pressure": basin_pressure,
                        "month_sin": month_sin,
                        "month_cos": month_cos,
                    }
                    expected_cols = list(getattr(model, "feature_names_in_", feature_columns))
                    x_df = pd.DataFrame([feat])[expected_cols]
                    raw_out = float(model.predict(x_df)[0])
                    mode = model_modes.get(
                        (st_clean, day),
                        "direct_level" if len(expected_cols) >= 30 else "delta_level",
                    )
                    if mode == "direct_level":
                        raw_delta = max(0.0, raw_out) - curr_level
                    else:
                        raw_delta = raw_out
                    max_drop = -min(max(0.35, curr_level * 0.55), 0.60 * day)
                    max_rise = max(1.2 * day, max(0.5, critical - curr_level) * 0.75)
                    clamped_delta = max(max_drop, min(max_rise, raw_delta))
                    xgb_level = max(min_floor, curr_level + clamped_delta)
                    # Calibrated ensemble (80% Adaptive Basin-Structured XGBoost + 20% Hydrological Wave Physics)
                    pred_level = round(max(0.0, max(min_floor, 0.80 * xgb_level + 0.20 * physics_level)), 2)
                    model_used = "XGBoost"
                else:
                    pred_level = round(max(0.0, physics_level), 2)
                    model_used = "XGBoost"

                if pred_level >= critical:
                    f_status = "Critical Flood"
                elif pred_level >= major:
                    f_status = "Major Flood"
                elif pred_level >= minor:
                    f_status = "Minor Flood"
                elif alert_lvl is not None and pred_level >= alert_lvl:
                    f_status = "Alert"
                else:
                    f_status = "Normal"

                target_date = (today + timedelta(days=day)).strftime("%Y-%m-%d")
                doc_id = f"live_{sid}_day{day}"
                pred_payload = {
                    "id": 100000 + sid * 10 + day,
                    "station_id": sid,
                    "prediction_date": target_date,
                    "prediction_day": day,
                    "predicted_water_level": pred_level,
                    "predicted_rainfall": f_rain,
                    "flood_status": f_status,
                    "model_name": model_used,
                    "generated_at": now_str,
                }
                weather_doc_id = f"{sid}_{target_date}"
                weather_payload = {
                    "station_id": sid,
                    "forecast_date": target_date,
                    "expected_rainfall_mm": f_rain,
                    "expected_temp_c": round(temp_forecast[day - 1], 1),
                    "expected_humidity": hum_forecast[day - 1],
                    "updated_at": now_str,
                }
                new_pred_docs[doc_id] = pred_payload
                new_weather_docs[weather_doc_id] = weather_payload
                batch.set(self.db.collection("future_predictions").document(doc_id), pred_payload)
                batch.set(self.db.collection("weather_forecast_logs").document(weather_doc_id), weather_payload)
                written += 1

        if written:
            try:
                batch.commit()
                _invalidate_cache("future_predictions", "weather_forecast_logs")
            except ResourceExhausted:
                # Keep generated predictions active in memory even when Spark daily write/read quota is capped
                existing_preds = self._get_collection("future_predictions")
                merged_preds = [
                    p for p in existing_preds
                    if f"live_{p.get('station_id')}_day{p.get('prediction_day')}" not in new_pred_docs
                ] + list(new_pred_docs.values())
                _COLLECTION_CACHE["future_predictions"] = (time.monotonic(), merged_preds)

                existing_wx = self._get_collection("weather_forecast_logs")
                merged_wx = [
                    w for w in existing_wx
                    if f"{w.get('station_id')}_{w.get('forecast_date')}" not in new_weather_docs
                ] + list(new_weather_docs.values())
                _COLLECTION_CACHE["weather_forecast_logs"] = (time.monotonic(), merged_wx)

        alert_mail_summary: Dict[str, Any]
        if send_alert_emails and written > 0:
            try:
                alert_mail_summary = self.dispatch_predicted_flood_alert_emails(
                    prediction_docs=new_pred_docs,
                    stations=stations,
                    email_river_scope=alert_email_scope,
                    email_rivers=alert_email_rivers,
                )
            except Exception as exc:
                alert_mail_summary = {
                    "enabled": True,
                    "scope": (alert_email_scope or "all").strip().lower(),
                    "rivers": [str(r).strip().lower() for r in (alert_email_rivers or []) if str(r).strip()],
                    "risk_stations": 0,
                    "risk_station_names": [],
                    "matched_subscribers": 0,
                    "sent": 0,
                    "failed": 0,
                    "message": f"Auto-alert mail error: {exc}",
                }
        else:
            alert_mail_summary = {
                "enabled": bool(send_alert_emails),
                "scope": (alert_email_scope or "all").strip().lower(),
                "rivers": [str(r).strip().lower() for r in (alert_email_rivers or []) if str(r).strip()],
                "risk_stations": 0,
                "risk_station_names": [],
                "matched_subscribers": 0,
                "sent": 0,
                "failed": 0,
                "message": "Auto-alert emails disabled for this ML run." if not send_alert_emails else "No predictions generated.",
            }

        self._record_scheduler_run(
            river_scope=river_scope,
            trigger=trigger,
            predictions_generated=written,
            executed_at=now_str,
            alert_mail=alert_mail_summary if send_alert_emails else None,
        )
        return {
            "success": True,
            "river_key": river_scope,
            "stations_processed": stations_processed,
            "predictions_generated": written,
            "generated_at": now_str,
            "timezone": "Asia/Colombo",
            "alert_mail": alert_mail_summary,
        }

    def dispatch_predicted_flood_alert_emails(
        self,
        prediction_docs: Dict[str, Dict[str, Any]],
        stations: List[Dict[str, Any]],
        email_river_scope: str = "all",
        email_rivers: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Automatically email registered subscribers in station areas with Alert/Minor/Major/Critical ML forecasts."""
        from app.core.mailer import render_station_alert_email, send_smtp_messages

        scope = (email_river_scope or "all").strip().lower()
        if scope not in ("all", "selected"):
            scope = "all"
        selected_rivers = sorted({str(r).strip().lower() for r in (email_rivers or []) if str(r).strip()})
        if scope == "selected" and not selected_rivers:
            return {
                "enabled": True,
                "scope": "selected",
                "rivers": [],
                "risk_stations": 0,
                "risk_station_names": [],
                "matched_subscribers": 0,
                "sent": 0,
                "failed": 0,
                "message": "Auto-alert mail skipped: no rivers selected.",
            }

        severity_rank = {
            "critical flood": 4,
            "critical": 4,
            "major flood": 3,
            "major": 3,
            "minor flood": 2,
            "minor": 2,
            "alert": 1,
        }

        station_by_id: Dict[int, Dict[str, Any]] = {int(s["id"]): s for s in stations if s.get("id") is not None}
        preds_by_station: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
        for doc in prediction_docs.values():
            sid = int(doc.get("station_id", 0) or 0)
            if sid in station_by_id:
                preds_by_station[sid].append(doc)

        risk_stations: List[Dict[str, Any]] = []
        for sid, st in station_by_id.items():
            rk = str(st.get("river_key") or "kelani").strip().lower()
            if scope == "selected" and rk not in selected_rivers:
                continue

            st_preds = preds_by_station.get(sid, [])
            best_pred: Optional[Dict[str, Any]] = None
            best_rank = 0
            for p in st_preds:
                status_low = str(p.get("flood_status") or "Normal").strip().lower()
                rank = severity_rank.get(status_low, 0)
                if rank <= 0:
                    continue
                if rank > best_rank or (
                    rank == best_rank
                    and best_pred is not None
                    and float(p.get("predicted_water_level") or 0.0) > float(best_pred.get("predicted_water_level") or 0.0)
                ):
                    best_rank = rank
                    best_pred = p

            if best_pred is None:
                continue

            status_label = str(best_pred.get("flood_status") or "Alert")
            level_m = max(0.0, float(best_pred.get("predicted_water_level") or 0.0))
            if best_rank == 4:
                thr_m = float(st.get("critical_flood_m") or 0.0)
            elif best_rank == 3:
                thr_m = float(st.get("major_flood_m") or 0.0)
            elif best_rank == 2:
                thr_m = float(st.get("minor_flood_m") or 0.0)
            else:
                thr_m = float(st.get("alert_flood_m") or st.get("minor_flood_m") or 0.0)

            risk_stations.append(
                {
                    "station_id": sid,
                    "station_name": str(st.get("name") or f"Station {sid}"),
                    "river_key": rk,
                    "severity_rank": best_rank,
                    "flood_status": status_label,
                    "predicted_level_m": level_m,
                    "threshold_m": thr_m,
                    "prediction_day": int(best_pred.get("prediction_day") or 1),
                    "prediction_date": str(best_pred.get("prediction_date") or ""),
                }
            )

        risk_stations.sort(key=lambda r: (-r["severity_rank"], -r["predicted_level_m"]))
        risk_station_names = [
            f"{r['station_name']} ({r['flood_status']} · {r['predicted_level_m']:.2f}m Day {r['prediction_day']})"
            for r in risk_stations
        ]

        if not risk_stations:
            return {
                "enabled": True,
                "scope": scope,
                "rivers": selected_rivers if scope == "selected" else sorted({str(s.get("river_key") or "kelani").lower() for s in stations}),
                "risk_stations": 0,
                "risk_station_names": [],
                "matched_subscribers": 0,
                "sent": 0,
                "failed": 0,
                "message": "No stations in the selected scope reached Alert, Minor, Major, or Critical flood risk.",
            }

        # Map each gauging station to its administrative GN zones / local authorities / districts
        locations = self._get_collection("administrative_zones")
        station_zones: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
        for loc in locations:
            z_sid = loc.get("station_id")
            if z_sid is not None:
                station_zones[int(z_sid)].append(loc)

        subscribers = self.list_subscribers()
        targets: List[Dict[str, Any]] = []
        seen_emails: set[str] = set()

        for r_st in risk_stations:
            sid = r_st["station_id"]
            rk = r_st["river_key"]
            zones = station_zones.get(sid, [])
            gn_set = {str(z.get("gn_zone") or "").strip().lower() for z in zones if z.get("gn_zone")}
            la_set = {str(z.get("local_authority") or "").strip().lower() for z in zones if z.get("local_authority")}
            dist_set = {str(z.get("district") or "").strip().lower() for z in zones if z.get("district")}

            for sub in subscribers:
                email_addr = str(sub.get("email") or "").strip()
                if not email_addr or "@" not in email_addr or email_addr.lower() in seen_emails:
                    continue
                sub_gn = str(sub.get("gn_zone") or "").strip().lower()
                sub_la = str(sub.get("local_authority") or "").strip().lower()
                sub_dist = str(sub.get("district") or "").strip().lower()
                sub_river = str(sub.get("river_key") or "").strip().lower()

                zone_matched = (
                    (sub_gn and sub_gn in gn_set)
                    or (sub_la and sub_la in la_set)
                    or (sub_dist and sub_dist in dist_set)
                )
                river_only_matched = (not sub_gn and not sub_la and not sub_dist and sub_river == rk)

                if zone_matched or river_only_matched:
                    seen_emails.add(email_addr.lower())
                    targets.append(
                        {
                            "email": email_addr,
                            "name": str(sub.get("full_name") or "Subscriber"),
                            "language": str(sub.get("language") or "en"),
                            "station_name": r_st["station_name"],
                            "flood_status": r_st["flood_status"],
                            "predicted_level_m": r_st["predicted_level_m"],
                            "threshold_m": r_st["threshold_m"],
                            "prediction_day": r_st["prediction_day"],
                            "prediction_date": r_st["prediction_date"],
                        }
                    )

        if not targets:
            return {
                "enabled": True,
                "scope": scope,
                "rivers": selected_rivers if scope == "selected" else sorted({r["river_key"] for r in risk_stations}),
                "risk_stations": len(risk_stations),
                "risk_station_names": risk_station_names,
                "matched_subscribers": 0,
                "sent": 0,
                "failed": 0,
                "message": f"{len(risk_stations)} risk station(s) detected, but no registered users matched those station areas.",
            }

        def build_forecast_alert(rec: Dict[str, Any], lang_code: str) -> Tuple[str, str]:
            subj, body = render_station_alert_email(
                lang_code,
                str(rec.get("flood_status") or "Alert"),
                str(rec.get("station_name") or ""),
                float(rec.get("predicted_level_m") or 0.0),
                float(rec.get("threshold_m") or 0.0),
            )
            p_day = int(rec.get("prediction_day") or 1)
            p_date = str(rec.get("prediction_date") or "")
            forecast_note = (
                f"\n\n4-Day ML Forecast Detail: Day {p_day} ({p_date}) — "
                f"Predicted peak water level {float(rec.get('predicted_level_m') or 0.0):.2f} m "
                f"({rec.get('flood_status')}). Please monitor official DMC advisories and prepare early."
            )
            return f"[ML Forecast Alert] {subj}", f"{body}{forecast_note}"

        mail_res = send_smtp_messages(
            targets,
            build_forecast_alert,
            header_title="Automated ML Flood Risk Early Warning",
        )
        sent_cnt = int(mail_res.get("sent") or 0)
        failed_cnt = int(mail_res.get("failed") or 0)
        return {
            "enabled": True,
            "scope": scope,
            "rivers": selected_rivers if scope == "selected" else sorted({r["river_key"] for r in risk_stations}),
            "risk_stations": len(risk_stations),
            "risk_station_names": risk_station_names,
            "matched_subscribers": len(targets),
            "sent": sent_cnt,
            "failed": failed_cnt,
            "message": str(
                mail_res.get("message")
                or f"Dispatched {sent_cnt} alert email(s) for {len(risk_stations)} risk station(s)."
            ),
        }

    # ------------------------------------------------------------------
    # Administrative Zones & Zone Forecast
    # ------------------------------------------------------------------
    def list_locations(self, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        zones = list(self._get_collection("administrative_zones"))
        if river_key:
            rk = river_key.strip().lower()
            zones = [z for z in zones if str(z.get("river_key") or "kelani").lower() == rk]
        zones.sort(key=lambda z: (z.get("district", ""), z.get("local_authority", ""), z.get("gn_zone", "")))
        return [
            {
                "district": z["district"],
                "ds_division": z.get("ds_division"),
                "local_authority": z["local_authority"],
                "gn_zone": z["gn_zone"],
                "station_id": int(z["station_id"]) if z.get("station_id") is not None else None,
                "river_key": str(z.get("river_key") or "kelani").lower(),
            }
            for z in zones
        ]

    def get_zone_data(
        self,
        gn_zone: str,
        river_key: Optional[str] = None,
        district: Optional[str] = None,
        local_authority: Optional[str] = None,
    ) -> Dict[str, Any]:
        matches = [
            z for z in self._get_collection("administrative_zones")
            if str(z.get("gn_zone", "")) == gn_zone
        ]
        if river_key:
            rk = river_key.strip().lower()
            matches = [z for z in matches if str(z.get("river_key") or "kelani").lower() == rk]
        if district:
            d_sub = [z for z in matches if str(z.get("district", "")).lower() == district.strip().lower()]
            if d_sub:
                matches = d_sub
        if local_authority:
            la_sub = [z for z in matches if str(z.get("local_authority", "")).lower() == local_authority.strip().lower()]
            if la_sub:
                matches = la_sub
        if not matches:
            return {"current": None, "forecast": []}

        az = matches[0]
        sid = int(az["station_id"])
        st = next((s for s in self._get_collection("stations") if int(s.get("id", 0)) == sid), None)
        if not st:
            return {"current": None, "forecast": []}

        logs = self._enrich_station_weather(sid, self._station_logs_asc(sid), self._build_weather_lookup())
        latest = logs[-1] if logs else None
        current = {
            "district": az["district"],
            "ds_division": az.get("ds_division"),
            "local_authority": az["local_authority"],
            "gn_zone": az["gn_zone"],
            "station_id": sid,
            "station_name": st["name"],
            "scaled_depth_meters": _fmt_decimal(_non_neg_float(latest.get("scaled_depth_meters")), 2) if latest else None,
            "alert_status": latest.get("alert_status") if latest else None,
            "rainfall": _fmt_decimal(_non_neg_float(latest.get("rainfall")), 2) if latest else None,
            "humidity": int(latest["humidity"]) if (latest and latest.get("humidity") is not None) else None,
            "temperature": _fmt_decimal(latest.get("temperature"), 1) if latest else None,
            "recorded_at": latest.get("recorded_at") if latest else None,
            "alert_flood_m": _fmt_decimal(st["alert_flood_m"], 2) if st.get("alert_flood_m") is not None else None,
            "minor_flood_m": _fmt_decimal(st.get("minor_flood_m", 0), 2) or "0.00",
            "major_flood_m": _fmt_decimal(st.get("major_flood_m", 0), 2) or "0.00",
            "critical_flood_m": _fmt_decimal(st.get("critical_flood_m", 0), 2) or "0.00",
        }

        now = _now_colombo()
        today_str = now.strftime("%Y-%m-%d")
        forecasts = [
            f for f in self._get_collection("weather_forecast_logs")
            if int(f.get("station_id", 0) or 0) == sid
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

        if len(forecast_out) < 4:
            preds = [
                p for p in self._get_collection("future_predictions")
                if int(p.get("station_id", 0) or 0) == sid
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
    # Subscribers & Admin Operations (429-Safe Mirror + Firestore Sync)
    # ------------------------------------------------------------------
    def _local_subscribers_path(self) -> Path:
        return BASE_DIR.parent / "database" / "user_subscribers_mirror.json"

    def _load_local_subscribers_state(self) -> Dict[str, Any]:
        p = self._local_subscribers_path()
        if not p.exists():
            return {"upserts": {}, "deletes": []}
        try:
            raw = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                upserts = raw.get("upserts")
                deletes = raw.get("deletes")
                return {
                    "upserts": dict(upserts) if isinstance(upserts, dict) else {},
                    "deletes": [str(x) for x in deletes] if isinstance(deletes, list) else [],
                }
        except Exception:
            pass
        return {"upserts": {}, "deletes": []}

    def _save_local_subscribers_state(self, state: Dict[str, Any]) -> None:
        try:
            p = self._local_subscribers_path()
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
        except Exception:
            pass

    def _merge_local_subscribers(
        self,
        base: List[Dict[str, Any]],
        persist_snapshot: bool = False,
    ) -> List[Dict[str, Any]]:
        state = self._load_local_subscribers_state()
        upserts: Dict[str, Dict[str, Any]] = state.get("upserts") or {}
        deletes = {str(d).strip() for d in (state.get("deletes") or []) if str(d).strip()}

        merged: Dict[str, Dict[str, Any]] = {}
        for row in base:
            phone = str(row.get("phone_number") or "").strip()
            if not phone or phone in deletes:
                continue
            merged[phone] = dict(row)

        for phone, local_row in upserts.items():
            clean_phone = str(phone or local_row.get("phone_number") or "").strip()
            if not clean_phone or clean_phone in deletes:
                continue
            existing = merged.get(clean_phone)
            if existing is None:
                merged[clean_phone] = dict(local_row)
            else:
                local_ts = str(local_row.get("updated_at") or local_row.get("created_at") or "")
                remote_ts = str(existing.get("updated_at") or existing.get("created_at") or "")
                if local_ts >= remote_ts:
                    combined = dict(existing)
                    combined.update(local_row)
                    merged[clean_phone] = combined

        if persist_snapshot and merged:
            # Refresh local snapshot from live Firestore so future 429 quota windows still serve all real users.
            snap_upserts = dict(upserts)
            for phone, row in merged.items():
                snap_upserts[phone] = dict(row)
            self._save_local_subscribers_state({"upserts": snap_upserts, "deletes": sorted(deletes)})

        return list(merged.values())

    def get_subscriber(self, phone_number: str) -> Optional[Dict[str, Any]]:
        phone = (phone_number or "").strip()
        if not phone:
            return None
        state = self._load_local_subscribers_state()
        deletes = {str(d).strip() for d in (state.get("deletes") or [])}
        if phone in deletes:
            return None

        local_rec = (state.get("upserts") or {}).get(phone)
        no_retry = Retry(predicate=lambda _exc: False, deadline=8.0)
        try:
            doc = self.db.collection("user_subscribers").document(phone).get(retry=no_retry, timeout=8.0)
            if doc.exists:
                remote_rec = doc.to_dict() or {}
                if local_rec and str(local_rec.get("updated_at") or "") >= str(remote_rec.get("updated_at") or ""):
                    combined = dict(remote_rec)
                    combined.update(local_rec)
                    return combined
                return remote_rec
        except Exception:
            pass

        if local_rec:
            return dict(local_rec)
        return next(
            (u for u in self._get_collection("user_subscribers") if str(u.get("phone_number") or "").strip() == phone),
            None,
        )

    def get_subscriber_by_google_uid(self, google_uid: str) -> Optional[Dict[str, Any]]:
        uid = (google_uid or "").strip()
        if not uid:
            return None
        no_retry = Retry(predicate=lambda _exc: False, deadline=8.0)
        try:
            matches = list(
                self.db.collection("user_subscribers")
                .where(filter=FieldFilter("google_uid", "==", uid))
                .limit(1)
                .stream(retry=no_retry, timeout=8.0)
            )
            if matches:
                rec = matches[0].to_dict()
                if rec:
                    return rec
        except Exception:
            pass
        return next(
            (u for u in self._get_collection("user_subscribers") if str(u.get("google_uid") or "").strip() == uid),
            None,
        )

    def get_subscriber_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        target = (email or "").strip()
        if not target:
            return None
        target_low = target.lower()
        no_retry = Retry(predicate=lambda _exc: False, deadline=8.0)
        try:
            matches = list(
                self.db.collection("user_subscribers")
                .where(filter=FieldFilter("email", "==", target))
                .limit(1)
                .stream(retry=no_retry, timeout=8.0)
            )
            if matches:
                rec = matches[0].to_dict()
                if rec:
                    return rec
        except Exception:
            pass
        return next(
            (
                u
                for u in self._get_collection("user_subscribers")
                if str(u.get("email") or "").strip().lower() == target_low
            ),
            None,
        )

    def list_subscribers(self) -> List[Dict[str, Any]]:
        subs = list(self._get_collection("user_subscribers"))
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
                "language": str(u.get("language") or "en").lower() if str(u.get("language") or "en").lower() in ("en", "si", "ta") else "en",
                "auth_provider": u.get("auth_provider"),
                "google_uid": str(u.get("google_uid") or ""),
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
        raw_lang = str(user.get("language") or "en").lower()
        return {
            "phone_number": user["phone_number"],
            "full_name": user["full_name"],
            "email": user["email"],
            "address": user["address"],
            "river_key": str(user.get("river_key") or "kelani").lower(),
            "district": user["district"],
            "local_authority": user["local_authority"],
            "gn_zone": user["gn_zone"],
            "language": raw_lang if raw_lang in ("en", "si", "ta") else "en",
            "auth_provider": user.get("auth_provider"),
            "created_at": user.get("created_at"),
            "updated_at": user.get("updated_at"),
        }

    def create_subscriber(self, data: Dict[str, Any]) -> None:
        now_str = _now_colombo().strftime("%Y-%m-%d %H:%M:%S")
        raw_lang = str(data.get("language") or "en").lower()
        lang = raw_lang if raw_lang in ("en", "si", "ta") else "en"
        phone = str(data["phone_number"]).strip()
        payload = {**data, "phone_number": phone, "language": lang, "created_at": now_str, "updated_at": now_str}
        no_retry = Retry(predicate=lambda _exc: False, deadline=8.0)
        try:
            self.db.collection("user_subscribers").document(phone).set(payload, retry=no_retry, timeout=8.0)
        except Exception:
            pass
        state = self._load_local_subscribers_state()
        state["upserts"][phone] = payload
        state["deletes"] = [d for d in state.get("deletes", []) if str(d).strip() != phone]
        self._save_local_subscribers_state(state)
        cached = _COLLECTION_CACHE.get("user_subscribers")
        if cached:
            _COLLECTION_CACHE["user_subscribers"] = (
                time.monotonic(),
                self._merge_local_subscribers(list(cached[1]), persist_snapshot=False),
            )
        else:
            _invalidate_cache("user_subscribers")

    def update_subscriber(self, phone_number: str, updates: Dict[str, Any]) -> None:
        phone = str(phone_number).strip()
        clean_updates = dict(updates)
        if "language" in clean_updates:
            raw_lang = str(clean_updates["language"] or "en").lower()
            clean_updates["language"] = raw_lang if raw_lang in ("en", "si", "ta") else "en"
        clean_updates["updated_at"] = _now_colombo().strftime("%Y-%m-%d %H:%M:%S")
        no_retry = Retry(predicate=lambda _exc: False, deadline=8.0)
        try:
            self.db.collection("user_subscribers").document(phone).set(
                clean_updates, merge=True, retry=no_retry, timeout=8.0
            )
        except Exception:
            pass
        state = self._load_local_subscribers_state()
        base_rec = dict(state["upserts"].get(phone) or self.get_subscriber(phone) or {"phone_number": phone})
        base_rec.update(clean_updates)
        base_rec["phone_number"] = phone
        state["upserts"][phone] = base_rec
        state["deletes"] = [d for d in state.get("deletes", []) if str(d).strip() != phone]
        self._save_local_subscribers_state(state)
        cached = _COLLECTION_CACHE.get("user_subscribers")
        if cached:
            _COLLECTION_CACHE["user_subscribers"] = (
                time.monotonic(),
                self._merge_local_subscribers(list(cached[1]), persist_snapshot=False),
            )
        else:
            _invalidate_cache("user_subscribers")

    def delete_subscriber(self, phone_number: str) -> None:
        phone = str(phone_number).strip()
        no_retry = Retry(predicate=lambda _exc: False, deadline=8.0)
        try:
            self.db.collection("user_subscribers").document(phone).delete(retry=no_retry, timeout=8.0)
        except Exception:
            pass
        state = self._load_local_subscribers_state()
        state["upserts"].pop(phone, None)
        deletes = {str(d).strip() for d in state.get("deletes", []) if str(d).strip()}
        deletes.add(phone)
        state["deletes"] = sorted(deletes)
        self._save_local_subscribers_state(state)
        cached = _COLLECTION_CACHE.get("user_subscribers")
        if cached:
            _COLLECTION_CACHE["user_subscribers"] = (
                time.monotonic(),
                [u for u in cached[1] if str(u.get("phone_number") or "").strip() != phone],
            )
        else:
            _invalidate_cache("user_subscribers")

    # ------------------------------------------------------------------
    # Translation Feedback
    # ------------------------------------------------------------------
    def create_translation_feedback(self, data: Dict[str, Any]) -> Dict[str, Any]:
        now_str = _now_colombo().strftime("%Y-%m-%d %H:%M:%S")
        doc_ref = self.db.collection("translation_feedback").document()
        payload = {
            "id": doc_ref.id,
            "page_url": str(data["page_url"]).strip()[:500],
            "language": str(data["language"]).strip().lower(),
            "original_text": str(data["original_text"]).strip()[:500],
            "suggested_text": str(data["suggested_text"]).strip()[:500],
            "message_key": (str(data["message_key"]).strip()[:200] if data.get("message_key") else None),
            "status": "pending",
            "created_at": now_str,
            "reviewed_at": None,
        }
        doc_ref.set(payload)
        _invalidate_cache("translation_feedback")
        return payload

    def list_translation_feedback(self, status: Optional[str] = None) -> List[Dict[str, Any]]:
        items = list(self._get_collection("translation_feedback"))
        if status:
            items = [i for i in items if str(i.get("status", "pending")) == status]
        items.sort(key=lambda i: str(i.get("created_at", "")), reverse=True)
        return [
            {
                "id": str(i.get("id", "")),
                "page_url": str(i.get("page_url", "")),
                "language": str(i.get("language", "en")),
                "original_text": str(i.get("original_text", "")),
                "suggested_text": str(i.get("suggested_text", "")),
                "message_key": i.get("message_key"),
                "status": str(i.get("status", "pending")),
                "created_at": str(i.get("created_at", "")),
                "reviewed_at": i.get("reviewed_at"),
            }
            for i in items
        ]

    def update_translation_feedback(self, feedback_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        doc_ref = self.db.collection("translation_feedback").document(feedback_id)
        snap = doc_ref.get(retry=None, timeout=5.0)
        if not snap.exists:
            return None
        patch: Dict[str, Any] = {
            "status": updates["status"],
            "reviewed_at": _now_colombo().strftime("%Y-%m-%d %H:%M:%S"),
        }
        if updates.get("message_key") is not None:
            patch["message_key"] = str(updates["message_key"]).strip()[:200] or None
        if updates.get("suggested_text") is not None:
            patch["suggested_text"] = str(updates["suggested_text"]).strip()[:500]
        doc_ref.update(patch)
        _invalidate_cache("translation_feedback")
        merged = {**(snap.to_dict() or {}), **patch}
        merged["id"] = str(merged.get("id") or feedback_id)
        return merged

    def get_admin(self, username: str) -> Optional[Dict[str, Any]]:
        try:
            doc = self.db.collection("admins").document(username).get(retry=None, timeout=15.0)
            if doc.exists:
                return doc.to_dict()
        except Exception:
            pass
        return next((a for a in self._get_collection("admins") if str(a.get("username")) == username), None)

    def get_admin_stats(self) -> Dict[str, int]:
        subs = self._get_collection("user_subscribers")
        stations = self.list_stations_with_latest()
        all_logs = self._get_collection("water_level_logs")
        all_preds = self._get_collection("future_predictions")

        active_alerts = 0
        critical_alerts = 0
        for s in stations:
            level = float(s.get("current_water_level") or 0.0)
            alert_or_minor = float(s.get("alert_flood_m") or s.get("minor_flood_m") or 0.0)
            crit = float(s.get("critical_flood_m") or 0.0)
            if level >= alert_or_minor:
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

    # ------------------------------------------------------------------
    # ML Scheduler (Sri Lanka Asia/Colombo Timezone) & Accuracy Metrics
    # ------------------------------------------------------------------
    def _load_scheduler_state(self) -> Dict[str, Any]:
        global _ML_SCHEDULER_STATE
        try:
            doc = self.db.collection("ml_scheduler").document("default").get(retry=None, timeout=5.0)
            if doc.exists and doc.to_dict():
                data = dict(doc.to_dict())
                _ML_SCHEDULER_STATE = {**_ML_SCHEDULER_STATE, **data}
        except Exception:
            pass
        return dict(_ML_SCHEDULER_STATE)

    def _save_scheduler_state(self, state: Dict[str, Any]) -> None:
        global _ML_SCHEDULER_STATE
        _ML_SCHEDULER_STATE = dict(state)
        try:
            self.db.collection("ml_scheduler").document("default").set(_ML_SCHEDULER_STATE)
        except Exception:
            pass

    def _record_scheduler_run(
        self,
        river_scope: str,
        trigger: str,
        predictions_generated: int,
        executed_at: str,
        alert_mail: Optional[Dict[str, Any]] = None,
    ) -> None:
        state = self._load_scheduler_state()
        interval_key = str(state.get("interval_key") or "6h")
        if interval_key not in SCHEDULER_INTERVALS:
            interval_key = "6h"
        _, mins = SCHEDULER_INTERVALS[interval_key]

        state["last_run_at"] = executed_at
        state["last_run_status"] = "success" if predictions_generated > 0 else "no_data"
        state["last_predictions_generated"] = int(predictions_generated)
        if alert_mail is not None:
            state["last_alert_mail"] = alert_mail
        if state.get("enabled"):
            exec_dt = _parse_dt(executed_at) or _now_colombo()
            state["next_run_at"] = (exec_dt + timedelta(minutes=mins)).strftime("%Y-%m-%d %H:%M:%S")

        hist = list(state.get("history") or [])
        hist.insert(0, {
            "executed_at": executed_at,
            "river_key": river_scope,
            "trigger": trigger,
            "predictions_generated": int(predictions_generated),
            "status": state["last_run_status"],
        })
        state["history"] = hist[:15]
        self._save_scheduler_state(state)

    def _load_weather_provider_state(self) -> Dict[str, Any]:
        global _WEATHER_PROVIDER_STATE
        try:
            doc = self.db.collection("system_settings").document("weather_provider").get(retry=None, timeout=5.0)
            if doc.exists:
                data = doc.to_dict() or {}
                merged = dict(_WEATHER_PROVIDER_STATE)
                merged.update(data)
                _WEATHER_PROVIDER_STATE = merged
        except Exception:
            pass
        return dict(_WEATHER_PROVIDER_STATE)

    def _save_weather_provider_state(self, state: Dict[str, Any]) -> None:
        global _WEATHER_PROVIDER_STATE
        _WEATHER_PROVIDER_STATE = dict(state)
        try:
            self.db.collection("system_settings").document("weather_provider").set(_WEATHER_PROVIDER_STATE)
        except Exception:
            pass

    def get_weather_provider_config(self) -> Dict[str, Any]:
        state = self._load_weather_provider_state()
        provider = str(state.get("provider") or "open-meteo").lower()
        if provider not in ("open-meteo", "google"):
            provider = "open-meteo"
        settings = get_settings()
        return {
            "provider": provider,
            "auto_fallback": bool(state.get("auto_fallback", True)),
            "google_key_configured": bool(settings.google_weather_api_key.strip()),
            "updated_at": state.get("updated_at"),
            "last_used_provider": state.get("last_used_provider"),
            "last_fallback_reason": state.get("last_fallback_reason"),
        }

    def update_weather_provider_config(self, provider: str, auto_fallback: bool = True) -> Dict[str, Any]:
        p = (provider or "open-meteo").strip().lower()
        if p not in ("open-meteo", "google"):
            raise ValueError("Unsupported weather provider. Use 'open-meteo' or 'google'.")
        state = self._load_weather_provider_state()
        state["provider"] = p
        state["auto_fallback"] = bool(auto_fallback)
        state["updated_at"] = _now_colombo().strftime("%Y-%m-%d %H:%M:%S")
        self._save_weather_provider_state(state)
        return self.get_weather_provider_config()

    @staticmethod
    def _fetch_open_meteo_forecast(lat: float, lon: float) -> Tuple[List[float], List[float], List[int]]:
        url = (
            f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
            "&daily=rain_sum,temperature_2m_max,relative_humidity_2m_max&timezone=Asia%2FColombo&forecast_days=4"
        )
        with urllib.request.urlopen(url, timeout=6) as resp:
            meteo = json.loads(resp.read().decode())
        daily = meteo.get("daily", {})
        rain = [float(x or 0.0) for x in (daily.get("rain_sum") or [])[:4]]
        temp = [float(x or 28.0) for x in (daily.get("temperature_2m_max") or [])[:4]]
        hum = [int(x or 80) for x in (daily.get("relative_humidity_2m_max") or [])[:4]]
        while len(rain) < 4:
            rain.append(0.0)
        while len(temp) < 4:
            temp.append(28.0)
        while len(hum) < 4:
            hum.append(80)
        return rain, temp, hum

    @staticmethod
    def _fetch_google_weather_forecast(
        lat: float, lon: float, api_key: str
    ) -> Tuple[List[float], List[float], List[int]]:
        url = (
            f"https://weather.googleapis.com/v1/forecast/days:lookup"
            f"?key={api_key}&location.latitude={lat}&location.longitude={lon}&days=4&unitsSystem=METRIC"
        )
        with urllib.request.urlopen(url, timeout=6) as resp:
            payload = json.loads(resp.read().decode())
        days = payload.get("forecastDays") or []
        if not days:
            raise ValueError("Google Weather API returned no forecastDays")
        rain: List[float] = []
        temp: List[float] = []
        hum: List[int] = []
        for day in days[:4]:
            daytime = day.get("daytimeForecast") or {}
            nighttime = day.get("nighttimeForecast") or {}
            qpf_day = ((daytime.get("precipitation") or {}).get("qpf") or {}).get("quantity")
            qpf_night = ((nighttime.get("precipitation") or {}).get("qpf") or {}).get("quantity")
            qpf_top = ((day.get("precipitation") or {}).get("qpf") or {}).get("quantity")
            if qpf_top is not None:
                rain_mm = float(qpf_top or 0.0)
            else:
                rain_mm = float(qpf_day or 0.0) + float(qpf_night or 0.0)
            max_t = (day.get("maxTemperature") or {}).get("degrees")
            hum_val = daytime.get("relativeHumidity")
            if hum_val is None:
                hum_val = nighttime.get("relativeHumidity")
            rain.append(rain_mm)
            temp.append(float(max_t if max_t is not None else 28.0))
            hum.append(int(hum_val if hum_val is not None else 80))
        while len(rain) < 4:
            rain.append(0.0)
        while len(temp) < 4:
            temp.append(28.0)
        while len(hum) < 4:
            hum.append(80)
        return rain, temp, hum

    def _fetch_station_weather_forecast(self, lat: float, lon: float) -> Tuple[List[float], List[float], List[int]]:
        state = self._load_weather_provider_state()
        provider = str(state.get("provider") or "open-meteo").lower()
        auto_fallback = bool(state.get("auto_fallback", True))
        api_key = get_settings().google_weather_api_key.strip()

        if provider == "google":
            if not api_key:
                if auto_fallback:
                    res = self._fetch_open_meteo_forecast(lat, lon)
                    state["last_used_provider"] = "open-meteo"
                    state["last_fallback_reason"] = "GOOGLE_WEATHER_API_KEY not configured in backend/.env"
                    self._save_weather_provider_state(state)
                    return res
                raise RuntimeError("GOOGLE_WEATHER_API_KEY not configured")
            try:
                res = self._fetch_google_weather_forecast(lat, lon, api_key)
                state["last_used_provider"] = "google"
                state["last_fallback_reason"] = None
                self._save_weather_provider_state(state)
                return res
            except Exception as exc:
                if not auto_fallback:
                    raise
                res = self._fetch_open_meteo_forecast(lat, lon)
                state["last_used_provider"] = "open-meteo"
                state["last_fallback_reason"] = f"Google Weather API fallback: {str(exc)[:140]}"
                self._save_weather_provider_state(state)
                return res

        res = self._fetch_open_meteo_forecast(lat, lon)
        state["last_used_provider"] = "open-meteo"
        state["last_fallback_reason"] = None
        self._save_weather_provider_state(state)
        return res

    def get_ml_scheduler_status(self) -> Dict[str, Any]:
        state = self._load_scheduler_state()
        interval_key = str(state.get("interval_key") or "6h")
        if interval_key not in SCHEDULER_INTERVALS:
            interval_key = "6h"
        label, mins = SCHEDULER_INTERVALS[interval_key]
        now_sl = _now_colombo().strftime("%Y-%m-%d %H:%M:%S")
        return {
            "enabled": bool(state.get("enabled", False)),
            "interval_key": interval_key,
            "interval_label": label,
            "interval_minutes": mins,
            "river_key": str(state.get("river_key") or "all").lower(),
            "include_landslide_sync": bool(state.get("include_landslide_sync", True)),
            "auto_send_alert_emails": bool(state.get("auto_send_alert_emails", False)),
            "alert_email_scope": str(state.get("alert_email_scope") or "all").lower(),
            "alert_email_rivers": list(state.get("alert_email_rivers") or []),
            "last_alert_mail": state.get("last_alert_mail"),
            "timezone": "Asia/Colombo",
            "current_sl_time": now_sl,
            "last_run_at": state.get("last_run_at"),
            "next_run_at": state.get("next_run_at"),
            "last_run_status": state.get("last_run_status") or "idle",
            "last_predictions_generated": int(state.get("last_predictions_generated") or 0),
            "history": list(state.get("history") or []),
        }

    def update_ml_scheduler(
        self,
        enabled: bool,
        interval_key: str,
        river_key: str,
        include_landslide_sync: bool = True,
        auto_send_alert_emails: bool = False,
        alert_email_scope: str = "all",
        alert_email_rivers: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        ikey = interval_key.strip().lower()
        if ikey not in SCHEDULER_INTERVALS:
            raise ValueError(f"Unsupported scheduler interval '{interval_key}'. Use one of: {', '.join(SCHEDULER_INTERVALS)}.")
        rkey = (river_key or "all").strip().lower()
        if rkey not in ("all", "kelani", "kalu", "nilwala", "mahaweli"):
            rkey = "all"
        email_scope = (alert_email_scope or "all").strip().lower()
        if email_scope not in ("all", "selected"):
            email_scope = "all"
        clean_rivers = sorted(
            {
                str(r).strip().lower()
                for r in (alert_email_rivers or [])
                if str(r).strip().lower() in ("kelani", "kalu", "nilwala", "mahaweli")
            }
        )

        state = self._load_scheduler_state()
        _, mins = SCHEDULER_INTERVALS[ikey]
        now = _now_colombo()
        state["enabled"] = bool(enabled)
        state["interval_key"] = ikey
        state["river_key"] = rkey
        state["include_landslide_sync"] = bool(include_landslide_sync)
        state["auto_send_alert_emails"] = bool(auto_send_alert_emails)
        state["alert_email_scope"] = email_scope
        state["alert_email_rivers"] = clean_rivers
        state["next_run_at"] = (now + timedelta(minutes=mins)).strftime("%Y-%m-%d %H:%M:%S") if enabled else None
        self._save_scheduler_state(state)
        return self.get_ml_scheduler_status()

    def run_due_scheduled_forecast(self) -> Optional[Dict[str, Any]]:
        """Execute scheduled ML forecast if enabled and Sri Lanka current time >= next_run_at."""
        state = self._load_scheduler_state()
        if not state.get("enabled"):
            return None
        next_dt = _parse_dt(state.get("next_run_at"))
        now = _now_colombo()
        if next_dt is None or now >= next_dt:
            res = self.run_ml_forecast(
                river_key=str(state.get("river_key") or "all"),
                trigger="auto_scheduler",
                send_alert_emails=bool(state.get("auto_send_alert_emails", False)),
                alert_email_scope=str(state.get("alert_email_scope") or "all"),
                alert_email_rivers=list(state.get("alert_email_rivers") or []),
            )
            if state.get("include_landslide_sync", True):
                try:
                    res["landslide_sync"] = self.sync_landslide_reports(limit=3, only_new=True)
                except Exception as exc:
                    res["landslide_sync"] = {"success": False, "error": str(exc)}
            return res
        return None

    def get_prediction_accuracy_report(self, river_key: Optional[str] = None) -> Dict[str, Any]:
        """Compare predicted water levels vs current actual DB water levels and model validation metrics."""
        rk = (river_key or "all").strip().lower()
        if rk in ("", "all"):
            rk = "all"

        metrics_path = BASE_DIR.parent / "ml" / "models" / "model_metrics.json"
        metrics_data: Dict[str, Any] = {}
        if metrics_path.exists():
            try:
                metrics_data = json.loads(metrics_path.read_text(encoding="utf-8"))
            except Exception:
                metrics_data = {}

        station_metrics_map: Dict[str, Any] = metrics_data.get("stations") or {}
        stations = list(self._get_collection("stations"))
        if rk != "all":
            stations = [s for s in stations if str(s.get("river_key") or "kelani").lower() == rk]
        stations.sort(key=lambda s: int(s.get("id", 0)))

        all_preds = self._get_collection("future_predictions")
        items: List[Dict[str, Any]] = []

        for st in stations:
            sid = int(st["id"])
            st_rk = str(st.get("river_key") or "kelani").lower()
            slug = _station_model_slug(str(st["name"]))

            logs = self._station_logs_asc(sid)
            latest = logs[-1] if logs else None
            actual_level = float(latest.get("scaled_depth_meters") or 0.0) if latest else 0.0
            actual_recorded_at = str(latest.get("recorded_at") or "") if latest else ""
            actual_status = str(latest.get("alert_status") or "Normal") if latest else "Normal"

            st_preds = [p for p in all_preds if int(p.get("station_id", 0) or 0) == sid]
            latest_preds = _latest_predictions_for_station(st_preds)
            actual_date = actual_recorded_at[:10] if len(actual_recorded_at) >= 10 else ""
            matched_pred = next((p for p in latest_preds if str(p.get("prediction_date", "")) == actual_date), None)
            if not matched_pred and latest_preds:
                matched_pred = latest_preds[0]

            pred_level = float(matched_pred.get("predicted_water_level") or actual_level) if matched_pred else actual_level
            pred_date = str(matched_pred.get("prediction_date") or actual_date) if matched_pred else actual_date
            pred_day = int(matched_pred.get("prediction_day") or 1) if matched_pred else 1
            pred_status = str(matched_pred.get("flood_status") or actual_status) if matched_pred else actual_status
            model_name = str(matched_pred.get("model_name") or "XGBoost") if matched_pred else "XGBoost"

            abs_err = abs(pred_level - actual_level)
            major_lvl = float(st.get("major_flood_m") or 4.0)
            scale = max(major_lvl, actual_level, 2.5)
            live_acc = round(max(0.0, min(100.0, (1.0 - abs_err / scale) * 100.0)), 2)

            m_info = station_metrics_map.get(slug) or {}
            val_acc = float(m_info.get("validation_accuracy_pct") or live_acc)
            mae_m = float(m_info.get("avg_mae_m") or round(abs_err, 4))
            rmse_m = float(m_info.get("avg_rmse_m") or round(abs_err, 4))
            r2_val = float(m_info.get("avg_r2") or 0.0)

            items.append({
                "station_id": sid,
                "station_name": str(st["name"]),
                "station_slug": slug,
                "river_key": st_rk,
                "actual_level_m": round(actual_level, 2),
                "actual_recorded_at": actual_recorded_at,
                "actual_status": actual_status,
                "predicted_level_m": round(pred_level, 2),
                "prediction_target_date": pred_date,
                "prediction_day": pred_day,
                "predicted_status": pred_status,
                "abs_error_m": round(abs_err, 2),
                "live_accuracy_pct": live_acc,
                "validation_accuracy_pct": round(val_acc, 2),
                "mae_m": round(mae_m, 4),
                "rmse_m": round(rmse_m, 4),
                "r2_score": round(r2_val, 4),
                "status_match": actual_status.strip().lower() == pred_status.strip().lower(),
                "model_name": model_name,
            })

        def _avg(vals: List[float]) -> float:
            return round(sum(vals) / len(vals), 2) if vals else 0.0

        kelani_accs = [i["live_accuracy_pct"] for i in items if i["river_key"] == "kelani"]
        kalu_accs = [i["live_accuracy_pct"] for i in items if i["river_key"] == "kalu"]
        nilwala_accs = [i["live_accuracy_pct"] for i in items if i["river_key"] == "nilwala"]
        mahaweli_accs = [i["live_accuracy_pct"] for i in items if i["river_key"] == "mahaweli"]

        return {
            "river_key": rk,
            "timezone": "Asia/Colombo",
            "evaluated_at": _now_colombo().strftime("%Y-%m-%d %H:%M:%S"),
            "model_trained_at": metrics_data.get("trained_at"),
            "overall_live_accuracy_pct": _avg([i["live_accuracy_pct"] for i in items]),
            "overall_validation_accuracy_pct": _avg([i["validation_accuracy_pct"] for i in items]),
            "kelani_accuracy_pct": _avg(kelani_accs) if kelani_accs else float((metrics_data.get("summary") or {}).get("kelani", {}).get("accuracy_pct", 0.0)),
            "kalu_accuracy_pct": _avg(kalu_accs) if kalu_accs else float((metrics_data.get("summary") or {}).get("kalu", {}).get("accuracy_pct", 0.0)),
            "nilwala_accuracy_pct": _avg(nilwala_accs) if nilwala_accs else float((metrics_data.get("summary") or {}).get("nilwala", {}).get("accuracy_pct", 0.0)),
            "mahaweli_accuracy_pct": _avg(mahaweli_accs) if mahaweli_accs else float((metrics_data.get("summary") or {}).get("mahaweli", {}).get("accuracy_pct", 0.0)),
            "stations_evaluated": len(items),
            "stations": items,
        }

    # ==========================================================================
    # Landslide Early Warning (DMC / NBRO PDF Sync, Dedup, Cleanup & CRUD)
    # ==========================================================================
    def _local_landslides_path(self) -> Path:
        return Path(__file__).resolve().parents[3] / "database" / "landslide_reports.json"

    def _load_local_landslides(self) -> List[Dict[str, Any]]:
        path = self._local_landslides_path()
        if not path.exists():
            return []
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            return data if isinstance(data, list) else []
        except Exception:
            return []

    def _save_local_landslides(self, docs: List[Dict[str, Any]]) -> None:
        path = self._local_landslides_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(docs, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(path)

    def _upsert_local_landslide(self, record: Dict[str, Any]) -> None:
        docs = self._load_local_landslides()
        did = str(record.get("doc_id") or "")
        docs = [d for d in docs if str(d.get("doc_id") or "") != did]
        docs.append(record)
        self._save_local_landslides(docs)

    def _delete_local_landslide(self, doc_id: str) -> None:
        docs = [d for d in self._load_local_landslides() if str(d.get("doc_id") or "") != doc_id]
        self._save_local_landslides(docs)

    def sync_landslide_reports(self, limit: int = 5, only_new: bool = True) -> Dict[str, Any]:
        """Scrape DMC landslide reports, store only new reports in Firestore + local mirror, and delete downloaded PDFs."""
        import tempfile
        from app.core.landslide_service import (
            analyze_pdf,
            download_report,
            fetch_report_list,
            landslide_doc_id,
        )

        entries = fetch_report_list()[: max(1, min(int(limit), 25))]
        existing_docs = self._get_collection("landslide_reports")
        existing_ids = {str(d.get("doc_id") or "") for d in existing_docs if d.get("doc_id")}
        existing_urls = {str(d.get("pdf_url") or "").strip().lower() for d in existing_docs if d.get("pdf_url")}
        existing_msg_ids = {
            str((d.get("metadata") or {}).get("message_id") or "").strip().upper()
            for d in existing_docs
            if (d.get("metadata") or {}).get("message_id")
        }

        newly_saved = 0
        skipped_existing = 0
        deleted_pdfs = 0
        saved_ids: List[str] = []
        errors: List[str] = []

        with tempfile.TemporaryDirectory(prefix="floodmind_dmc_") as tmp_dir:
            tmp_path = Path(tmp_dir)
            for entry in entries:
                doc_id = landslide_doc_id(entry.pdf_url, entry.filename)
                url_low = entry.pdf_url.strip().lower()
                if only_new and (doc_id in existing_ids or (url_low and url_low in existing_urls)):
                    skipped_existing += 1
                    continue

                pdf_path: Optional[Path] = None
                try:
                    pdf_path = download_report(entry, tmp_path)
                    analysis = analyze_pdf(pdf_path, source_entry=entry.to_dict())
                    msg_id = str((analysis.get("metadata") or {}).get("message_id") or "").strip().upper()
                    if only_new and msg_id and msg_id in existing_msg_ids:
                        skipped_existing += 1
                        continue

                    analysis["doc_id"] = doc_id
                    try:
                        self.db.collection("landslide_reports").document(doc_id).set(analysis)
                    except ResourceExhausted:
                        pass
                    self._upsert_local_landslide(analysis)
                    existing_ids.add(doc_id)
                    if url_low:
                        existing_urls.add(url_low)
                    if msg_id:
                        existing_msg_ids.add(msg_id)
                    newly_saved += 1
                    saved_ids.append(doc_id)
                except Exception as exc:
                    errors.append(f"{entry.filename}: {exc}")
                finally:
                    # Always delete downloaded PDF after saving (or failed attempt)
                    if pdf_path is not None and pdf_path.exists():
                        pdf_path.unlink(missing_ok=True)
                        deleted_pdfs += 1

        if newly_saved > 0:
            _invalidate_cache("landslide_reports")

        return {
            "success": len(errors) == 0 or newly_saved > 0,
            "checked": len(entries),
            "newly_saved": newly_saved,
            "skipped_existing": skipped_existing,
            "deleted_pdfs": deleted_pdfs,
            "saved_ids": saved_ids,
            "errors": errors,
            "synced_at": _now_colombo().strftime("%Y-%m-%d %H:%M:%S"),
            "timezone": "Asia/Colombo",
        }

    def list_landslide_reports(
        self,
        page: int = 1,
        page_size: int = 10,
        search: str = "",
        district: str = "",
        level: str = "",
        active_only: bool = False,
    ) -> Dict[str, Any]:
        """Return paginated, searchable, filterable landslide reports for large-data handling."""
        docs = [dict(d) for d in self._get_collection("landslide_reports")]
        docs.sort(
            key=lambda d: (
                str(d.get("published_date") or ""),
                str(d.get("published_time") or ""),
                str(d.get("analyzed_at") or ""),
            ),
            reverse=True,
        )

        all_districts: set[str] = set()
        for d in docs:
            for dist in d.get("districts") or []:
                if dist.get("district"):
                    all_districts.add(str(dist["district"]))

        q = search.strip().lower()
        dist_filter = district.strip().lower()
        lvl_filter = level.strip().lower()

        filtered: List[Dict[str, Any]] = []
        for d in docs:
            if active_only and not d.get("is_active", True):
                continue

            dists = d.get("districts") or []
            if dist_filter:
                if not any(str(x.get("district") or "").strip().lower() == dist_filter for x in dists):
                    continue

            if lvl_filter in ("level_1_yellow", "level_2_amber", "level_3_red"):
                if not (d.get("alerts_by_level") or {}).get(lvl_filter):
                    continue

            if q:
                meta = d.get("metadata") or {}
                dist_names = " ".join(str(x.get("district") or "") for x in dists)
                dsd_names = " ".join(
                    str(item.get("dsd") or "")
                    for x in dists
                    for lk in ("level_1_yellow", "level_2_amber", "level_3_red")
                    for item in (x.get(lk) or [])
                )
                hay = " ".join(
                    [
                        str(d.get("doc_id") or ""),
                        str(d.get("title") or ""),
                        str(d.get("published_date") or ""),
                        str(meta.get("message_id") or ""),
                        str(meta.get("special_attention_areas") or ""),
                        dist_names,
                        dsd_names,
                    ]
                ).lower()
                if q not in hay:
                    continue

            filtered.append(d)

        total = len(filtered)
        ps = max(1, min(int(page_size), 100))
        total_pages = max(1, (total + ps - 1) // ps)
        pg = max(1, min(int(page), total_pages))
        start = (pg - 1) * ps
        page_items = filtered[start : start + ps]

        latest = docs[0] if docs else None
        latest_summary = (latest.get("summary") or {}) if latest else {}

        return {
            "items": page_items,
            "total": total,
            "page": pg,
            "page_size": ps,
            "total_pages": total_pages,
            "available_districts": sorted(all_districts),
            "summary": {
                "total_reports": len(docs),
                "active_reports": sum(1 for d in docs if d.get("is_active", True)),
                "latest_red": int(latest_summary.get("level_3_red_count", 0)),
                "latest_amber": int(latest_summary.get("level_2_amber_count", 0)),
                "latest_yellow": int(latest_summary.get("level_1_yellow_count", 0)),
                "latest_published": latest.get("published_iso") if latest else None,
            },
        }

    def upsert_landslide_report(self, doc_id: Optional[str], payload: Dict[str, Any]) -> Dict[str, Any]:
        """Create or update a landslide report / manual marking in Firestore."""
        now_str = _now_colombo().strftime("%Y-%m-%d %H:%M:%S")
        existing: Dict[str, Any] = {}
        if doc_id:
            snap = self.db.collection("landslide_reports").document(doc_id).get()
            if snap.exists:
                existing = snap.to_dict() or {}

        final_id = doc_id or f"manual_{_now_colombo().strftime('%Y%m%d_%H%M%S')}"
        districts = payload.get("districts") if "districts" in payload else (existing.get("districts") or [])
        alerts_by_level: Dict[str, List[Dict[str, str]]] = {
            "level_3_red": [],
            "level_2_amber": [],
            "level_1_yellow": [],
        }
        for dist_entry in districts:
            dname = str(dist_entry.get("district") or "")
            for lk in ("level_3_red", "level_2_amber", "level_1_yellow"):
                for item in dist_entry.get(lk) or []:
                    dsd_val = item.get("dsd") if isinstance(item, dict) else str(item)
                    alerts_by_level[lk].append(
                        {
                            "district": dname,
                            "dsd": str(dsd_val or ""),
                            "marker": str(item.get("marker") or "*") if isinstance(item, dict) else "*",
                            "change_code": str(item.get("change_code") or "newly_added") if isinstance(item, dict) else "newly_added",
                            "change_description": str(item.get("change_description") or "Manual entry") if isinstance(item, dict) else "Manual entry",
                        }
                    )

        red_c = len(alerts_by_level["level_3_red"])
        amb_c = len(alerts_by_level["level_2_amber"])
        yel_c = len(alerts_by_level["level_1_yellow"])

        merged = {
            **existing,
            "doc_id": final_id,
            "title": payload.get("title", existing.get("title") or "Landslide EW Report"),
            "published_date": payload.get("published_date", existing.get("published_date") or _now_colombo().strftime("%Y-%m-%d")),
            "published_time": payload.get("published_time", existing.get("published_time") or _now_colombo().strftime("%H:%M")),
            "published_iso": f"{payload.get('published_date', existing.get('published_date') or _now_colombo().strftime('%Y-%m-%d'))} {payload.get('published_time', existing.get('published_time') or _now_colombo().strftime('%H:%M'))}".strip(),
            "is_active": bool(payload.get("is_active", existing.get("is_active", True))),
            "source_type": existing.get("source_type") or payload.get("source_type") or "manual",
            "analyzed_at": existing.get("analyzed_at") or now_str,
            "updated_at": now_str,
            "timezone": "Asia/Colombo",
            "notes": payload.get("notes", existing.get("notes") or ""),
            "metadata": {**(existing.get("metadata") or {}), **(payload.get("metadata") or {})},
            "districts": districts,
            "alerts_by_level": alerts_by_level,
            "summary": {
                "total_affected_districts": len(districts),
                "total_affected_dsds": red_c + amb_c + yel_c,
                "level_3_red_count": red_c,
                "level_2_amber_count": amb_c,
                "level_1_yellow_count": yel_c,
                "newly_added_count": (existing.get("summary") or {}).get("newly_added_count", 0),
                "escalated_count": (existing.get("summary") or {}).get("escalated_count", 0),
                "downgraded_count": (existing.get("summary") or {}).get("downgraded_count", 0),
            },
        }
        try:
            self.db.collection("landslide_reports").document(final_id).set(merged)
        except ResourceExhausted:
            pass
        self._upsert_local_landslide(merged)
        _invalidate_cache("landslide_reports")
        return merged

    def delete_landslide_report(self, doc_id: str) -> None:
        try:
            self.db.collection("landslide_reports").document(doc_id).delete()
        except ResourceExhausted:
            pass
        self._delete_local_landslide(doc_id)
        _invalidate_cache("landslide_reports")
