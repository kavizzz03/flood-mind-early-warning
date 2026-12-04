# 🌊 FloodMind — Sri Lanka Multi-Basin Flood Early Warning Platform

**Automated Hydrological Telemetry, 4-Day XGBoost Flood Forecasting & Trilingual Community Early Warning System**

[![Event](https://img.shields.io/badge/Event-DevFest%20AI%20Kasthiram%202026-4285F4?style=for-the-badge&logo=google)](https://hack.devfest.lk/challenge/)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2016%20%7C%20TypeScript-000000?style=for-the-badge&logo=nextdotjs)](./frontend)
[![Backend](https://img.shields.io/badge/Backend-Python%20%7C%20FastAPI-009688?style=for-the-badge&logo=fastapi)](./backend)
[![Database](https://img.shields.io/badge/Database-Firebase%20Firestore%20%26%20Auth-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](./backend/app/repositories/firestore_repo.py)
[![ML](https://img.shields.io/badge/AI%20%2F%20ML-84%20XGBoost%20Models%20(90.79%25)-06B6D4?style=for-the-badge)](./ml)
[![Docker](https://img.shields.io/badge/Docker-Compose%20Ready-2496ED?style=for-the-badge&logo=docker)](./docker-compose.yml)
[![License](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](./LICENSE)

> **FloodMind** is an end-to-end hydrological telemetry, 4-day machine-learning flood prediction, and automated community early warning platform engineered for **Sri Lanka's major river basins**. Built by **Team Fable Four** for **[DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/)** *(DevFest Sri Lanka — Build something real with Google AI)*.

---

## 🏆 Team Fable Four — DevFest AI Kasthiram 2026

| Team Member | Role & Focus |
|---|---|
| **Kavindu Bogahawatte** | Full-Stack Architecture, ML Pipeline & Firebase Integration |
| **Sachini Kavindya** | Hydrological Data Engineering & Basin Mapping |
| **Ridmi Van Cuylenburg** | Frontend Experience, Trilingual UX & Analytics |
| **Dineth Nethsara** | IoT Telemetry, Alert Systems & Quality Assurance |

* **Challenge Portal**: [DevFest AI Kasthiram 2026 — hack.devfest.lk/challenge](https://hack.devfest.lk/challenge/)

---

## 📊 Multi-Basin Coverage & Live Scale

| River Basin | Basin Code | Gauging Stations | GN Zones Covered | ML Models (4-Day) | Validation Accuracy |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Kelani Ganga** | `RB 01` | `7` *(Nagalagam Street, Hanwella, Glencourse, Kithulgala, Holombuwa, Deraniyagala, Norwood)* | `67` | `28` | `86.28%` |
| **Kalu Ganga** | `RB 03` | `5` *(Magura, Kalawellawa/Millakanda, Rathnapura, Ellagawa, Putupaula)* | `138` | `20` | `88.57%` |
| **Nilwala Ganga** | `RB 12` | `4` *(Thalgahagoda, Panadugama, Pitabeddara, Urawa)* | `108` | `16` | `94.25%` |
| **Mahaweli Ganga** | `RB 60` | `5` *(Nawalapitiya, Peradeniya, Thaldena, Weraganthota, Manampitiya)* | `145` | `20` | `96.55%` |
| **Total Platform** | **4 Basins** | **21 Stations** | **458 GN Zones** | **84 XGBoost Models** | **90.79%** |

---

## 🌟 Key Capabilities

* **📡 Automated Real-Time Flood Detection**: Ingests ultrasonic river-depth readings (`cm` → `m`), rainfall (`mm`), temperature (`°C`), and humidity (`%`) from IoT nodes and official Department of Irrigation bulletins, classifying stations into *Normal*, *Alert*, *Minor Flood*, *Major Flood*, and *Critical Flood*.
* **🧠 84-Model 4-Day AI Forecasting (`+24h` to `+96h`)**: Dedicated **XGBoost** regression models (`21 stations × Days +1..+4`) trained on **18 engineered hydrological features** (water velocity, acceleration, 4-step level/rainfall lags, rolling statistics) with **negative-datum support** for gauges operating below zero datum (e.g., *Weraganthota* at `99.13%` Day 1 accuracy) and an `Asia/Colombo` **Auto-Scheduler** (`1h`–`1w`).
* **🧭 Dynamic Regional Station Targeting**: Citizens select **River → District → Local Authority → GN Zone** to resolve **strictly their local gauging station's** live water level, safety thresholds, Google Maps pin, 4-day forecast, and historical trend.
* **🌐 Trilingual Accessibility & Google Sign-In**: Full **English**, **සිංහල (Sinhala)**, and **தமிழ் (Tamil)** UI, localized SMS/Email alert templates, and **Firebase Google Sign-In** alongside `947XXXXXXXX` mobile registration.
* **✉️ Official Anti-Spam Mail & Auth Control Center**:
  * **Dual-MIME (`text/plain` + `text/html`)** SMTP delivery with RFC `Message-ID`, `Date`, `Reply-To`, and `X-Mailer` headers over STARTTLS (`587`) or SSL (`465`).
  * **Automated Flood Alert Mail System** (`/api/admin/alerts/dispatch`) matching alerted stations to affected GN-zone subscribers.
  * **Unified Firebase Auth + Firestore Mail Directory** (`/api/admin/mail-recipients`) with search, area-wise filters, multi-select checkboxes, Quick Mail popup composer, and Firebase Auth verification/password-reset/enable/disable controls.
* **🛡️ Modern Admin Command Center (`/admin`)**: Frosted river-hero login, fixed non-scrolling collapsible sidebar with **FloodMind Dev Team** footer, hydrological navy sticky top header, live ML accuracy & MAE/RMSE charts, river/station onboarding, and translation feedback moderation.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Edge["IoT, Bulletins & Weather"]
        INO["Arduino Ultrasonic Node\n(iot/flood_monitor.ino)"]
        METEO["Open-Meteo Weather API\n(4-Day Precipitation)"]
    end

    subgraph API["Python FastAPI Backend (:8000)"]
        ROUTES["REST Router (/api/*)"]
        ML["XGBoost Forecast Engine\n(84 Station-Day .pkl Models)"]
        MAIL["Official Anti-Spam Mailer\n(Dual-MIME + Auth Controls)"]
        REPO["Firestore Repository"]
    end

    subgraph Cloud["Google Firebase"]
        FS[("Cloud Firestore\n(rivers, stations, zones,\nlogs, predictions, users)")]
        AUTH["Firebase Authentication\n(Google Sign-In & Users)"]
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
    ROUTES <--> AUTH
    ML --> REPO
    REPO <--> FS
```

---

## 📚 Official Documentation (`documentation/`)

| Document | Contents |
|---|---|
| **[Project Proposal](./documentation/Project_Proposal.md)** | Executive summary, Sri Lanka multi-basin problem statement, 4-basin scope, innovations, and Google Weather API roadmap |
| **[System Architecture & Data Model](./documentation/System_Architecture_and_Data_Model.md)** | Mermaid architecture & ER diagrams, Cloud Firestore collections, station thresholds, 18-feature ML spec, and REST API contract |
| **[User & Administrator Manual](./documentation/User_Manual.md)** | Local & Docker setup, citizen regional targeting walkthrough, Google Sign-In, and 6-module Admin Command Center guide |
| **[Test Cases & QA Report](./documentation/Test_Cases_and_QA_Report.md)** | Full QA strategy, `TC-001`–`TC-020` test matrix, and verified `100% PASS` execution results |

---

## 📁 Repository Structure

```text
flood-mind-early-warning/
├── backend/                     # Python FastAPI + Firebase Cloud Firestore & Auth API
│   ├── app/
│   │   ├── api/                 # REST endpoints (/api/*, /api/admin/*)
│   │   ├── core/                # Config, Firebase Admin, Anti-Spam Mailer, Security, i18n Alerts
│   │   ├── models/              # Pydantic v2 request/response schemas
│   │   ├── repositories/        # Cloud Firestore & PostgreSQL repositories
│   │   └── main.py              # FastAPI entrypoint
│   ├── scripts/                 # Firestore & PostgreSQL data migration utilities
│   ├── tests/                   # Pytest backend, security, migration, mail & ML test suite
│   ├── Dockerfile               # Backend production container
│   ├── .env.example             # Environment configuration template
│   └── requirements.txt
├── frontend/                    # Next.js 16 Web Platform (App Router, TypeScript, Tailwind v4)
│   ├── app/                     # /, /splash, /dashboard, /predictions, /historical, /analytics, /water-monitor, /admin
│   ├── components/              # AlertModal, AuthPanel, Footer, GNZoneMap, ZoneSelects, etc.
│   ├── lib/                     # Typed API client, rivers metadata & Chart.js configuration
│   ├── tests/                   # Automated frontend unit tests
│   └── Dockerfile               # Multi-stage Next.js production container
├── ml/                          # Machine Learning Pipeline, Models, & Datasets
│   ├── models/                  # 84 station-specific XGBoost .pkl models + model_metrics.json
│   ├── datasets/                # Kelani, Kalu, Nilwala & Mahaweli historical CSV datasets
│   └── pipeline/                # Feature engineering, training, & accuracy evaluation scripts
├── iot/                         # Hardware Sensor Node Firmware & Serial Bridge
├── database/                    # SQL seed dump (4 rivers, 21 stations, 458 GN zones, 286 logs)
├── documentation/               # Proposal, Architecture, User Manual, & Test Report
├── docker-compose.yml           # Full-stack Docker Compose orchestration
├── package.json                 # Root npm scripts (dev, test, migrate:firestore)
└── LICENSE                      # MIT License — Team Fable Four (DevFest AI Kasthiram 2026)
```

---

## 🚀 Quick Start

### Option A: Local Development (Single Command)
1. Place your Firebase Admin key at `backend/serviceAccountKey.json` and create `backend/.env` from `backend/.env.example` (`DB_BACKEND=firebase`, `FIREBASE_DATABASE_ID=default`, plus `SMTP_USER` and `SMTP_PASSWORD` Gmail App Password for live emails).
2. Install dependencies:
   ```powershell
   pip install -r backend/requirements.txt
   cd frontend; npm install; cd ..
   ```
3. *(Optional)* Seed Cloud Firestore:
   ```powershell
   npm run migrate:firestore
   ```
4. Launch both Backend (`8000`) and Frontend (`3000`):
   ```powershell
   npm run dev
   ```

### Option B: Docker Compose
Ensure `backend/.env` and `backend/serviceAccountKey.json` exist, then run:
```powershell
docker compose up --build
```
* **Web Application (Next.js 16)**: http://localhost:3000
* **Backend REST API (FastAPI)**: http://127.0.0.1:8000 *(Swagger Docs: http://127.0.0.1:8000/docs)*

---

## 🧪 Automated Testing (`100% Pass`)

```powershell
python -m pytest backend/tests -v
node --test frontend/tests/alert_and_zone.test.mjs
cd frontend; npx next typegen; npx tsc --noEmit --typeRoots ./node_modules/@types
```
* **Backend & ML Suite (`pytest`)**: `25/25 passed` *(API routes, `$2y$` bcrypt & token isolation, SQL migration, 84 XGBoost `.pkl` models, Anti-Spam & Auth Mail endpoints)*
* **Frontend Unit Suite (`node --test`)**: `3/3 passed` *(Flood severity classification, cascading regional hierarchy, accuracy & scheduler bounds)*
* **TypeScript Compiler (`tsc --noEmit`)**: `0 errors`

---

## 📄 License

Distributed under the **[MIT License](./LICENSE)**.  
**Copyright © 2026 Team Fable Four** — *Kavindu Bogahawatte, Sachini Kavindya, Ridmi Van Cuylenburg, and Dineth Nethsara* (**DevFest AI Kasthiram 2026**).
