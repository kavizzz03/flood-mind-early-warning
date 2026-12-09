"""Standardize and clean all 4 Sri Lankan river hydrological datasets and SQL seed data.

Standard Sri Lanka Irrigation Department Hydrological Assumptions Enforced:
1. Non-Negative River Stage: Water levels and rainfall can never be negative (< 0.0 m -> 0.00 m).
2. Deduplication & Chronological Ordering: One clean reading per (station, timestamp), sorted ascending.
3. Episode-Consistent Previous Stage: Across multi-day gaps (> 36h between flood episodes),
   `previous_level_m` is anchored to the current reading instead of leaking a prior month/year stage.
4. Official Flood Classification Consistency: Status labels (`Normal`, `Alert`, `Minor Flood`,
   `Major Flood`) are standardized against official Sri Lanka Irrigation Department thresholds.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Dict, Tuple

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parents[2]
DATASETS_DIR = ROOT_DIR / "ml" / "datasets"
SQL_SEED_PATH = ROOT_DIR / "database" / "floodmind_kelani_latest.sql"

# Official Sri Lanka Irrigation Department (alert_m, minor_m, major_m) thresholds
STATION_THRESHOLDS: Dict[str, Tuple[float, float, float]] = {
    "nagalagam_street": (1.22, 1.52, 2.13),
    "hanwella": (6.50, 7.50, 9.50),
    "glencourse": (15.00, 15.50, 19.00),
    "kithulgala": (3.00, 4.00, 6.00),
    "holombuwa": (3.00, 4.00, 6.00),
    "deraniyagala": (4.80, 5.80, 7.00),
    "norwood": (1.50, 3.00, 4.50),
    "magura": (4.00, 6.00, 7.50),
    "kalawellawa": (5.00, 6.50, 8.00),
    "rathnapura": (5.20, 7.50, 9.50),
    "ellagawa": (10.00, 10.70, 12.20),
    "putupaula": (3.00, 4.00, 5.00),
    "thalgahagoda": (1.40, 1.70, 2.80),
    "panadugama": (5.00, 6.00, 7.50),
    "pitabeddara": (4.00, 5.00, 6.50),
    "urawa": (2.50, 4.00, 6.00),
    "nawalapitiya": (3.50, 5.00, 6.00),
    "peradeniya": (5.00, 7.00, 9.00),
    "thaldena": (3.00, 4.00, 5.00),
    "weraganthota": (5.00, 6.00, 8.00),
    "manampitiya": (3.00, 4.30, 6.00),
}


def _slug(station_name: str) -> str:
    low = str(station_name).strip().lower()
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


def _classify_status(level_m: float, slug: str) -> str:
    alert_m, minor_m, major_m = STATION_THRESHOLDS.get(slug, (4.0, 5.5, 7.5))
    if level_m >= major_m:
        return "Major Flood"
    if level_m >= minor_m:
        return "Minor Flood"
    if level_m >= alert_m:
        return "Alert"
    return "Normal"


def clean_river_csv(csv_path: Path) -> Dict[str, int]:
    """Clean one river dataset in place according to standard hydrological assumptions."""
    df = pd.read_csv(csv_path)
    df.columns = df.columns.str.strip()
    orig_rows = len(df)

    df["station"] = df["station"].astype(str).str.strip()
    df["_slug"] = df["station"].map(_slug)
    df["_dt"] = pd.to_datetime(
        df["date"].astype(str).str.strip() + " " + df["time"].astype(str).str.strip(),
        format="mixed",
        errors="coerce",
    )

    cur_num = pd.to_numeric(df["current_level_m"], errors="coerce")
    prev_num = pd.to_numeric(df["previous_level_m"], errors="coerce")
    rf_num = pd.to_numeric(df["rainfall_mm"], errors="coerce").fillna(0.0)

    neg_clamped = int((cur_num < 0).sum() + (prev_num < 0).sum() + (rf_num < 0).sum())

    df["current_level_m"] = cur_num.clip(lower=0.0)
    df["previous_level_m"] = prev_num.clip(lower=0.0)
    df["rainfall_mm"] = rf_num.clip(lower=0.0)

    df = df.dropna(subset=["_dt", "current_level_m"]).copy()
    df = df.sort_values(["_slug", "_dt"]).drop_duplicates(subset=["_slug", "_dt"], keep="last")

    # Enforce episode continuity on previous_level_m (>36h gap resets previous to current)
    fixed_parts = []
    gap_resets = 0
    for slug, g in df.groupby("_slug", sort=False):
        g = g.sort_values("_dt").reset_index(drop=True).copy()
        dt_diff_h = g["_dt"].diff().dt.total_seconds().div(3600.0)
        new_ep = dt_diff_h.isna() | (dt_diff_h > 36.0)
        g["previous_level_m"] = g["previous_level_m"].fillna(g["current_level_m"])
        # If previous_level_m differs wildly (>2.5m) at a brand-new episode start, reset to current_level_m
        bad_ep_prev = new_ep & ((g["previous_level_m"] - g["current_level_m"]).abs() > 2.5)
        gap_resets += int(bad_ep_prev.sum())
        g.loc[bad_ep_prev, "previous_level_m"] = g.loc[bad_ep_prev, "current_level_m"]

        g["current_level_m"] = g["current_level_m"].round(3)
        g["previous_level_m"] = g["previous_level_m"].round(3)
        g["rainfall_mm"] = g["rainfall_mm"].round(2)
        g["status"] = [
            _classify_status(float(lv), str(slug)) for lv in g["current_level_m"].to_numpy()
        ]
        fixed_parts.append(g)

    cleaned = pd.concat(fixed_parts, ignore_index=True)
    cleaned = cleaned.sort_values(["_dt", "_slug"]).drop(columns=["_dt", "_slug"])
    cleaned.to_csv(csv_path, index=False)

    return {
        "orig_rows": orig_rows,
        "clean_rows": len(cleaned),
        "dedup_removed": orig_rows - len(cleaned),
        "neg_clamped": neg_clamped,
        "gap_resets": gap_resets,
    }


def sanitize_sql_seed(sql_path: Path) -> int:
    """Replace any negative water_level_logs scaled_depth_meters (< 0.00) with 0.00 in the SQL seed."""
    if not sql_path.exists():
        return 0
    txt = sql_path.read_text(encoding="utf-8")
    pattern = re.compile(r"(\(\d+,\s*\d+,\s*)-\d+\.\d+")
    new_txt, count = pattern.subn(r"\g<1>0.00", txt)
    if count > 0:
        sql_path.write_text(new_txt, encoding="utf-8")
    return count


def main() -> None:
    for fname in (
        "river_data.csv",
        "kalu_river_data.csv",
        "nilwala_river_data.csv",
        "mahaweli_river_data.csv",
    ):
        p = DATASETS_DIR / fname
        if p.exists():
            stats = clean_river_csv(p)
            print(f"[CLEANED] {fname:<26} -> {stats}")

    sql_fixed = sanitize_sql_seed(SQL_SEED_PATH)
    print(f"[CLEANED] {SQL_SEED_PATH.name:<26} -> negative water_level_logs clamped to 0.00: {sql_fixed}")


if __name__ == "__main__":
    main()
