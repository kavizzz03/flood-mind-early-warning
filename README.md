# 🌊 FloodMind — Sri Lanka Multi-Basin Flood & Landslide Early Warning Platform

**Automated Hydrological Telemetry, 4-Day XGBoost Flood Forecasting, DMC/NBRO Landslide Early Warning & Trilingual Community Alert System**

[![Event](https://img.shields.io/badge/Event-DevFest%20AI%20Kasthiram%202026-4285F4?style=for-the-badge&logo=google)](https://hack.devfest.lk/challenge/)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2016%20%7C%20TypeScript-000000?style=for-the-badge&logo=nextdotjs)](./frontend)
[![Backend](https://img.shields.io/badge/Backend-Python%20%7C%20FastAPI-009688?style=for-the-badge&logo=fastapi)](./backend)
[![Database](https://img.shields.io/badge/Database-Firebase%20Firestore%20%26%20Auth-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](./backend/app/repositories/firestore_repo.py)
[![ML](https://img.shields.io/badge/AI%20%2F%20ML-84%20XGBoost%20Models%20(90.79%25)-06B6D4?style=for-the-badge)](./ml)
[![Landslide](https://img.shields.io/badge/Landslide%20EW-DMC%20%2F%20NBRO%20Auto--Sync-D97706?style=for-the-badge)](./backend/app/core/landslide_service.py)
[![Docker](https://img.shields.io/badge/Docker%20%26%20Render-Ready-2496ED?style=for-the-badge&logo=docker)](./docker-compose.yml)
[![License](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](./LICENSE)

> **FloodMind** is an end-to-end hydrological telemetry, 4-day machine-learning flood prediction, **DMC / NBRO landslide early warning**, and trilingual (English / Sinhala / Tamil) community alerting platform engineered for **Sri Lanka's major river basins and hill-country districts**. Built by **Team Fable Four** for **[DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/)** *(DevFest Sri Lanka — Build something real with Google AI)*.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Sources["Data Sources & Ingestion"]
        IOT["IoT Ultrasonic Gauges\n(Arduino / Serial Bridge)"]
        DOI["Dept. of Irrigation\nRiver Telemetry"]
        DMC["DMC / NBRO\nLandslide PDF Bulletins"]
    end

    subgraph Backend["FastAPI Backend (Python 3.12)"]
        API["REST API & Scheduler\n(Asia/Colombo)"]
        ML["84 XGBoost Models\n(4-Day Forecast)"]
        PDF["DMC PDF Scraper\n& Deduplicator"]
        MAIL["Alert Dispatcher\n(Resend / Brevo / SMTP)"]
    end

    subgraph Storage["Data Layer"]
        FS["Firebase Firestore\n& Firebase Auth"]
        JSON["Local 429-Safe Mirror\n& GeoJSON Layers"]
    end

    subgraph Frontend["Next.js 16 Frontend (EN / SI / TA)"]
        UI["Citizen Dashboard\n& Leaflet Hazard Maps"]
        FLOW["Flow AI Assistant\n(Gemini + Multilingual TTS)"]
        ADMIN["Admin Command Center\n(/admin)"]
    end

    IOT --> API
    DOI --> API
    DMC --> PDF --> API
    API <--> ML
    API <--> FS
    API <--> JSON
    API --> MAIL
    UI <-->|/api proxy| API
    ADMIN <-->|/api proxy| API
    FLOW <-->|Gemini API| UI
```

---

## 📊 Multi-Basin Flood & Landslide Coverage

| River Basin | Basin Code | Gauging Stations | GN Zones Covered | ML Models (4-Day) | Validation Accuracy |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Kelani Ganga** | `RB 01` | `7` *(Nagalagam Street, Hanwella, Glencourse, Kithulgala, Holombuwa, Deraniyagala, Norwood)* | `67` | `28` | `86.28%` |
| **Kalu Ganga** | `RB 03` | `5` *(Magura, Kalawellawa/Millakanda, Rathnapura, Ellagawa, Putupaula)* | `138` | `20` | `88.57%` |
| **Nilwala Ganga** | `RB 12` | `4` *(Thalgahagoda, Panadugama, Pitabeddara, Urawa)* | `108` | `16` | `94.25%` |
| **Mahaweli Ganga** | `RB 60` | `5` *(Nawalapitiya, Peradeniya, Thaldena, Weraganthota, Manampitiya)* | `145` | `20` | `96.55%` |
| **Landslide EW (DMC/NBRO)** | `NBRO` | **Islandwide Districts** *(Badulla, Kalutara, Kandy, Kegalle, Kurunegala, Matale, Nuwara Eliya, Ratnapura, etc.)* | **Level 1 / 2 / 3 DSDs** | **Auto-Synced PDF Parser** | **Dedup + PDF Cleanup** |
| **Total Platform** | **4 Basins + Landslide EW** | **21 Stations + Islandwide NBRO** | **458 GN Zones** | **84 XGBoost Models** | **90.79%** |

---

## 🌟 Key Capabilities

* **📡 Real-Time Flood Telemetry:** Continuously ingests ultrasonic readings and official Department of Irrigation bulletins across 21 gauging stations, classifying *Normal*, *Alert*, *Minor Flood*, *Major Flood*, and *Critical Flood* (including negative-datum gauges like *Weraganthota*).
* **⛰️ Automated DMC / NBRO Landslide Early Warning System:**
  * Scrapes official **Disaster Management Centre (DMC)** Landslide EW PDF bulletins, parses **NBRO** metadata (`Message ID`, `Update`, `Validity Period`, `Special Attention Areas`) and District → Level 1 (Yellow) / Level 2 (Amber) / Level 3 (Red) DSDs with `↑`/`↓`/`*` change markers.
  * **Zero Duplicates & Auto PDF Cleanup:** Uses deterministic document IDs + `pdf_url` / `message_id` checks so reports are never stored twice, persists to Firestore + local 429-safe JSON mirror (`database/landslide_reports.json`), and deletes downloaded PDFs immediately after ingestion.
  * **Citizen Landslide View & District Alerts:** Highlights active 24-hour announcements, past warnings, Leaflet landslide risk mapping, and a District Landslide Warning Modal when a user's selected district is affected.
* **🧠 84-Model 4-Day AI Forecasting & Auto-Scheduler:** Dedicated **XGBoost** models (`21 stations × Days +1..+4`) with an `Asia/Colombo` Auto-Scheduler (`1h`–`1w`) that also triggers the DMC Landslide Auto-Sync (`include_landslide_sync`).
* **💬 Flow AI Multilingual Assistant & Trilingual UX:** Full English, Sinhala, and Tamil interface (`next-intl`) with a Gemini-powered **Flow AI** assistant featuring structured hazard cards and multilingual text-to-speech.
* **✉️ Render-Safe Official Alert Mailer:** Supports **HTTPS Email APIs (`RESEND_API_KEY` / `BREVO_API_KEY` on port `443`)** for Render Free Tier compatibility plus **SMTP (`587` STARTTLS → `465` SSL fallback)** with Dual-MIME (`text/plain` + `text/html`) and RFC anti-spam headers.
* **🛡️ Admin Command Center (`/admin`):** Multi-hazard overview map, subscriber & mail directory, landslide CRUD & DMC ingestion controls, ML calibration metrics, translation feedback moderation, and Percy AI help desk.

---

## 📁 Project Structure

```text
flood-mind-early-warning/
├── frontend/          # Next.js 16 + TypeScript + Tailwind CSS + Leaflet + Flow AI
├── backend/           # FastAPI API, Firestore/Postgres repos, DMC scraper, mailer, pytest
├── ml/                # 84 trained XGBoost models (.pkl) & hydrological datasets
├── iot/               # Arduino ultrasonic gauge firmware & Python serial bridge
├── messages/          # Trilingual UI translations (en.json, si.json, ta.json)
├── database/          # SQL schemas, migrations, and local landslide JSON mirror
├── documentation/     # Proposal, architecture, user manual, QA report & basin mappings
├── scripts/           # Dev launcher & i18n translation/validation tooling
└── docker-compose.yml # Full-stack containerized local/cloud setup
```

---

## 🚀 Quick Start

### Option A: Local Development

1. **Configure environment files:**
   - Place your Firebase credentials at `backend/serviceAccountKey.json` (or use the Firestore Emulator with `npm run emulators`).
   - Copy `backend/.env.example` → `backend/.env` and `frontend/.env.example` → `frontend/.env.local`.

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

> **Tip (Render Free Tier Mail Delivery):** Outbound SMTP ports (`587`/`465`) are blocked on Render Free Tier. Set `RESEND_API_KEY` or `BREVO_API_KEY` in your backend environment variables to send alert emails over HTTPS (`443`).

---

## 🧪 Testing & Verification

```bash
# Backend, ML, Mail & Landslide suite (pytest)
python -m pytest backend/tests -v

# Frontend unit tests
node --test frontend/tests/alert_and_zone.test.mjs

# Frontend TypeScript & lint checks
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
| **[System Architecture & Data Model](./documentation/System_Architecture_and_Data_Model.md)** | Architecture diagrams, Firestore collections, station thresholds, 18-feature ML spec, and REST API contract |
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
