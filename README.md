# 🌊 FloodMind

> **Automated Flood Detection & Early Warning System for Sri Lanka's Main Rivers**
> Specifically engineered to monitor Sri Lanka's major river basins in real time, forecast 4-day inundation risks using AI/ML models, and dispatch automated ward-level early warnings to communities before danger strikes.

Built for **[DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/)** *(DevFest Sri Lanka — Build something real with Google AI)* by **Team Fable Four**.

---

## 🏆 Event & Team Attribution

* **Event**: [DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/) *(DevFest Sri Lanka Official Google AI Buildathon)*
* **Team Name**: **Team Fable Four**
* **Team Members**:
  * **Kavindu Bogahawatte**
  * **Sachini Kavindya**
  * **Ridmi Van Cuylenburg**
  * **Dineth Nethsara**

---

## 🎯 Core Mission

**FloodMind** is designed specifically for **Sri Lanka's main rivers** to deliver:
1. **Automated Flood Detection**: Continuous ingestion of ultrasonic gauge heights, precipitation, temperature, and humidity across river gauging stations, automatically classifying Normal, Minor, Major, and Critical flood states.
2. **AI-Driven 4-Day Forecasting**: Multi-horizon machine learning models predicting water-level trajectories 1 to 4 days ahead alongside meteorological precipitation forecasts.
3. **Automated Regional Early Warnings**: Dynamic **River → District → Local Authority → GN Zone** targeting that maps subscribers directly to their nearest gauging station and triggers automated community alerts.

---

## 📁 Project Structure

```text
floodmind/
├── backend/                     # Python FastAPI + Firebase Cloud Firestore API
│   ├── app/
│   │   ├── api/                 # REST endpoints (/api/*)
│   │   ├── core/                # Settings, Firebase Admin SDK, Bcrypt & Signed Sessions
│   │   ├── models/              # Pydantic v2 request/response schemas
│   │   ├── repositories/        # Cloud Firestore & PostgreSQL repositories
│   │   └── main.py              # FastAPI entrypoint
│   ├── scripts/                 # Firestore & PostgreSQL data migration scripts
│   ├── tests/                   # Pytest automated backend & ML test suite
│   ├── .env.example             # Environment variable template
│   └── requirements.txt
├── frontend/                    # Next.js 16 Web Platform (App Router, TypeScript, Tailwind v4)
│   ├── app/                     # /, /splash, /dashboard, /predictions, /historical, /analytics, /water-monitor, /admin
│   ├── components/              # AlertModal, AuthPanel, Footer, Particles, ZoneSelects
│   ├── lib/                     # Typed API client & Chart.js setup
│   └── tests/                   # Automated frontend unit tests
├── ml/                          # Machine Learning Pipeline, Models, & Datasets
│   ├── models/                  # 28 station-specific XGBoost .pkl models (Days 1–4 × 7 stations)
│   ├── datasets/                # Historical river basin & flood datasets (.csv / .json)
│   ├── outputs/                 # Generated forecast JSON summaries
│   └── pipeline/                # Feature engineering, training, & accuracy backtesting scripts
├── iot/                         # Hardware Sensor Node Firmware & Serial Bridge
│   ├── flood_monitor.ino        # Ultrasonic & weather telemetry Arduino sketch
│   ├── arduino_test.ino
│   └── serial_bridge.py         # Serial-to-API telemetry gateway
├── database/                    # Seed Data & Relational Schemas
│   ├── floodmind_kelani_latest.sql
│   └── floodmind_kelani_postgres_schema.sql
├── scripts/
│   └── dev.py                   # Unified single-command launcher (Backend + Frontend)
├── package.json                 # Root npm scripts (dev, test, migrate)
└── LICENSE                      # MIT License — Team Fable Four (DevFest AI Kasthiram 2026)
```

---

## 🚀 Quick Start (Single Command)

### 1. Prerequisites & First-Time Setup
1. Place your Firebase Admin service account JSON at `backend/serviceAccountKey.json` and copy `backend/.env.example` to `backend/.env` (`DB_BACKEND=firebase`, `FIREBASE_DATABASE_ID=default`).
2. Install backend & frontend dependencies once:
   ```powershell
   pip install -r backend/requirements.txt
   cd frontend && npm install && cd ..
   ```
3. *(Optional)* Seed / refresh Cloud Firestore from the dataset dump:
   ```powershell
   npm run migrate:firestore
   ```

### 2. Run Both Python Backend & Next.js Frontend Together
From the project root, run **one command**:
```powershell
npm run dev
```
*(Or equivalently: `python scripts/dev.py`)*

This launches both servers concurrently:
* **Python FastAPI + Firestore API**: http://127.0.0.1:8000 *(Swagger UI: http://127.0.0.1:8000/docs)*
* **Next.js 16 Frontend**: http://localhost:3000

---

## 🧭 Regional Targeting Flow & Application Pages

1. **River Selection (`/`)**: Dynamically populated from the Firestore `rivers` collection (expandable across Sri Lanka's main rivers via the Admin Command Center).
2. **Regional Station Targeting (`/dashboard`)**: Cascading **River → District → Local Authority → GN Zone** selectors resolve the exact gauging station serving the user's region and display **strictly that station's** live water level, safety thresholds, map coordinates, 4-day forecast, and 7-day trend.

| Page | URL | Description |
|---|---|---|
| Home | `http://localhost:3000/` | Trilingual Sri Lanka river selector driven by Firestore `rivers` |
| Splash | `http://localhost:3000/splash` | Live river basin telemetry intro |
| Main Dashboard | `http://localhost:3000/dashboard` | Regional **River → District → Local Authority → GN Zone** station dashboard |
| 4-Day ML Predictions | `http://localhost:3000/predictions` | AI/XGBoost Day +1..+4 water-level & rainfall predictions |
| Historical Matrix | `http://localhost:3000/historical` | Multi-station historical hydrographs (`6h` to `1y`) |
| Station Analytics | `http://localhost:3000/analytics` | Per-station threshold curves + Open-Meteo 4-day outlook |
| Live Water Monitor | `http://localhost:3000/water-monitor` | Auto-refreshing 30s live gauge grid |
| Admin Command Center | `http://localhost:3000/admin` | Station KPIs, `rivers` management, subscriber CRUD, & automated email broadcasts |

---

## 🧪 Running Automated Tests

Run the full backend, ML model, SQL migration, and frontend test suites with one command:
```powershell
npm test
```
Or run individually:
```powershell
npm run test:backend    # Pytest suite (API, security, SQL parser, XGBoost .pkl models)
npm run test:frontend   # Node test runner (flood alert thresholds & cascading zone selectors)
```

---

## 🛠️ Tech Stack
* **Frontend**: Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Chart.js
* **Backend**: Python 3 · FastAPI · Uvicorn · Pydantic v2 · Bcrypt · ItsDangerous
* **Cloud & Database**: Google Firebase Cloud Firestore *(with optional PostgreSQL repository support)*
* **AI / ML & IoT**: XGBoost · scikit-learn · Pandas · Open-Meteo API · Arduino Ultrasonic Sensors

---

## 📄 License
Licensed under the [MIT License](LICENSE) — **Copyright © 2026 Team Fable Four** (*Kavindu Bogahawatte, Sachini Kavindya, Ridmi Van Cuylenburg, and Dineth Nethsara*), created for **DevFest AI Kasthiram 2026**.
