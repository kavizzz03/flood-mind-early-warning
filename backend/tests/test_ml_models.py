"""Tests verifying ML datasets and all 28 station-specific XGBoost .pkl models."""

import math
from pathlib import Path
import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "ml" / "models"
DATASETS_DIR = PROJECT_ROOT / "ml" / "datasets"

EXPECTED_STATIONS = [
    "nagalagam_street",
    "hanwella",
    "glencourse",
    "kithulgala",
    "holombuwa",
    "deraniyagala",
    "norwood",
]


def test_ml_datasets_exist_and_non_empty() -> None:
    for fname in ("kelani_ganga_raw.csv", "accurate_flood_dataset.csv", "river_data.csv", "forecast_input.json"):
        fpath = DATASETS_DIR / fname
        assert fpath.exists(), f"Missing dataset file: {fpath}"
        assert fpath.stat().st_size > 0


def test_all_28_station_day_models_exist() -> None:
    for st in EXPECTED_STATIONS:
        for day in range(1, 5):
            mpath = MODELS_DIR / f"{st}_day{day}_model.pkl"
            assert mpath.exists(), f"Missing trained ML model: {mpath}"


def test_xgboost_model_inference_produces_valid_prediction() -> None:
    joblib = pytest.importorskip("joblib")
    pd = pytest.importorskip("pandas")

    model_path = MODELS_DIR / "hanwella_day1_model.pkl"
    model = joblib.load(model_path)

    features = {
        "current_level_m": 3.13,
        "previous_level_m": 1.10,
        "water_change": 2.03,
        "water_acceleration": 2.32,
        "rainfall_mm": 12.5,
        "rain_sum_24h": 10.2,
        "rain_sum_48h": 25.4,
        "rain_sum_72h": 27.8,
        "level_lag_1": 1.10,
        "level_lag_2": 1.39,
        "level_lag_3": 0.72,
        "level_lag_4": 0.82,
        "rain_lag_1": 0.0,
        "rain_lag_2": 15.2,
        "rain_lag_3": 2.4,
        "rain_lag_4": 0.0,
        "level_roll_mean_3": 1.87,
        "level_roll_std_3": 1.10,
    }
    df = pd.DataFrame([features])
    pred_delta = float(model.predict(df)[0])
    assert math.isfinite(pred_delta)
