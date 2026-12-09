"""Tests verifying ML datasets, metrics, and all 84 station-day XGBoost .pkl models (Kelani + Kalu + Nilwala + Mahaweli Ganga)."""

import json
import math
from pathlib import Path
import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "ml" / "models"
DATASETS_DIR = PROJECT_ROOT / "ml" / "datasets"

KELANI_STATIONS = [
    "nagalagam_street",
    "hanwella",
    "glencourse",
    "kithulgala",
    "holombuwa",
    "deraniyagala",
    "norwood",
]

KALU_STATIONS = [
    "magura",
    "kalawellawa",
    "rathnapura",
    "ellagawa",
    "putupaula",
]

NILWALA_STATIONS = [
    "thalgahagoda",
    "panadugama",
    "pitabeddara",
    "urawa",
]

MAHAWELI_STATIONS = [
    "nawalapitiya",
    "peradeniya",
    "thaldena",
    "weraganthota",
    "manampitiya",
]

ALL_STATIONS = KELANI_STATIONS + KALU_STATIONS + NILWALA_STATIONS + MAHAWELI_STATIONS


def test_ml_datasets_exist_and_non_empty() -> None:
    for fname in (
        "kelani_ganga_raw.csv",
        "accurate_flood_dataset.csv",
        "river_data.csv",
        "kalu_river_data.csv",
        "nilwala_river_data.csv",
        "mahaweli_river_data.csv",
        "forecast_input.json",
    ):
        fpath = DATASETS_DIR / fname
        assert fpath.exists(), f"Missing dataset file: {fpath}"
        assert fpath.stat().st_size > 0


def test_all_84_station_day_models_exist() -> None:
    for st in ALL_STATIONS:
        for day in range(1, 5):
            mpath = MODELS_DIR / f"{st}_day{day}_model.pkl"
            assert mpath.exists(), f"Missing trained ML model: {mpath}"


def test_model_metrics_json_has_all_rivers_and_colombo_tz() -> None:
    metrics_path = MODELS_DIR / "model_metrics.json"
    assert metrics_path.exists(), f"Missing metrics file: {metrics_path}"
    data = json.loads(metrics_path.read_text(encoding="utf-8"))
    assert data["timezone"] == "Asia/Colombo"
    assert data["total_models"] == 84
    assert data["summary"]["kelani"]["stations"] == 7
    assert data["summary"]["kalu"]["stations"] == 5
    assert data["summary"]["nilwala"]["stations"] == 4
    assert data["summary"]["mahaweli"]["stations"] == 5
    assert data["feature_count"] == 42
    assert data["prediction_mode"] == "adaptive_dual_stage"
    assert data["episode_clean_lags"] is True
    assert data["non_negative_enforced"] is True
    assert data["summary"]["overall"]["accuracy_pct"] >= 94.5
    for rk in ("kelani", "kalu", "nilwala", "mahaweli"):
        assert data["summary"][rk]["avg_r2"] > 0.0, f"Expected positive avg_r2 for {rk}"


def test_all_river_datasets_have_zero_negative_water_levels() -> None:
    pd = pytest.importorskip("pandas")
    for fname in ("river_data.csv", "kalu_river_data.csv", "nilwala_river_data.csv", "mahaweli_river_data.csv"):
        df = pd.read_csv(DATASETS_DIR / fname)
        df.columns = df.columns.str.strip()
        for col in ("current_level_m", "previous_level_m", "rainfall_mm"):
            vals = pd.to_numeric(df[col], errors="coerce").dropna()
            assert (vals >= 0.0).all(), f"Negative values found in {fname}:{col}"


