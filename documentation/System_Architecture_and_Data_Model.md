# FloodMind — System Architecture & Data Model

**Project:** FloodMind · **Team:** Team Fable Four · **Event:** DevFest AI Kasthiram 2026

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Edge["IoT & Weather Inputs"]
        INO["Arduino Ultrasonic Node\n(iot/flood_monitor.ino)"]
        METEO["Open-Meteo Weather API\n(4-Day Rain / Temp / Humidity)"]
    end

    subgraph Backend["Python FastAPI Backend (Port 8000)"]
        API["FastAPI REST Router\n(/api/*)"]
        SEC["Security Layer\n(Bcrypt + Signed HTTP-Only Cookies)"]
        ML["XGBoost Forecast Engine\n(28 Station-Day .pkl Models)"]
        SMTP["Automated Alert Dispatcher\n(Python smtplib HTML Mailer)"]
        REPO["Firestore Repository\n(firestore_repo.py)"]
    end

    subgraph Cloud["Google Firebase"]
        FS[("Cloud Firestore\n(asia-south1 / default)")]
    end

    subgraph Web["Next.js 16 Frontend (Port 3000)"]
        UI["Citizen Portal\n(/, /splash, /dashboard, /predictions,\n/historical, /analytics, /water-monitor)"]
        ADM["Admin Command Center\n(/admin)"]
    end

    INO -->|"Serial -> POST /api/readings"| API
    METEO -->|"Precipitation Forecast"| ML
    UI <-->|"/api/* Same-Origin Rewrite"| API
    ADM <-->|"/api/admin/*"| API
    API --> SEC
    API --> REPO
    API --> ML
    API --> SMTP
    ML --> REPO
    REPO <-->|"Firebase Admin SDK"| FS
