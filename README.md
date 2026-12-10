# 🌊 FloodMind — Sri Lanka Multi-Basin Flood & Landslide Early Warning Platform

**Automated Hydrological Telemetry, 4-Day Basin-Routed XGBoost Flood Forecasting, DMC/NBRO Landslide Early Warning, IoT Sensor Hub & Trilingual Community Alert System**

[![Event](https://img.shields.io/badge/Event-DevFest%20AI%20Kasthiram%202026-4285F4?style=for-the-badge&logo=google)](https://hack.devfest.lk/challenge/)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2016%20%7C%20TypeScript-000000?style=for-the-badge&logo=nextdotjs)](./frontend)
[![Backend](https://img.shields.io/badge/Backend-Python%20%7C%20FastAPI-009688?style=for-the-badge&logo=fastapi)](./backend)
[![Database](https://img.shields.io/badge/Database-Firebase%20Firestore%20%26%20Auth-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](./backend/app/repositories/firestore_repo.py)
[![ML](https://img.shields.io/badge/AI%20%2F%20ML-84%20XGBoost%20Models%20(94.99%25)-06B6D4?style=for-the-badge)](./ml)
[![Landslide](https://img.shields.io/badge/Landslide%20EW-DMC%20%2F%20NBRO%20Auto--Sync-D97706?style=for-the-badge)](./backend/app/core/landslide_service.py)
[![Tests](https://img.shields.io/badge/Pytest-43%20Passing-10B981?style=for-the-badge&logo=pytest&logoColor=white)](./backend/tests)
[![Docker](https://img.shields.io/badge/Docker%20%26%20Render-Ready-2496ED?style=for-the-badge&logo=docker)](./docker-compose.yml)
[![License](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](./LICENSE)

> **FloodMind** is an end-to-end hydrological telemetry, 4-day machine-learning flood prediction, **DMC / NBRO landslide early warning**, IoT hardware integration, and trilingual (**English / Sinhala / Tamil**) community alerting platform engineered for **Sri Lanka's major river basins and hill-country districts**. Built by **Team Fable Four** for **[DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/)** *(DevFest Sri Lanka — Build something real with Google AI)*.

---

## 📱 Platform Screenshots

*Live mobile & responsive trilingual interface (shown in Sinhala locale with live Mahaweli & islandwide DMC/NBRO telemetry, Esri satellite basin layers, 4-day XGBoost forecasts, and 117 Emergency Hotline access).*

<table>
  <tr>
    <td align="center" width="33%">
      <img src="./documentation/screenshots/01-home-basin-selector.jpg" alt="FloodMind Trilingual Home & Basin Selector" width="250" /><br />
      <b>1. Trilingual Home & Basin Selector</b><br />
      <sub>Instant selection across Kelani, Kalu, Nilwala & Mahaweli basins with 117 emergency shortcut.</sub>
    </td>
    <td align="center" width="33%">
      <img src="./documentation/screenshots/02-live-citizen-dashboard.jpg" alt="Live Citizen Dashboard & Upstream Flood Alert" width="250" /><br />
      <b>2. Live Citizen Dashboard</b><br />
      <sub>Upstream minor-flood banner (Manampitiya), live depth, rainfall, temperature & wind KPIs.</sub>
    </td>
    <td align="center" width="33%">
      <img src="./documentation/screenshots/03-satellite-basin-map.jpg" alt="Interactive Satellite River Basin Map" width="250" /><br />
      <b>3. Interactive Satellite Basin Map</b><br />
      <sub>Esri satellite + Leaflet basin boundaries, tributaries & rising/falling station trend pins.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="./documentation/screenshots/04-ml-4day-forecast.jpg" alt="4-Day XGBoost Flood Forecast Chart" width="250" /><br />
      <b>4. 4-Day XGBoost ML Forecast</b><br />
      <sub>Measured vs. predicted river depth against Minor, Major & Critical flood thresholds.</sub>
    </td>
    <td align="center" width="33%">
      <img src="./documentation/screenshots/05-historical-analytics.jpg" alt="7-Day Historical Water Level & Rainfall Analytics" width="250" /><br />
      <b>5. Historical Telemetry & Analytics</b><br />
      <sub>Real-DB 7-day water level trends and rainfall charts across all 9 time ranges (6h–1y).</sub>
    </td>
    <td align="center" width="33%">
      <img src="./documentation/screenshots/06-nbro-landslide-map.jpg" alt="NBRO DMC Landslide Risk Map" width="250" /><br />
      <b>6. NBRO / DMC Landslide Risk Map</b><br />
      <sub>Islandwide district boundaries with Level 3 (Red), Level 2 (Amber) & Level 1 (Yellow) alerts.</sub>
    </td>
  </tr>
</table>

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Sources["Data Sources & Ingestion"]
        IOT["IoT River Gauges\n(ESP32 / Arduino / Radar / Ultrasonic)"]
        DOI["Dept. of Irrigation & DMC\nHydrological PDF Bulletins"]
        DMC["DMC / NBRO\nLandslide PDF Bulletins"]
        WX["Weather Providers\n(Open-Meteo / Google Weather)"]
    end

    subgraph Backend["FastAPI Backend (Python 3.12+)"]
        API["REST API & Scheduler\n(Asia/Colombo · 6h Admin Auth)"]
        ML["84 Basin-Routed XGBoost Models\n(42 Features · Non-Negative)"]
        PDF["DMC & NBRO PDF Scrapers\n(Dedup + Auto PDF Cleanup)"]
        MAIL["Auto Flood-Risk Alert Mailer\n(Resend / Brevo / Webhook / SMTP)"]
    end

    subgraph Storage["Data & Resilience Layer"]
        FS["Firebase Firestore\n& Firebase Auth"]
        JSON["429-Safe Local Cache,\nSQL Fallback & GeoJSON"]
    end

    subgraph Frontend["Next.js 16 Frontend (EN / SI / TA · proxy.ts)"]
        UI["Citizen Dashboard, History,\nAnalytics & Leaflet Maps"]
        FLOW["Flow AI Citizen Assistant\n(Gemini + Multilingual TTS)"]
        ADMIN["Admin Command Center (/admin)\n+ IoT Sensor Hub (Beta)"]
        PERCY["Percy Admin AI Assistant\n(Read-Only · 503 Failover)"]
    end

    IOT -->|POST /api/readings| API
    DOI --> PDF --> API
    DMC --> PDF
    WX --> API
    API <--> ML
    API <--> FS
    API <--> JSON
    ML -->|Alert/Minor/Major Risk| MAIL
    API --> MAIL
    UI <-->|/api proxy| API
    ADMIN <-->|/api proxy| API
    FLOW <-->|Gemini API| UI
    PERCY <-->|Gemini + Live Engine| ADMIN
```

---

## 📊 Multi-Basin Flood & Landslide Coverage

Verified validation metrics from [`ml/models/model_metrics.json`](./ml/models/model_metrics.json) (42 episode-clean hydrological features, strictly non-negative `>= 0.00 m` water levels across all 84 models):

| River Basin | Basin Code | Gauging Stations | GN Zones Covered | ML Models (4-Day) | Avg MAE | Avg R² | Validation Accuracy |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Kelani Ganga** | `RB 01` | `7` *(Nagalagam Street, Hanwella, Glencourse, Kithulgala, Holombuwa, Deraniyagala, Norwood)* | `67` | `28` | `0.397 m` | `+0.9112` | **`94.84%`** |
| **Kalu Ganga** | `RB 03` | `5` *(Magura, Kalawellawa/Millakanda, Rathnapura, Ellagawa, Putupaula)* | `138` | `20` | `0.506 m` | `+0.4510` | **`92.59%`** |
| **Nilwala Ganga** | `RB 12` | `4` *(Thalgahagoda, Panadugama, Pitabeddara, Urawa)* | `108` | `16` | `0.263 m` | `+0.0779` | **`95.83%`** |
| **Mahaweli Ganga** | `RB 60` | `5` *(Nawalapitiya, Peradeniya, Thaldena, Weraganthota, Manampitiya)* | `145` | `20` | `0.199 m` | `+0.2237` | **`96.93%`** |
| **Landslide EW (DMC/NBRO)** | `NBRO` | **Islandwide Districts** *(Badulla, Kalutara, Kandy, Kegalle, Kurunegala, Matale, Nuwara Eliya, Ratnapura, etc.)* | **Level 1 / 2 / 3 DSDs** | **Auto-Synced PDF Parser** | — | — | **Dedup + PDF Cleanup** |
| **Total Platform** | **4 Basins + Landslide EW** | **21 Stations + Islandwide NBRO** | **458 GN Zones** | **84 XGBoost Models** | **`0.350 m`** | **`+0.4792`** | **`94.99%`** |

---

## 🌟 Key Capabilities

* **📡 Real-Time Flood Telemetry & Automated DMC River PDF Pipeline:**
  * Continuously ingests IoT readings and official **Disaster Management Centre (DMC)** / **Department of Irrigation** river bulletins across 21 gauging stations, classifying *Normal*, *Alert*, *Minor Flood*, *Major Flood*, and *Critical Flood*.
  * Automatically parses the latest DMC river PDF, updates Firestore across all 4 basins, triggers ML forecasts, and **deletes temporary downloaded PDFs** immediately after database persistence.
* **📈 Reliable Real-DB History & Analytics Engine (`6h`–`1y`):**
  * Powers `/historical`, `/analytics`, and Dashboard `PastTrendCard` with per-station time windowing (preventing lagging stations from being dropped), Firestore duplicate-log deduplication, strictly non-negative clamping (`>= 0.00 m`), real-DB `weather_forecast_logs` temperature/humidity enrichment for DMC-only rows, and seamless multi-week gap scrolling.
* **⛰️ Automated DMC / NBRO Landslide Early Warning System:**
  * Scrapes official **DMC** Landslide EW PDF bulletins, parses **NBRO** metadata (`Message ID`, `Update`, `Validity Period`, `Special Attention Areas`) and District → Level 1 (Yellow) / Level 2 (Amber) / Level 3 (Red) DSDs with `↑`/`↓`/`*` change markers.
  * **Zero Duplicates & Auto PDF Cleanup:** Uses deterministic document IDs + `pdf_url` / `message_id` checks so reports are never stored twice, persists to Firestore + local 429-safe JSON mirror (`database/landslide_reports.json`), and deletes downloaded PDFs immediately after ingestion.
  * **Citizen Landslide View & District Alerts:** Highlights active 24-hour announcements, past warnings, Leaflet district landslide risk mapping, and a District Landslide Warning Modal when a user's selected district is affected.
* **🧠 42-Feature Basin-Routed 4-Day XGBoost Forecasting & Auto-Alerts:**
  * Dedicated **84 XGBoost models** (`21 stations × Days +1..+4`) engineered with episode-clean lags (zero cross-season leakage), travel-weighted upstream basin routing, 48-hour in-transit flood wave peaks, near-alert wave surge, baseflow recession, and adaptive `direct_level` vs. `delta_level` ensembles — achieving **`94.99%`** overall validation accuracy with strictly non-negative predictions.
  * **Automated ML Flood-Risk Alert Emails:** Optionally dispatches official localized alert emails to registered subscribers whenever predicted water levels reach *Alert*, *Minor*, *Major*, or *Critical* thresholds — with Admin **ON/OFF** and **All Rivers vs. Selected Rivers** controls on both manual runs and the `Asia/Colombo` Auto-Scheduler (`1h`–`1w`, plus `include_landslide_sync`).
* **🤖 Dual AI Assistants — Flow AI (Citizen) & Percy (Admin Command Center):**
  * **Flow AI (Citizen):** Full English, Sinhala, and Tamil interface (`next-intl`) with a Gemini-powered **Flow AI** assistant featuring grounded live river/landslide tools, structured hazard cards, and multilingual text-to-speech.
  * **Percy Operations Assistant (Admin):** Sidebar-matched Command Center drawer grounded in live telemetry across all 4 basins, NBRO landslides, ML accuracy, DMC sync, and mail status — featuring plain-English formatted answers, **5-model Gemini `503` failover + live-DB fallback**, and transparent guardrails (**Read-Only mode**, PII/secret blocking, off-topic filtering, `500`-char limit, `20 queries / 5 min`).
* **🔌 IoT Sensor Hub (`Development Beta`):**
  * Dedicated Admin sidebar module for configuring hardware river gauge nodes across all 21 stations using **ESP32** or **Arduino Uno** with **JSN-SR04T Ultrasonic**, **A02YYUW UART**, **24 GHz Radar**, or **4–20 mA Pressure** sensors.
  * Generates dynamic interactive SVG wiring diagrams, includes a live water-level scaling simulator connected to `POST /api/readings`, and provides one-click copy/download **ESP32**, **Arduino**, and **C# Gateway** firmware code.
* **✉️ Cloud-Ready Official Alert Mailer (Render Free Tier Safe):**
  * Supports **HTTPS Email Delivery on port `443`** via `RESEND_API_KEY`, `BREVO_API_KEY`, or Google Apps Script `MAIL_WEBHOOK_URL` (for platforms like Render Free Tier that block outbound SMTP), plus standard **SMTP (`587` STARTTLS → `465` SSL fallback)** with Dual-MIME (`text/plain` + `text/html`) and RFC anti-spam headers.
* **🛡️ Admin Command Center (`/admin`) & Platform Security:**
  * Animated Command Center startup health screen, automatic **6-hour Admin session expiry**, multi-hazard overview map, subscriber & Firebase Auth mail directory, landslide CRUD & DMC ingestion controls, ML calibration metrics, translation feedback moderation, and **About & Data Sources** transparency page.

---

## 🔌 Core REST API Reference

All frontend requests route through Next.js's same-origin proxy (`/api/*` -> FastAPI `:8000/api/*`) with Next.js 16 `proxy.ts` locale routing.

| Endpoint | Method | Purpose |
| :--- | :---: | :--- |
| `/api/rivers` · `/api/locations` | `GET` | Active river basins (`kelani`, `kalu`, `nilwala`, `mahaweli`) and 458 GN zone mappings |
| `/api/stations` · `/api/zone-data` | `GET` | Latest non-negative telemetry across 21 stations, flood thresholds & weather-enriched zone data |
| `/api/historical-matrix` | `GET` | Per-station historical water, rainfall, humidity & temperature across `6h`–`1y` |
| `/api/station-history` · `/api/analytics-series` | `GET` | Gap-resilient station history (`days`, `end` pagination) and analytics series |
| `/api/predictions` · `/api/predictions/accuracy` | `GET` | 4-day XGBoost water level predictions and live vs. validation accuracy report |
| `/api/predictions/run` | `POST` | Trigger 4-day ML forecast for selected/all rivers with optional auto flood-risk alert emails |
| `/api/readings` | `POST` | Ingest live IoT hardware sensor readings (ESP32 / Arduino / C# Gateway) |
| `/api/landslides` · `/api/admin/landslides/sync` | `GET` / `POST` | Public NBRO/DMC landslide bulletins and deduplicated Admin PDF scraper + cleanup |
| `/api/admin/ingest-dmc` · `/api/admin/ingest-dmc/status` | `POST` / `GET` | DMC hydrological PDF ingestion (auto-deletes PDF after DB save) and pipeline status |
| `/api/admin/ml-scheduler` · `/api/admin/mail-status` | `GET` / `PUT` | Automated ML + Landslide + Auto-Alert Email scheduler and HTTPS/SMTP mail readiness |
| `/api/admin-helpdesk` *(Next.js Route)* | `POST` | Percy Admin AI Assistant (authenticated, rate-limited, read-only, 5-model Gemini failover) |

---

## 📁 Project Structure

```text
flood-mind-early-warning/
├── frontend/
│   ├── app/[locale]/          # Citizen pages (Home, Dashboard, Historical, Analytics, Landslides, About) & Admin (/admin)
│   ├── app/api/               # Next.js API proxy, Flow AI (/api/ask-flow) & Percy Admin AI (/api/admin-helpdesk)
│   ├── components/            # Leaflet maps, PastTrendCard, AdminHelpDesk (Percy), IoTConnectionPanel, DmcIngestionAdminPanel
│   └── proxy.ts               # Next.js 16 next-intl locale router (migrated from middleware.ts)
├── backend/
│   ├── app/api/               # FastAPI routers, 6h admin session auth, subscriber auth & telemetry endpoints
│   ├── app/core/              # Firebase, HTTPS/SMTP mailer, i18n alerts, NBRO landslide parser & security
│   ├── app/repositories/      # Firestore & Postgres repos (429-safe caching, dedup, weather enrichment, ML runner)
│   ├── app/services/          # DMC hydrological PDF scraper & auto-cleanup ingestion pipeline
│   └── tests/                 # 43 automated pytest tests (API, History, ML, DMC, Landslides, Mail, Security)
├── ml/
│   ├── datasets/              # Non-negative standardized hydrological datasets (4 river basins)
│   ├── pipeline/              # clean_datasets.py & 42-feature basin-routed train_multi_river_models.py
│   └── models/                # 84 trained XGBoost models (.pkl) + model_metrics.json (94.99% accuracy)
├── iot/                       # Arduino/ESP32 ultrasonic gauge firmware & Python serial bridge
├── messages/                  # Trilingual UI translations (en.json, si.json, ta.json)
├── database/                  # Standardized SQL seed, migrations & local 429-safe JSON mirrors
├── documentation/
│   ├── screenshots/           # Platform mobile & UI snapshots embedded in this README
│   └── *.md                   # Project Proposal, System Architecture, User Manual & QA Test Report
├── scripts/                   # Unified dev launcher (dev.py with auto .next recovery) & i18n tooling
└── docker-compose.yml         # Full-stack containerized local & cloud deployment setup
```

---

## 🚀 Quick Start

### Option A: Local Development

1. **Configure environment files:**
   - Place your Firebase credentials at `backend/serviceAccountKey.json` (or use the Firestore Emulator with `npm run emulators`).
   - Copy `backend/.env.example` → `backend/.env` and `frontend/.env.example` → `frontend/.env.local`.
   - Set `GEMINI_API_KEY` in `frontend/.env.local` to enable Gemini responses in **Flow AI** and **Percy** (Percy also operates in live-DB fallback mode without a key).

2. **Install dependencies:**
   ```bash
   pip install -r backend/requirements.txt
   cd frontend && npm install && cd ..
   ```

3. **Start Backend (`8000`) + Frontend (`3000`):**
   ```bash
   npm run dev
   ```

### Option B: Docker Compose

```bash
docker compose up --build
```

> **Tip (Render Free Tier Mail Delivery):** Outbound SMTP ports (`587`/`465`) are blocked on Render Free Tier. Set `RESEND_API_KEY`, `BREVO_API_KEY`, or `MAIL_WEBHOOK_URL` (Google Apps Script deployed with access set to **Anyone**) in your backend environment variables to send alert emails over HTTPS (`443`).

---

## 🧪 Testing & Verification

```bash
# Backend, History, ML, DMC, Mail, Security & Landslide suite (43 tests)
python -m pytest backend/tests -v

# Retrain all 84 basin-routed XGBoost models (optional)
python ml/pipeline/clean_datasets.py
python ml/pipeline/train_multi_river_models.py

# Frontend unit tests
node --test frontend/tests/alert_and_zone.test.mjs

# Frontend TypeScript & lint checks (Next.js 16 + proxy.ts)
cd frontend
npx next typegen
npx tsc --noEmit --typeRoots ./node_modules/@types
npm run lint
cd ..

# Translation key integrity check (EN / SI / TA)
npm run i18n:validate
```

---

## 📚 Official Documentation (`documentation/`)

| Document | Contents |
|---|---|
| **[Project Proposal](./documentation/Project_Proposal.md)** | Executive summary, 4-basin flood + DMC/NBRO landslide scope, innovations, and roadmap |
| **[System Architecture & Data Model](./documentation/System_Architecture_and_Data_Model.md)** | Architecture diagrams, Firestore collections, station thresholds, ML spec, and REST API contract |
| **[User & Administrator Manual](./documentation/User_Manual.md)** | Local, Docker & Render setup, HTTPS/SMTP mail config, Citizen guide, and Admin Command Center guide |
| **[Test Cases & QA Report](./documentation/Test_Cases_and_QA_Report.md)** | Full QA strategy, `TC-001`–`TC-020` test matrix, and verified execution results |

---

## 🏆 Team Fable Four — DevFest AI Kasthiram 2026

| Team Member | Role & Focus |
|---|---|
| **Kavindu Bogahawatte** | Full-Stack Architecture, ML Pipeline, Landslide Automation & Firebase Integration |
| **Sachini Kavindya** | Hydrological Data Engineering & Basin Mapping |
| **Ridmi Van Cuylenburg** | Frontend Experience, Trilingual UX & Analytics |
| **Dineth Nethsara** | IoT Telemetry, Alert Systems & Quality Assurance |

---

## 🤝 Contributing & Security

- Please read **[CONTRIBUTING.md](./CONTRIBUTING.md)** for branching conventions, local setup, and PR guidelines.
- To report a security issue privately, see **[SECURITY.md](./SECURITY.md)**.

---

## 📄 License

Distributed under the **[MIT License](./LICENSE)**.  
**Copyright © 2026 Team Fable Four** — *Kavindu Bogahawatte, Sachini Kavindya, Ridmi Van Cuylenburg, and Dineth Nethsara* (**DevFest AI Kasthiram 2026**).
