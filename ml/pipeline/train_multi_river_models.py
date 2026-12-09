"""Train regularized 4-day XGBoost water-level delta models for Kelani River & Kalu Ganga.

Aligns targets to true +24h, +48h, +72h, and +96h hydrological horizons using
nearest-timestamp matching, evaluates chronological holdout accuracy (MAE, RMSE,
R2, Accuracy %), refits production models, and writes ml/models/model_metrics.json.
"""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Tuple
from zoneinfo import ZoneInfo

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from xgboost import XGBRegressor

COLOMBO_TZ = ZoneInfo("Asia/Colombo")
ROOT_DIR = Path(__file__).resolve().parents[2]
DATASETS_DIR = ROOT_DIR / "ml" / "datasets"
MODELS_DIR = ROOT_DIR / "ml" / "models"

FEATURE_COLS = [
    "current_level_m",
    "previous_level_m",
    "water_change",
    "water_acceleration",
    "rainfall_mm",
    "rain_sum_24h",
    "rain_sum_48h",
    "rain_sum_72h",
    "level_lag_1",
    "level_lag_2",
    "level_lag_3",
    "level_lag_4",
    "rain_lag_1",
    "rain_lag_2",
    "rain_lag_3",
    "rain_lag_4",
    "level_roll_mean_3",
    "level_roll_std_3",
]

# Flood scale references (major flood level in meters) used to normalize gauge accuracy %.
STATION_SCALE_M: Dict[str, float] = {
    "nagalagam_street": 2.44,
    "hanwella": 10.00,
    "glencourse": 19.00,
    "kithulgala": 6.00,
    "holombuwa": 5.00,
    "deraniyagala": 5.80,
    "norwood": 4.50,
    "magura": 6.00,
    "kalawellawa": 6.50,
    "rathnapura": 7.50,
    "ellagawa": 10.70,
    "putupaula": 4.00,
    "thalgahagoda": 2.80,
    "panadugama": 7.50,
    "pitabeddara": 6.50,
    "urawa": 6.00,
    "nawalapitiya": 6.00,
    "peradeniya": 9.00,
    "thaldena": 5.00,
    "weraganthota": 8.00,
    "manampitiya": 6.00,
}


def station_model_slug(station_name: str) -> str:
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


def compute_accuracy_pct(mae_m: float, station_slug: str, df_range_m: float) -> float:
    """Convert MAE (meters) into a bounded 0-100% hydrological accuracy score."""
    scale = max(STATION_SCALE_M.get(station_slug, 5.0), df_range_m, 2.0)
    return round(float(max(0.0, min(100.0, (1.0 - (mae_m / scale)) * 100.0))), 2)


def prepare_station_features(df: pd.DataFrame) -> pd.DataFrame:
    """Clean, parse timestamps, and engineer the 18 hydrological lag/rolling features."""
    df = df.copy()
    df.columns = df.columns.str.strip()
    df["station"] = df["station"].astype(str).str.strip()
    df["current_level_m"] = pd.to_numeric(df["current_level_m"], errors="coerce")
    df["previous_level_m"] = pd.to_numeric(df["previous_level_m"], errors="coerce")
    df["rainfall_mm"] = pd.to_numeric(df["rainfall_mm"], errors="coerce").fillna(0.0)
    df["datetime"] = pd.to_datetime(
        df["date"].astype(str).str.strip() + " " + df["time"].astype(str).str.strip(),
        errors="coerce",
    )
    df = df.dropna(subset=["datetime", "current_level_m", "previous_level_m"])
    df = df.sort_values(["station", "datetime"]).drop_duplicates(subset=["station", "datetime"], keep="last")
    df = df.reset_index(drop=True)

    grp = df.groupby("station", sort=False)
    df["water_change"] = df["current_level_m"] - df["previous_level_m"]
    df["water_acceleration"] = df["water_change"] - grp["water_change"].shift(1)

    for lag in range(1, 5):
        df[f"level_lag_{lag}"] = grp["current_level_m"].shift(lag)
        df[f"rain_lag_{lag}"] = grp["rainfall_mm"].shift(lag)

    df["rain_sum_24h"] = grp["rainfall_mm"].transform(lambda x: x.rolling(2, min_periods=1).sum())
    df["rain_sum_48h"] = grp["rainfall_mm"].transform(lambda x: x.rolling(4, min_periods=1).sum())
    df["rain_sum_72h"] = grp["rainfall_mm"].transform(lambda x: x.rolling(6, min_periods=1).sum())

    df["level_roll_mean_3"] = grp["current_level_m"].transform(lambda x: x.rolling(3, min_periods=1).mean())
    df["level_roll_std_3"] = grp["current_level_m"].transform(lambda x: x.rolling(3, min_periods=1).std()).fillna(0.0)
    return df


