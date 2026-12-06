# FloodMind — Project Proposal

**Project Title:** FloodMind — Automated Flood Detection, Landslide Early Warning & AI-Driven Multi-Hazard Platform for Sri Lanka  
**Event:** [DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/) *(DevFest Sri Lanka Official Google AI Buildathon)*  
**Team Name:** Team Fable Four  
**Team Members:** Kavindu Bogahawatte · Sachini Kavindya · Ridmi Van Cuylenburg · Dineth Nethsara  

---

## 1. Executive Summary

Sri Lanka experiences severe seasonal monsoon flooding and hill-country landslides across its major river basins—most notably the **Kelani Ganga**, **Kalu Ganga**, **Nilwala Ganga**, and **Mahaweli Ganga**—affecting hundreds of thousands of residents and disrupting critical road networks. Existing public advisories often rely on periodic PDF bulletins and broad district notices that reach citizens too late or lack neighborhood-level clarity.

**FloodMind** is an end-to-end, AI-powered hydrological telemetry, **DMC / NBRO landslide early warning**, and automated community alerting platform built on **Google Firebase Cloud Firestore & Authentication**, **Python FastAPI**, **XGBoost Machine Learning (84 models across 21 stations)**, **Arduino Ultrasonic IoT Nodes**, and **Next.js 16**. It monitors **4 major river basins** and **458 Grama Niladhari (GN) divisions**, forecasts water levels 1–4 days ahead (`90.79%` overall validation accuracy), automatically scrapes and parses official **DMC / NBRO Landslide Early Warning PDFs** (with duplicate prevention and automatic PDF cleanup), and dispatches official anti-spam alerts across web and email.

---

## 2. Problem Statement

1. **Delayed Flood & Landslide Detection:** River bulletins and NBRO landslide PDFs are published separately at multi-hour intervals, leaving residents without unified, real-time hazard visibility during rapid monsoon surges.
2. **Lack of Hyper-Local Targeting:** Citizens rarely know which gauging station governs their GN division or whether their specific Divisional Secretariat Division (DSD) is under Level 1 (Watch), Level 2 (Alert), or Level 3 (Evacuation) landslide risk.
3. **Reactive Instead of Predictive Warnings:** Threshold alerts triggered only after water crosses critical levels leave minimal evacuation lead time.
4. **Deliverability & Cloud Hosting Constraints:** Bulk emails often land in spam or fail on cloud free tiers that block outbound SMTP ports; free-tier databases also require resilient caching and fallback mirrors.

---

## 3. Project Objectives

* **Multi-Basin Automated Flood Detection:** Ingest ultrasonic telemetry and Department of Irrigation bulletins across **Kelani (`RB 01`), Kalu (`RB 03`), Nilwala (`RB 12`), and Mahaweli (`RB 60`)** (`370` seed logs, including negative-datum support for *Weraganthota*).
* **Automated DMC / NBRO Landslide Early Warning Pipeline:** Scrape `dmc.gov.lk` Landslide EW PDFs on-demand and on schedule (`6h` / `1d` alongside ML Auto-Scheduler), extract District → Level 1/2/3 DSDs and `↑`/`↓`/`*` change markers, prevent duplicate storage, delete downloaded PDFs immediately after DB persistence, and surface **24-hour announcements + past warnings + district popups** on the Citizen Dashboard.
* **4-Day Multi-Horizon AI Forecasting:** Deploy **84 station-and-horizon XGBoost models** (`21 stations × Days +1..+4`) with live accuracy (`MAE` / `RMSE`) tracking.
* **Official Anti-Spam & Render-Safe Mailer:** Deliver RFC-compliant Dual-MIME (`text/plain` + `text/html`) alerts via HTTPS Email APIs (`RESEND_API_KEY` / `BREVO_API_KEY` on port `443`) or SMTP (`587`/`465` auto-fallback) across a unified **Firebase Auth + Firestore** directory.

---

## 4. Proposed Solution & Key Innovations

| Pillar | Capability | Technical Implementation |
|---|---|---|
| **IoT & Bulletin Telemetry** | Ultrasonic sensing & Islandwide bulletin ingestion | Arduino firmware (`iot/flood_monitor.ino`) + `water_level_logs` (`370` logs across `21` stations) |
| **DMC / NBRO Landslide Engine** | Automated PDF scraping, table parsing & cleanup | `backend/app/core/landslide_service.py` + deterministic dedup + auto PDF deletion + `database/landslide_reports.json` 429 mirror |
| **Predictive AI Engine** | 4-day lookahead inundation forecasting per station | **84 trained XGBoost models** (`90.79%` overall accuracy) + `Asia/Colombo` Auto-Scheduler (`include_landslide_sync`) |
| **Citizen Web Portal** | Trilingual river hub, Landslide 24h section & popups | **Next.js 16 (App Router, TypeScript, Tailwind CSS 4)** + `LandslideDashboardSection` (animated roadblock SVG + District Warning Modal) + AskFlow AI |
| **Official Mail & Auth Center** | Render-safe HTTPS/SMTP delivery & Auth controls | `mailer.py` (Resend/Brevo HTTPS + SMTP 587/465, Dual-MIME) + `/api/admin/alerts/dispatch` + `/api/admin/auth-mail-action` |
| **Admin Command Center** | Modern collapsible sidebar, 7 operational modules | Protected `/admin` portal with frosted river-hero login, paginated Landslide CRUD, ML runner, and Quick Mail Popup |

---

## 5. Implemented Scope & Phase 2 Roadmap

* **Implemented Production Scope:**
  * **4 River Basins** (`Kelani`, `Kalu`, `Nilwala`, `Mahaweli`), **21 stations**, **458 GN zones**, **84 XGBoost models**.
  * **Islandwide DMC / NBRO Landslide Early Warning** integrated into both Admin Dashboard (sidebar module + ML scheduler) and User Dashboard (top-header link + 24h highlight + past warnings + district popup).
  * **Containerized & CI/CD Ready:** `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml`, `.github/workflows/ci-cd.yml`, and `.github/workflows/keep-alive.yml`.
* **Phase 2 Roadmap:**
  * Integrate **Google Weather API** (`weather.googleapis.com/v1` — hourly QPF, thunderstorm probability, and upstream catchment weighting across all 21 stations).
  * Add **Firebase Cloud Messaging (FCM)** push notifications and automated SMS gateway dispatch.
