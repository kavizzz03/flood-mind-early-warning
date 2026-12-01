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
            }
        ]
        self.stations = [
            {
                "id": 1,
                "name": "Station 1 - Nagalagam Street",
                "river_key": "kelani",
                "latitude": "6.9634000",
                "longitude": "79.8732000",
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
                "minor_flood_m": "7.00",
                "major_flood_m": "8.00",
                "critical_flood_m": "10.00",
                "current_water_level": "11.41",
                "alert_status": "CRITICAL",
                "recorded_at": "2026-09-15 14:43:35",
            },
        ]
        self.zones = [
            {
                "district": "Colombo",
                "local_authority": "Seethawaka Pradeshiya Sabha",
                "gn_zone": "Hanwella North (450)",
                "station_id": 2,
                "river_key": "kelani",
            }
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
        if river_key and river_key != "kelani":
            return []
        return self.zones

    def list_stations_with_latest(self, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        if river_key and river_key != "kelani":
            return []
        return self.stations

    def get_landing_summary(self, river_key: Optional[str] = None) -> Dict[str, Any]:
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

    def get_zone_data(self, gn_zone: str, river_key: Optional[str] = None) -> Dict[str, Any]:
        if gn_zone != "Hanwella North (450)" or (river_key and river_key != "kelani"):
            return {"current": None, "forecast": []}
        return {
            "current": {
                "district": "Colombo",
                "local_authority": "Seethawaka Pradeshiya Sabha",
                "gn_zone": "Hanwella North (450)",
                "station_id": 2,
                "station_name": "Station 2 - Hanwella",
                "scaled_depth_meters": "11.41",
                "rainfall": "0.10",
                "humidity": 84,
                "temperature": "27.1",
                "recorded_at": "2026-09-15 14:43:35",
                "minor_flood_m": "7.00",
                "major_flood_m": "8.00",
                "critical_flood_m": "10.00",
            },
            "forecast": [
                {
                    "forecast_date": f"2026-09-{15 + d}",
                    "expected_rainfall_mm": "10.13",
                    "expected_temp_c": "27.1",
                    "expected_humidity": 84,
                    "is_predicted_fallback": True,
                }
                for d in range(1, 5)
            ],
        }

    def get_predictions_overview(self, river_key: Optional[str] = None) -> List[Dict[str, Any]]:
        if river_key and river_key != "kelani":
            return []
        return [
            {
                "id": 2,
                "name": "Station 2 - Hanwella",
                "latitude": "6.9032000",
                "longitude": "80.0815000",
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

    def get_subscriber(self, phone: str) -> Optional[Dict[str, Any]]:
        return self.subscribers.get(phone)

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

    def get_admin(self, username: str) -> Optional[Dict[str, Any]]:
        return self.admins.get(username)

    def get_admin_stats(self) -> Dict[str, int]:
        return {
            "total_subscribers": len(self.subscribers),
            "total_stations": len(self.stations),
            "active_alerts": 1,
            "critical_alerts": 1,
            "total_predictions": 437,
            "total_logs": 126,
        }


def _make_client() -> TestClient:
    fake = FakeRepo()
    app.dependency_overrides[get_repo] = lambda: fake
    app.dependency_overrides[get_firestore_repo] = lambda: fake
    return TestClient(app)


def test_rivers_and_river_scoped_telemetry_routes() -> None:
    client = _make_client()

    rivers = client.get("/api/rivers").json()
    assert len(rivers) == 1
    assert rivers[0]["key"] == "kelani"

    assert len(client.get("/api/stations?river=kelani").json()) == 2
    assert client.get("/api/stations?river=nonexistent").json() == []

    assert len(client.get("/api/locations?river=kelani").json()) == 1
    assert client.get("/api/locations?river=nonexistent").json() == []

    # Missing gn_zone returns 400
    assert client.get("/api/zone-data").status_code == 400

    zd = client.get("/api/zone-data?gn_zone=Hanwella%20North%20(450)&river=kelani").json()
    assert zd["current"]["station_name"] == "Station 2 - Hanwella"
    assert zd["current"]["scaled_depth_meters"] == "11.41"
    assert len(zd["forecast"]) == 4

    preds = client.get("/api/predictions?river=kelani").json()
    assert len(preds) == 1
    assert preds[0]["predictions"][0]["model_name"] == "XGBoost"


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
            "district": "Colombo",
            "local_authority": "Seethawaka Pradeshiya Sabha",
            "gn_zone": "Hanwella North (450)",
        },
    )
    assert reg.status_code == 200
    assert reg.json()["success"] is True

    me = client.get("/api/auth").json()
    assert me["profile"]["full_name"] == "Dineth Nethsara"

    # Logout clears session
    client.post("/api/auth", json={"action": "logout"})
    assert client.get("/api/auth").json()["profile"] is None


def test_admin_auth_protection_and_stats() -> None:
    client = _make_client()

    # Unauthenticated stats request returns 401
    assert client.get("/api/admin/stats").status_code == 401

    login = client.post("/api/admin/login", json={"username": "admin", "password": "admin123"})
    assert login.status_code == 200
    assert login.json()["success"] is True

    stats = client.get("/api/admin/stats")
    assert stats.status_code == 200
    assert stats.json()["total_stations"] == 2
