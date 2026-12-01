import json
import joblib
import os
import sys
import subprocess
from datetime import date, timedelta
import pandas as pd

# Path resolution setup
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.dirname(os.path.abspath(__file__))

if BASE_DIR not in sys.path:
    sys.path.append(BASE_DIR)
if SRC_DIR not in sys.path:
    sys.path.append(SRC_DIR)

from database import get_connection
from weather_api import get_rainfall_forecast
from save_predictions import save_prediction

# Exact feature column schema matching the ML training pipeline
FEATURE_COLUMNS = [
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
    "level_roll_std_3"
]


def get_flood_status(level: float, minor: float, major: float, critical: float) -> str:
    if level >= critical:
        return "Critical Flood"
    elif level >= major:
        return "Major Flood"
    elif level >= minor:
        return "Minor Flood"
    return "Normal"


def run_forecast():
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)

    cursor.execute("""
        SELECT
            id,
            name,
            latitude,
            longitude,
            minor_flood_m,
            major_flood_m,
            critical_flood_m
        FROM stations
    """)
    stations = cursor.fetchall()

    results = {f"day{day}": {} for day in range(1, 5)}
    has_risk = False

    for station in stations:
        station_id = station["id"]
        station_name = station["name"].split(" - ")[-1]
        station_clean = station_name.lower().replace(" ", "_")

        cursor.execute("""
            SELECT
                scaled_depth_meters,
                rainfall
            FROM water_level_logs
            WHERE station_id = %s
            ORDER BY recorded_at DESC
            LIMIT 6
        """, (station_id,))
        
        history = cursor.fetchall()
        if not history:
            print(f"[Warning] No log history found for station ID {station_id} ({station_name}). Skipping.")
            continue

        # Safely pad history to 6 records prior to indexing
        while len(history) < 6:
            last_record = history[-1] if history else {"scaled_depth_meters": 0.0, "rainfall": 0.0}
            history.append({
                "scaled_depth_meters": last_record.get("scaled_depth_meters", 0.0), 
                "rainfall": 0.0
            })

        levels = [float(h["scaled_depth_meters"]) if h["scaled_depth_meters"] is not None else 0.0 for h in history]
        rains = [float(h["rainfall"]) if h["rainfall"] is not None else 0.0 for h in history]

        # Base hydrology features
        curr_level = levels[0]
        prev_level = levels[1]
        w_change = curr_level - prev_level
        w_accel = w_change - (levels[1] - levels[2])

        rain_curr = rains[0]
        rain_24h = sum(rains[:2])
        rain_48h = sum(rains[:4])
        rain_72h = sum(rains[:6])

        roll_mean_3 = sum(levels[:3]) / 3.0
        roll_series_std = float(pd.Series(levels[:3]).std()) if len(levels) >= 3 else 0.0
        roll_std_3 = 0.0 if pd.isna(roll_series_std) else roll_series_std

        # Fetch 4-day forecast
        rainfall_forecast = get_rainfall_forecast(
            station_clean, 
            float(station["latitude"]), 
            float(station["longitude"])
        )

        for day in range(1, 5):
            forecasted_rain = float(rainfall_forecast[day - 1]) if (rainfall_forecast and len(rainfall_forecast) >= day) else 0.0

            day_model_path = os.path.join(BASE_DIR, "models", f"{station_clean}_day{day}_model.pkl")
            fallback_model_path = os.path.join(BASE_DIR, "models", f"{station_clean}_model.pkl")

            if os.path.exists(day_model_path):
                model = joblib.load(day_model_path)
            elif os.path.exists(fallback_model_path):
                model = joblib.load(fallback_model_path)
            else:
                print(f"[Warning] No ML model found for station: {station_clean} (Day {day})")
                continue

            # Construct feature vector dictionary to maintain feature names
            feature_dict = {
                "current_level_m": curr_level,
                "previous_level_m": prev_level,
                "water_change": w_change,
                "water_acceleration": w_accel,
                "rainfall_mm": forecasted_rain,  # Inject daily projected rainfall
                "rain_sum_24h": rain_24h,
                "rain_sum_48h": rain_48h,
                "rain_sum_72h": rain_72h,
                "level_lag_1": levels[1],
                "level_lag_2": levels[2],
                "level_lag_3": levels[3],
                "level_lag_4": levels[4],
                "rain_lag_1": rains[1],
                "rain_lag_2": rains[2],
                "rain_lag_3": rains[3],
                "rain_lag_4": rains[4],
                "level_roll_mean_3": roll_mean_3,
                "level_roll_std_3": roll_std_3
            }

            # Convert to DataFrame to match model schema and suppress feature name warnings
            X_df = pd.DataFrame([feature_dict], columns=FEATURE_COLUMNS)

            predicted_delta = float(model.predict(X_df)[0])
            predicted_level = round(max(0.0, curr_level + predicted_delta), 2)

            status = get_flood_status(
                predicted_level,
                float(station["minor_flood_m"]),
                float(station["major_flood_m"]),
                float(station["critical_flood_m"])
            )

            if status in ["Minor Flood", "Major Flood", "Critical Flood"]:
                has_risk = True

            future_date = date.today() + timedelta(days=day)

            # Save prediction record
            save_prediction(
                station_id,
                future_date,
                day,
                predicted_level,
                forecasted_rain,
                status
            )

            results[f"day{day}"][station_name] = {
                "water_level": predicted_level,
                "rainfall": forecasted_rain,
                "status": status
            }

    cursor.close()
    conn.close()

    # Output JSON summary
    outputs_dir = os.path.join(BASE_DIR, "outputs")
    os.makedirs(outputs_dir, exist_ok=True)
    json_path = os.path.join(outputs_dir, "forecast_result.json")

    with open(json_path, "w") as f:
        json.dump(results, f, indent=4)

    print("\n--- 4-Day River Basin Forecast Summary ---")
    print(json.dumps(results, indent=4))

    # Trigger PHP Dispatcher if Risk Identified
    if has_risk:
        print("\n[ALERT DETECTED] Flood risk identified! Executing send_alerts.php...")
        php_script_path = os.path.join(BASE_DIR, "send_alerts.php")
        php_executable = os.getenv("PHP_BIN", "php")

        if os.path.exists(php_script_path):
            try:
                result = subprocess.run(
                    [php_executable, php_script_path], 
                    capture_output=True, 
                    text=True, 
                    check=True
                )
                print("--- PHP Alert Dispatcher Output ---")
                print(result.stdout)
            except subprocess.CalledProcessError as e:
                print(f"[Error] Failed to execute alert dispatcher:\nSTDOUT: {e.stdout}\nSTDERR: {e.stderr}")
            except FileNotFoundError:
                print(f"[Error] PHP executable ('{php_executable}') not found on server system PATH.")
        else:
            print(f"[Warning] Alert script {php_script_path} not found.")
    else:
        print("\n[INFO] Water levels remain normal. No alerts triggered.")


if __name__ == "__main__":
    run_forecast()