-- PostgreSQL schema for FloodMind (Multi-River: Kelani Ganga & Kalu Ganga RB 03)
-- Compatible with PostgreSQL 14+ (local, Cloud SQL, Supabase, Neon)

BEGIN;

-- Trigger helper to emulate MySQL ON UPDATE CURRENT_TIMESTAMP
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 0. rivers
CREATE TABLE IF NOT EXISTS rivers (
    id SERIAL PRIMARY KEY,
    key VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    name_si VARCHAR(150),
    name_ta VARCHAR(150),
    basin_code VARCHAR(30),
    length_km NUMERIC(6, 2),
    catchment_km2 NUMERIC(8, 2),
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    is_active SMALLINT NOT NULL DEFAULT 1
);

-- 1. stations
CREATE TABLE IF NOT EXISTS stations (
    id SERIAL PRIMARY KEY,
    river_id INTEGER NOT NULL DEFAULT 1 REFERENCES rivers(id) ON DELETE CASCADE,
    river_key VARCHAR(50) NOT NULL DEFAULT 'kelani',
    tributary VARCHAR(100),
    name VARCHAR(120) NOT NULL,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    alert_flood_m NUMERIC(5, 2),
    minor_flood_m NUMERIC(5, 2) NOT NULL,
    major_flood_m NUMERIC(5, 2) NOT NULL,
    critical_flood_m NUMERIC(5, 2) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_stations_river_key ON stations (river_key);

-- 2. administrative_zones
CREATE TABLE IF NOT EXISTS administrative_zones (
    id SERIAL PRIMARY KEY,
    river_id INTEGER NOT NULL DEFAULT 1 REFERENCES rivers(id) ON DELETE CASCADE,
    river_key VARCHAR(50) NOT NULL DEFAULT 'kelani',
    district VARCHAR(100) NOT NULL,
    ds_division VARCHAR(100),
    local_authority VARCHAR(120) NOT NULL,
    gn_zone VARCHAR(120) NOT NULL,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_az_station_id ON administrative_zones (station_id);
CREATE INDEX IF NOT EXISTS idx_az_river_lookup ON administrative_zones (river_key, district, local_authority, gn_zone);

-- 3. admins
CREATE TABLE IF NOT EXISTS admins (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. flood_predictions
CREATE TABLE IF NOT EXISTS flood_predictions (
    id BIGSERIAL PRIMARY KEY,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    prediction_made_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    target_date DATE NOT NULL,
    predicted_water_level NUMERIC(5, 2) NOT NULL,
    predicted_rainfall_mm NUMERIC(5, 1) NOT NULL,
    actual_water_level NUMERIC(5, 2),
    actual_rainfall_mm NUMERIC(5, 1),
    is_validated SMALLINT DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_fp_station_id ON flood_predictions (station_id);
CREATE INDEX IF NOT EXISTS idx_fp_target_lookup ON flood_predictions (target_date, is_validated);

-- 5. future_predictions
CREATE TABLE IF NOT EXISTS future_predictions (
    id BIGSERIAL PRIMARY KEY,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    prediction_date DATE NOT NULL,
    prediction_day INTEGER NOT NULL,
    predicted_water_level NUMERIC(6, 2) NOT NULL,
    predicted_rainfall NUMERIC(6, 2),
    flood_status VARCHAR(30),
    model_name VARCHAR(50) DEFAULT 'XGBoost',
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_futp_station_id ON future_predictions (station_id);

-- 6. station_thresholds
CREATE TABLE IF NOT EXISTS station_thresholds (
    id SERIAL PRIMARY KEY,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    severity_level VARCHAR(20) NOT NULL,
    threshold_value NUMERIC(5, 2) NOT NULL,
    infrastructure_support TEXT,
    data_source TEXT,
    CONSTRAINT unique_station_severity UNIQUE (station_id, severity_level)
);

-- 7. impact_zones
CREATE TABLE IF NOT EXISTS impact_zones (
    id SERIAL PRIMARY KEY,
    threshold_id INTEGER NOT NULL REFERENCES station_thresholds(id) ON DELETE CASCADE,
    ds_divisions VARCHAR(255) NOT NULL,
    gn_divisions TEXT NOT NULL,
    specific_neighborhoods TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_iz_threshold_id ON impact_zones (threshold_id);

-- 8. predictions
CREATE TABLE IF NOT EXISTS predictions (
    id SERIAL PRIMARY KEY,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    target_date DATE NOT NULL,
    prediction_day INTEGER NOT NULL,
    predicted_level NUMERIC(6, 2) NOT NULL,
    predicted_rain NUMERIC(6, 2),
    predicted_status VARCHAR(20),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_pred_station_id ON predictions (station_id);

-- 9. scheduled_jobs
CREATE TABLE IF NOT EXISTS scheduled_jobs (
    id SERIAL PRIMARY KEY,
    station_ids VARCHAR(255) NOT NULL,
    target_execution TIMESTAMP NOT NULL,
    is_executed SMALLINT DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 10. user_subscribers
CREATE TABLE IF NOT EXISTS user_subscribers (
    phone_number VARCHAR(12) PRIMARY KEY,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NOT NULL,
    address TEXT NOT NULL,
    river_key VARCHAR(50) NOT NULL DEFAULT 'kelani',
    district VARCHAR(100) NOT NULL,
    local_authority VARCHAR(100) NOT NULL,
    gn_zone VARCHAR(100) NOT NULL,
    language VARCHAR(5) NOT NULL DEFAULT 'en',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sub_geo_targeting ON user_subscribers (river_key, district, local_authority, gn_zone);
CREATE INDEX IF NOT EXISTS idx_sub_email ON user_subscribers (email);
CREATE INDEX IF NOT EXISTS idx_sub_search ON user_subscribers USING GIN (
    to_tsvector('english', COALESCE(full_name, '') || ' ' || COALESCE(email, '') || ' ' || COALESCE(address, ''))
);

DROP TRIGGER IF EXISTS trg_user_subscribers_updated_at ON user_subscribers;
CREATE TRIGGER trg_user_subscribers_updated_at
BEFORE UPDATE ON user_subscribers
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 11. water_level_logs
CREATE TABLE IF NOT EXISTS water_level_logs (
    id BIGSERIAL PRIMARY KEY,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    raw_sensor_cm NUMERIC(6, 2) NOT NULL,
    scaled_depth_meters NUMERIC(6, 2) NOT NULL,
    alert_status VARCHAR(30) NOT NULL,
    temperature NUMERIC(4, 1),
    humidity INTEGER,
    rainfall NUMERIC(5, 2),
    recorded_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wll_station_recorded ON water_level_logs (station_id, recorded_at);

-- 12. weather_forecast_logs
CREATE TABLE IF NOT EXISTS weather_forecast_logs (
    id SERIAL PRIMARY KEY,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    forecast_date DATE NOT NULL,
    expected_rainfall_mm NUMERIC(5, 2) DEFAULT 0.00,
    expected_temp_c NUMERIC(4, 1),
    expected_humidity INTEGER,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT idx_wfl_station_date UNIQUE (station_id, forecast_date)
);

DROP TRIGGER IF EXISTS trg_weather_forecast_logs_updated_at ON weather_forecast_logs;
CREATE TRIGGER trg_weather_forecast_logs_updated_at
BEFORE UPDATE ON weather_forecast_logs
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
