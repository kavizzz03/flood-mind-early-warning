# 🌊 FloodMind

**Automated Flood Detection & AI-Driven Early Warning System for Sri Lanka's Main Rivers**

[![Event](https://img.shields.io/badge/Event-DevFest%20AI%20Kasthiram%202026-4285F4?style=for-the-badge&logo=google)](https://hack.devfest.lk/challenge/)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2016%20%7C%20TypeScript-000000?style=for-the-badge&logo=nextdotjs)](./frontend)
[![Backend](https://img.shields.io/badge/Backend-Python%20%7C%20FastAPI-009688?style=for-the-badge&logo=fastapi)](./backend)
[![Database](https://img.shields.io/badge/Database-Firebase%20Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](./backend/app/repositories/firestore_repo.py)
[![ML](https://img.shields.io/badge/AI%20%2F%20ML-XGBoost%204--Day%20Forecast-06B6D4?style=for-the-badge)](./ml)
[![License](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](./LICENSE)

> **FloodMind** is an end-to-end hydrological telemetry, 4-day machine-learning flood prediction, and automated community early warning platform engineered specifically for **Sri Lanka's main river basins**. Built by **Team Fable Four** for **[DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/)** *(DevFest Sri Lanka — Build something real with Google AI)*.

---

## 🏆 Team Fable Four — DevFest AI Kasthiram 2026

| Role & Contribution | Team Member |
|---|---|
| **Team Fable Four** | **Kavindu Bogahawatte** |
| **Team Fable Four** | **Sachini Kavindya** |
| **Team Fable Four** | **Ridmi Van Cuylenburg** |
| **Team Fable Four** | **Dineth Nethsara** |

* **Challenge Portal**: [DevFest AI Kasthiram 2026 — hack.devfest.lk/challenge](https://hack.devfest.lk/challenge/)

---

## 🌟 Key Capabilities

* **📡 Automated Real-Time Flood Detection**: Continuously ingests ultrasonic river-depth readings (`cm` → `m`), rainfall (`mm`), temperature (`°C`), and humidity (`%`) from Arduino sensor nodes and classifies gauges into *Normal*, *Minor Flood*, *Major Flood*, and *Critical Flood* states automatically.
* **🧠 4-Day Multi-Horizon AI Forecasting**: Runs **28 dedicated XGBoost models** (`7 gauging stations × Days +1 to +4`) over **18 engineered hydrological & meteorological features** (water velocity, acceleration, 4-step level/rainfall lags, rolling means, and Open-Meteo precipitation forecasts).
* **🧭 Dynamic Regional Station Targeting**: Driven dynamically by the Firestore `rivers` collection — citizens select **River → District → Local Authority → GN Zone** to view **strictly their local gauging station's** live water level, safety thresholds, Google Maps pin, 4-day forecast, and 7-day trend.
* **🌐 Trilingual Citizen Accessibility**: Supports **English**, **සිංහල (Sinhala)**, and **தமிழ் (Tamil)** onboarding flows with one-click subscriber registration (`947XXXXXXXX`) and automated ward-level alert profiles.
* **🛡️ Admin Command Center (`/admin`)**: Real-time basin KPIs, dynamic multi-river onboarding (`rivers` table), subscriber directory CRUD, and targeted HTML emergency email broadcasts via Python `smtplib`.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Edge["IoT & Weather Inputs"]
        INO["Arduino Ultrasonic Node\n(iot/flood_monitor.ino)"]
        METEO["Open-Meteo Weather API\n(4-Day Precipitation)"]
    end

    subgraph API["Python FastAPI Backend (:8000)"]
        ROUTES["REST Router (/api/*)"]
        ML["XGBoost Forecast Engine\n(28 Station-Day .pkl Models)"]
        MAIL["Automated SMTP Dispatcher"]
        REPO["Firestore Repository"]
    end

    subgraph Cloud["Google Firebase"]
        FS[("Cloud Firestore\n(rivers, stations, zones,\nlogs, predictions, users)")]
    end

    subgraph Web["Next.js 16 Platform (:3000)"]
        PORTAL["Citizen Hub & Analytics"]
        ADMIN["Admin Command Center"]
    end

    INO -->|"POST /api/readings"| ROUTES
    METEO --> ML
    PORTAL <-->|"/api/*"| ROUTES
    ADMIN <-->|"/api/admin/*"| ROUTES
    ROUTES --> REPO
    ROUTES --> ML
    ROUTES --> MAIL
    ML --> REPO
    REPO <--> FS
```

---

## 📚 Official Documentation (`documentation/`)

Detailed project reports, architecture diagrams, user manuals, and QA test matrices are organized in the **[`documentation/`](./documentation)** folder:

| Document | Contents |
|---|---|
| **[Project Proposal](./documentation/Project_Proposal.md)** | Executive summary, Sri Lanka flood problem statement, objectives, innovations, beneficiaries, and roadmap |
| **[System Architecture & Data Model](./documentation/System_Architecture_and_Data_Model.md)** | Mermaid architecture & ER diagrams, Cloud Firestore collections, station thresholds, 18-feature ML spec, and REST API contract |
| **[User & Administrator Manual](./documentation/User_Manual.md)** | Setup guide, citizen regional targeting walkthrough, subscriber alerts, analysis tools, and Admin Command Center guide |
| **[Test Cases & QA Report](./documentation/Test_Cases_and_QA_Report.md)** | Test strategy, `TC-001`–`TC-015` test matrix, and verified `100% PASS` execution results |

---

## 📁 Repository Structure

```text
flood-mind-early-warning/
├── backend/                     # Python FastAPI + Firebase Cloud Firestore API
│   ├── app/
│   │   ├── api/                 # REST endpoints (/api/*)
│   │   ├── core/                # Config, Firebase Admin SDK, Bcrypt & Signed Cookies
│   │   ├── models/              # Pydantic v2 request/response schemas
│   │   ├── repositories/        # Cloud Firestore & PostgreSQL repositories
│   │   └── main.py              # FastAPI entrypoint
│   ├── scripts/                 # Firestore & PostgreSQL data migration utilities
│   ├── tests/                   # Pytest backend, security, migration, & ML test suite
│   ├── .env.example             # Environment configuration template
│   └── requirements.txt
├── frontend/                    # Next.js 16 Web Platform (App Router, TypeScript, Tailwind v4)
│   ├── app/                     # /, /splash, /dashboard, /predictions, /historical, /analytics, /water-monitor, /admin
│   ├── components/              # AlertModal, AuthPanel, Footer, Particles, ZoneSelects
│   ├── lib/                     # Typed API client & Chart.js configuration
│   └── tests/                   # Automated frontend unit tests
├── ml/                          # Machine Learning Pipeline, Models, & Datasets
│   ├── models/                  # 28 station-specific XGBoost .pkl models (Days 1–4 × 7 stations)
│   ├── datasets/                # Historical hydrological & flood datasets (.csv / .json)
│   ├── outputs/                 # Generated forecast JSON summaries
│   └── pipeline/                # Feature engineering, training, & accuracy backtesting scripts
├── iot/                         # Hardware Sensor Node Firmware & Serial Bridge
│   ├── flood_monitor.ino        # Ultrasonic & weather telemetry Arduino sketch
│   ├── arduino_test.ino
│   └── serial_bridge.py         # Serial-to-API telemetry gateway
├── database/                    # Seed Data & Relational Schemas
├── documentation/               # Proposal, Architecture, User Manual, & Test Report
├── scripts/
│   └── dev.py                   # Unified single-command launcher (Backend + Frontend)
├── .gitattributes               # GitHub Linguist language classification rules
├── package.json                 # Root npm scripts (dev, test, migrate:firestore)
└── LICENSE                      # MIT License — Team Fable Four (DevFest AI Kasthiram 2026)
```

---

## 🚀 Quick Start (Run Full Stack in One Command)

### 1. Initial Setup
1. Place your Firebase Admin service account key at `backend/serviceAccountKey.json` and create `backend/.env` from `backend/.env.example` (`DB_BACKEND=firebase`, `FIREBASE_DATABASE_ID=default`).
2. Install Python and Node.js dependencies:
   ```powershell
   pip install -r backend/requirements.txt
   cd frontend && npm install && cd ..
   ```
3. *(Optional)* Seed Cloud Firestore from the dataset dump:
   ```powershell
   npm run migrate:firestore
   ```

### 2. Start Backend + Frontend Together
From the repository root, run **one command**:
```powershell
npm run dev
```
*(Or `python scripts/dev.py`)*

* **Web Application (Next.js 16)**: http://localhost:3000
* **Backend REST API (FastAPI)**: http://127.0.0.1:8000 *(Swagger Docs: http://127.0.0.1:8000/docs)*

---

## 🖥️ Application Modules

| Module | Route | Purpose |
|---|---|---|
| **Trilingual River Hub** | `/` | English / Sinhala / Tamil selector populated from Firestore `rivers` |
| **Basin Splash** | `/splash` | Live basin depth & 24h precipitation intro |
| **Regional Dashboard** | `/dashboard` | **River → District → Local Authority → GN Zone** station gauge, map, & alerts |
| **4-Day AI Predictions** | `/predictions` | Station-by-station XGBoost Day `+1..+4` forecasts & live ML runner |
| **Historical Matrix** | `/historical` | Multi-station depth, rainfall, & humidity timelines (`6h` to `1y`) |
| **Station Analytics** | `/analytics` | Threshold hydrographs + live Open-Meteo 4-day outlook |
| **Live Water Monitor** | `/water-monitor` | Auto-refreshing 30s real-time gauge status grid |
| **Admin Command Center** | `/admin` | Basin KPIs, `rivers` management, subscriber CRUD, & email broadcasts |

---

## 🧪 Automated Testing (`100% Pass`)

Run all backend, ML model inference, migration parser, and frontend unit tests with a single command:
```powershell
npm test
```
* **Backend & ML Suite (`pytest`)**: `11/11 passed` *(API routes, `$2y$` bcrypt & token isolation, SQL parser, 28 XGBoost `.pkl` models)*
* **Frontend Unit Suite (`node --test`)**: `2/2 passed` *(Flood severity classification & cascading regional hierarchy)*
* **TypeScript Compiler (`npx tsc --noEmit`)**: `0 errors`

---

## 📄 License

Distributed under the **[MIT License](./LICENSE)**.  
**Copyright © 2026 Team Fable Four** — *Kavindu Bogahawatte, Sachini Kavindya, Ridmi Van Cuylenburg, and Dineth Nethsara* (**DevFest AI Kasthiram 2026**).
