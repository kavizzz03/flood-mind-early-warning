"""Train episode-clean, physics-informed 4-day hydrological XGBoost models for all 4 Sri Lankan river basins.

Standard Sri Lanka River Hydrology Assumptions & ML Architecture:
1. Strict Non-Negative Water Level Enforcement: Water stage and forecasts can never be negative (< 0.0 m -> 0.0 m).
2. Continuous Hydrological Episode Segmentation: Gaps > 36 hours split multi-year datasets into distinct
   hydrological episodes so lags (`lag_1..4`), acceleration, and rolling stats never leak across years/months.
3. True Timestamp-Aligned Rolling Windows: Exact 24h / 48h / 72h datetime windows across 3-hourly & 6-hourly gauges.
4. Directed River Basin Network & Flood-Wave Routing:
   - Travel-weighted upstream feeders (`UPSTREAM_WEIGHTS`) + primary mainstem feeder (`PRIMARY_UPSTREAM`).
   - 48h in-transit flood crest (`upstream_peak_48h`), upstream excess above normal (`upstream_excess_above_normal`),
     near-alert surge trigger (`upstream_near_alert_wave`), hydraulic head (`basin_stage_gradient`),
     gravity inflow indicator (`upstream_surge_to_downstream`), and natural recession baseline (`level_recession_expected`).
5. Adaptive Dual-Target Multi-Loss XGBoost Selection (Direct-Stage vs. Delta-Stage):
   - Benchmarks both Direct-Level (`y = future_level`) and Delta-Level (`y = future_level - current_level_m`)
     regularized L1 / Pseudo-Huber / L2 XGBoost models + multi-loss `VotingRegressor` ensembles on chronological
     validation, selects the lowest-MAE architecture per `(station, day)`, refits on full data, and records each
     model's `prediction_mode` in `ml/models/model_metrics.json`.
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
from sklearn.ensemble import VotingRegressor
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from xgboost import XGBRegressor

COLOMBO_TZ = ZoneInfo("Asia/Colombo")
ROOT_DIR = Path(__file__).resolve().parents[2]
DATASETS_DIR = ROOT_DIR / "ml" / "datasets"
MODELS_DIR = ROOT_DIR / "ml" / "models"

FEATURE_COLS = [
    # 1. Local Station Stage, Hydrograph Momentum & Baseflow Recession
    "current_level_m",
    "previous_level_m",
    "water_change",
    "water_acceleration",
    "local_flood_ratio",
    "local_excess_normal",
    "level_recession_expected",
    "level_roll_mean_3",
    "level_roll_std_3",
    # 2. Local Episode-Clean Rolling Baseflow & Antecedent Lags
    "level_ema_24h",
    "level_ema_72h",
    "level_lag_1",
    "level_lag_2",
    "level_lag_3",
    "level_lag_4",
    "rain_lag_1",
    "rain_lag_2",
    "rain_lag_3",
    "rain_lag_4",
    "rainfall_mm",
    # 3. True Timestamp-Aligned Antecedent & Cumulative Horizon Rainfall
    "cum_forecast_rain_local",
    "rain_sum_24h",
    "rain_sum_48h",
    "rain_sum_72h",
    "rain_intensity_ratio",
    # 4. River Basin Structure & Upstream-to-Downstream Flood-Wave Routing
    "primary_upstream_level",
    "primary_upstream_ratio",
    "upstream_level_mean",
    "upstream_level_max",
    "upstream_peak_48h",
    "upstream_level_change",
    "upstream_rain_sum",
    "upstream_flood_ratio",
    "upstream_mean_flood_ratio",
    "upstream_excess_above_normal",
    "upstream_near_alert_wave",
    "basin_stage_gradient",
    "upstream_surge_to_downstream",
    "upstream_forecast_rain",
    "basin_rain_pressure",
    # 5. Sri Lanka Monsoon Seasonality
    "month_sin",
    "month_cos",
]

# Directed river network topology: downstream_slug -> ordered list of upstream feeder station slugs
UPSTREAM_TOPOLOGY: Dict[str, List[str]] = {
    # Kelani Ganga (RB 01): Upper Headwaters -> Glencourse -> Hanwella -> Nagalagam Street
    "norwood": [],
    "deraniyagala": [],
    "holombuwa": [],
    "kithulgala": ["norwood"],
    "glencourse": ["kithulgala", "deraniyagala", "holombuwa", "norwood"],
    "hanwella": ["glencourse", "kithulgala", "deraniyagala", "holombuwa"],
    "nagalagam_street": ["hanwella", "glencourse"],
    # Kalu Ganga (RB 03): Rathnapura / Magura -> Kalawellawa / Ellagawa -> Putupaula
    "rathnapura": [],
    "magura": [],
    "kalawellawa": ["magura"],
    "ellagawa": ["rathnapura"],
    "putupaula": ["ellagawa", "kalawellawa", "rathnapura", "magura"],
    # Nilwala Ganga (RB 12): Pitabeddara / Urawa -> Panadugama -> Thalgahagoda
    "pitabeddara": [],
    "urawa": [],
    "panadugama": ["pitabeddara", "urawa"],
    "thalgahagoda": ["panadugama", "pitabeddara", "urawa"],
    # Mahaweli Ganga (RB 60): Nawalapitiya -> Peradeniya (+ Thaldena/Badulu Oya) -> Weraganthota -> Manampitiya
    "nawalapitiya": [],
    "thaldena": [],
    "peradeniya": ["nawalapitiya"],
    "weraganthota": ["peradeniya", "thaldena", "nawalapitiya"],
    "manampitiya": ["weraganthota", "peradeniya", "thaldena", "nawalapitiya"],
}

PRIMARY_UPSTREAM: Dict[str, str] = {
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

UPSTREAM_WEIGHTS: Dict[str, Dict[str, float]] = {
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

# Standard normal dry/baseflow stage (m) per station (Irrigation Dept / multi-year median baseflow)
STATION_NORMAL_M: Dict[str, float] = {
    "nagalagam_street": 1.15,
    "hanwella": 5.50,
    "glencourse": 12.80,
    "kithulgala": 2.70,
    "holombuwa": 2.20,
    "deraniyagala": 3.10,
    "norwood": 1.70,
    "magura": 2.50,
    "kalawellawa": 4.20,
    "rathnapura": 2.30,
    "ellagawa": 6.10,
    "putupaula": 1.30,
    "thalgahagoda": 0.55,
    "panadugama": 3.45,
    "pitabeddara": 0.85,
    "urawa": 0.90,
    "nawalapitiya": 1.40,
    "peradeniya": 2.70,
    "thaldena": 0.65,
    "weraganthota": 0.80,
    "manampitiya": 1.20,
}

# Official Alert flood thresholds (m)
STATION_ALERT_M: Dict[str, float] = {
    "nagalagam_street": 1.22,
    "hanwella": 6.50,
    "glencourse": 15.00,
    "kithulgala": 3.00,
    "holombuwa": 3.00,
    "deraniyagala": 4.80,
    "norwood": 1.50,
    "magura": 4.00,
    "kalawellawa": 5.00,
    "rathnapura": 5.20,
    "ellagawa": 10.00,
    "putupaula": 3.00,
    "thalgahagoda": 1.40,
    "panadugama": 5.00,
    "pitabeddara": 4.00,
    "urawa": 2.50,
    "nawalapitiya": 3.50,
    "peradeniya": 5.00,
    "thaldena": 3.00,
    "weraganthota": 5.00,
    "manampitiya": 3.00,
}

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
    if "rathnapura" in low or "ratnapura" in low:
        return "rathnapura"
    if "ellagawa" in low:
        return "ellagawa"
    if "putupaula" in low:
        return "putupaula"
    if "manampitiya" in low:
        return "manampitiya"
    if "(" in low:
        low = low.split("(", 1)[0].strip()
    return low.replace(" ", "_")


def compute_accuracy_pct(mae_m: float, station_slug: str, df_range_m: float) -> float:
    """Convert MAE (meters) into a bounded 0-100% hydrological accuracy score."""
    scale = max(STATION_SCALE_M.get(station_slug, 5.0), df_range_m, 2.0)
    return round(float(max(0.0, min(100.0, (1.0 - (mae_m / scale)) * 100.0))), 2)


def prepare_station_features(df: pd.DataFrame) -> pd.DataFrame:
    """Clean, clamp negatives to 0.0, segment episodes, and compute local + upstream basin routing features."""
    df = df.copy()
    df.columns = df.columns.str.strip()
    df["station"] = df["station"].astype(str).str.strip()
    df["slug"] = df["station"].map(station_model_slug)

    # Standard River Assumption #1: Water levels and rainfall can NEVER be negative (< 0.0 -> 0.0)
    df["current_level_m"] = pd.to_numeric(df["current_level_m"], errors="coerce").clip(lower=0.0)
    df["previous_level_m"] = pd.to_numeric(df["previous_level_m"], errors="coerce").clip(lower=0.0)
    df["rainfall_mm"] = pd.to_numeric(df["rainfall_mm"], errors="coerce").fillna(0.0).clip(lower=0.0)

    dt_str = df["date"].astype(str).str.strip() + " " + df["time"].astype(str).str.strip()
    df["datetime"] = pd.to_datetime(dt_str, format="mixed", errors="coerce")
    df = df.dropna(subset=["datetime", "current_level_m"])
    df["previous_level_m"] = df["previous_level_m"].fillna(df["current_level_m"])

    df = df.sort_values(["slug", "datetime"]).drop_duplicates(subset=["slug", "datetime"], keep="last")
    df = df.reset_index(drop=True)

    # Pass 1: Episode-segmented local hydrograph & true timestamp-aligned rolling windows
    local_parts: List[pd.DataFrame] = []
    for slug, gdf in df.groupby("slug", sort=False):
        slug_str = str(slug)
        g = gdf.sort_values("datetime").reset_index(drop=True).copy()
        alert_m = STATION_ALERT_M.get(slug_str, 4.0)
        normal_m = STATION_NORMAL_M.get(slug_str, 1.5)

        # Segment continuous hydrological episodes (>36h gap starts a fresh episode so lags never cross years/months)
        dt_gap_h = g["datetime"].diff().dt.total_seconds().div(3600.0)
        g["_ep"] = (dt_gap_h.isna() | (dt_gap_h > 36.0)).cumsum()

        ep_grp = g.groupby("_ep", sort=False)
        g["water_change"] = g["current_level_m"] - g["previous_level_m"]
        g["water_acceleration"] = (g["water_change"] - ep_grp["water_change"].shift(1)).fillna(0.0)
        g["local_flood_ratio"] = (g["current_level_m"] / max(alert_m, 1.0)).clip(lower=0.0, upper=3.0)
        g["local_excess_normal"] = g["current_level_m"] - normal_m
        g["level_recession_expected"] = g["current_level_m"]

        for lag in range(1, 5):
            g[f"level_lag_{lag}"] = (
                ep_grp["current_level_m"]
                .shift(lag)
                .fillna(g["previous_level_m"] if lag == 1 else g["current_level_m"])
            )
            g[f"rain_lag_{lag}"] = ep_grp["rainfall_mm"].shift(lag).fillna(0.0)

        g["level_roll_mean_3"] = ep_grp["current_level_m"].transform(lambda x: x.rolling(3, min_periods=1).mean())
        g["level_roll_std_3"] = (
            ep_grp["current_level_m"].transform(lambda x: x.rolling(3, min_periods=1).std()).fillna(0.0)
        )

        # True timestamp-based windows automatically ignore observations older than 24h / 48h / 72h
        gi = g.set_index("datetime")
        g["rain_sum_24h"] = gi["rainfall_mm"].rolling("24h", min_periods=1).sum().to_numpy()
        g["rain_sum_48h"] = gi["rainfall_mm"].rolling("48h", min_periods=1).sum().to_numpy()
        g["rain_sum_72h"] = gi["rainfall_mm"].rolling("72h", min_periods=1).sum().to_numpy()
        g["rain_intensity_ratio"] = np.clip(g["rain_sum_24h"] / np.maximum(g["rain_sum_72h"], 1.0), 0.0, 1.0)
        g["level_ema_24h"] = gi["current_level_m"].rolling("24h", min_periods=1).mean().to_numpy()
        g["level_ema_72h"] = gi["current_level_m"].rolling("72h", min_periods=1).mean().to_numpy()
        g["level_peak_48h"] = gi["current_level_m"].rolling("48h", min_periods=1).max().to_numpy()

        doy = g["datetime"].dt.dayofyear.astype(float)
        g["month_sin"] = np.sin(2.0 * np.pi * doy / 365.25)
        g["month_cos"] = np.cos(2.0 * np.pi * doy / 365.25)
        g = g.drop(columns=["_ep"])
        local_parts.append(g)

    df = pd.concat(local_parts, ignore_index=True)

    # Pass 2: River Basin Network Upstream-to-Downstream Flood-Wave Routing Features
    station_frames: Dict[str, pd.DataFrame] = {}
    for slug, gdf in df.groupby("slug", sort=False):
        station_frames[str(slug)] = (
            gdf[["datetime", "current_level_m", "water_change", "rainfall_mm", "rain_sum_24h", "level_peak_48h"]]
            .sort_values("datetime")
            .reset_index(drop=True)
        )

    enriched_parts: List[pd.DataFrame] = []
    for slug, gdf in df.groupby("slug", sort=False):
        slug_str = str(slug)
        part = gdf.sort_values("datetime").reset_index(drop=True).copy()
        upstreams = [u for u in UPSTREAM_TOPOLOGY.get(slug_str, []) if u in station_frames]
        w_map = UPSTREAM_WEIGHTS.get(slug_str, {})

        if not upstreams:
            alert_m = STATION_ALERT_M.get(slug_str, 4.0)
            normal_m = STATION_NORMAL_M.get(slug_str, 1.5)
            u_ratio = part["local_flood_ratio"].to_numpy()
            u_exc = np.clip((part["current_level_m"].to_numpy() - normal_m) / max(alert_m - normal_m, 0.5), 0.0, 3.0)

            part["primary_upstream_level"] = part["current_level_m"]
            part["primary_upstream_ratio"] = u_ratio
            part["upstream_level_mean"] = part["current_level_m"]
            part["upstream_level_max"] = part["current_level_m"]
            part["upstream_peak_48h"] = part["level_peak_48h"]
            part["upstream_level_change"] = part["water_change"]
            part["upstream_rain_sum"] = part["rain_sum_24h"]
            part["upstream_flood_ratio"] = u_ratio
            part["upstream_mean_flood_ratio"] = u_ratio
            part["upstream_excess_above_normal"] = u_exc
            part["upstream_near_alert_wave"] = (
                (np.maximum(0.0, u_ratio - 0.60) ** 1.5)
                * (1.0 + np.maximum(0.0, part["water_change"].to_numpy()))
            )
            part["basin_stage_gradient"] = 0.0
            part["upstream_surge_to_downstream"] = u_exc
            part["cum_forecast_rain_local"] = part["rain_sum_24h"]
            part["upstream_forecast_rain"] = part["rain_sum_24h"]
            part["basin_rain_pressure"] = part["rain_sum_24h"]
        else:
            raw_w = np.array([w_map.get(u, 1.0 / len(upstreams)) for u in upstreams], dtype=float)
            weights = raw_w / raw_w.sum()
            primary_slug = PRIMARY_UPSTREAM.get(slug_str, upstreams[0])

            lvl_cols: List[np.ndarray] = []
            peak48_cols: List[np.ndarray] = []
            chg_cols: List[np.ndarray] = []
            rain_cols: List[np.ndarray] = []
            ratio_cols: List[np.ndarray] = []
            exc_cols: List[np.ndarray] = []
            prim_lvl: np.ndarray | None = None
            prim_ratio: np.ndarray | None = None

            for u_slug in upstreams:
                u_df = station_frames[u_slug].rename(
                    columns={
                        "current_level_m": "u_lvl",
                        "water_change": "u_chg",
                        "rainfall_mm": "u_rf",
                        "rain_sum_24h": "u_r24",
                        "level_peak_48h": "u_p48",
                    }
                )
                matched = pd.merge_asof(
                    part[["datetime"]],
                    u_df,
                    on="datetime",
                    direction="backward",
                    tolerance=pd.Timedelta("24h"),
                )
                u_lvl = matched["u_lvl"].ffill().bfill().fillna(0.0).clip(lower=0.0).to_numpy()
                u_p48 = matched["u_p48"].ffill().bfill().fillna(0.0).clip(lower=0.0).to_numpy()
                u_chg = matched["u_chg"].fillna(0.0).to_numpy()
                u_r24 = matched["u_r24"].fillna(0.0).clip(lower=0.0).to_numpy()
                u_alert = STATION_ALERT_M.get(u_slug, 4.0)
                u_norm = STATION_NORMAL_M.get(u_slug, 1.5)
                u_rat = np.clip(u_lvl / max(u_alert, 1.0), 0.0, 3.0)
                u_ex = np.clip((u_lvl - u_norm) / max(u_alert - u_norm, 0.5), 0.0, 3.0)

                lvl_cols.append(u_lvl)
                peak48_cols.append(u_p48)
                chg_cols.append(u_chg)
                rain_cols.append(u_r24)
                ratio_cols.append(u_rat)
                exc_cols.append(u_ex)
                if u_slug == primary_slug:
                    prim_lvl = u_lvl
                    prim_ratio = u_rat

            lvl_mat = np.vstack(lvl_cols)
            peak48_mat = np.vstack(peak48_cols)
            chg_mat = np.vstack(chg_cols)
            rain_mat = np.vstack(rain_cols)
            ratio_mat = np.vstack(ratio_cols)
            exc_mat = np.vstack(exc_cols)

            u_lvl_mean = weights @ lvl_mat
            u_chg_mean = weights @ chg_mat
            u_ratio_max = ratio_mat.max(axis=0)
            u_ratio_mean = weights @ ratio_mat
            u_exc_mean = weights @ exc_mat
            u_rain_total = rain_mat.sum(axis=0)
            stage_grad = u_ratio_max - part["local_flood_ratio"].to_numpy()

            part["primary_upstream_level"] = prim_lvl if prim_lvl is not None else u_lvl_mean
            part["primary_upstream_ratio"] = prim_ratio if prim_ratio is not None else u_ratio_mean
            part["upstream_level_mean"] = u_lvl_mean
            part["upstream_level_max"] = lvl_mat.max(axis=0)
            part["upstream_peak_48h"] = peak48_mat.max(axis=0)
            part["upstream_level_change"] = u_chg_mean
            part["upstream_rain_sum"] = u_rain_total
            part["upstream_flood_ratio"] = u_ratio_max
            part["upstream_mean_flood_ratio"] = u_ratio_mean
            part["upstream_excess_above_normal"] = u_exc_mean
            part["upstream_near_alert_wave"] = (
                (np.maximum(0.0, u_ratio_max - 0.60) ** 1.5)
                * (1.0 + np.maximum(0.0, u_chg_mean))
            )
            part["basin_stage_gradient"] = stage_grad
            part["upstream_surge_to_downstream"] = np.maximum(0.0, u_exc_mean) * (1.0 + np.maximum(0.0, stage_grad))
            part["cum_forecast_rain_local"] = part["rain_sum_24h"]
            part["upstream_forecast_rain"] = u_rain_total
            part["basin_rain_pressure"] = 0.30 * part["rain_sum_24h"] + 0.70 * u_rain_total

        enriched_parts.append(part)

    return pd.concat(enriched_parts, ignore_index=True)


def align_horizon_targets(station_df: pd.DataFrame, slug_str: str, day: int) -> pd.DataFrame:
    """Match each observation at t with future water level & cumulative [t, t+day] catchment rainfall."""
    base = station_df.sort_values("datetime").reset_index(drop=True).copy()
    base["target_dt"] = base["datetime"] + pd.Timedelta(days=day)

    # Standard Hydrological Recession Baseline toward station normal baseflow (clamped >= 0.0)
    normal_m = STATION_NORMAL_M.get(slug_str, 1.5)
    decay = float(np.exp(-day / 2.5))
    base["level_recession_expected"] = np.maximum(
        0.0, normal_m + (base["current_level_m"].to_numpy() - normal_m) * decay
    )

    dts = base["datetime"].to_numpy()
    loc_rf = base["rainfall_mm"].to_numpy()
    up_rf = base["upstream_rain_sum"].to_numpy()

    end_idx = np.searchsorted(dts, base["target_dt"].to_numpy(), side="right")
    start_idx = np.arange(len(base)) + 1
    loc_csum = np.concatenate([[0.0], np.cumsum(loc_rf)])
    up_csum = np.concatenate([[0.0], np.cumsum(up_rf)])

    cum_loc = np.zeros(len(base), dtype=float)
    cum_up = np.zeros(len(base), dtype=float)
    for i in range(len(base)):
        s, e = start_idx[i], end_idx[i]
        if e > s:
            cum_loc[i] = float(loc_csum[e] - loc_csum[s])
            cum_up[i] = float((up_csum[e] - up_csum[s]) / max(e - s, 1)) * day
        else:
            cum_loc[i] = float(loc_rf[i])
            cum_up[i] = float(up_rf[i])

    base["cum_forecast_rain_local"] = np.clip(cum_loc, 0.0, None)
    base["upstream_forecast_rain"] = np.clip(cum_up, 0.0, None)

    future_lookup = base[["datetime", "current_level_m", "rainfall_mm"]].rename(
        columns={
            "datetime": "matched_future_dt",
            "current_level_m": "future_level",
            "rainfall_mm": "future_rainfall_mm",
        }
    )
    merged = pd.merge_asof(
        base.sort_values("target_dt"),
        future_lookup.sort_values("matched_future_dt"),
        left_on="target_dt",
        right_on="matched_future_dt",
        direction="nearest",
        tolerance=pd.Timedelta("18h"),
    )
    merged = merged[merged["matched_future_dt"] >= (merged["datetime"] + pd.Timedelta(hours=6))].copy()
    merged["future_level"] = merged["future_level"].clip(lower=0.0)
    merged["rainfall_mm"] = merged["future_rainfall_mm"].fillna(merged["rainfall_mm"]).clip(lower=0.0)
    merged["basin_rain_pressure"] = (
        0.30 * merged["cum_forecast_rain_local"] + 0.70 * merged["upstream_forecast_rain"]
    )
    merged["target_delta"] = merged["future_level"] - merged["current_level_m"]
    merged = merged.sort_values("datetime").dropna(subset=FEATURE_COLS + ["future_level", "target_delta"])
    return merged


def _evaluate_target_mode(
    X_train: pd.DataFrame,
    y_train: pd.Series,
    X_val: pd.DataFrame,
    y_val: pd.Series,
    actual_val: np.ndarray,
    mode: str,
    day: int,
) -> Tuple[str, str, Dict[str, Any], int, np.ndarray, float, List[Tuple[str, Dict[str, Any], int, np.ndarray, float]], bool]:
    """Evaluate regularized L1/Huber/L2 XGBoost candidates + ensemble for one target mode ('direct_level' or 'delta_level')."""
    is_multi_day = day >= 2
    candidate_specs: List[Tuple[str, Dict[str, Any]]] = [
        (
            f"{mode}_xgb_huber",
            dict(
                max_depth=3 if is_multi_day else 4,
                learning_rate=0.025,
                min_child_weight=5 if is_multi_day else 3,
                subsample=0.82,
                colsample_bytree=0.80,
                reg_alpha=0.25 if is_multi_day else 0.10,
                reg_lambda=3.0 if is_multi_day else 1.5,
                objective="reg:pseudohubererror",
            ),
        ),
        (
            f"{mode}_xgb_l1",
            dict(
                max_depth=3 if is_multi_day else 4,
                learning_rate=0.025,
                min_child_weight=6 if is_multi_day else 3,
                subsample=0.82,
                colsample_bytree=0.78,
                reg_alpha=0.35 if is_multi_day else 0.15,
                reg_lambda=4.0 if is_multi_day else 2.0,
                objective="reg:absoluteerror",
            ),
        ),
        (
            f"{mode}_xgb_l2",
            dict(
                max_depth=4 if not is_multi_day else 3,
                learning_rate=0.028,
                min_child_weight=3 if not is_multi_day else 5,
                subsample=0.85,
                colsample_bytree=0.82,
                reg_alpha=0.15,
                reg_lambda=2.0,
                objective="reg:squarederror",
            ),
        ),
        (
            f"{mode}_xgb_l1_reg",
            dict(
                max_depth=2,
                learning_rate=0.02,
                min_child_weight=8,
                subsample=0.78,
                colsample_bytree=0.75,
                reg_alpha=0.80,
                reg_lambda=8.0,
                objective="reg:absoluteerror",
            ),
        ),
        (
            f"{mode}_xgb_l2_reg",
            dict(
                max_depth=2,
                learning_rate=0.02,
                min_child_weight=8,
                subsample=0.80,
                colsample_bytree=0.75,
                reg_alpha=0.80,
                reg_lambda=8.0,
                objective="reg:squarederror",
            ),
        ),
    ]

    cur_val = X_val["current_level_m"].to_numpy()
    fitted: List[Tuple[str, Dict[str, Any], int, np.ndarray, float]] = []

    for name, cfg in candidate_specs:
        params: Dict[str, Any] = dict(
            n_estimators=700,
            random_state=42,
            n_jobs=4,
            **cfg,
        )
        if mode == "delta_level":
            params["base_score"] = 0.0
        model = XGBRegressor(**params, early_stopping_rounds=35)
        model.fit(X_train, y_train, eval_set=[(X_val, y_val)], verbose=False)
        raw_p = model.predict(X_val)
        # Strictly non-negative water level prediction (>= 0.0 m)
        preds = np.maximum(0.0, raw_p if mode == "direct_level" else cur_val + raw_p)
        mae = float(mean_absolute_error(actual_val, preds))
        iters = int(getattr(model, "best_iteration", 120) or 120) + 1
        trees = max(40, min(550, iters))
        fitted.append((name, params, trees, preds, mae))

    fitted.sort(key=lambda item: item[4])
    best_name, best_params, best_trees, best_preds, best_mae = fitted[0]
    use_ensemble = False
    top3 = fitted[:3]

    if len(top3) == 3:
        ens_weights = [0.50, 0.30, 0.20]
        ens_preds = np.maximum(
            0.0,
            ens_weights[0] * top3[0][3] + ens_weights[1] * top3[1][3] + ens_weights[2] * top3[2][3],
        )
        ens_mae = float(mean_absolute_error(actual_val, ens_preds))
        if ens_mae < best_mae:
            use_ensemble = True
            best_mae = ens_mae
            best_preds = ens_preds
            best_name = f"{mode}_xgb_ensemble"
            best_trees = int(round(sum(w * c[2] for w, c in zip(ens_weights, top3))))

    return mode, best_name, best_params, best_trees, best_preds, best_mae, top3, use_ensemble


def _select_and_fit_best_model(
    X_train: pd.DataFrame,
    y_dir_train: pd.Series,
    y_del_train: pd.Series,
    X_val: pd.DataFrame,
    y_dir_val: pd.Series,
    y_del_val: pd.Series,
    X_full: pd.DataFrame,
    y_dir_full: pd.Series,
    y_del_full: pd.Series,
    day: int,
) -> Tuple[Any, int, np.ndarray, str, str]:
    """Compare Direct-Stage vs Delta-Stage XGBoost architectures and refit the winner on full history."""
    actual_val = np.maximum(0.0, y_dir_val.to_numpy())

    res_direct = _evaluate_target_mode(X_train, y_dir_train, X_val, y_dir_val, actual_val, "direct_level", day)
    res_delta = _evaluate_target_mode(X_train, y_del_train, X_val, y_del_val, actual_val, "delta_level", day)

    winner = res_direct if res_direct[5] <= res_delta[5] else res_delta
    mode, best_name, best_params, best_trees, best_preds, _, top3, use_ensemble = winner
    y_full = y_dir_full if mode == "direct_level" else y_del_full

    if use_ensemble:
        estimators = []
        for idx, (cname, cparams, ctrees, _, _) in enumerate(top3):
            p_copy = dict(cparams)
            p_copy["n_estimators"] = ctrees
            p_copy["random_state"] = 42 + idx * 7
            estimators.append((f"{cname}_{idx}", XGBRegressor(**p_copy)))
        prod_model: Any = VotingRegressor(estimators=estimators, weights=[0.50, 0.30, 0.20])
        prod_model.fit(X_full, y_full)
    else:
        p_copy = dict(best_params)
        p_copy["n_estimators"] = best_trees
        prod_model = XGBRegressor(**p_copy)
        prod_model.fit(X_full, y_full, verbose=False)

    return prod_model, best_trees, best_preds, best_name, mode


def train_river_dataset(csv_path: Path, river_key: str) -> Dict[str, Any]:
    """Train 4-day episode-clean, basin-structured hydrological XGBoost models for every station."""
    raw = pd.read_csv(csv_path)
    df = prepare_station_features(raw)
    station_metrics: Dict[str, Any] = {}

    for slug in df["slug"].unique():
        slug_str = str(slug)
        st_df = df[df["slug"] == slug_str].copy()
        station_name = str(st_df["station"].iloc[-1])
        level_range = float(st_df["current_level_m"].max() - st_df["current_level_m"].min())

        day_metrics: Dict[str, Any] = {}
        maes: List[float] = []
        rmses: List[float] = []
        r2s: List[float] = []
        accs: List[float] = []

        for day in range(1, 5):
            horizon_df = align_horizon_targets(st_df, slug_str, day)
            if len(horizon_df) < 15:
                continue

            X = horizon_df[FEATURE_COLS]
            y_dir = horizon_df["future_level"]
            y_del = horizon_df["target_delta"]
            split_idx = max(10, int(len(horizon_df) * 0.8))
            if split_idx >= len(horizon_df) - 2:
                split_idx = max(1, len(horizon_df) - 3)

            X_train, X_val = X.iloc[:split_idx], X.iloc[split_idx:]
            y_dir_tr, y_dir_va = y_dir.iloc[:split_idx], y_dir.iloc[split_idx:]
            y_del_tr, y_del_va = y_del.iloc[:split_idx], y_del.iloc[split_idx:]

            prod_model, best_trees, preds_level, best_arch, pred_mode = _select_and_fit_best_model(
                X_train, y_dir_tr, y_del_tr, X_val, y_dir_va, y_del_va, X, y_dir, y_del, day
            )
            actual_level = np.maximum(0.0, y_dir_va.to_numpy())

            mae = float(mean_absolute_error(actual_level, preds_level))
            rmse = float(root_mean_squared_error(actual_level, preds_level))
            r2 = float(r2_score(actual_level, preds_level)) if np.std(actual_level) > 1e-6 else 1.0
            acc_pct = compute_accuracy_pct(mae, slug_str, level_range)

            out_file = MODELS_DIR / f"{slug_str}_day{day}_model.pkl"
            joblib.dump(prod_model, out_file)

            day_metrics[f"day_{day}"] = {
                "samples": int(len(horizon_df)),
                "val_samples": int(len(X_val)),
                "mae_m": round(mae, 4),
                "rmse_m": round(rmse, 4),
                "r2_score": round(r2, 4),
                "accuracy_pct": acc_pct,
                "n_estimators": best_trees,
                "architecture": best_arch,
                "prediction_mode": pred_mode,
            }
            maes.append(mae)
            rmses.append(rmse)
            r2s.append(r2)
            accs.append(acc_pct)
            print(
                f"[{river_key.upper():<8}] {slug_str:<18} Day {day} | "
                f"N={len(horizon_df):<4} | MAE: {mae:.4f} m | RMSE: {rmse:.4f} m | "
                f"R2: {r2:+.4f} | Acc: {acc_pct:.2f}% | {best_arch}"
            )

        station_metrics[slug_str] = {
            "river_key": river_key,
            "station_name": station_name,
            "primary_upstream": PRIMARY_UPSTREAM.get(slug_str),
            "upstream_feeders": UPSTREAM_TOPOLOGY.get(slug_str, []),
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
        print(f"\n=== Training {river_key.upper()} episode-clean hydrological models from {path.name} ===")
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
        "prediction_mode": "adaptive_dual_stage",
        "feature_count": len(FEATURE_COLS),
        "episode_clean_lags": True,
        "upstream_routing_enabled": True,
        "non_negative_enforced": True,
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
