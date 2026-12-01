import requests
import numpy as np

# Spatial sub-catchment mapping for the Kelani River Basin
# Maps stations to upstream rainfall recording zones / catchment coordinates
STATION_CATCHMENTS = {
    # Norwood / Upstream Kehelgamu Oya Catchment
    "norwood": [
        {"lat": 6.8333, "lon": 80.5833, "weight": 0.50},  # Castlereigh / Norton
        {"lat": 6.8167, "lon": 80.5333, "weight": 0.50}   # Canyon / Laxapana
    ],
    # Kithulgala / Middle-Upper Catchment
    "kithulgala": [
        {"lat": 6.9833, "lon": 80.4167, "weight": 0.60},  # Kithulgala local
        {"lat": 6.8333, "lon": 80.5833, "weight": 0.40}   # Upper catchment inflow
    ],
    # Hanwella / Main Downstream Channel
    "hanwella": [
        {"lat": 6.9000, "lon": 80.0833, "weight": 0.30},  # Hanwella local
        {"lat": 6.9167, "lon": 80.1833, "weight": 0.40},  # Labugama / Kalatuwawa
        {"lat": 6.9833, "lon": 80.4167, "weight": 0.30}   # Kithulgala upstream
    ],
    # Nagalagam Street / Lowland Colombo Outlet
    "nagalagam_street": [
        {"lat": 6.9500, "lon": 79.8833, "weight": 0.30},  # Nagalagam Street local
        {"lat": 6.9000, "lon": 80.0833, "weight": 0.70}   # Main inflow from Hanwella
    ]
}

def fetch_ensemble_daily_rain(lat: float, lon: float) -> list:
    """
    Fetches 4-day daily accumulated precipitation from ECMWF IFS and GFS models,
    then ensembles them for higher forecast precision.
    """
    url = "https://api.open-meteo.com/v1/forecast"
    params = {
        "latitude": lat,
        "longitude": lon,
        "daily": "precipitation_sum",
        "models": ["ecmwf_ifs025", "gfs_seamless", "icon_seamless"],
        "timezone": "Asia/Colombo",
        "forecast_days": 5  # Today + 4 days ahead
    }

    try:
        response = requests.get(url, params=params, timeout=10)
        response.raise_for_status()
        data = response.json()

        daily_data = data.get("daily", {})
        
        # Extract predictions across multiple meteorological models
        ecmwf = daily_data.get("precipitation_sum_ecmwf_ifs025", [])
        gfs = daily_data.get("precipitation_sum_gfs_seamless", [])
        icon = daily_data.get("precipitation_sum_icon_seamless", [])

        ensemble_rain = []
        # Days 1 to 4 ahead (excluding index 0 which represents today)
        for i in range(1, 5):
            val_ecmwf = ecmwf[i] if len(ecmwf) > i and ecmwf[i] is not None else 0.0
            val_gfs = gfs[i] if len(gfs) > i and gfs[i] is not None else 0.0
            val_icon = icon[i] if len(icon) > i and icon[i] is not None else 0.0

            # Weighted Ensemble: 50% ECMWF, 30% GFS, 20% ICON
            daily_avg = (0.50 * val_ecmwf) + (0.30 * val_gfs) + (0.20 * val_icon)
            ensemble_rain.append(round(daily_avg, 2))

        return ensemble_rain

    except Exception as e:
        print(f"[Error] Failed to fetch weather ensemble for ({lat}, {lon}): {e}")
        return [0.0, 0.0, 0.0, 0.0]


def get_rainfall_forecast(station_name: str, lat: float, lon: float) -> list:
    """
    Calculates 4-day rainfall forecast taking into account catchment geography and spatial weighting.
    """
    clean_name = station_name.lower().replace(" ", "_").split("_-_")[-1]

    # If catchment coordinates are mapped, run spatial catchment weighting
    if clean_name in STATION_CATCHMENTS:
        catchment_points = STATION_CATCHMENTS[clean_name]
        combined_forecast = np.zeros(4)

        for pt in catchment_points:
            pt_rain = fetch_ensemble_daily_rain(pt["lat"], pt["lon"])
            combined_forecast += np.array(pt_rain) * pt["weight"]

        return [round(val, 2) for val in combined_forecast.tolist()]

    # Default point query fallback if station is unmapped
    return fetch_ensemble_daily_rain(lat, lon)