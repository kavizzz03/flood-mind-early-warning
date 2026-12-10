"""End-to-end FastAPI endpoint tests using deterministic repository dependency overrides."""

from typing import Any, Dict, List, Optional
from fastapi.testclient import TestClient

from app.api.routes import get_firestore_repo, get_repo
from app.core.security import hash_password
from app.main import app


class FakeRepo:
    """In-memory repository stub matching FirestoreRepository interface for fast isolated API tests."""

    def __init__(self) -> None:
        self.rivers = [
            {
                "id": 1,
                "key": "kelani",
                "name": "Kelani River",
                "name_si": "කැලණි ගඟ (Kelani River)",
                "name_ta": "களனி நதி (Kelani River)",
                "latitude": 6.9481,
                "longitude": 79.96,
                "is_active": True,
            },
            {
                "id": 2,
                "key": "kalu",
                "name": "Kalu Ganga",
                "name_si": "කළු ගඟ (Kalu Ganga)",
                "name_ta": "களு நதி (Kalu Ganga)",
                "basin_code": "RB 03",
                "length_km": 129.0,
                "catchment_km2": 2766.0,
                "latitude": 6.6322,
                "longitude": 80.1897,
                "is_active": True,
            },
        ]
        self.stations = [
            {
                "id": 1,
                "name": "Station 1 - Nagalagam Street",
                "river_key": "kelani",
                "latitude": "6.9634000",
                "longitude": "79.8732000",
                "alert_flood_m": None,
                "minor_flood_m": "4.00",
                "major_flood_m": "5.00",
                "critical_flood_m": "7.00",
                "current_water_level": "2.93",
                "alert_status": "NORMAL",
                "recorded_at": "2026-09-15 14:43:32",
            },
            {
                "id": 2,
                "name": "Station 2 - Hanwella",
                "river_key": "kelani",
                "latitude": "6.9032000",
                "longitude": "80.0815000",
                "alert_flood_m": None,
                "minor_flood_m": "7.00",
                "major_flood_m": "8.00",
                "critical_flood_m": "10.00",
                "current_water_level": "11.41",
                "alert_status": "CRITICAL",
                "recorded_at": "2026-09-15 14:43:35",
            },
            {
                "id": 8,
                "name": "Magura (Maguru Ganga)",
                "river_key": "kalu",
                "tributary": "Maguru Ganga",
                "latitude": "6.5136000",
                "longitude": "80.2433000",
                "alert_flood_m": "4.00",
                "minor_flood_m": "6.00",
                "major_flood_m": "7.50",
                "critical_flood_m": "9.00",
                "current_water_level": "4.20",
                "alert_status": "ALERT - RISING",
                "recorded_at": "2026-12-02 21:00:00",
            },
            {
                "id": 11,
                "name": "Ellagawa (Kalu Ganga)",
                "river_key": "kalu",
                "tributary": "Kalu Ganga",
                "latitude": "6.7319000",
                "longitude": "80.2100000",
                "alert_flood_m": "10.00",
                "minor_flood_m": "10.70",
                "major_flood_m": "12.20",
                "critical_flood_m": "14.00",
                "current_water_level": "5.96",
                "alert_status": "NORMAL",
                "recorded_at": "2026-12-02 21:00:00",
            },
            {
                "id": 12,
                "name": "Putupaula (Kalu Ganga)",
                "river_key": "kalu",
                "tributary": "Kalu Ganga",
                "latitude": "6.6017000",
                "longitude": "80.0572000",
                "alert_flood_m": "3.00",
                "minor_flood_m": "4.00",
                "major_flood_m": "5.00",
                "critical_flood_m": "6.50",
                "current_water_level": "0.79",
                "alert_status": "NORMAL",
                "recorded_at": "2026-12-02 21:00:00",
            },
        ]
        self.zones = [
            {
                "district": "Colombo",
                "local_authority": "Seethawaka Pradeshiya Sabha",
                "gn_zone": "Hanwella North (450)",
                "station_id": 2,
                "river_key": "kelani",
            },
            {
                "district": "Kalutara",
                "ds_division": "Palindanuwara DS",
                "local_authority": "Palindanuwara Pradeshiya Sabha",
                "gn_zone": "Magura East",
                "station_id": 8,
                "river_key": "kalu",
            },
            {
                "district": "Kalutara",
                "ds_division": "Horana DS",
                "local_authority": "Horana Pradeshiya Sabha",
                "gn_zone": "Anguruwatota",
                "station_id": 11,
                "river_key": "kalu",
            },
            {
                "district": "Kalutara",
                "ds_division": "Madurawala DS",
                "local_authority": "Madurawala Pradeshiya Sabha",
                "gn_zone": "Anguruwatota",
                "station_id": 12,
                "river_key": "kalu",
            },
        ]
        self.subscribers: Dict[str, Dict[str, Any]] = {}
        self.admins = {
            "admin": {
                "id": 1,
                "username": "admin",
                "password_hash": hash_password("admin123"),
                "full_name": "System Administrator",
                "email": "admin@floodmind.local",
            }
        }

    def list_rivers(self, only_active: bool = True) -> List[Dict[str, Any]]:
        return self.rivers

    def list_locations(self, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        if not river_key:
            return self.zones
        return [z for z in self.zones if z["river_key"] == river_key]

    def list_stations_with_latest(self, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        if not river_key:
            return self.stations
        return [s for s in self.stations if s["river_key"] == river_key]

    def get_landing_summary(self, river_key: Optional[str] = None) -> Dict[str, Any]:
        if river_key == "kalu":
            return {
                "station_name": "Magura (Maguru Ganga)",
                "current": {"scaled_depth_meters": "4.20", "recorded_at": "2026-12-02 21:00:00"},
                "previous": {"scaled_depth_meters": "3.89", "recorded_at": "2026-12-02 20:00:00"},
                "forecast": {
                    "expected_rainfall_mm": "38.40",
                    "expected_temp_c": "25.6",
                    "expected_humidity": 94,
                    "forecast_date": "2026-12-03",
                },
            }
        return {
            "station_name": "Station 1 - Nagalagam Street",
            "current": {"scaled_depth_meters": "2.93", "recorded_at": "2026-09-15 14:43:32"},
            "previous": {"scaled_depth_meters": "3.05", "recorded_at": "2026-09-15 14:33:37"},
            "forecast": {
                "expected_rainfall_mm": "10.38",
                "expected_temp_c": "28.2",
                "expected_humidity": 78,
                "forecast_date": "2026-09-16",
            },
        }

    def get_zone_data(
        self,
        gn_zone: str,
        river_key: Optional[str] = None,
        district: Optional[str] = None,
        local_authority: Optional[str] = None,
    ) -> Dict[str, Any]:
        matches = [z for z in self.zones if z["gn_zone"] == gn_zone]
        if river_key:
            matches = [z for z in matches if z["river_key"] == river_key]
        if district:
            matches = [z for z in matches if z["district"].lower() == district.lower()]
        if local_authority:
            matches = [z for z in matches if z["local_authority"].lower() == local_authority.lower()]
        if not matches:
            return {"current": None, "forecast": []}

        az = matches[0]
        st = next(s for s in self.stations if s["id"] == az["station_id"])
        return {
            "current": {
                "district": az["district"],
                "ds_division": az.get("ds_division"),
                "local_authority": az["local_authority"],
                "gn_zone": az["gn_zone"],
                "station_id": st["id"],
                "station_name": st["name"],
                "scaled_depth_meters": st["current_water_level"],
                "alert_status": st["alert_status"],
                "rainfall": "65.30" if st["id"] == 8 else "0.10",
                "humidity": 96 if st["id"] == 8 else 84,
                "temperature": "25.1" if st["id"] == 8 else "27.1",
                "recorded_at": st["recorded_at"],
                "alert_flood_m": st.get("alert_flood_m"),
                "minor_flood_m": st["minor_flood_m"],
                "major_flood_m": st["major_flood_m"],
                "critical_flood_m": st["critical_flood_m"],
            },
            "forecast": [
                {
                    "forecast_date": f"2026-12-0{2 + d}",
                    "expected_rainfall_mm": "24.50",
                    "expected_temp_c": "26.4",
                    "expected_humidity": 88,
                    "is_predicted_fallback": True,
                }
                for d in range(1, 5)
            ],
        }

    def get_predictions_overview(self, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        if river_key == "kalu":
            return [
                {
                    "id": 8,
                    "name": "Magura (Maguru Ganga)",
                    "latitude": "6.5136000",
                    "longitude": "80.2433000",
                    "alert_flood_m": 4.0,
                    "minor_flood_m": 6.0,
                    "major_flood_m": 7.5,
                    "critical_flood_m": 9.0,
                    "current": {
                        "scaled_depth_meters": 4.20,
                        "raw_sensor_cm": 420.0,
                        "alert_status": "ALERT - RISING",
                        "temperature": 25.1,
                        "humidity": 96,
                        "rainfall": 65.3,
                        "recorded_at": "2026-12-02 21:00:00",
                    },
                    "predictions": [
                        {
                            "prediction_date": "2026-12-03",
                            "prediction_day": 1,
                            "predicted_water_level": 4.48,
                            "predicted_rainfall": 38.40,
                            "flood_status": "Alert",
                            "model_name": "XGBoost",
                            "generated_at": "2026-12-02 21:05:00",
                        }
                    ],
                }
            ]
        if river_key and river_key != "kelani":
            return []
        return [
            {
                "id": 2,
                "name": "Station 2 - Hanwella",
                "latitude": "6.9032000",
                "longitude": "80.0815000",
                "alert_flood_m": None,
                "minor_flood_m": 7.0,
                "major_flood_m": 8.0,
                "critical_flood_m": 10.0,
                "current": {
                    "scaled_depth_meters": 11.41,
                    "raw_sensor_cm": 11.41,
                    "alert_status": "CRITICAL",
                    "temperature": 27.1,
                    "humidity": 84,
                    "rainfall": 0.1,
                    "recorded_at": "2026-09-15 14:43:35",
                },
                "predictions": [
                    {
                        "prediction_date": "2026-09-16",
                        "prediction_day": 1,
                        "predicted_water_level": 7.72,
                        "predicted_rainfall": 10.13,
                        "flood_status": "Minor Flood",
                        "model_name": "XGBoost",
                        "generated_at": "2026-09-15 14:43:54",
                    }
                ],
            }
        ]

    def list_subscribers(self) -> List[Dict[str, Any]]:
        return list(self.subscribers.values())

    def get_subscriber(self, phone: str) -> Optional[Dict[str, Any]]:
        return self.subscribers.get(phone)

    def get_subscriber_by_google_uid(self, google_uid: str) -> Optional[Dict[str, Any]]:
        for user in self.subscribers.values():
            if user.get("google_uid") == google_uid:
                return user
        return None

    def get_subscriber_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        for user in self.subscribers.values():
            if user.get("email") == email:
                return user
        return None

    def get_public_profile(self, phone: Optional[str]) -> Optional[Dict[str, Any]]:
        if not phone or phone not in self.subscribers:
            return None
        u = self.subscribers[phone]
        return {k: v for k, v in u.items() if k != "password_hash"}

    def create_subscriber(self, data: Dict[str, str]) -> None:
        self.subscribers[data["phone_number"]] = dict(data)

    def update_subscriber(self, phone: str, updates: Dict[str, str]) -> None:
        self.subscribers[phone].update(updates)

    def delete_subscriber(self, phone: str) -> None:
        self.subscribers.pop(phone, None)

    def list_landslide_reports(
        self,
        page: int = 1,
        page_size: int = 10,
        search: str = "",
        district: str = "",
        level: str = "",
        active_only: bool = False,
    ) -> Dict[str, Any]:
        store = getattr(self, "_landslides", [])
        filtered = [d for d in store if (not active_only or d.get("is_active", True))]
        if search:
            q = search.lower()
            filtered = [d for d in filtered if q in str(d).lower()]
        total = len(filtered)
        start = (page - 1) * page_size
        return {
            "items": filtered[start : start + page_size],
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": max(1, (total + page_size - 1) // page_size),
            "available_districts": ["Kandy", "Ratnapura"],
            "summary": {
                "total_reports": len(store),
                "active_reports": sum(1 for d in store if d.get("is_active", True)),
                "latest_red": 0,
                "latest_amber": 1,
                "latest_yellow": 2,
                "latest_published": "2026-12-06 16:45",
            },
        }

    def sync_landslide_reports(self, limit: int = 5, only_new: bool = True) -> Dict[str, Any]:
        return {
            "success": True,
            "checked": limit,
            "newly_saved": 1,
            "skipped_existing": 2,
            "deleted_pdfs": 1,
            "saved_ids": ["sample_doc_1"],
            "errors": [],
            "synced_at": "2026-12-06 22:30:00",
            "timezone": "Asia/Colombo",
        }

    def upsert_landslide_report(self, doc_id: Optional[str], payload: Dict[str, Any]) -> Dict[str, Any]:
        if not hasattr(self, "_landslides"):
            self._landslides = []
        fid = doc_id or f"manual_{len(self._landslides) + 1}"
        item = {"doc_id": fid, "is_active": True, **payload}
        self._landslides = [x for x in self._landslides if x["doc_id"] != fid] + [item]
        return item

    def delete_landslide_report(self, doc_id: str) -> None:
        if hasattr(self, "_landslides"):
            self._landslides = [x for x in self._landslides if x["doc_id"] != doc_id]

    def get_admin(self, username: str) -> Optional[Dict[str, Any]]:
        return self.admins.get(username)

    def get_admin_stats(self) -> Dict[str, int]:
        return {
            "total_subscribers": len(self.subscribers),
            "total_stations": len(self.stations),
            "active_alerts": 2,
            "critical_alerts": 1,
            "total_predictions": 457,
            "total_logs": 166,
        }

    def run_ml_forecast(
        self,
        river_key: Optional[str] = None,
        trigger: str = "manual",
        send_alert_emails: bool = False,
        alert_email_scope: str = "all",
        alert_email_rivers: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        rk = (river_key or "all").strip().lower()
        target_stations = self.stations if rk in ("", "all") else [s for s in self.stations if s["river_key"] == rk]
        return {
            "success": True,
            "river_key": rk or "all",
            "stations_processed": len(target_stations),
            "predictions_generated": len(target_stations) * 4,
            "generated_at": "2026-12-03 09:45:00",
            "timezone": "Asia/Colombo",
            "alert_mail": {
                "enabled": bool(send_alert_emails),
                "scope": alert_email_scope,
                "rivers": list(alert_email_rivers or []),
                "risk_stations": 0,
                "risk_station_names": [],
                "matched_subscribers": 0,
                "sent": 0,
                "failed": 0,
                "message": "OK",
            },
        }

    def get_ml_scheduler_status(self) -> Dict[str, Any]:
        return getattr(
            self,
            "_scheduler_state",
            {
                "enabled": False,
                "interval_key": "6h",
                "interval_label": "Every 6 Hours",
                "interval_minutes": 360,
                "river_key": "all",
                "auto_send_alert_emails": False,
                "alert_email_scope": "all",
                "alert_email_rivers": [],
                "last_alert_mail": None,
                "timezone": "Asia/Colombo",
                "current_sl_time": "2026-12-03 09:45:00",
                "last_run_at": None,
                "next_run_at": None,
                "last_run_status": "idle",
                "last_predictions_generated": 0,
                "history": [],
            },
        )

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
        from app.repositories.firestore_repo import SCHEDULER_INTERVALS

        if interval_key not in SCHEDULER_INTERVALS:
            raise ValueError(f"Unsupported scheduler interval '{interval_key}'.")
        label, mins = SCHEDULER_INTERVALS[interval_key]
        self._scheduler_state = {
            "enabled": enabled,
            "interval_key": interval_key,
            "interval_label": label,
            "interval_minutes": mins,
            "river_key": river_key,
            "include_landslide_sync": include_landslide_sync,
            "auto_send_alert_emails": auto_send_alert_emails,
            "alert_email_scope": alert_email_scope,
            "alert_email_rivers": list(alert_email_rivers or []),
            "last_alert_mail": None,
            "timezone": "Asia/Colombo",
            "current_sl_time": "2026-12-03 09:45:00",
            "last_run_at": None,
            "next_run_at": "2026-12-03 15:45:00" if enabled else None,
            "last_run_status": "idle",
            "last_predictions_generated": 0,
            "history": [],
        }
        return self._scheduler_state

    def get_prediction_accuracy_report(self, river_key: Optional[str] = None) -> Dict[str, Any]:
        rk = (river_key or "all").strip().lower()
        target_stations = self.stations if rk in ("", "all") else [s for s in self.stations if s["river_key"] == rk]
        items = [
            {
                "station_id": int(s["id"]),
                "station_name": s["name"],
                "station_slug": s["name"].lower().split(" ")[0],
                "river_key": s["river_key"],
                "actual_level_m": float(s["current_water_level"]),
                "actual_recorded_at": str(s["recorded_at"]),
                "actual_status": str(s["alert_status"]),
                "predicted_level_m": float(s["current_water_level"]) + 0.12,
                "prediction_target_date": "2026-12-03",
                "prediction_day": 1,
                "predicted_status": str(s["alert_status"]),
                "abs_error_m": 0.12,
                "live_accuracy_pct": 96.5,
                "validation_accuracy_pct": 88.5,
                "mae_m": 0.35,
                "rmse_m": 0.48,
                "r2_score": 0.81,
                "status_match": True,
                "model_name": "XGBoost",
            }
            for s in target_stations
        ]
        return {
            "river_key": rk or "all",
            "timezone": "Asia/Colombo",
            "evaluated_at": "2026-12-03 09:45:00",
            "model_trained_at": "2026-12-03 09:40:00",
            "overall_live_accuracy_pct": 96.5,
            "overall_validation_accuracy_pct": 88.5,
            "kelani_accuracy_pct": 96.5,
            "kalu_accuracy_pct": 96.5,
            "nilwala_accuracy_pct": 94.25,
            "mahaweli_accuracy_pct": 95.8,
            "stations_evaluated": len(items),
            "stations": items,
        }


def _make_client() -> TestClient:
    fake = FakeRepo()
    app.dependency_overrides[get_repo] = lambda: fake
    app.dependency_overrides[get_firestore_repo] = lambda: fake
    return TestClient(app)


def test_rivers_and_river_scoped_telemetry_routes() -> None:
    client = _make_client()

    rivers = client.get("/api/rivers").json()
    assert len(rivers) == 2
    assert [r["key"] for r in rivers] == ["kelani", "kalu"]
    assert rivers[1]["basin_code"] == "RB 03"

    assert len(client.get("/api/stations?river=kelani").json()) == 2
    assert len(client.get("/api/stations?river=kalu").json()) == 3
    assert client.get("/api/stations?river=nonexistent").json() == []

    assert len(client.get("/api/locations?river=kelani").json()) == 1
    assert len(client.get("/api/locations?river=kalu").json()) == 3

    # Missing gn_zone returns 400
    assert client.get("/api/zone-data").status_code == 400

    zd = client.get("/api/zone-data?gn_zone=Hanwella%20North%20(450)&river=kelani").json()
    assert zd["current"]["station_name"] == "Station 2 - Hanwella"
    assert zd["current"]["scaled_depth_meters"] == "11.41"
    assert len(zd["forecast"]) == 4

    # Kalu Ganga Magura active Alert verification (4.20 m >= 4.00 m Alert threshold)
    magura_zd = client.get("/api/zone-data?gn_zone=Magura%20East&river=kalu").json()
    assert magura_zd["current"]["station_name"] == "Magura (Maguru Ganga)"
    assert magura_zd["current"]["scaled_depth_meters"] == "4.20"
    assert magura_zd["current"]["alert_flood_m"] == "4.00"
    assert magura_zd["current"]["alert_status"] == "ALERT - RISING"

    # Disambiguate shared GN zone name ("Anguruwatota") across Horana PS (Ellagawa) vs Madurawala PS (Putupaula)
    horana_zd = client.get(
        "/api/zone-data?gn_zone=Anguruwatota&river=kalu&district=Kalutara&local_authority=Horana%20Pradeshiya%20Sabha"
    ).json()
    assert horana_zd["current"]["station_name"] == "Ellagawa (Kalu Ganga)"
    assert horana_zd["current"]["scaled_depth_meters"] == "5.96"

    madurawala_zd = client.get(
        "/api/zone-data?gn_zone=Anguruwatota&river=kalu&district=Kalutara&local_authority=Madurawala%20Pradeshiya%20Sabha"
    ).json()
    assert madurawala_zd["current"]["station_name"] == "Putupaula (Kalu Ganga)"
    assert madurawala_zd["current"]["scaled_depth_meters"] == "0.79"

    kalu_preds = client.get("/api/predictions?river=kalu").json()
    assert len(kalu_preds) == 1
    assert kalu_preds[0]["alert_flood_m"] == 4.0
    assert kalu_preds[0]["predictions"][0]["flood_status"] == "Alert"


def test_subscriber_auth_lifecycle_and_validation() -> None:
    client = _make_client()

    # Invalid phone format rejected
    bad = client.post("/api/auth", json={"action": "register", "phone_number": "0771234567"}).json()
    assert bad["success"] is False

    # Valid registration sets session cookie
    reg = client.post(
        "/api/auth",
        json={
            "action": "register",
            "phone_number": "94771234567",
            "password": "secretPassword1",
            "full_name": "Dineth Nethsara",
            "email": "dineth@example.lk",
            "address": "Colombo",
            "river_key": "kalu",
            "district": "Kalutara",
            "local_authority": "Palindanuwara Pradeshiya Sabha",
            "gn_zone": "Magura East",
        },
    )
    assert reg.status_code == 200
    assert reg.json()["success"] is True

    me = client.get("/api/auth").json()
    assert me["profile"]["full_name"] == "Dineth Nethsara"
    assert me["profile"]["river_key"] == "kalu"

    # Logout clears session
    client.post("/api/auth", json={"action": "logout"})
    assert client.get("/api/auth").json()["profile"] is None


def test_google_auth_lifecycle(monkeypatch) -> None:
    import app.api.routes as routes_mod

    monkeypatch.setattr(
        routes_mod,
        "verify_google_id_token",
        lambda token: {"uid": "google-uid-123", "email": "kavindu@example.lk", "name": "Kavindu"},
    )
    client = _make_client()

    # First-time Google sign-in prompts registration with prefill
    first = client.post("/api/auth", json={"action": "google_login", "google_id_token": "fake-token"}).json()
    assert first["success"] is False
    assert first["needs_registration"] is True
    assert first["google_prefill"]["email"] == "kavindu@example.lk"

    # Complete registration with Google token (no password needed)
    reg = client.post(
        "/api/auth",
        json={
            "action": "register",
            "google_id_token": "fake-token",
            "phone_number": "94771234568",
            "full_name": "Kavindu",
            "email": "kavindu@example.lk",
            "address": "Hanwella, Sri Lanka",
            "district": "Colombo",
            "local_authority": "Seethawaka Pradeshiya Sabha",
            "gn_zone": "Hanwella North (450)",
        },
    ).json()
    assert reg["success"] is True
    assert reg["profile"]["auth_provider"] == "google"

    # Subsequent Google sign-in succeeds directly
    client.post("/api/auth", json={"action": "logout"})
    login = client.post("/api/auth", json={"action": "google_login", "google_id_token": "fake-token"}).json()
    assert login["success"] is True
    assert login["profile"]["phone_number"] == "94771234568"


def test_admin_auth_protection_and_stats() -> None:
    client = _make_client()

    # Unauthenticated stats request returns 401
    assert client.get("/api/admin/stats").status_code == 401

    login = client.post("/api/admin/login", json={"username": "admin", "password": "admin123"})
    assert login.status_code == 200
    assert login.json()["success"] is True

    stats = client.get("/api/admin/stats")
    assert stats.status_code == 200
    assert stats.json()["total_stations"] == 5


def test_river_scoped_ml_run_scheduler_intervals_and_accuracy() -> None:
    from app.repositories.firestore_repo import _station_model_slug

    assert _station_model_slug("Station 1 - Nagalagam Street") == "nagalagam_street"
    assert _station_model_slug("Kalawellawa / Millakanda (Kuda Ganga)") == "kalawellawa"
    assert _station_model_slug("Magura (Maguru Ganga)") == "magura"
    assert _station_model_slug("Thalgahagoda (Nilwala Ganga)") == "thalgahagoda"
    assert _station_model_slug("Panadugama (Nilwala Ganga)") == "panadugama"
    assert _station_model_slug("Urawa (Urubokka Ganga)") == "urawa"
    assert _station_model_slug("Manampitiya (Mahaweli Ganga)") == "manampitiya"
    assert _station_model_slug("Weraganthota (Mahaweli Ganga)") == "weraganthota"
    assert _station_model_slug("Thaldena (Badulu Oya)") == "thaldena"

    client = _make_client()

    # River-scoped ML forecast execution
    run_kalu = client.post("/api/predictions/run", json={"river_key": "kalu"})
    assert run_kalu.status_code == 200
    assert run_kalu.json()["river_key"] == "kalu"
    assert run_kalu.json()["stations_processed"] == 3
    assert run_kalu.json()["predictions_generated"] == 12
    assert run_kalu.json()["timezone"] == "Asia/Colombo"

    run_kelani = client.post("/api/predictions/run?river=kelani")
    assert run_kelani.status_code == 200
    assert run_kelani.json()["stations_processed"] == 2
    assert run_kelani.json()["predictions_generated"] == 8

    # Prediction vs actual accuracy endpoint
    acc = client.get("/api/predictions/accuracy?river=kalu")
    assert acc.status_code == 200
    assert acc.json()["timezone"] == "Asia/Colombo"
    assert acc.json()["stations_evaluated"] == 3
    assert acc.json()["overall_live_accuracy_pct"] == 96.5
    assert acc.json()["nilwala_accuracy_pct"] == 94.25
    assert acc.json()["mahaweli_accuracy_pct"] == 95.8

    # Scheduler requires admin auth
    assert client.get("/api/admin/ml-scheduler").status_code == 401
    client.post("/api/admin/login", json={"username": "admin", "password": "admin123"})

    for ikey, expected_mins in [("1h", 60), ("2h", 120), ("4h", 240), ("6h", 360), ("1d", 1440), ("2d", 2880), ("1w", 10080)]:
        res = client.post("/api/admin/ml-scheduler", json={"enabled": True, "interval_key": ikey, "river_key": "kalu"})
        assert res.status_code == 200
        body = res.json()
        assert body["enabled"] is True
        assert body["interval_key"] == ikey
        assert body["interval_minutes"] == expected_mins
        assert body["timezone"] == "Asia/Colombo"

    bad = client.post("/api/admin/ml-scheduler", json={"enabled": True, "interval_key": "15m", "river_key": "all"})
    assert bad.status_code == 400


def test_admin_and_alert_mail_systems(monkeypatch) -> None:
    from app.core import mailer
    from app.core.config import Settings

    client = _make_client()

    # Protected routes require admin session
    assert client.get("/api/admin/mail-status").status_code == 401
    assert client.post("/api/admin/mail-test", json={}).status_code == 401
    assert client.post("/api/admin/alerts/dispatch", json={}).status_code == 401

    client.post("/api/admin/login", json={"username": "admin", "password": "admin123"})

    status_res = client.get("/api/admin/mail-status")
    assert status_res.status_code == 200
    status_body = status_res.json()
    assert "smtp_configured" in status_body
    assert status_body["active_alert_stations"] >= 0

    sent_calls: list[tuple[str, list[str], str]] = []

    class DummySMTP:
        def __init__(self, host, port, timeout=15, context=None):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self, context=None):
            pass

        def login(self, user, password):
            pass

        def sendmail(self, sender, to_addrs, raw_msg):
            sent_calls.append((sender, list(to_addrs), raw_msg))

    monkeypatch.setattr(mailer.smtplib, "SMTP", DummySMTP)
    monkeypatch.setattr(mailer.smtplib, "SMTP_SSL", DummySMTP)
    monkeypatch.setattr(
        mailer,
        "get_settings",
        lambda: Settings(
            smtp_host="smtp.gmail.com",
            smtp_port=587,
            smtp_user="alerts@floodmind.lk",
            smtp_password="app-password",
            smtp_from_email="noreply@floodmind.lk",
        ),
    )

    test_res = client.post("/api/admin/mail-test", json={"to_email": "admin@floodmind.lk"})
    assert test_res.status_code == 200
    assert test_res.json()["success"] is True
    assert test_res.json()["sent"] == 1

    bc_res = client.post(
        "/api/admin/broadcast",
        json={
            "recipients": [{"email": "sub@floodmind.lk", "name": "Test Sub", "language": "si"}],
            "subject": "Admin Flood Advisory",
            "body": "Test advisory body",
        },
    )
    assert bc_res.status_code == 200
    assert bc_res.json()["success"] is True
    assert bc_res.json()["sent"] == 1

    disp_res = client.post("/api/admin/alerts/dispatch", json={"notify_admin": True})
    assert disp_res.status_code == 200
    disp_body = disp_res.json()
    assert disp_body["success"] is True
    assert len(sent_calls) >= 2

    # Verify official anti-spam dual-MIME headers in sent email
    _, _, raw_sample = sent_calls[-1]
    assert "Message-ID:" in raw_sample
    assert "Reply-To:" in raw_sample
    assert "X-Mailer: FloodMind-EarlyWarning/2.0" in raw_sample
    assert "Content-Type: text/plain" in raw_sample
    assert "Content-Type: text/html" in raw_sample

    # Unified Auth + Firestore mail recipients & Auth mail action
    from app.api import routes as api_routes
    monkeypatch.setattr(
        api_routes,
        "list_firebase_auth_users",
        lambda: [
            {
                "uid": "uid-1",
                "email": "authuser@floodmind.lk",
                "display_name": "Auth User",
                "phone_number": "",
                "email_verified": False,
                "disabled": False,
                "providers": ["password"],
            }
        ],
    )
    recs_res = client.get("/api/admin/mail-recipients")
    assert recs_res.status_code == 200
    assert any(r["email"] == "authuser@floodmind.lk" and r["source"] == "firebase_auth" for r in recs_res.json())

    monkeypatch.setattr(
        api_routes,
        "perform_firebase_auth_action",
        lambda target, action: {
            "uid": "uid-1",
            "email": "authuser@floodmind.lk",
            "display_name": "Auth User",
            "link": "https://floodmind.lk/verify?oobCode=test",
        },
    )
    auth_mail_res = client.post(
        "/api/admin/auth-mail-action",
        json={"email_or_uid": "authuser@floodmind.lk", "action": "send_verification"},
    )
    assert auth_mail_res.status_code == 200
    assert auth_mail_res.json()["success"] is True
    assert auth_mail_res.json()["sent"] == 1


def test_landslide_endpoints_pagination_crud_and_service() -> None:
    from app.core.landslide_service import clean_update_text, landslide_doc_id, parse_dsd_cell

    assert clean_update_text("2\nnd update") == "2nd update"
    id1 = landslide_doc_id("https://www.dmc.gov.lk/images/dmcreports/Report_A.pdf", "Report_A.pdf")
    id2 = landslide_doc_id("https://www.dmc.gov.lk/images/dmcreports/Report_A.pdf", "Report_A.pdf")
    assert id1 == id2
    parsed = parse_dsd_cell("Kandy Four Gravets, ↑Ududumbara and *Medadumbara")
    assert [p["dsd"] for p in parsed] == ["Kandy Four Gravets", "Ududumbara", "Medadumbara"]
    assert parsed[1]["change_code"] == "shifted_one_level_up"
    assert parsed[2]["change_code"] == "newly_added"

    client = _make_client()
    assert client.get("/api/admin/landslides").status_code == 401
    assert client.post("/api/admin/landslides/sync", json={}).status_code == 401

    client.post("/api/admin/login", json={"username": "admin", "password": "admin123"})

    sync_res = client.post("/api/admin/landslides/sync", json={"limit": 3, "only_new": True})
    assert sync_res.status_code == 200
    assert sync_res.json()["deleted_pdfs"] == 1

    created = client.post(
        "/api/admin/landslides",
        json={"title": "Manual Test", "districts": [{"district": "Kandy", "level_1_yellow": [], "level_2_amber": [], "level_3_red": []}]},
    )
    assert created.status_code == 200
    doc_id = created.json()["item"]["doc_id"]

    listed = client.get("/api/admin/landslides?page=1&page_size=10&search=Manual")
    assert listed.status_code == 200
    assert listed.json()["total"] == 1

    updated = client.put(f"/api/admin/landslides/{doc_id}", json={"is_active": False})
    assert updated.status_code == 200
    assert updated.json()["item"]["is_active"] is False

    pub = client.get("/api/landslides")
    assert pub.status_code == 200
    assert pub.json()["total"] == 0

    deleted = client.delete(f"/api/admin/landslides/{doc_id}")
    assert deleted.status_code == 200


def test_firestore_repo_history_matrix_dedup_gap_scroll_and_weather_enrichment() -> None:
    """Verify real-DB history APIs handle per-station windows, deduplication, non-negative clamping, weather enrichment, and gap scrolling."""
    from app.repositories.firestore_repo import FirestoreRepository

    collections: Dict[str, List[Dict[str, Any]]] = {
        "stations": [
            {
                "id": 17,
                "name": "Nawalapitiya (Mahaweli Ganga)",
                "river_key": "mahaweli",
                "alert_flood_m": 3.5,
                "minor_flood_m": 5.0,
                "major_flood_m": 6.0,
                "critical_flood_m": 7.5,
                "is_active": True,
            },
            {
                "id": 20,
                "name": "Weraganthota (Mahaweli Ganga)",
                "river_key": "mahaweli",
                "alert_flood_m": 5.0,
                "minor_flood_m": 6.0,
                "major_flood_m": 8.0,
                "critical_flood_m": 9.5,
                "is_active": True,
            },
            {
                "id": 21,
                "name": "Manampitiya (Mahaweli Ganga)",
                "river_key": "mahaweli",
                "alert_flood_m": 3.0,
                "minor_flood_m": 4.3,
                "major_flood_m": 6.0,
                "critical_flood_m": 7.5,
                "is_active": True,
            },
        ],
        "administrative_zones": [
            {
                "district": "Badulla",
                "local_authority": "Badulla Municipal Council",
                "gn_zone": "Alugolla",
                "station_id": 20,
                "river_key": "mahaweli",
            }
        ],
        "weather_forecast_logs": [
            {
                "station_id": 17,
                "forecast_date": "2026-12-10",
                "expected_rainfall_mm": 12.0,
                "expected_temp_c": 24.4,
                "expected_humidity": 87,
            },
            {
                "station_id": 20,
                "forecast_date": "2026-12-10",
                "expected_rainfall_mm": 8.5,
                "expected_temp_c": 27.3,
                "expected_humidity": 81,
            },
            {
                "station_id": 21,
                "forecast_date": "2026-12-09",
                "expected_rainfall_mm": 15.0,
                "expected_temp_c": 29.1,
                "expected_humidity": 79,
            },
        ],
        "water_level_logs": [
            # Station 17: includes 3 identical duplicates at 2026-12-10 09:30:00 + Aug gap batch
            {"station_id": 17, "recorded_at": "2026-08-20 09:00:00", "scaled_depth_meters": 1.10, "rainfall": 2.0, "temperature": 23.5, "humidity": 85},
            {"station_id": 17, "recorded_at": "2026-08-20 15:00:00", "scaled_depth_meters": 1.25, "rainfall": 4.0, "temperature": 24.0, "humidity": 86},
            {"station_id": 17, "recorded_at": "2026-12-08 15:30:00", "scaled_depth_meters": 1.40, "rainfall": 5.0, "temperature": None, "humidity": None},
            {"station_id": 17, "recorded_at": "2026-12-09 12:30:00", "scaled_depth_meters": 1.55, "rainfall": 6.0, "temperature": None, "humidity": None},
            {"station_id": 17, "recorded_at": "2026-12-10 00:30:00", "scaled_depth_meters": 1.65, "rainfall": 8.0, "temperature": None, "humidity": None},
            {"station_id": 17, "recorded_at": "2026-12-10 09:30:00", "scaled_depth_meters": 1.70, "rainfall": 10.0, "temperature": None, "humidity": None},
            {"station_id": 17, "recorded_at": "2026-12-10 09:30:00", "scaled_depth_meters": 1.70, "rainfall": 10.0, "temperature": None, "humidity": None},
            {"station_id": 17, "recorded_at": "2026-12-10 09:30:00", "scaled_depth_meters": 1.70, "rainfall": 10.0, "temperature": None, "humidity": None},
            # Station 20: contains negative water level that MUST be clamped to 0.00
            {"station_id": 20, "recorded_at": "2026-12-09 09:30:00", "scaled_depth_meters": -0.45, "rainfall": -1.2, "temperature": None, "humidity": None},
            {"station_id": 20, "recorded_at": "2026-12-10 09:30:00", "scaled_depth_meters": 1.20, "rainfall": 3.5, "temperature": None, "humidity": None},
            # Station 21 (Manampitiya): lags 18 hours behind stations 17 & 20
            {"station_id": 21, "recorded_at": "2026-12-08 09:30:00", "scaled_depth_meters": 4.10, "rainfall": 11.0, "temperature": 28.8, "humidity": 80},
            {"station_id": 21, "recorded_at": "2026-12-08 18:30:00", "scaled_depth_meters": 4.25, "rainfall": 14.0, "temperature": None, "humidity": None},
            {"station_id": 21, "recorded_at": "2026-12-09 09:30:00", "scaled_depth_meters": 4.40, "rainfall": 18.0, "temperature": None, "humidity": None},
            {"station_id": 21, "recorded_at": "2026-12-09 15:30:00", "scaled_depth_meters": 4.55, "rainfall": 19.0, "temperature": None, "humidity": None},
        ],
        "future_predictions": [],
    }

    repo = FirestoreRepository(db=None)  # type: ignore[arg-type]
    repo._get_collection = lambda name: [dict(r) for r in collections.get(name, [])]  # type: ignore[method-assign]

    # 1. Historical matrix: 6h/24h must NOT wipe out lagging Station 21, must deduplicate Station 17, clamp Station 20 >= 0, and enrich weather
    for rng in ("6h", "24h", "2d", "7d", "1y"):
        matrix = repo.get_historical_matrix(rng, "mahaweli")
        assert len(matrix) == 3
        by_id = {m["station_metadata"]["id"]: m["timeline_logs"] for m in matrix}
        assert len(by_id[21]) >= 2, f"Station 21 must never be empty for {rng}"
        assert all(float(row["scaled_depth_meters"]) >= 0.0 for row in by_id[20])
        assert all(float(row["rainfall"]) >= 0.0 for row in by_id[20] if row["rainfall"] is not None)
        assert all(row["temperature"] is not None and row["humidity"] is not None for row in by_id[17])
        assert all(row["temperature"] is not None and row["humidity"] is not None for row in by_id[21])

    # Confirm deduplication prevented triple-counting Station 17's 10.0 mm rainfall at 2026-12-10 09:00
    matrix_2d = {m["station_metadata"]["id"]: m["timeline_logs"] for m in repo.get_historical_matrix("2d", "mahaweli")}
    st17_latest_bucket = next(r for r in matrix_2d[17] if r["recorded_at"] == "2026-12-10 09:00")
    assert st17_latest_bucket["rainfall"] == "10.00"

    # 2. Station history gap scrolling: scrolling before Dec batch smoothly discovers Aug batch, then exhausts
    h_initial = repo.get_station_history(17, days=7)
    assert len(h_initial) == 4  # deduplicated from 6 Dec rows
    assert h_initial[0]["recorded_at"] == "2026-12-08 15:30:00"

    h_earlier = repo.get_station_history(17, days=14, end_before=h_initial[0]["recorded_at"])
    assert len(h_earlier) == 2
    assert h_earlier[0]["recorded_at"] == "2026-08-20 09:00:00"

    h_done = repo.get_station_history(17, days=14, end_before=h_earlier[0]["recorded_at"])
    assert h_done == []

    # 3. Analytics series & Zone Data weather enrichment + non-negative clamping
    series = repo.get_analytics_series("24h", 20)
    assert len(series["values"]) == 2
    assert min(series["values"]) == 0.0

    zd = repo.get_zone_data("Alugolla", "mahaweli")
    assert zd["current"]["temperature"] == "27.3"
    assert zd["current"]["humidity"] == 81
    assert float(zd["current"]["scaled_depth_meters"]) >= 0.0

    # 4. Wire through FastAPI TestClient to confirm schema compatibility
    app.dependency_overrides[get_repo] = lambda: repo
    app.dependency_overrides[get_firestore_repo] = lambda: repo
    try:
        client = TestClient(app)
        r_mat = client.get("/api/historical-matrix?range=24h&river=mahaweli")
        assert r_mat.status_code == 200
        assert len(r_mat.json()) == 3
        r_hist = client.get("/api/station-history?station_id=17&days=7")
        assert r_hist.status_code == 200
        assert len(r_hist.json()) == 4
        r_an = client.get("/api/analytics-series?range=24h&station_id=20")
        assert r_an.status_code == 200
        assert min(r_an.json()["values"]) == 0.0
    finally:
        app.dependency_overrides.clear()


def test_user_auth_phone_normalization_email_login_and_unified_directory_crud(monkeypatch: Any) -> None:
    """Verify normalized SL phone register/login, email login, FieldFilter import, and Admin Auth+Firestore CRUD."""
    from app.api import routes as api_routes
    from app.repositories import firestore_repo

    # Verify FieldFilter is properly imported in firestore_repo (prevents Google login NameError)
    assert hasattr(firestore_repo, "FieldFilter")

    client = _make_client()

    # 1. Register using 07X local format (auto-normalizes to 947XXXXXXXX)
    reg = client.post(
        "/api/auth",
        json={
            "action": "register",
            "phone_number": "077-222-3344",
            "password": "MyPassword123",
            "full_name": "Nimal Perera",
            "email": "nimal@floodmind.lk",
            "address": "12 River Rd",
            "district": "Colombo",
            "local_authority": "Seethawaka Pradeshiya Sabha",
            "gn_zone": "Hanwella North (450)",
            "language": "si",
        },
    )
    assert reg.status_code == 200
    assert reg.json()["success"] is True
    assert reg.json()["profile"]["phone_number"] == "94772223344"

    # Logout and sign back in using +94 format and also using email
    client.post("/api/auth", json={"action": "logout"})
    login_plus = client.post(
        "/api/auth",
        json={"action": "login", "phone_number": "+94 77 222 3344", "password": "MyPassword123"},
    )
    assert login_plus.status_code == 200
    assert login_plus.json()["success"] is True

    client.post("/api/auth", json={"action": "logout"})
    login_email = client.post(
        "/api/auth",
        json={"action": "login", "phone_number": "nimal@floodmind.lk", "password": "MyPassword123"},
    )
    assert login_email.status_code == 200
    assert login_email.json()["success"] is True

    # 2. Admin unified users directory (Firestore + Firebase Auth) CRUD
    fake_auth_users: List[Dict[str, Any]] = [
        {
            "uid": "uid-nimal",
            "email": "nimal@floodmind.lk",
            "display_name": "Nimal Perera",
            "phone_number": "+94772223344",
            "email_verified": True,
            "disabled": False,
            "providers": ["password"],
            "created_at": "2026-12-10 10:00:00",
            "last_sign_in_at": "2026-12-10 12:00:00",
        },
        {
            "uid": "uid-auth-only",
            "email": "googleonly@floodmind.lk",
            "display_name": "Google Only User",
            "phone_number": "",
            "email_verified": True,
            "disabled": False,
            "providers": ["google.com"],
            "created_at": "2026-12-10 11:00:00",
            "last_sign_in_at": "2026-12-10 12:30:00",
        },
    ]

    monkeypatch.setattr(api_routes, "list_firebase_auth_users", lambda: list(fake_auth_users))

    def fake_create_auth(email: str, password: str, display_name: str = "", phone_number: str = "", email_verified: bool = False) -> Dict[str, Any]:
        rec = {
            "uid": f"uid-{len(fake_auth_users) + 1}",
            "email": email,
            "display_name": display_name,
            "phone_number": phone_number,
            "email_verified": email_verified,
            "disabled": False,
            "providers": ["password"],
            "created_at": "2026-12-10 13:00:00",
            "last_sign_in_at": "",
        }
        fake_auth_users.append(rec)
        return rec

    def fake_update_auth(uid: str, **kwargs: Any) -> Dict[str, Any]:
        for u in fake_auth_users:
            if u["uid"] == uid:
                if kwargs.get("display_name") is not None:
                    u["display_name"] = kwargs["display_name"]
                if kwargs.get("email"):
                    u["email"] = kwargs["email"]
                if kwargs.get("disabled") is not None:
                    u["disabled"] = bool(kwargs["disabled"])
                if kwargs.get("email_verified") is not None:
                    u["email_verified"] = bool(kwargs["email_verified"])
                return u
        raise ValueError("Not found")

    def fake_delete_auth(uid: str) -> None:
        fake_auth_users[:] = [u for u in fake_auth_users if u["uid"] != uid]

    monkeypatch.setattr(api_routes, "create_firebase_auth_user", fake_create_auth)
    monkeypatch.setattr(api_routes, "update_firebase_auth_user", fake_update_auth)
    monkeypatch.setattr(api_routes, "delete_firebase_auth_user", fake_delete_auth)

    client.post("/api/admin/login", json={"username": "admin", "password": "admin123"})

    # Read unified directory: should merge nimal as 'both' and keep googleonly as 'firebase_auth'
    dir_res = client.get("/api/admin/users-directory")
    assert dir_res.status_code == 200
    rows = dir_res.json()
    by_email = {r["email"]: r for r in rows}
    assert by_email["nimal@floodmind.lk"]["source"] == "both"
    assert by_email["googleonly@floodmind.lk"]["source"] == "firebase_auth"

    # Create a new user in Both (Firestore + Auth)
    create_res = client.post(
        "/api/admin/users-directory",
        json={
            "target": "both",
            "phone_number": "0715556677",
            "full_name": "Kamal Silva",
            "email": "kamal@floodmind.lk",
            "address": "45 Lake Rd",
            "district": "Colombo",
            "local_authority": "Seethawaka Pradeshiya Sabha",
            "gn_zone": "Hanwella North (450)",
            "language": "en",
            "password": "Password123",
        },
    )
    assert create_res.status_code == 200
    assert create_res.json()["success"] is True
    assert create_res.json()["phone_number"] == "94715556677"

    # Update & link Auth-only user into Firestore + disable flag
    upd_res = client.put(
        "/api/admin/users-directory",
        json={
            "target": "both",
            "uid": "uid-auth-only",
            "phone_number": "0768889900",
            "full_name": "Google Linked User",
            "email": "googleonly@floodmind.lk",
            "address": "88 Hill St",
            "district": "Colombo",
            "local_authority": "Seethawaka Pradeshiya Sabha",
            "gn_zone": "Hanwella North (450)",
            "language": "ta",
            "disabled": True,
        },
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["success"] is True

    after_upd = {r["email"]: r for r in client.get("/api/admin/users-directory").json()}
    assert after_upd["googleonly@floodmind.lk"]["source"] == "both"
    assert after_upd["googleonly@floodmind.lk"]["disabled"] is True

    # Delete user from both Firestore & Firebase Auth
    del_res = client.delete(
        "/api/admin/users-directory?phone_number=94768889900&uid=uid-auth-only&scope=both"
    )
    assert del_res.status_code == 200
    assert del_res.json()["success"] is True
    final_emails = {r["email"] for r in client.get("/api/admin/users-directory").json()}
    assert "googleonly@floodmind.lk" not in final_emails


def test_firestore_429_resilient_register_login_and_firestore_only_crud(tmp_path: Any, monkeypatch: Any) -> None:
    """Verify Register, Login (phone/email), and Admin Firestore-only CRUD work seamlessly even when Firestore throws 429 Quota Exceeded."""
    from google.api_core.exceptions import ResourceExhausted
    from app.api import routes as api_routes
    from app.repositories.firestore_repo import FirestoreRepository, _COLLECTION_CACHE

    class QuotaExceededCollection:
        def stream(self, *args: Any, **kwargs: Any) -> Any:
            raise ResourceExhausted("429 Quota exceeded")

        def document(self, *args: Any, **kwargs: Any) -> Any:
            return self

        def where(self, *args: Any, **kwargs: Any) -> Any:
            return self

        def limit(self, *args: Any, **kwargs: Any) -> Any:
            return self

        def get(self, *args: Any, **kwargs: Any) -> Any:
            raise ResourceExhausted("429 Quota exceeded")

        def set(self, *args: Any, **kwargs: Any) -> Any:
            raise ResourceExhausted("429 Quota exceeded")

        def update(self, *args: Any, **kwargs: Any) -> Any:
            raise ResourceExhausted("429 Quota exceeded")

        def delete(self, *args: Any, **kwargs: Any) -> Any:
            raise ResourceExhausted("429 Quota exceeded")

    class QuotaExceededDB:
        def collection(self, name: str) -> Any:
            return QuotaExceededCollection()

    _COLLECTION_CACHE.clear()
    repo = FirestoreRepository(QuotaExceededDB())  # type: ignore[arg-type]
    mirror_file = tmp_path / "user_subscribers_mirror.json"
    monkeypatch.setattr(repo, "_local_subscribers_path", lambda: mirror_file)
    monkeypatch.setattr(api_routes, "sync_subscriber_to_firebase_auth", lambda **kwargs: None)
    monkeypatch.setattr(api_routes, "list_firebase_auth_users", lambda: [])

    app.dependency_overrides[get_repo] = lambda: repo
    app.dependency_overrides[get_firestore_repo] = lambda: repo
    try:
        client = TestClient(app)

        # 1. Register new user during 429
        reg = client.post(
            "/api/auth",
            json={
                "action": "register",
                "phone_number": "0779998877",
                "password": "TestLogin123",
                "full_name": "Saman Kumara",
                "email": "saman429@floodmind.lk",
                "address": "10 Main St",
                "district": "Colombo",
                "local_authority": "Seethawaka Pradeshiya Sabha",
                "gn_zone": "Hanwella North (450)",
                "language": "en",
            },
        )
        assert reg.status_code == 200
        assert reg.json()["success"] is True
        assert reg.json()["profile"]["phone_number"] == "94779998877"

        # 2. Logout and log back in with phone (07X) AND with email during 429
        client.post("/api/auth", json={"action": "logout"})
        login_phone = client.post(
            "/api/auth",
            json={"action": "login", "phone_number": "0779998877", "password": "TestLogin123"},
        )
        assert login_phone.status_code == 200
        assert login_phone.json()["success"] is True

        client.post("/api/auth", json={"action": "logout"})
        login_mail = client.post(
            "/api/auth",
            json={"action": "login", "phone_number": "saman429@floodmind.lk", "password": "TestLogin123"},
        )
        assert login_mail.status_code == 200
        assert login_mail.json()["success"] is True

        # 3. Admin Firestore-only Create / Read / Update / Delete during 429
        monkeypatch.setattr(
            repo,
            "get_admin",
            lambda u: {"id": 1, "username": "admin", "password_hash": hash_password("admin123"), "full_name": "Admin", "email": "admin@floodmind.lk"}
            if u == "admin"
            else None,
        )
        client.post("/api/admin/login", json={"username": "admin", "password": "admin123"})

        fs_create = client.post(
            "/api/admin/users-directory",
            json={
                "target": "firestore",
                "phone_number": "0714445566",
                "full_name": "Ruwan Fernando",
                "email": "ruwan429@floodmind.lk",
                "address": "22 Basin Rd",
                "district": "Colombo",
                "local_authority": "Seethawaka Pradeshiya Sabha",
                "gn_zone": "Hanwella North (450)",
                "language": "si",
                "password": "RuwanPass123",
            },
        )
        assert fs_create.status_code == 200
        assert fs_create.json()["success"] is True

        dir_list = client.get("/api/admin/users-directory").json()
        ruwan = next((r for r in dir_list if r["phone_number"] == "94714445566"), None)
        assert ruwan is not None
        assert ruwan["source"] == "firestore"

        # Update & Delete Firestore-only user during 429
        fs_upd = client.put(
            "/api/admin/users-directory",
            json={
                "target": "firestore",
                "original_phone_number": "94714445566",
                "phone_number": "94714445566",
                "full_name": "Ruwan Updated",
                "email": "ruwan429@floodmind.lk",
                "address": "24 Basin Rd",
                "district": "Colombo",
                "local_authority": "Seethawaka Pradeshiya Sabha",
                "gn_zone": "Hanwella North (450)",
                "language": "en",
            },
        )
        assert fs_upd.status_code == 200
        assert fs_upd.json()["success"] is True

        fs_del = client.delete("/api/admin/users-directory?phone_number=94714445566&scope=firestore")
        assert fs_del.status_code == 200
        assert fs_del.json()["success"] is True
        assert all(r["phone_number"] != "94714445566" for r in client.get("/api/admin/users-directory").json())
    finally:
        app.dependency_overrides.clear()
        _COLLECTION_CACHE.clear()