def align_horizon_targets(station_df: pd.DataFrame, day: int) -> pd.DataFrame:
    """Match each observation at t with future water level at t + day*24h (within +/-12h)."""
    base = station_df.sort_values("datetime").reset_index(drop=True).copy()
    base["target_dt"] = base["datetime"] + pd.Timedelta(days=day)

    future_lookup = base[["datetime", "current_level_m"]].rename(
        columns={"datetime": "matched_future_dt", "current_level_m": "future_level"}
    )
    merged = pd.merge_asof(
        base.sort_values("target_dt"),
        future_lookup.sort_values("matched_future_dt"),
        left_on="target_dt",
        right_on="matched_future_dt",
        direction="nearest",
        tolerance=pd.Timedelta("12h"),
    )
    # Prevent self-matching on irregular boundaries
    merged = merged[merged["matched_future_dt"] > merged["datetime"]].copy()
    merged["target_delta"] = merged["future_level"] - merged["current_level_m"]
    merged = merged.sort_values("datetime").dropna(subset=FEATURE_COLS + ["target_delta"])
    return merged


def train_river_dataset(csv_path: Path, river_key: str) -> Dict[str, Any]:
    """Train 4-day XGBoost models for every station in a river dataset."""
    raw = pd.read_csv(csv_path)
    df = prepare_station_features(raw)
    station_metrics: Dict[str, Any] = {}

    for station_name in df["station"].unique():
        slug = station_model_slug(station_name)
        st_df = df[df["station"] == station_name].copy()
        level_range = float(st_df["current_level_m"].max() - st_df["current_level_m"].min())
        min_level_floor = 0.0 if float(st_df["current_level_m"].min()) >= 0.0 else -10.0

        day_metrics: Dict[str, Any] = {}
        maes: List[float] = []
        rmses: List[float] = []
        r2s: List[float] = []
        accs: List[float] = []

        for day in range(1, 5):
            horizon_df = align_horizon_targets(st_df, day)
            if len(horizon_df) < 30:
                continue

            X = horizon_df[FEATURE_COLS]
            y = horizon_df["target_delta"]
            split_idx = max(1, int(len(horizon_df) * 0.8))

            X_train, X_val = X.iloc[:split_idx], X.iloc[split_idx:]
            y_train, y_val = y.iloc[:split_idx], y.iloc[split_idx:]

            # Shallower, strongly regularized Huber-loss trees for multi-day stability
            is_multi_day = day >= 2
            xgb_params = dict(
                n_estimators=650,
                max_depth=3 if is_multi_day else 4,
                learning_rate=0.02,
                min_child_weight=10 if is_multi_day else 4,
                subsample=0.8,
                colsample_bytree=0.8,
                reg_alpha=0.6 if is_multi_day else 0.15,
                reg_lambda=6.0 if is_multi_day else 2.0,
                objective="reg:pseudohubererror",
                base_score=0.0,
                random_state=42,
                n_jobs=4,
            )

            eval_model = XGBRegressor(**xgb_params, early_stopping_rounds=35)
            eval_model.fit(X_train, y_train, eval_set=[(X_val, y_val)], verbose=False)

            preds_delta = eval_model.predict(X_val)
            preds_level = np.maximum(min_level_floor, X_val["current_level_m"].to_numpy() + preds_delta)
            actual_level = X_val["current_level_m"].to_numpy() + y_val.to_numpy()

            mae = float(mean_absolute_error(actual_level, preds_level))
            rmse = float(root_mean_squared_error(actual_level, preds_level))
            r2 = float(r2_score(actual_level, preds_level))
            acc_pct = compute_accuracy_pct(mae, slug, level_range)

            best_trees = int(getattr(eval_model, "best_iteration", 180) or 180) + 1
            best_trees = max(60, min(500, best_trees))

            # Refit production model on full chronological history with tuned tree count
            prod_params = dict(xgb_params)
            prod_params["n_estimators"] = best_trees
            prod_model = XGBRegressor(**prod_params)
            prod_model.fit(X, y, verbose=False)

            out_file = MODELS_DIR / f"{slug}_day{day}_model.pkl"
            joblib.dump(prod_model, out_file)

            day_metrics[f"day_{day}"] = {
                "samples": int(len(horizon_df)),
                "val_samples": int(len(X_val)),
                "mae_m": round(mae, 4),
                "rmse_m": round(rmse, 4),
                "r2_score": round(r2, 4),
                "accuracy_pct": acc_pct,
                "n_estimators": best_trees,
            }
            maes.append(mae)
            rmses.append(rmse)
            r2s.append(r2)
            accs.append(acc_pct)
            print(
                f"[{river_key.upper():<6}] {slug:<18} Day {day} | "
                f"MAE: {mae:.4f} m | RMSE: {rmse:.4f} m | R2: {r2:.4f} | Acc: {acc_pct:.2f}%"
            )

        station_metrics[slug] = {
            "river_key": river_key,
            "station_name": station_name,
            "samples": int(len(st_df)),
            "avg_mae_m": round(float(np.mean(maes)), 4) if maes else 0.0,
            "avg_rmse_m": round(float(np.mean(rmses)), 4) if rmses else 0.0,
            "avg_r2": round(float(np.mean(r2s)), 4) if r2s else 0.0,
            "validation_accuracy_pct": round(float(np.mean(accs)), 2) if accs else 0.0,
            "horizons": day_metrics,
        }

    return station_metrics


