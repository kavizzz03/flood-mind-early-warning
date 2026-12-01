import os
import pandas as pd
import numpy as np
import joblib
from datetime import datetime, timedelta
from sklearn.metrics import mean_squared_error, mean_absolute_error, r2_score
from database import get_connection

def run_backtest(days_back=5):
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)

    # 1. Get all stations
    cursor.execute("SELECT id, name FROM stations")
    stations = cursor.fetchall()

    eval_data = []

    # Choose a simulation anchor date in the past
    anchor_date = datetime.now().date() - timedelta(days=days_back)
    print(f"\n--- Running Backtest anchored at past date: {anchor_date} ---")

    for station in stations:
        station_id = station["id"]
        station_name = station["name"].split(" - ")[-1]
        station_clean = station_name.lower().replace(" ", "_")

        # Get logs up to the past anchor date
        cursor.execute("""
        SELECT scaled_depth_meters, rainfall, recorded_at
        FROM water_level_logs
        WHERE station_id = %s AND DATE(recorded_at) <= %s
        ORDER BY recorded_at DESC
        LIMIT 6
        """, (station_id, anchor_date))
        
        history = cursor.fetchall()
        if len(history) < 6:
            continue

        levels = [float(h["scaled_depth_meters"]) for h in history]
        rains = [float(h["rainfall"]) for h in history]

        # Feature preparation matching train_advanced.py (18 features)
        curr_level = levels[0]
        prev_level = levels[1]
        w_change = curr_level - prev_level
        w_accel = w_change - (levels[1] - levels[2])

        rain_curr = rains[0]
        rain_24h = sum(rains[:2])
        rain_48h = sum(rains[:4])
        rain_72h = sum(rains[:6])

        roll_mean_3 = sum(levels[:3]) / 3.0
        roll_std_3 = float(pd.Series(levels[:3]).std())
        if pd.isna(roll_std_3):
            roll_std_3 = 0.0

        X_base = [
            curr_level, prev_level, w_change, w_accel,
            rain_curr, rain_24h, rain_48h, rain_72h,
            levels[1], levels[2], levels[3], levels[4],
            rains[1], rains[2], rains[3], rains[4],
            roll_mean_3, roll_std_3
        ]

        # Predict Day 1 to 4 starting after anchor_date
        for day in range(1, 5):
            target_date = anchor_date + timedelta(days=day)

            # Get ACTUAL level recorded on target_date
            cursor.execute("""
            SELECT scaled_depth_meters 
            FROM water_level_logs 
            WHERE station_id = %s AND DATE(recorded_at) = %s
            LIMIT 1
            """, (station_id, target_date))
            actual_record = cursor.fetchone()

            if not actual_record or actual_record["scaled_depth_meters"] is None:
                continue

            actual_level = float(actual_record["scaled_depth_meters"])

            # Load horizon model
            model_path = f"../models/{station_clean}_day{day}_model.pkl"
            if not os.path.exists(model_path):
                continue

            model = joblib.load(model_path)
            
            # 2. Predict delta change and reconstruct predicted level
            predicted_delta = float(model.predict([X_base])[0])
            predicted_level = curr_level + predicted_delta

            eval_data.append({
                "station": station_name,
                "horizon": f"Day {day}",
                "target_date": target_date,
                "predicted": round(predicted_level, 4),
                "actual": round(actual_level, 4)
            })

    cursor.close()
    conn.close()

    if not eval_data:
        print("[!] Not enough historical logs found in range to complete backtest.")
        return

    df = pd.DataFrame(eval_data)

    print("\n==================================================")
    print("         HISTORICAL BACKTEST EVALUATION           ")
    print("==================================================\n")

    y_true = df["actual"]
    y_pred = df["predicted"]

    rmse = np.sqrt(mean_squared_error(y_true, y_pred))
    mae = mean_absolute_error(y_true, y_pred)
    r2 = r2_score(y_true, y_pred)

    print(f"Overall RMSE : {rmse:.4f} meters")
    print(f"Overall MAE  : {mae:.4f} meters")
    print(f"Overall R²   : {r2:.4f}\n")

    print(df.to_string(index=False))

if __name__ == "__main__":
    run_backtest(days_back=5)