@pytest.mark.parametrize(
    "model_file",
    [
        "hanwella_day1_model.pkl",
        "magura_day1_model.pkl",
        "ellagawa_day4_model.pkl",
        "thalgahagoda_day1_model.pkl",
        "panadugama_day4_model.pkl",
        "manampitiya_day1_model.pkl",
        "peradeniya_day4_model.pkl",
        "weraganthota_day1_model.pkl",
    ],
)
def test_xgboost_model_inference_produces_valid_prediction(model_file: str) -> None:
    joblib = pytest.importorskip("joblib")
    pd = pytest.importorskip("pandas")

    model_path = MODELS_DIR / model_file
    model = joblib.load(model_path)

    features = {
        "current_level_m": 3.13,
        "previous_level_m": 1.10,
        "water_change": 2.03,
        "water_acceleration": 2.32,
        "local_flood_ratio": 0.63,
        "local_excess_normal": 0.93,
        "level_recession_expected": 2.65,
        "level_roll_mean_3": 1.87,
        "level_roll_std_3": 1.10,
        "level_ema_24h": 2.10,
        "level_ema_72h": 1.85,
        "level_lag_1": 1.10,
        "level_lag_2": 1.39,
        "level_lag_3": 0.72,
        "level_lag_4": 0.82,
        "rain_lag_1": 0.0,
        "rain_lag_2": 15.2,
        "rain_lag_3": 2.4,
        "rain_lag_4": 0.0,
        "rainfall_mm": 12.5,
        "cum_forecast_rain_local": 22.0,
        "rain_sum_24h": 10.2,
        "rain_sum_48h": 25.4,
        "rain_sum_72h": 27.8,
        "rain_intensity_ratio": 0.37,
        "primary_upstream_level": 3.80,
        "primary_upstream_ratio": 0.82,
        "upstream_level_mean": 3.50,
        "upstream_level_max": 4.20,
        "upstream_peak_48h": 4.45,
        "upstream_level_change": 0.45,
        "upstream_rain_sum": 48.0,
        "upstream_flood_ratio": 0.85,
        "upstream_mean_flood_ratio": 0.78,
        "upstream_excess_above_normal": 0.72,
        "upstream_near_alert_wave": 0.18,
        "basin_stage_gradient": 0.22,
        "upstream_surge_to_downstream": 0.88,
        "upstream_forecast_rain": 52.0,
        "basin_rain_pressure": 43.0,
        "month_sin": -0.5,
        "month_cos": 0.866,
    }
    expected_cols = list(getattr(model, "feature_names_in_", list(features.keys())))
    df = pd.DataFrame([features])[expected_cols]
    pred_level = float(model.predict(df)[0])
    assert math.isfinite(pred_level)


def test_run_ml_forecast_never_predicts_negative_levels(monkeypatch) -> None:
    from unittest.mock import MagicMock
    from app.repositories.firestore_repo import FirestoreRepository

    mock_db = MagicMock()
    repo = FirestoreRepository(mock_db)

    stations = [
        {
            "id": 20,
            "name": "Weraganthota (Mahaweli Ganga)",
            "river_key": "mahaweli",
            "latitude": 7.3167,
            "longitude": 80.9833,
            "alert_flood_m": 5.0,
            "minor_flood_m": 6.0,
            "major_flood_m": 8.0,
            "critical_flood_m": 9.5,
        }
    ]
    # Simulate negative historical gauge readings that previously triggered negative forecasts
    logs = [
        {"station_id": 20, "scaled_depth_meters": -1.90, "rainfall": 0.0, "recorded_at": "2026-12-04 17:00:00"},
        {"station_id": 20, "scaled_depth_meters": -1.82, "rainfall": 0.0, "recorded_at": "2026-12-04 18:00:00"},
        {"station_id": 20, "scaled_depth_meters": 0.15, "rainfall": 0.0, "recorded_at": "2026-12-06 12:00:00"},
    ]

    monkeypatch.setattr(
        repo,
        "_get_collection",
        lambda name: stations if name == "stations" else (logs if name == "water_level_logs" else []),
    )
    monkeypatch.setattr(repo, "_fetch_station_weather_forecast", lambda lat, lon: ([0.0, 0.0, 0.0, 0.0], [28.0] * 4, [75] * 4))

    saved_preds: list[dict] = []
    mock_batch = MagicMock()
    mock_batch.set.side_effect = lambda ref, doc: saved_preds.append(doc) if "predicted_water_level" in doc else None
    mock_db.batch.return_value = mock_batch

    res = repo.run_ml_forecast(river_key="mahaweli", trigger="test")
    assert res["success"] is True
    assert len(saved_preds) == 4
    for p in saved_preds:
        assert p["predicted_water_level"] >= 0.0, f"Negative prediction found: {p}"


