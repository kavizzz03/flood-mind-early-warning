# 🌊 FloodMind — Sri Lanka Multi-Basin Flood & Landslide Early Warning Platform

**Automated Hydrological Telemetry, 4-Day XGBoost Flood Forecasting, DMC/NBRO Landslide Early Warning & Trilingual Community Alert System**

[![Event](https://img.shields.io/badge/Event-DevFest%20AI%20Kasthiram%202026-4285F4?style=for-the-badge&logo=google)](https://hack.devfest.lk/challenge/)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2016%20%7C%20TypeScript-000000?style=for-the-badge&logo=nextdotjs)](./frontend)
[![Backend](https://img.shields.io/badge/Backend-Python%20%7C%20FastAPI-009688?style=for-the-badge&logo=fastapi)](./backend)
[![Database](https://img.shields.io/badge/Database-Firebase%20Firestore%20%26%20Auth-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](./backend/app/repositories/firestore_repo.py)
[![ML](https://img.shields.io/badge/AI%20%2F%20ML-84%20XGBoost%20Models%20(90.79%25)-06B6D4?style=for-the-badge)](./ml)
[![Landslide](https://img.shields.io/badge/Landslide%20EW-DMC%20%2F%20NBRO%20Auto--Sync-D97706?style=for-the-badge)](./backend/app/core/landslide_service.py)
[![Docker](https://img.shields.io/badge/Docker%20%26%20Render-CI%2FCD%20Ready-2496ED?style=for-the-badge&logo=docker)](./docker-compose.yml)
[![License](https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge)](./LICENSE)

> **FloodMind** is an end-to-end hydrological telemetry, 4-day machine-learning flood prediction, **DMC / NBRO landslide early warning**, and automated community alerting platform engineered for **Sri Lanka's major river basins and hill-country districts**. Built by **Team Fable Four** for **[DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/)** *(DevFest Sri Lanka — Build something real with Google AI)*.

---

## 🏆 Team Fable Four — DevFest AI Kasthiram 2026

| Team Member | Role & Focus |
|---|---|
| **Kavindu Bogahawatte** | Full-Stack Architecture, ML Pipeline, Landslide Automation & Firebase Integration |
| **Sachini Kavindya** | Hydrological Data Engineering & Basin Mapping |
| **Ridmi Van Cuylenburg** | Frontend Experience, Trilingual UX & Analytics |
| **Dineth Nethsara** | IoT Telemetry, Alert Systems & Quality Assurance |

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

* **📡 Real-Time Flood Telemetry (`370` Logs):** Continuously ingests ultrasonic readings and official Department of Irrigation bulletins across 21 stations, classifying *Normal*, *Alert*, *Minor Flood*, *Major Flood*, and *Critical Flood* (including negative-datum gauges like *Weraganthota*).
* **⛰️ Automated DMC / NBRO Landslide Early Warning System:**
  * Scrapes official **Disaster Management Centre (DMC)** Landslide EW PDF bulletins, parses **NBRO** metadata (`Message ID`, `Update`, `Validity Period`, `Special Attention Areas`) and District → Level 1 (Yellow) / Level 2 (Amber) / Level 3 (Red) DSDs with `↑`/`↓`/`*` change markers.
  * **Zero Duplicates & Auto PDF Cleanup:** Uses deterministic document IDs + `pdf_url` / `message_id` checks so reports are never stored twice, saves to Firestore + local 429-safe JSON mirror (`database/landslide_reports.json`), and **deletes downloaded PDFs immediately after saving**.
  * **User Dashboard Landslide Section & Popup:** Highlights current **24-hour announcements** (or clearly shows *"No Active Landslide Warnings Issued in the Last 24 Hours"* + **Past Warnings**), displays an animated landslide/roadblock graphic, adds a **Landslides** link in the top header bar, and pops up a **District Landslide Warning Modal** when the user's selected district has an active warning.
* **🧠 84-Model 4-Day AI Forecasting & Auto-Scheduler:** Dedicated **XGBoost** models (`21 stations × Days +1..+4`) with an `Asia/Colombo` **Auto-Scheduler** (`1h`–`1w`) that also runs the **DMC Landslide Auto-Script** automatically (`include_landslide_sync`).
* **✉️ Official Anti-Spam & Render-Safe Mailer:**
  * Supports **HTTPS Email APIs (`RESEND_API_KEY` / `BREVO_API_KEY` on port `443`)** for Render Free Tier compatibility (where outbound SMTP ports are blocked) plus **SMTP (`587` STARTTLS → `465` SSL auto-fallback)** with Dual-MIME (`text/plain` + `text/html`) and RFC anti-spam headers (`Message-ID`, `Date`, `Reply-To`, `X-Mailer`).
  * Unified **Firebase Auth + Firestore Mail Directory** with search, area filters, multi-select, Quick Mail popup, automated flood alert dispatch, and Firebase Auth verification/reset controls.
* **🛡️ Modern Admin Command Center (`/admin`)**: Frosted river-hero login, fixed non-scrolling collapsible sidebar with **FloodMind Dev Team** footer, hydrological navy sticky top header, **Landslide Alerts** paginated CRUD module, ML accuracy charts, and AskFlow AI assistant.
* **🚀 Render Deployment & GitHub Actions CI/CD:** Production Dockerfiles (`backend/Dockerfile`, `frontend/Dockerfile`), `docker-compose.yml`, runtime Next.js `/api/[...path]` proxy, Render keep-alive (`RENDER_EXTERNAL_URL` + `.github/workflows/keep-alive.yml`), and automated CI/CD (`.github/workflows/ci-cd.yml`).

---

## 📚 Official Documentation (`documentation/`)

| Document | Contents |
|---|---|
| **[Project Proposal](./documentation/Project_Proposal.md)** | Executive summary, 4-basin flood + DMC/NBRO landslide scope, innovations, and Google Weather API roadmap |
| **[System Architecture & Data Model](./documentation/System_Architecture_and_Data_Model.md)** | Architecture diagrams, Firestore collections, station thresholds, 18-feature ML spec, and REST API contract |
| **[User & Administrator Manual](./documentation/User_Manual.md)** | Local, Docker & Render setup, HTTPS/SMTP mail config, Citizen Flood + Landslide guide, and 7-module Admin Command Center guide |
| **[Test Cases & QA Report](./documentation/Test_Cases_and_QA_Report.md)** | Full QA strategy, `TC-001`–`TC-020` test matrix, and verified `100% PASS` execution results |

---

## 🚀 Quick Start

### Option A: Local Development
1. Place `backend/serviceAccountKey.json` and create `backend/.env` from `backend/.env.example`.
2. Install dependencies:
   ```powershell
   pip install -r backend/requirements.txt
   cd frontend; npm install; cd ..
   ```
3. Start Backend (`8000`) + Frontend (`3000`):
   ```powershell
   npm run dev
   ```

### Option B: Docker Compose / Render
```powershell
docker compose up --build
```
* **Render Mail Delivery:** On Render Free Tier (which blocks outbound SMTP `587`/`465`), set **`RESEND_API_KEY`** or **`BREVO_API_KEY`** in your Backend Environment Variables to send official emails over HTTPS (`443`).

---

## 🧪 Automated Testing (`100% Pass`)

```powershell
python -m pytest backend/tests -v
node --test frontend/tests/alert_and_zone.test.mjs
cd frontend; npx next typegen; npx tsc --noEmit --typeRoots ./node_modules/@types
```
* **Backend, ML, Mail & Landslide Suite (`pytest`)**: `29/29 passed`
* **Frontend Unit Suite (`node --test`)**: `3/3 passed`
* **TypeScript Compiler (`tsc --noEmit`)**: `0 errors`

---

## 📄 License

Distributed under the **[MIT License](./LICENSE)**.  
**Copyright © 2026 Team Fable Four** — *Kavindu Bogahawatte, Sachini Kavindya, Ridmi Van Cuylenburg, and Dineth Nethsara* (**DevFest AI Kasthiram 2026**).
