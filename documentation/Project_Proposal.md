# FloodMind — Project Proposal

**Project Title:** FloodMind — Automated Flood Detection & AI-Driven Early Warning System for Sri Lanka's Main Rivers  
**Event:** [DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/) *(DevFest Sri Lanka Official Google AI Buildathon)*  
**Team Name:** Team Fable Four  
**Team Members:** Kavindu Bogahawatte · Sachini Kavindya · Ridmi Van Cuylenburg · Dineth Nethsara  

---

## 1. Executive Summary

Sri Lanka experiences severe seasonal monsoon flooding across its major river basins—most notably the **Kelani Ganga**, **Kalu Ganga**, **Nilwala Ganga**, and **Mahaweli Ganga**—affecting hundreds of thousands of residents, damaging critical infrastructure, and disrupting livelihoods. Existing public flood advisories often rely on periodic manual gauge readings and broad district-level bulletins that reach citizens too late or lack neighborhood-level precision.

**FloodMind** is an end-to-end, AI-powered hydrological telemetry and automated early warning platform built on **Google Firebase Cloud Firestore & Authentication**, **Python FastAPI**, **XGBoost Machine Learning (84 trained models across 21 gauging stations)**, **Arduino Ultrasonic IoT Nodes**, and **Next.js 16**. It continuously monitors river gauge heights across **4 river basins** and **458 Grama Niladhari (GN) divisions**, forecasts water levels 1 to 4 days ahead (`90.79%` overall validation accuracy), maps every citizen's GN division to its exact governing station, and dispatches localized anti-spam official alerts before flood thresholds are breached.

---

## 2. Problem Statement

1. **Delayed Detection & Manual Reporting:** Traditional river level bulletins are published at multi-hour intervals, creating dangerous blind spots during rapid flash-flood surges in upper catchments (e.g., Kithulgala, Deraniyagala, Ratnapura, Pitabeddara, Nawalapitiya) before floodwaters reach densely populated downstream wards (Hanwella, Kalawellawa, Matara, Manampitiya).
2. **Lack of Hyper-Local Targeting:** Citizens rarely know which hydrological gauging station governs their specific Grama Niladhari (GN) division or what a gauge reading in meters (or feet/negative datum) means for their neighborhood's safety.
3. **Reactive Instead of Predictive Warnings:** Threshold alerts triggered only *after* water crosses critical levels give families minimal time to evacuate or safeguard essentials.
4. **Deliverability & Language Barriers:** Critical warnings often fail to reach citizens in their preferred language (English, Sinhala, Tamil) or get filtered into spam folders when sent as unformatted bulk emails.

---

## 3. Project Objectives

* **Multi-Basin Automated Flood Detection:** Continuously ingest ultrasonic water-level telemetry and official Department of Irrigation readings across **Kelani (`RB 01`), Kalu (`RB 03`), Nilwala (`RB 12`), and Mahaweli (`RB 60`)**, classifying stations into *Normal*, *Alert*, *Minor Flood*, *Major Flood*, and *Critical Flood* (including negative-datum gauges such as *Weraganthota*).
* **4-Day Multi-Horizon AI Forecasting:** Deploy **84 station-and-horizon-specific XGBoost models** (`21 stations × Days +1..+4`) combining 18 hydrological lag, velocity, acceleration, and rolling-window features with live precipitation forecasts and an `Asia/Colombo` **Auto-Scheduler**.
* **Hierarchical Regional Targeting:** Provide a dynamic **River → District → Local Authority → GN Zone** selector backed by Google Cloud Firestore covering **458 GN zones** so residents immediately see **only the water level and thresholds relevant to their region**.
* **Multilingual Accessibility & Google Sign-In:** Support **English, Sinhala (සිංහල), and Tamil (தமிழ்)** UI flows, localized alert templates, **Firebase Google Sign-In**, and `947XXXXXXXX` mobile registration.
* **Official Anti-Spam Mail & Auth Control Center:** Deliver RFC-compliant **Dual-MIME (`text/plain` + `text/html`)** alert and admin emails across a unified **Firestore + Firebase Authentication** recipient directory with area-wise filtering, multi-select, and auth verification/reset controls.

---

## 4. Proposed Solution & Key Innovations

| Pillar | Capability | Technical Implementation |
|---|---|---|
| **IoT & Bulletin Telemetry** | Ultrasonic sensing & Islandwide bulletin ingestion | Arduino firmware (`iot/flood_monitor.ino`) + Python serial gateway + `water_level_logs` (`286` seed logs across `21` stations) |
| **Cloud Real-Time Store & Auth** | Serverless document persistence & authentication | **Google Firebase Cloud Firestore** (`rivers`, `stations`, `administrative_zones`, `water_level_logs`, `future_predictions`, `user_subscribers`, `admins`) + **Firebase Auth** |
| **Predictive AI Engine** | 4-day lookahead inundation forecasting per station | **84 trained XGBoost models** (`ml/models/*.pkl`, `90.79%` overall accuracy) with negative-datum support (`Weraganthota` `99.13%` Day 1) & live MAE/RMSE tracking |
| **Citizen Web Portal** | Trilingual river hub, regional dashboard, hydrographs | **Next.js 16 (App Router, TypeScript, Tailwind CSS 4, Chart.js)** with Google Maps satellite/terrain pinning |
| **Official Mail & Alert System** | Automated zone-matched flood alerts & admin broadcasts | Shared `mailer.py` (`STARTTLS`/`SSL`, dual `text/plain` + `text/html`, `Message-ID`, `Reply-To`) + `/api/admin/alerts/dispatch` + `/api/admin/auth-mail-action` |
| **Admin Command Center** | Modern collapsible sidebar, ML runner, unified mail hub | Protected `/admin` portal with frosted river-hero login, 6 operational modules, and Quick Mail Popup composer |

---

## 5. Target Beneficiaries

1. **Residents in 458 Flood-Prone GN Divisions:** Receive localized gauge levels, 4-day flood risk outlooks, and automated trilingual email advisories tailored to their exact ward.
2. **Disaster Management & Local Authorities:** Monitor all 4 river basins simultaneously, trigger on-demand or scheduled ML forecast runs, dispatch automated flood alerts to affected zones, and manage both Firestore subscribers and Firebase Auth accounts.
3. **Hydrological Researchers & Civic Technologists:** Access clean historical matrices (`6h` to `1y`), per-basin MAE/RMSE/Accuracy metrics, and reproducible ML training/Docker deployment pipelines.

---

## 6. Implemented Scope & Phase 2 Roadmap

* **Implemented Production Scope:**
  * **Kelani Ganga (`RB 01`)**: 7 stations, 67 GN zones, 28 XGBoost models (`86.28%` accuracy).
  * **Kalu Ganga (`RB 03`)**: 5 stations, 138 GN zones, 20 XGBoost models (`88.57%` accuracy).
  * **Nilwala Ganga (`RB 12`)**: 4 stations, 108 GN zones, 16 XGBoost models (`94.25%` accuracy).
  * **Mahaweli Ganga (`RB 60`)**: 5 stations, 145 GN zones, 20 XGBoost models (`96.55%` accuracy).
  * Containerized deployment via `backend/Dockerfile`, `frontend/Dockerfile`, and `docker-compose.yml`.
* **Phase 2 Roadmap:**
  * Integrate **Google Weather API** (`weather.googleapis.com/v1` — hourly QPF, thunderstorm probability, and upstream catchment spatial weighting across all 21 stations) to further boost Day 2–4 forecast precision.
  * Add **Google Gemini API** natural-language situational summaries and **Firebase Cloud Messaging (FCM)** push notifications.
