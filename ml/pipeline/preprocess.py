import pandas as pd

def load_data(path):
    df = pd.read_csv(path)
    df.columns = df.columns.str.strip()
    
    df["datetime"] = pd.to_datetime(df["date"] + " " + df["time"], errors="coerce")
    df = df.sort_values(["station", "datetime"]).reset_index(drop=True)
    
    # Base feature calculations
    df["water_change"] = df["current_level_m"] - df["previous_level_m"]
    
    # Generate structured Lags per station
    for lag in [1, 2, 3, 4]:
        df[f"level_lag_{lag}"] = df.groupby("station")["current_level_m"].shift(lag)
        df[f"rain_lag_{lag}"] = df.groupby("station")["rainfall_mm"].shift(lag)
        
    # Advanced features to increase accuracy (Rolling Averages)
    df["level_roll_mean_3"] = df.groupby("station")["current_level_m"].transform(lambda x: x.rolling(3).mean())
    df["rain_roll_sum_3"] = df.groupby("station")["rainfall_mm"].transform(lambda x: x.rolling(3).sum())
    
    return df