```

---

## 2. Monorepo Directory Architecture

| Directory / File | Responsibility |
|---|---|
| `backend/app/main.py` | FastAPI application initialization, CORS configuration, and root service metadata |
| `backend/app/core/` | `config.py` (Pydantic `.env` settings), `firebase.py` (Firebase Admin SDK singleton), `postgres.py` (optional PostgreSQL pool), `security.py` (bcrypt + `itsdangerous` signed session tokens) |
| `backend/app/models/schemas.py` | Strict Pydantic v2 request and response contracts aligned with TypeScript frontend interfaces |
| `backend/app/repositories/firestore_repo.py` | All Cloud Firestore read/write operations, time-series windowing, and ML inference execution |
| `backend/app/api/routes.py` | Public telemetry routes, subscriber authentication, ML forecast triggers, and protected admin endpoints |
| `backend/tests/` | Automated `pytest` suite covering API routes, security tokens, SQL migration, and XGBoost `.pkl` inference |
| `frontend/app/` | Next.js 16 App Router pages (`/`, `/splash`, `/dashboard`, `/predictions`, `/historical`, `/analytics`, `/water-monitor`, `/admin`) |
| `frontend/components/` | Reusable UI components (`ZoneSelects`, `AuthPanel`, `AlertModal`, `Particles`, `Footer`) |
| `ml/` | `models/` (28 `.pkl` files), `datasets/` (`.csv` & `.json` training/test data), `pipeline/` (training & backtesting scripts) |
| `iot/` | Arduino sensor node sketches and Python serial-to-API bridge |
| `database/` | Seed data dump (`floodmind_kelani_latest.sql`) and optional PostgreSQL schema |
| `scripts/dev.py` | Cross-platform unified process manager starting FastAPI + Next.js in one command |

---

## 3. Cloud Firestore Data Model & Relational Mapping

```mermaid
erDiagram
    RIVERS ||--o{ STATIONS : "river_key"
    RIVERS ||--o{ ADMINISTRATIVE_ZONES : "river_key"
    STATIONS ||--o{ ADMINISTRATIVE_ZONES : "station_id"
    STATIONS ||--o{ WATER_LEVEL_LOGS : "station_id"
    STATIONS ||--o{ FUTURE_PREDICTIONS : "station_id"
    STATIONS ||--o{ WEATHER_FORECAST_LOGS : "station_id"
    ADMINISTRATIVE_ZONES ||--o{ USER_SUBSCRIBERS : "gn_zone"

    RIVERS {
        int id
        string key PK
        string name
        string name_si
        string name_ta
        float latitude
        float longitude
        bool is_active
    }
    STATIONS {
        int id PK
        string river_key FK
        string name
        float latitude
        float longitude
        float minor_flood_m
        float major_flood_m
        float critical_flood_m
    }
    ADMINISTRATIVE_ZONES {
        int id PK
        string river_key FK
        string district
        string local_authority
        string gn_zone
        int station_id FK
    }
    WATER_LEVEL_LOGS {
        string id PK
        int station_id FK
        float raw_sensor_cm
        float scaled_depth_meters
        string alert_status
        float temperature
        int humidity
        float rainfall
        string recorded_at
    }
    FUTURE_PREDICTIONS {
        string id PK
        int station_id FK
        string prediction_date
        int prediction_day
        float predicted_water_level
        float predicted_rainfall
        string flood_status
        string model_name
        string generated_at
    }
    USER_SUBSCRIBERS {
        string phone_number PK
        string password_hash
        string full_name
        string email
        string address
        string river_key
        string district
        string local_authority
        string gn_zone
    }
    ADMINS {
        string username PK
        string password_hash
        string full_name
        string email
    }
```

### Seeded Kelani River Gauging Stations & Safety Thresholds

| Station ID | Station Name | Coordinates (`Lat, Lon`) | Minor (`m`) | Major (`m`) | Critical (`m`) |
|---:|---|---|---:|---:|---:|
| `1` | Station 1 - Nagalagam Street | `6.9634000, 79.8732000` | `4.00` | `5.00` | `7.00` |
| `2` | Station 2 - Hanwella | `6.9032000, 80.0815000` | `7.00` | `8.00` | `10.00` |
| `3` | Station 3 - Glencourse | `6.9754000, 80.1947000` | `15.00` | `16.50` | `19.00` |
| `4` | Station 4 - Kithulgala | `6.9922000, 80.4181000` | `3.00` | `4.50` | `6.00` |
| `5` | Station 5 - Holombuwa | `7.1856000, 80.2520000` | `3.30` | `5.00` | `7.00` |
| `6` | Station 6 - Deraniyagala | `6.9238000, 80.3375000` | `4.80` | `6.00` | `9.00` |
| `7` | Station 7 - Norwood | `6.8378000, 80.6133000` | `1.50` | `3.00` | `4.50` |

### Seeded Kalu Ganga (`RB 03`) Gauging Stations & Official Irrigation Thresholds

* **Basin Code:** `RB 03` (Department of Irrigation, Sri Lanka) · **Length:** ~129 km · **Catchment:** ~2,766 km²
* **Coverage:** 2 Districts (**Ratnapura**, **Kalutara**), 20 Local Authorities (MCs, UCs, PSs), and 138 Flood-Prone GN Zones.

| Station ID | River / Tributary | Station Name | Coordinates (`Lat, Lon`) | Alert (`m`) | Minor (`m`) | Major (`m`) | Critical (`m`) |
|---:|---|---|---|---:|---:|---:|---:|
| `8` | Maguru Ganga | Magura (Maguru Ganga) | `6.5136000, 80.2433000` | `4.00` | `6.00` | `7.50` | `9.00` |
| `9` | Kuda Ganga | Kalawellawa / Millakanda (Kuda Ganga) | `6.6322000, 80.1897000` | `5.00` | `6.50` | `8.00` | `9.50` |
| `10` | Kalu Ganga | Rathnapura (Kalu Ganga) | `6.6787000, 80.3972000` | `5.20` | `7.50` | `9.50` | `11.00` |
| `11` | Kalu Ganga | Ellagawa (Kalu Ganga) | `6.7319000, 80.2100000` | `10.00` | `10.70` | `12.20` | `14.00` |
| `12` | Kalu Ganga | Putupaula (Kalu Ganga) | `6.6017000, 80.0572000` | `3.00` | `4.00` | `5.00` | `6.50` |

---

## 4. Machine Learning Pipeline Specification

* **Model Architecture:** `XGBRegressor` (`n_estimators=600`, `max_depth=6`, `learning_rate=0.03`, `subsample=0.8`, `colsample_bytree=0.8`).
* **Granularity:** 28 independent models (`7 stations × 4 forecast horizons`: Day `+1`, Day `+2`, Day `+3`, Day `+4`) stored in `ml/models/{station}_day{1..4}_model.pkl`.
* **18 Input Features per Inference Step:**
  1. Instantaneous kinematics: `current_level_m`, `previous_level_m`, `water_change`, `water_acceleration`
  2. Precipitation accumulation: `rainfall_mm` (projected daily rainfall), `rain_sum_24h`, `rain_sum_48h`, `rain_sum_72h`
  3. Autoregressive water-level lags: `level_lag_1`, `level_lag_2`, `level_lag_3`, `level_lag_4`
  4. Autoregressive rainfall lags: `rain_lag_1`, `rain_lag_2`, `rain_lag_3`, `rain_lag_4`
  5. Rolling statistics: `level_roll_mean_3`, `level_roll_std_3`

---

## 5. REST API Reference (`backend/app/api/routes.py`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Service & Cloud Firestore connectivity check |
| `GET` | `/api/rivers` | List active rivers from Firestore `rivers` collection |
| `GET` | `/api/landing?river=kelani` | Basin splash-screen current/previous level & 24h forecast |
| `GET` | `/api/locations?river=kelani` | Administrative hierarchy (`district`, `local_authority`, `gn_zone`, `station_id`) |
| `GET` | `/api/stations?river=kelani` | River stations with flood thresholds and latest gauge reading |
| `GET` | `/api/zone-data?gn_zone=...&river=kelani` | Station telemetry + 4-day forecast for a specific GN division |
| `GET` | `/api/station-history?station_id=N` | 7-day water-level time series for a station |
| `GET` | `/api/analytics-series?range=24h&station_id=N` | Station chart series (`24h`, `4d`, `7d`, `30d`) |
| `GET` | `/api/historical-matrix?range=24h&river=kelani` | Multi-station raw/hourly/daily aggregated telemetry (`6h`..`1y`) |
| `GET` | `/api/predictions?river=kelani` | All station telemetry + latest 4-day XGBoost inundation forecasts |
| `POST` | `/api/predictions/run` | Execute 28 XGBoost `.pkl` models live and persist updated forecasts |
| `POST` | `/api/readings` | Ingest new IoT sensor reading and auto-classify flood severity |
| `GET` / `POST` | `/api/auth` | Subscriber session & profile lifecycle (`register`, `login`, `update`, `delete`, `logout`) |
| `GET` / `POST` | `/api/admin/*` | Admin login, KPIs, `rivers` creation, subscriber CRUD, and SMTP broadcasts |
