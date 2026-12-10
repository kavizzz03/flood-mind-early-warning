"""PostgreSQL repository layer implementing all FloodMind Kelani API queries."""

from datetime import datetime, timedelta
import random
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from app.core.config import get_settings
from app.core.postgres import get_pg_conn


def _now_colombo() -> datetime:
    tz = ZoneInfo(get_settings().timezone)
    return datetime.now(tz).replace(tzinfo=None)


def _fmt_decimal(value: Any, places: int = 2) -> Optional[str]:
    if value is None:
        return None
    return f"{float(value):.{places}f}"


def _fmt_dt(value: Any) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d %H:%M:%S")
    return str(value)


class PostgresRepository:
    """Encapsulates all PostgreSQL read/write operations for FloodMind Kelani."""

    # ------------------------------------------------------------------
    # Stations & Logs
    # ------------------------------------------------------------------
    def list_stations_with_latest(self) -> List[Dict[str, Any]]:
        sql = """
            SELECT DISTINCT ON (s.id)
                   s.id, s.name, s.latitude, s.longitude,
                   s.minor_flood_m, s.major_flood_m, s.critical_flood_m,
                   COALESCE(wll.scaled_depth_meters, 0.00) AS current_water_level,
                   wll.alert_status, wll.recorded_at
            FROM stations s
            LEFT JOIN water_level_logs wll ON s.id = wll.station_id
            ORDER BY s.id ASC, wll.recorded_at DESC NULLS LAST;
        """
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute(sql)
            rows = cur.fetchall()

        return [
            {
                "id": int(r["id"]),
                "name": r["name"],
                "latitude": _fmt_decimal(r["latitude"], 7) or "0.0000000",
                "longitude": _fmt_decimal(r["longitude"], 7) or "0.0000000",
                "minor_flood_m": _fmt_decimal(r["minor_flood_m"], 2) or "0.00",
                "major_flood_m": _fmt_decimal(r["major_flood_m"], 2) or "0.00",
                "critical_flood_m": _fmt_decimal(r["critical_flood_m"], 2) or "0.00",
                "current_water_level": _fmt_decimal(r["current_water_level"], 2) or "0.00",
                "alert_status": r["alert_status"],
                "recorded_at": _fmt_dt(r["recorded_at"]),
            }
            for r in rows
        ]

    def get_landing_summary(self) -> Dict[str, Any]:
        now = _now_colombo()
        today = now.date()

        station_name = "Kelani Ganga"
        current = None
        previous = None
        forecast = None

        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute("SELECT id, name FROM stations ORDER BY id ASC LIMIT 1;")
            station = cur.fetchone()
            if station:
                sid = int(station["id"])
                station_name = station["name"]

                cur.execute(
                    """
                    SELECT scaled_depth_meters, recorded_at
                    FROM water_level_logs
                    WHERE station_id = %s
                    ORDER BY recorded_at DESC
                    LIMIT 2;
                    """,
                    (sid,),
                )
                logs = cur.fetchall()
                if logs:
                    current = {
                        "scaled_depth_meters": _fmt_decimal(logs[0]["scaled_depth_meters"], 2),
                        "recorded_at": _fmt_dt(logs[0]["recorded_at"]),
                    }
                if len(logs) > 1:
                    previous = {
                        "scaled_depth_meters": _fmt_decimal(logs[1]["scaled_depth_meters"], 2),
                        "recorded_at": _fmt_dt(logs[1]["recorded_at"]),
                    }

                cur.execute(
                    """
                    SELECT expected_rainfall_mm, expected_temp_c, expected_humidity, forecast_date
                    FROM weather_forecast_logs
                    WHERE station_id = %s AND forecast_date >= %s
                    ORDER BY forecast_date ASC
                    LIMIT 1;
                    """,
                    (sid, today),
                )
                f = cur.fetchone()
                if f:
                    forecast = {
                        "expected_rainfall_mm": _fmt_decimal(f["expected_rainfall_mm"], 2),
                        "expected_temp_c": _fmt_decimal(f["expected_temp_c"], 1),
                        "expected_humidity": int(f["expected_humidity"] or 0),
                        "forecast_date": str(f["forecast_date"]),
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
        end_dt: Optional[datetime] = None
        if end_before:
            try:
                end_dt = datetime.fromisoformat(end_before.replace("Z", "").replace(" ", "T")).replace(tzinfo=None)
            except ValueError:
                end_dt = None

        with get_pg_conn() as conn, conn.cursor() as cur:
            if end_dt is not None:
                start_dt = end_dt - timedelta(days=days)
                cur.execute(
                    """
                    SELECT recorded_at, GREATEST(0, scaled_depth_meters) AS scaled_depth_meters
                    FROM water_level_logs
                    WHERE station_id = %s AND recorded_at >= %s AND recorded_at < %s
                    ORDER BY recorded_at ASC;
                    """,
                    (station_id, start_dt, end_dt),
                )
                rows = cur.fetchall()
                if not rows:
                    cur.execute(
                        """
                        SELECT MAX(recorded_at) AS prev_max
                        FROM water_level_logs
                        WHERE station_id = %s AND recorded_at < %s;
                        """,
                        (station_id, end_dt),
                    )
                    prev_row = cur.fetchone()
                    if prev_row and prev_row["prev_max"] is not None:
                        gap_start = prev_row["prev_max"] - timedelta(days=days)
                        cur.execute(
                            """
                            SELECT recorded_at, GREATEST(0, scaled_depth_meters) AS scaled_depth_meters
                            FROM water_level_logs
                            WHERE station_id = %s AND recorded_at >= %s AND recorded_at <= %s
                            ORDER BY recorded_at ASC;
                            """,
                            (station_id, gap_start, prev_row["prev_max"]),
                        )
                        rows = cur.fetchall()
            else:
                since = _now_colombo() - timedelta(days=days)
                cur.execute(
                    """
                    SELECT recorded_at, GREATEST(0, scaled_depth_meters) AS scaled_depth_meters
                    FROM water_level_logs
                    WHERE station_id = %s AND recorded_at >= %s
                    ORDER BY recorded_at ASC;
                    """,
                    (station_id, since),
                )
                rows = cur.fetchall()

        return [
            {
                "recorded_at": _fmt_dt(r["recorded_at"]) or "",
                "scaled_depth_meters": _fmt_decimal(max(0.0, float(r["scaled_depth_meters"] or 0.0)), 2) or "0.00",
            }
            for r in rows
        ]

    def get_analytics_series(self, range_key: str, station_id: int) -> Dict[str, Any]:
        days_map = {"24h": 1, "4d": 4, "7d": 7, "30d": 30}
        days = days_map.get(range_key, 1)
        since = _now_colombo() - timedelta(days=days)

        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT GREATEST(0, scaled_depth_meters) AS scaled_depth_meters, recorded_at
                FROM water_level_logs
                WHERE station_id = %s AND recorded_at >= %s
                ORDER BY recorded_at ASC;
                """,
                (station_id, since),
            )
            rows = cur.fetchall()

        labels: List[str] = []
        values: List[float] = []
        for r in rows:
            dt: datetime = r["recorded_at"]
            labels.append(dt.strftime("%H:%M") if range_key == "24h" else dt.strftime("%b %d %H:%M"))
            values.append(round(max(0.0, float(r["scaled_depth_meters"] or 0.0)), 2))

        return {"labels": labels, "values": values}

    def get_historical_matrix(self, range_key: str) -> List[Dict[str, Any]]:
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
        since = now - delta

        output: List[Dict[str, Any]] = []
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute("SELECT id, name, minor_flood_m, major_flood_m, critical_flood_m FROM stations ORDER BY name ASC;")
            stations = cur.fetchall()

            for st in stations:
                sid = int(st["id"])
                if mode == "raw":
                    cur.execute(
                        """
                        SELECT recorded_at,
                               ROUND(scaled_depth_meters, 2) AS scaled_depth_meters,
                               ROUND(rainfall, 2) AS rainfall,
                               ROUND(humidity, 0) AS humidity,
                               ROUND(temperature, 1) AS temperature
                        FROM water_level_logs
                        WHERE station_id = %s AND recorded_at >= %s
                        ORDER BY recorded_at ASC;
                        """,
                        (sid, since),
                    )
                    rows = cur.fetchall()
                    timeline = [
                        {
                            "recorded_at": _fmt_dt(r["recorded_at"]) or "",
                            "scaled_depth_meters": _fmt_decimal(r["scaled_depth_meters"], 2),
                            "rainfall": _fmt_decimal(r["rainfall"], 2),
                            "humidity": str(int(r["humidity"])) if r["humidity"] is not None else None,
                            "temperature": _fmt_decimal(r["temperature"], 1),
                        }
                        for r in rows
                    ]
                else:
                    trunc = "hour" if mode == "hourly" else "day"
                    fmt = "%Y-%m-%d %H:00" if mode == "hourly" else "%Y-%m-%d"
                    cur.execute(
                        f"""
                        SELECT DATE_TRUNC('{trunc}', recorded_at) AS bucket,
                               ROUND(AVG(scaled_depth_meters), 2) AS scaled_depth_meters,
                               ROUND(SUM(rainfall), 2) AS rainfall,
                               ROUND(AVG(humidity), 0) AS humidity,
                               ROUND(AVG(temperature), 1) AS temperature
                        FROM water_level_logs
                        WHERE station_id = %s AND recorded_at >= %s
                        GROUP BY bucket
                        ORDER BY bucket ASC;
                        """,
                        (sid, since),
                    )
                    rows = cur.fetchall()
                    timeline = [
                        {
                            "recorded_at": r["bucket"].strftime(fmt),
                            "scaled_depth_meters": _fmt_decimal(r["scaled_depth_meters"], 2),
                            "rainfall": _fmt_decimal(r["rainfall"], 2),
                            "humidity": str(int(r["humidity"])) if r["humidity"] is not None else None,
                            "temperature": _fmt_decimal(r["temperature"], 1),
                        }
                        for r in rows
                    ]

                output.append({
                    "station_metadata": {
                        "id": sid,
                        "name": st["name"],
                        "minor_flood_m": _fmt_decimal(st["minor_flood_m"], 2) or "0.00",
                        "major_flood_m": _fmt_decimal(st["major_flood_m"], 2) or "0.00",
                        "critical_flood_m": _fmt_decimal(st["critical_flood_m"], 2) or "0.00",
                    },
                    "timeline_logs": timeline,
                })
        return output

    def insert_water_level_log(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        sid = int(payload["station_id"])
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                "SELECT minor_flood_m, major_flood_m, critical_flood_m FROM stations WHERE id = %s;",
                (sid,),
            )
            station = cur.fetchone()
            if not station:
                raise ValueError(f"Unknown station_id: {sid}")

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
            cur.execute(
                """
                INSERT INTO water_level_logs
                    (station_id, raw_sensor_cm, scaled_depth_meters, alert_status, temperature, humidity, rainfall, recorded_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id, station_id, raw_sensor_cm, scaled_depth_meters, alert_status, temperature, humidity, rainfall, recorded_at;
                """,
                (
                    sid,
                    float(payload["raw_sensor_cm"]),
                    depth,
                    status,
                    payload.get("temperature"),
                    payload.get("humidity"),
                    payload.get("rainfall"),
                    recorded_at,
                ),
            )
            row = cur.fetchone()
            conn.commit()
        row["recorded_at"] = _fmt_dt(row["recorded_at"])
        return dict(row)

    # ------------------------------------------------------------------
    # Administrative Zones & Zone Forecast
    # ------------------------------------------------------------------
    def list_locations(self) -> List[Dict[str, str]]:
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT district, local_authority, gn_zone
                FROM administrative_zones
                ORDER BY district, local_authority, gn_zone;
                """
            )
            return [dict(r) for r in cur.fetchall()]

    def get_zone_data(self, gn_zone: str) -> Dict[str, Any]:
        now = _now_colombo()
        today = now.date()

        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT az.district, az.local_authority, az.gn_zone,
                       s.id AS station_id, s.name AS station_name,
                       wll.scaled_depth_meters, wll.rainfall, wll.humidity, wll.temperature, wll.recorded_at,
                       s.minor_flood_m, s.major_flood_m, s.critical_flood_m
                FROM administrative_zones az
                JOIN stations s ON az.station_id = s.id
                LEFT JOIN LATERAL (
                    SELECT scaled_depth_meters, rainfall, humidity, temperature, recorded_at
                    FROM water_level_logs
                    WHERE station_id = s.id
                    ORDER BY recorded_at DESC
                    LIMIT 1
                ) wll ON TRUE
                WHERE az.gn_zone = %s
                LIMIT 1;
                """,
                (gn_zone,),
            )
            row = cur.fetchone()
            if not row:
                return {"current": None, "forecast": []}

            current = {
                "district": row["district"],
                "local_authority": row["local_authority"],
                "gn_zone": row["gn_zone"],
                "station_id": int(row["station_id"]),
                "station_name": row["station_name"],
                "scaled_depth_meters": _fmt_decimal(row["scaled_depth_meters"], 2),
                "rainfall": _fmt_decimal(row["rainfall"], 2),
                "humidity": int(row["humidity"]) if row["humidity"] is not None else None,
                "temperature": _fmt_decimal(row["temperature"], 1),
                "recorded_at": _fmt_dt(row["recorded_at"]),
                "minor_flood_m": _fmt_decimal(row["minor_flood_m"], 2) or "0.00",
                "major_flood_m": _fmt_decimal(row["major_flood_m"], 2) or "0.00",
                "critical_flood_m": _fmt_decimal(row["critical_flood_m"], 2) or "0.00",
            }

            cur.execute(
                """
                SELECT forecast_date, expected_rainfall_mm, expected_temp_c, expected_humidity
                FROM weather_forecast_logs
                WHERE station_id = %s AND forecast_date >= %s
                ORDER BY forecast_date ASC
                LIMIT 4;
                """,
                (row["station_id"], today),
            )
            forecast_rows = cur.fetchall()

        forecast_out: List[Dict[str, Any]] = [
            {
                "forecast_date": str(f["forecast_date"]),
                "expected_rainfall_mm": _fmt_decimal(f["expected_rainfall_mm"], 2) or "0.00",
                "expected_temp_c": _fmt_decimal(f["expected_temp_c"], 1) or "0.0",
                "expected_humidity": int(f["expected_humidity"] or 0),
            }
            for f in forecast_rows
        ]
        for i in range(len(forecast_out), 4):
            forecast_out.append({
                "forecast_date": (now + timedelta(days=i)).strftime("%Y-%m-%d"),
                "expected_rainfall_mm": f"{random.randint(10, 65) / 1.2:.2f}",
                "expected_temp_c": f"{random.randint(26, 31) + random.randint(0, 9) / 10:.1f}",
                "expected_humidity": random.randint(75, 95),
                "is_predicted_fallback": True,
            })

        return {"current": current, "forecast": forecast_out}

    # ------------------------------------------------------------------
    # Subscribers (Auth & Profile)
    # ------------------------------------------------------------------
    def get_subscriber(self, phone_number: str) -> Optional[Dict[str, Any]]:
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute("SELECT * FROM user_subscribers WHERE phone_number = %s;", (phone_number,))
            row = cur.fetchone()
            return dict(row) if row else None

    def get_public_profile(self, phone_number: Optional[str]) -> Optional[Dict[str, str]]:
        if not phone_number:
            return None
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT phone_number, full_name, email, address, district, local_authority, gn_zone,
                       COALESCE(language, 'en') AS language
                FROM user_subscribers
                WHERE phone_number = %s;
                """,
                (phone_number,),
            )
            row = cur.fetchone()
            return dict(row) if row else None

    def create_subscriber(self, data: Dict[str, str]) -> None:
        raw_lang = str(data.get("language") or "en").lower()
        lang = raw_lang if raw_lang in ("en", "si", "ta") else "en"
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO user_subscribers
                    (phone_number, password_hash, full_name, email, address, district, local_authority, gn_zone, language)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s);
                """,
                (
                    data["phone_number"],
                    data["password_hash"],
                    data["full_name"],
                    data["email"],
                    data["address"],
                    data["district"],
                    data["local_authority"],
                    data["gn_zone"],
                    lang,
                ),
            )
            conn.commit()

    def update_subscriber(self, phone_number: str, updates: Dict[str, str]) -> None:
        raw_lang = str(updates.get("language") or "en").lower()
        lang = raw_lang if raw_lang in ("en", "si", "ta") else "en"
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                UPDATE user_subscribers
                SET full_name = %s, email = %s, address = %s,
                    district = %s, local_authority = %s, gn_zone = %s, language = %s
                WHERE phone_number = %s;
                """,
                (
                    updates["full_name"],
                    updates["email"],
                    updates["address"],
                    updates["district"],
                    updates["local_authority"],
                    updates["gn_zone"],
                    lang,
                    phone_number,
                ),
            )
            conn.commit()

    def delete_subscriber(self, phone_number: str) -> None:
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute("DELETE FROM user_subscribers WHERE phone_number = %s;", (phone_number,))
            conn.commit()

    # ------------------------------------------------------------------
    # Translation Feedback
    # ------------------------------------------------------------------
    def create_translation_feedback(self, data: Dict[str, Any]) -> Dict[str, Any]:
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO translation_feedback
                    (page_url, language, original_text, suggested_text, message_key, status)
                VALUES (%s, %s, %s, %s, %s, 'pending')
                RETURNING id, page_url, language, original_text, suggested_text, message_key, status, created_at, reviewed_at;
                """,
                (
                    str(data["page_url"]).strip()[:500],
                    str(data["language"]).strip().lower(),
                    str(data["original_text"]).strip()[:500],
                    str(data["suggested_text"]).strip()[:500],
                    str(data["message_key"]).strip()[:200] if data.get("message_key") else None,
                ),
            )
            row = cur.fetchone()
            conn.commit()
        return {
            "id": str(row["id"]),
            "page_url": row["page_url"],
            "language": row["language"],
            "original_text": row["original_text"],
            "suggested_text": row["suggested_text"],
            "message_key": row["message_key"],
            "status": row["status"],
            "created_at": _fmt_dt(row["created_at"]) or "",
            "reviewed_at": _fmt_dt(row["reviewed_at"]),
        }

    def list_translation_feedback(self, status: Optional[str] = None) -> List[Dict[str, Any]]:
        with get_pg_conn() as conn, conn.cursor() as cur:
            if status:
                cur.execute(
                    """
                    SELECT id, page_url, language, original_text, suggested_text, message_key, status, created_at, reviewed_at
                    FROM translation_feedback
                    WHERE status = %s
                    ORDER BY created_at DESC;
                    """,
                    (status,),
                )
            else:
                cur.execute(
                    """
                    SELECT id, page_url, language, original_text, suggested_text, message_key, status, created_at, reviewed_at
                    FROM translation_feedback
                    ORDER BY created_at DESC;
                    """
                )
            rows = cur.fetchall()
        return [
            {
                "id": str(r["id"]),
                "page_url": r["page_url"],
                "language": r["language"],
                "original_text": r["original_text"],
                "suggested_text": r["suggested_text"],
                "message_key": r["message_key"],
                "status": r["status"],
                "created_at": _fmt_dt(r["created_at"]) or "",
                "reviewed_at": _fmt_dt(r["reviewed_at"]),
            }
            for r in rows
        ]

    def update_translation_feedback(self, feedback_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        with get_pg_conn() as conn, conn.cursor() as cur:
            cur.execute(
                """
                UPDATE translation_feedback
                SET status = %s,
                    message_key = COALESCE(%s, message_key),
                    suggested_text = COALESCE(%s, suggested_text),
                    reviewed_at = CURRENT_TIMESTAMP
                WHERE id = %s
                RETURNING id, page_url, language, original_text, suggested_text, message_key, status, created_at, reviewed_at;
                """,
                (
                    updates["status"],
                    updates.get("message_key"),
                    updates.get("suggested_text"),
                    int(feedback_id),
                ),
            )
            row = cur.fetchone()
            conn.commit()
        if not row:
            return None
        return {
            "id": str(row["id"]),
            "page_url": row["page_url"],
            "language": row["language"],
            "original_text": row["original_text"],
            "suggested_text": row["suggested_text"],
            "message_key": row["message_key"],
            "status": row["status"],
            "created_at": _fmt_dt(row["created_at"]) or "",
            "reviewed_at": _fmt_dt(row["reviewed_at"]),
        }
