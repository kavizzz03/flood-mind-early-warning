import os
import numpy as np
import pandas as pd
import joblib
from xgboost import XGBRegressor
from sklearn.metrics import mean_absolute_error, root_mean_squared_error

def prepare_advanced_features(path="../data/river_data.csv"):
    df = pd.read_csv(path)
    df.columns = df.columns.str.strip()
    
    if "date" in df.columns and "time" in df.columns:
        df["datetime"] = pd.to_datetime(df["date"] + " " + df["time"], errors="coerce")
        df = df.sort_values(["station", "datetime"]).reset_index(drop=True)
    
    # 1. Base Deltas & Acceleration
    df["water_change"] = df["current_level_m"] - df["previous_level_m"]
    df["water_acceleration"] = df["water_change"] - df.groupby("station")["water_change"].shift(1)

    # 2. Level Lags
    for lag in range(1, 5):
        df[f"level_lag_{lag}"] = df.groupby("station")["current_level_m"].shift(lag)
        df[f"rain_lag_{lag}"] = df.groupby("station")["rainfall_mm"].shift(lag)

    # 3. Rain Cumulative Windows
    df["rain_sum_24h"] = df.groupby("station")["rainfall_mm"].transform(lambda x: x.rolling(2, min_periods=1).sum())
    df["rain_sum_48h"] = df.groupby("station")["rainfall_mm"].transform(lambda x: x.rolling(4, min_periods=1).sum())
    df["rain_sum_72h"] = df.groupby("station")["rainfall_mm"].transform(lambda x: x.rolling(6, min_periods=1).sum())

    # 4. Moving Stats
    df["level_roll_mean_3"] = df.groupby("station")["current_level_m"].transform(lambda x: x.rolling(3, min_periods=1).mean())
    df["level_roll_std_3"]  = df.groupby("station")["current_level_m"].transform(lambda x: x.rolling(3, min_periods=1).std()).fillna(0)

    return df

FEATURE_COLS = [
    "current_level_m", "previous_level_m", "water_change", "water_acceleration",
    "rainfall_mm", "rain_sum_24h", "rain_sum_48h", "rain_sum_72h",
    "level_lag_1", "level_lag_2", "level_lag_3", "level_lag_4",
    "rain_lag_1", "rain_lag_2", "rain_lag_3", "rain_lag_4",
    "level_roll_mean_3", "level_roll_std_3"
]

def train_and_save_models():
    os.makedirs("../models", exist_ok=True)
    df = prepare_advanced_features("../data/river_data.csv")
    stations = df["station"].unique()

    print(f"Found {len(stations)} stations. Training Target-Delta Horizon Models...\n")

    for station in stations:
        station_clean = station.lower().replace(" ", "_").split(" - ")[-1]
        station_df = df[df["station"] == station].copy()

        for day in range(1, 5):
            clean_df = station_df.copy()
            
            # PREDICT DELTA: target_delta = (future_level - current_level)
            clean_df["future_level"] = clean_df["current_level_m"].shift(-day)
            clean_df["target_delta"] = clean_df["future_level"] - clean_df["current_level_m"]
            
            clean_df = clean_df.dropna(subset=FEATURE_COLS + ["target_delta"])

            if len(clean_df) < 10:
                continue

            X = clean_df[FEATURE_COLS]
            y = clean_df["target_delta"]

            split_idx = int(len(clean_df) * 0.8)
            X_train, X_test = X.iloc[:split_idx], X.iloc[split_idx:]
            y_train, y_test = y.iloc[:split_idx], y.iloc[split_idx:]

            model = XGBRegressor(
                n_estimators=500,
                max_depth=4,            # Reduced depth to prevent overfitting high past water levels
                learning_rate=0.02,
                subsample=0.8,
                colsample_bytree=0.8,
                random_state=42
            )

            model.fit(
                X_train, y_train,
                eval_set=[(X_test, y_test)],
                verbose=False
            )

            # Evaluate on absolute level reconstruction
            preds_delta = model.predict(X_test)
            preds_level = X_test["current_level_m"] + preds_delta
            actual_level = X_test["current_level_m"] + y_test

            mae = mean_absolute_error(actual_level, preds_level)
            rmse = root_mean_squared_error(actual_level, preds_level)

            filename = f"../models/{station_clean}_day{day}_model.pkl"
            joblib.dump(model, filename)
            
            print(f"Saved: {filename:<35} | Day {day} Test MAE: {mae:.4f} m | RMSE: {rmse:.4f} m")

if __name__ == "__main__":
    train_and_save_models()