def main() -> None:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    datasets: List[Tuple[str, Path]] = [
        ("kelani", DATASETS_DIR / "river_data.csv"),
        ("kalu", DATASETS_DIR / "kalu_river_data.csv"),
        ("nilwala", DATASETS_DIR / "nilwala_river_data.csv"),
        ("mahaweli", DATASETS_DIR / "mahaweli_river_data.csv"),
    ]

    all_stations: Dict[str, Any] = {}
    for river_key, path in datasets:
        if not path.exists():
            raise FileNotFoundError(f"Missing dataset: {path}")
        print(f"\n=== Training {river_key.upper()} models from {path.name} ===")
        all_stations.update(train_river_dataset(path, river_key))

    def river_summary(rk: str | None = None) -> Dict[str, Any]:
        subset = [v for v in all_stations.values() if rk is None or v["river_key"] == rk]
        if not subset:
            return {"stations": 0, "avg_mae_m": 0.0, "avg_rmse_m": 0.0, "avg_r2": 0.0, "accuracy_pct": 0.0}
        return {
            "stations": len(subset),
            "avg_mae_m": round(float(np.mean([s["avg_mae_m"] for s in subset])), 4),
            "avg_rmse_m": round(float(np.mean([s["avg_rmse_m"] for s in subset])), 4),
            "avg_r2": round(float(np.mean([s["avg_r2"] for s in subset])), 4),
            "accuracy_pct": round(float(np.mean([s["validation_accuracy_pct"] for s in subset])), 2),
        }

    now_sl = datetime.now(COLOMBO_TZ).strftime("%Y-%m-%d %H:%M:%S")
    payload = {
        "trained_at": now_sl,
        "timezone": "Asia/Colombo",
        "total_models": len(all_stations) * 4,
        "summary": {
            "overall": river_summary(None),
            "kelani": river_summary("kelani"),
            "kalu": river_summary("kalu"),
            "nilwala": river_summary("nilwala"),
            "mahaweli": river_summary("mahaweli"),
        },
        "stations": all_stations,
    }

    metrics_path = MODELS_DIR / "model_metrics.json"
    metrics_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"\nSaved metrics -> {metrics_path}")
    print("Summary:", json.dumps(payload["summary"], indent=2))


if __name__ == "__main__":
    main()
