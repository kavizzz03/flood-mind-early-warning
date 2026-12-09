import numpy as np
import pandas as pd
from sklearn.metrics import (
    mean_squared_error,
    mean_absolute_error,
    mean_absolute_percentage_error,
    r2_score
)
from database import get_connection

def evaluate_prediction_accuracy():
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)

    # Query without the non-existent p.actual_status column
    query = """
    SELECT 
        p.station_id,
        s.name AS station_name,
        p.prediction_day,
        p.target_date,
        p.predicted_level,
        p.predicted_status,
        w.scaled_depth_meters AS actual_level
    FROM predictions p
    JOIN stations s ON p.station_id = s.id
    JOIN water_level_logs w 
      ON p.station_id = w.station_id 
     AND DATE(w.recorded_at) = p.target_date
    WHERE w.scaled_depth_meters IS NOT NULL
    """

    cursor.execute(query)
    rows = cursor.fetchall()
    
    cursor.close()
    conn.close()

    if not rows:
        print("\n[!] No matching ground-truth records found for evaluation dates yet.")
        print("    (This happens if predicted target_dates haven't been logged in 'water_level_logs' yet.)\n")
        return

    df = pd.DataFrame(rows)

    print("\n==================================================")
    print("      FLOOD PREDICTION MODEL EVALUATION SUMMARY    ")
    print("==================================================\n")

    # 1. OVERALL REGRESSION METRICS
    y_true = df["actual_level"].astype(float)
    y_pred = df["predicted_level"].astype(float)

    rmse = np.sqrt(mean_squared_error(y_true, y_pred))
    mae = mean_absolute_error(y_true, y_pred)
    mape = mean_absolute_percentage_error(y_true, y_pred) * 100
    r2 = r2_score(y_true, y_pred)

    print("--- Overall Water Level Continuous Metrics ---")
    print(f"Root Mean Squared Error (RMSE) : {rmse:.4f} meters")
    print(f"Mean Absolute Error (MAE)       : {mae:.4f} meters")
    print(f"Mean Absolute Percentage Error  : {mape:.2f}%")
    print(f"R² Score (Variance Explained)   : {r2:.4f}\n")

    # 2. HORIZON BREAKDOWN (Day 1 to Day 4)
    print("--- Metrics Breakdown by Prediction Horizon (Day Step) ---")
    horizon_summary = []
    
    for day in sorted(df["prediction_day"].unique()):
        day_df = df[df["prediction_day"] == day]
        dt_true = day_df["actual_level"].astype(float)
        dt_pred = day_df["predicted_level"].astype(float)

        d_rmse = np.sqrt(mean_squared_error(dt_true, dt_pred))
        d_mae = mean_absolute_error(dt_true, dt_pred)
        d_r2 = r2_score(dt_true, dt_pred)

        horizon_summary.append({
            "Horizon": f"Day {day}",
            "Samples": len(day_df),
            "RMSE (m)": round(d_rmse, 4),
            "MAE (m)": round(d_mae, 4),
            "R² Score": round(d_r2, 4)
        })

    print(pd.DataFrame(horizon_summary).to_string(index=False))
    print("\n")

    # 3. STATION BREAKDOWN
    print("--- Metrics Breakdown by Station ---")
    station_summary = []

    for station in df["station_name"].unique():
        st_df = df[df["station_name"] == station]
        st_true = st_df["actual_level"].astype(float)
        st_pred = st_df["predicted_level"].astype(float)

        st_rmse = np.sqrt(mean_squared_error(st_true, st_pred))
        st_mae = mean_absolute_error(st_true, st_pred)

        station_summary.append({
            "Station": station,
            "Samples": len(st_df),
            "RMSE (m)": round(st_rmse, 4),
            "MAE (m)": round(st_mae, 4)
        })

    print(pd.DataFrame(station_summary).to_string(index=False))
    print("\n")

if __name__ == "__main__":
    evaluate_prediction_accuracy()