def test_upstream_rain_and_rise_drives_downstream_prediction_higher(monkeypatch) -> None:
    """When upper Mahaweli rises with heavy rain while Manampitiya has 0 mm local rain, Manampitiya forecast must rise."""
    from unittest.mock import MagicMock
    from app.repositories.firestore_repo import FirestoreRepository

    stations = [
        {"id": 17, "name": "Nawalapitiya (Mahaweli Ganga)", "river_key": "mahaweli", "latitude": 7.05, "longitude": 80.53, "alert_flood_m": 3.5, "minor_flood_m": 5.0, "major_flood_m": 6.0, "critical_flood_m": 7.5},
        {"id": 18, "name": "Peradeniya (Mahaweli Ganga)", "river_key": "mahaweli", "latitude": 7.26, "longitude": 80.60, "alert_flood_m": 5.0, "minor_flood_m": 7.0, "major_flood_m": 9.0, "critical_flood_m": 10.5},
        {"id": 19, "name": "Thaldena (Badulu Oya)", "river_key": "mahaweli", "latitude": 7.08, "longitude": 81.05, "alert_flood_m": 3.0, "minor_flood_m": 4.0, "major_flood_m": 5.0, "critical_flood_m": 6.0},
        {"id": 20, "name": "Weraganthota (Mahaweli Ganga)", "river_key": "mahaweli", "latitude": 7.31, "longitude": 80.98, "alert_flood_m": 5.0, "minor_flood_m": 6.0, "major_flood_m": 8.0, "critical_flood_m": 9.5},
        {"id": 21, "name": "Manampitiya (Mahaweli Ganga)", "river_key": "mahaweli", "latitude": 7.91, "longitude": 81.09, "alert_flood_m": 3.0, "minor_flood_m": 4.3, "major_flood_m": 6.0, "critical_flood_m": 7.0},
    ]

    def run_scenario(upstream_storm: bool) -> float:
        mock_db = MagicMock()
        repo = FirestoreRepository(mock_db)
        if upstream_storm:
            logs = [
                {"station_id": 17, "scaled_depth_meters": 2.2, "rainfall": 45.0, "recorded_at": "2026-12-08 09:00:00"},
                {"station_id": 17, "scaled_depth_meters": 4.1, "rainfall": 120.0, "recorded_at": "2026-12-08 15:00:00"},
                {"station_id": 18, "scaled_depth_meters": 4.5, "rainfall": 60.0, "recorded_at": "2026-12-08 09:00:00"},
                {"station_id": 18, "scaled_depth_meters": 7.8, "rainfall": 140.0, "recorded_at": "2026-12-08 15:00:00"},
                {"station_id": 19, "scaled_depth_meters": 1.8, "rainfall": 40.0, "recorded_at": "2026-12-08 09:00:00"},
                {"station_id": 19, "scaled_depth_meters": 3.9, "rainfall": 110.0, "recorded_at": "2026-12-08 15:00:00"},
                {"station_id": 20, "scaled_depth_meters": 2.5, "rainfall": 50.0, "recorded_at": "2026-12-08 09:00:00"},
                {"station_id": 20, "scaled_depth_meters": 5.5, "rainfall": 95.0, "recorded_at": "2026-12-08 15:00:00"},
                # Downstream Manampitiya has 0 mm local rain!
                {"station_id": 21, "scaled_depth_meters": 2.5, "rainfall": 0.0, "recorded_at": "2026-12-08 09:00:00"},
                {"station_id": 21, "scaled_depth_meters": 2.5, "rainfall": 0.0, "recorded_at": "2026-12-08 15:00:00"},
            ]
            def weather(lat, lon):
                # Manampitiya (lat ~7.91) gets 0 mm rain; upper stations get heavy 90 mm rain
                return ([0.0] * 4, [28.0] * 4, [75] * 4) if lat > 7.6 else ([90.0, 80.0, 60.0, 40.0], [24.0] * 4, [92] * 4)
        else:
            logs = [
                {"station_id": 17, "scaled_depth_meters": 1.0, "rainfall": 0.0, "recorded_at": "2026-12-08 09:00:00"},
                {"station_id": 17, "scaled_depth_meters": 1.0, "rainfall": 0.0, "recorded_at": "2026-12-08 15:00:00"},
                {"station_id": 18, "scaled_depth_meters": 2.0, "rainfall": 0.0, "recorded_at": "2026-12-08 09:00:00"},
                {"station_id": 18, "scaled_depth_meters": 2.0, "rainfall": 0.0, "recorded_at": "2026-12-08 15:00:00"},
                {"station_id": 19, "scaled_depth_meters": 0.6, "rainfall": 0.0, "recorded_at": "2026-12-08 09:00:00"},
                {"station_id": 19, "scaled_depth_meters": 0.6, "rainfall": 0.0, "recorded_at": "2026-12-08 15:00:00"},
                {"station_id": 20, "scaled_depth_meters": 0.5, "rainfall": 0.0, "recorded_at": "2026-12-08 09:00:00"},
                {"station_id": 20, "scaled_depth_meters": 0.5, "rainfall": 0.0, "recorded_at": "2026-12-08 15:00:00"},
                {"station_id": 21, "scaled_depth_meters": 2.5, "rainfall": 0.0, "recorded_at": "2026-12-08 09:00:00"},
                {"station_id": 21, "scaled_depth_meters": 2.5, "rainfall": 0.0, "recorded_at": "2026-12-08 15:00:00"},
            ]
            def weather(lat, lon):
                return ([0.0] * 4, [29.0] * 4, [72] * 4)

        monkeypatch.setattr(repo, "_get_collection", lambda name: stations if name == "stations" else (logs if name == "water_level_logs" else []))
        monkeypatch.setattr(repo, "_fetch_station_weather_forecast", weather)
        saved: list[dict] = []
        mock_batch = MagicMock()
        mock_batch.set.side_effect = lambda ref, doc: saved.append(doc) if "predicted_water_level" in doc else None
        mock_db.batch.return_value = mock_batch
        repo.run_ml_forecast(river_key="mahaweli", trigger="test")
        manampitiya_d1 = next(p for p in saved if p["station_id"] == 21 and p["prediction_day"] == 1)
        return float(manampitiya_d1["predicted_water_level"])

    dry_pred = run_scenario(upstream_storm=False)
    storm_pred = run_scenario(upstream_storm=True)
    assert dry_pred >= 0.0
    assert storm_pred > dry_pred, f"Expected upstream storm to raise Manampitiya forecast ({storm_pred} vs {dry_pred})"


