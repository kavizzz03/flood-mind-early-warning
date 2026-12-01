import os
import pandas as pd
import joblib
from xgboost import XGBRegressor
from preprocess import load_data

df = load_data("../data/river_data.csv")
stations = df["station"].unique()

features = [
    "current_level_m", "previous_level_m", "water_change", "rainfall_mm",
    "level_lag_1", "level_lag_2", "level_lag_3", "level_lag_4",
    "rain_lag_1", "rain_lag_2", "rain_lag_3", "rain_lag_4",
    "level_roll_mean_3", "rain_roll_sum_3"
]

os.makedirs("models", exist_ok=True)

for station in stations:
    station_clean = station.lower().replace(" ", "_")
    station_df = df[df["station"] == station].copy()
    
    # Train a specific model for each lookahead day
    for day in range(1, 5):
        clean_df = station_df.copy()
        
        # Target is exactly 'day' steps in the future
        clean_df["target"] = clean_df["current_level_m"].shift(-day)
        clean_df = clean_df.dropna(subset=features + ["target"])
        
        if clean_df.empty:
            continue
            
        X = clean_df[features]
        y = clean_df["target"]
        
        model = XGBRegressor(
            n_estimators=600,
            max_depth=6,
            learning_rate=0.03,
            subsample=0.8,
            colsample_bytree=0.8,
            random_state=42
        )
        model.fit(X, y)
        
        filename = f"models/{station_clean}_day{day}_model.pkl"
        joblib.dump(model, filename)
        
    print(f"Successfully trained 4-day forecast profiles for: {station}")