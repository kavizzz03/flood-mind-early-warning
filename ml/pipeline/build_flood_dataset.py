import pandas as pd
import requests
import io

print("🔄 Step 1: Loading your raw Kelani Ganga data...")

# -------------------------------------------------------------
# 1. LOAD DATA
# -------------------------------------------------------------
try:
    df = pd.read_csv('../kelani_ganga_raw.csv')
except FileNotFoundError:
    print("❌ Error: Could not find '../kelani_ganga_raw.csv'. Make sure it's in the same folder!")
    exit()

df['station'] = df['station'].str.strip()
df['unit_original'] = df['unit_original'].str.strip()

# -------------------------------------------------------------
# 2. STANDARDIZE UNITS & TIMESTAMPS
# -------------------------------------------------------------
print("📏 Step 2: Converting Nagalagam Street from Feet to Meters...")
mask_ft = df['unit_original'] == 'ft'
df.loc[mask_ft, 'current_level_m'] = df.loc[mask_ft, 'current_level_m'] * 0.3048
df.loc[mask_ft, 'previous_level_m'] = df.loc[mask_ft, 'previous_level_m'] * 0.3048

print("📅 Step 3: Organizing dates and times...")
# Standardize timestamps
df['datetime'] = pd.to_datetime(df['time'] + ' ' + df['river'], errors='coerce')
df = df.dropna(subset=['datetime'])

# FIX: Convert datetime precision using standard column astype conversion
df['datetime'] = df['datetime'].astype('datetime64[ns]')

# -------------------------------------------------------------
# 3. FETCH HISTORICAL WEATHER DATA (Open-Meteo API)
# -------------------------------------------------------------
print("🌤️ Step 4: Fetching live historical temperature & humidity from Open-Meteo API...")

locations = {
    'Colombo': {'lat': 6.953, 'lon': 79.875, 'stations': ['Nagalagam Street', 'Hanwella']},
    'Avissawella': {'lat': 6.951, 'lon': 80.211, 'stations': ['Glencourse', 'Holombuwa']},
    'Kithulgala': {'lat': 6.992, 'lon': 80.418, 'stations': ['Kithulgala', 'Deraniyagala', 'Norwood']}
}

weather_frames = []

for region, info in locations.items():
    print(f"   Downloading weather for {region} region...")
    url = f"https://archive-api.open-meteo.com/v1/archive?latitude={info['lat']}&longitude={info['lon']}&start_date=2026-01-01&end_date=2026-06-01&hourly=temperature_2m,relative_humidity_2m&timezone=Asia/Colombo"
    
    try:
        response = requests.get(url).json()
        hourly_data = response['hourly']
        
        temp_weather_df = pd.DataFrame({
            'datetime': pd.to_datetime(hourly_data['time']),
            'temperature_C': hourly_data['temperature_2m'],
            'humidity_percent': hourly_data['relative_humidity_2m'],
            'region': region
        })
        weather_frames.append(temp_weather_df)
    except Exception as e:
        print(f"❌ Could not get weather data for {region}: {e}")
        exit()

all_weather = pd.concat(weather_frames)

# FIX: Convert weather dataset datetime using standard column astype conversion
all_weather['datetime'] = all_weather['datetime'].astype('datetime64[ns]')

# Map river stations to their respective weather regions
station_map = {}
for region, info in locations.items():
    for station in info['stations']:
        station_map[station] = region
df['region'] = df['station'].map(station_map)

# Sort both datasets by timeline before merging
df = df.sort_values('datetime')
all_weather = all_weather.sort_values('datetime')

# Merge weather data into river data based on timeline and region matching
final_dataset = pd.merge_asof(
    df, all_weather, 
    on='datetime', by='region', 
    direction='nearest'
)

# -------------------------------------------------------------
# 4. FEATURE ENGINEERING (Calculating trends)
# -------------------------------------------------------------
print("⚙️ Step 5: Calculating river trend metrics & future targets...")

final_dataset = final_dataset.sort_values(by=['station', 'datetime'])

final_dataset['water_rise_speed'] = final_dataset['current_level_m'] - final_dataset['previous_level_m']

final_dataset['rain_past_6h'] = final_dataset.groupby('station')['rainfall_mm'].shift(1).fillna(0)
final_dataset['rain_past_12h'] = final_dataset.groupby('station')['rainfall_mm'].shift(2).fillna(0)

final_dataset['target_future_level'] = final_dataset.groupby('station')['current_level_m'].shift(-1)
final_dataset = final_dataset.dropna(subset=['target_future_level'])

# -------------------------------------------------------------
# 5. SAVE FINAL DATASET
# -------------------------------------------------------------
output_file = '../accurate_flood_dataset.csv'
final_dataset.to_csv(output_file, index=False)

print("\n🎉 Success! Your clean, accurate dataset is ready.")
print(f"📁 Saved file name: '{output_file}' in your project folder.")