def test_ml_prediction_auto_alert_emails_respect_toggle_and_river_scope(monkeypatch) -> None:
    """Verify auto-alert emails trigger after ML predictions for Alert/Minor/Major risk and obey All vs Selected river scope."""
    from unittest.mock import MagicMock
    from app.repositories.firestore_repo import FirestoreRepository

    stations = [
        {"id": 2, "name": "Hanwella", "river_key": "kelani", "alert_flood_m": 6.5, "minor_flood_m": 7.5, "major_flood_m": 9.5, "critical_flood_m": 11.0},
        {"id": 21, "name": "Manampitiya", "river_key": "mahaweli", "alert_flood_m": 3.0, "minor_flood_m": 4.3, "major_flood_m": 6.0, "critical_flood_m": 7.0},
        {"id": 12, "name": "Putupaula", "river_key": "kalu", "alert_flood_m": 3.0, "minor_flood_m": 4.0, "major_flood_m": 5.0, "critical_flood_m": 6.0},
    ]
    zones = [
        {"station_id": 2, "river_key": "kelani", "district": "Colombo", "local_authority": "Seethawaka", "gn_zone": "Hanwella"},
        {"station_id": 21, "river_key": "mahaweli", "district": "Polonnaruwa", "local_authority": "Dimbulagala", "gn_zone": "Manampitiya"},
        {"station_id": 12, "river_key": "kalu", "district": "Kalutara", "local_authority": "Kalutara PS", "gn_zone": "Putupaula"},
    ]
    subscribers = [
        {"full_name": "Kelani User", "email": "kelani@example.com", "district": "Colombo", "local_authority": "Seethawaka", "gn_zone": "Hanwella", "language": "si"},
        {"full_name": "Mahaweli User", "email": "mahaweli@example.com", "district": "Polonnaruwa", "local_authority": "Dimbulagala", "gn_zone": "Manampitiya", "language": "ta"},
        {"full_name": "Kalu Safe User", "email": "kalu@example.com", "district": "Kalutara", "local_authority": "Kalutara PS", "gn_zone": "Putupaula", "language": "en"},
    ]
    prediction_docs = {
        "live_2_day1": {"station_id": 2, "prediction_day": 1, "prediction_date": "2026-12-11", "predicted_water_level": 8.10, "flood_status": "Minor Flood"},
        "live_21_day2": {"station_id": 21, "prediction_day": 2, "prediction_date": "2026-12-12", "predicted_water_level": 6.40, "flood_status": "Major Flood"},
        "live_12_day1": {"station_id": 12, "prediction_day": 1, "prediction_date": "2026-12-11", "predicted_water_level": 1.10, "flood_status": "Normal"},
    }

    mock_db = MagicMock()
    repo = FirestoreRepository(mock_db)
    monkeypatch.setattr(repo, "_get_collection", lambda name: zones if name == "administrative_zones" else [])
    monkeypatch.setattr(repo, "list_subscribers", lambda: subscribers)

    captured_batches: list[list[dict]] = []

    def fake_send_smtp(recipients, build_fn, header_title=""):
        captured_batches.append(list(recipients))
        for r in recipients:
            subj, body = build_fn(r, r.get("language", "en"))
            assert "[ML Forecast Alert]" in subj and "4-Day ML Forecast Detail" in body
        return {"success": True, "sent": len(recipients), "failed": 0, "message": f"Sent {len(recipients)}"}

    monkeypatch.setattr("app.core.mailer.send_smtp_messages", fake_send_smtp)

    # 1. All Rivers -> notifies Kelani (Minor) + Mahaweli (Major), skips Kalu (Normal)
    res_all = repo.dispatch_predicted_flood_alert_emails(prediction_docs, stations, email_river_scope="all")
    assert res_all["risk_stations"] == 2
    assert res_all["sent"] == 2
    assert {r["email"] for r in captured_batches[-1]} == {"kelani@example.com", "mahaweli@example.com"}

    # 2. Selected Rivers Only (Mahaweli) -> notifies ONLY Mahaweli user
    res_sel = repo.dispatch_predicted_flood_alert_emails(
        prediction_docs, stations, email_river_scope="selected", email_rivers=["mahaweli"]
    )
    assert res_sel["risk_stations"] == 1
    assert res_sel["sent"] == 1
    assert [r["email"] for r in captured_batches[-1]] == ["mahaweli@example.com"]

    # 3. Scheduler config persists auto_send_alert_emails + scope + selected rivers
    updated = repo.update_ml_scheduler(
        enabled=True,
        interval_key="6h",
        river_key="all",
        include_landslide_sync=True,
        auto_send_alert_emails=True,
        alert_email_scope="selected",
        alert_email_rivers=["kelani", "mahaweli"],
    )
    assert updated["auto_send_alert_emails"] is True
    assert updated["alert_email_scope"] == "selected"
    assert updated["alert_email_rivers"] == ["kelani", "mahaweli"]
