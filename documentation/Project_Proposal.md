# FloodMind — Project Proposal

**Project Title:** FloodMind — Automated Flood Detection & AI-Driven Early Warning System for Sri Lanka's Main Rivers  
**Event:** [DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/) *(DevFest Sri Lanka Official Google AI Buildathon)*  
**Team Name:** Team Fable Four  
**Team Members:** Kavindu Bogahawatte · Sachini Kavindya · Ridmi Van Cuylenburg · Dineth Nethsara  

---

## 1. Executive Summary

Sri Lanka experiences severe seasonal monsoon flooding across its major river basins—most notably the Kelani, Kalu, Mahaweli, and Gin rivers—affecting hundreds of thousands of residents, damaging critical infrastructure, and disrupting livelihoods. Existing public flood advisories often rely on periodic manual gauge readings and broad district-level bulletins that reach citizens too late or lack neighborhood-level precision.

**FloodMind** is an end-to-end, AI-powered hydrological telemetry and automated early warning platform built on **Google Firebase Cloud Firestore**, **Python FastAPI**, **XGBoost Machine Learning**, **Arduino Ultrasonic IoT Nodes**, and **Next.js 16**. It continuously monitors river gauge heights, forecasts water levels 1 to 4 days ahead, maps every citizen's Grama Niladhari (GN) division to its exact upstream/local gauging station, and dispatches automated early warnings before flood thresholds are breached.

---

## 2. Problem Statement

1. **Delayed Detection & Manual Reporting:** Traditional river level bulletins are published at multi-hour intervals, creating dangerous blind spots during rapid flash-flood surges in upper catchments (e.g., Kithulgala, Deraniyagala, Norwood, Glencourse) before floodwaters reach densely populated downstream wards (Hanwella, Kaduwela, Kolonnawa, Grandpass).
2. **Lack of Hyper-Local Targeting:** Citizens rarely know which hydrological gauging station governs their specific Grama Niladhari (GN) division or what a gauge reading in meters means for their neighborhood's safety.
3. **Reactive Instead of Predictive Warnings:** Threshold alerts triggered only *after* water crosses critical levels give families minimal time to evacuate or safeguard essentials.

---

## 3. Project Objectives

* **Automated Real-Time Flood Detection:** Continuously ingest ultrasonic water-level telemetry and localized weather metrics (rainfall, temperature, humidity) and automatically classify station status into *Normal*, *Minor Flood*, *Major Flood*, and *Critical Flood*.
* **4-Day Multi-Horizon AI Forecasting:** Deploy 28 station-and-horizon-specific **XGBoost** regression models (Days `+1` through `+4` across 7 gauging stations) combining lagged river dynamics with Open-Meteo precipitation forecasts.
* **Hierarchical Regional Targeting:** Provide a dynamic **River → District → Local Authority → GN Zone** selector backed by Google Cloud Firestore so residents immediately see **only the water level and thresholds relevant to their region**.
* **Multilingual Accessibility & Community Readiness:** Support **English, Sinhala (සිංහල), and Tamil (தமிழ்)** entry flows alongside subscriber profile management and automated emergency email broadcasts.
* **Scalable Multi-River Architecture:** Store rivers dynamically in Firestore (`rivers` collection) so additional Sri Lankan river basins can be onboarded from the Admin Command Center without code changes.

---

## 4. Proposed Solution & Key Innovations

| Pillar | Capability | Technical Implementation |
|---|---|---|
| **IoT Edge Telemetry** | Ultrasonic water-depth sensing & serial ingestion | Arduino firmware (`iot/flood_monitor.ino`) + Python serial gateway (`iot/serial_bridge.py`) posting to `POST /api/readings` |
| **Cloud Real-Time Store** | Serverless document persistence & instant queries | **Google Firebase Cloud Firestore** (`rivers`, `stations`, `administrative_zones`, `water_level_logs`, `future_predictions`, `user_subscribers`, `admins`) |
| **Predictive AI Engine** | 4-day lookahead inundation forecasting per station | 28 trained **XGBoost** models (`ml/models/*.pkl`) over 18 hydrological lag, velocity, acceleration, and rolling-window features |
| **Citizen Web Portal** | Trilingual river hub, regional dashboard, hydrographs | **Next.js 16 (App Router, TypeScript, Tailwind CSS 4, Chart.js)** with Google Maps satellite/terrain pinning |
| **Admin Command Center** | Live KPIs, river onboarding, subscriber CRUD, broadcasts | Protected `/admin` portal + Python `smtplib` HTML emergency advisory dispatcher |

---

## 5. Target Beneficiaries

1. **Residents in Flood-Prone GN Divisions:** Receive localized gauge levels, 4-day flood risk outlooks, and automated email advisories tailored to their exact ward.
2. **Disaster Management & Local Authorities:** Monitor all basin gauging stations simultaneously, trigger on-demand ML forecast runs, manage subscriber directories, and broadcast targeted emergency instructions by district.
3. **Hydrological Researchers & Civic Technologists:** Access clean historical matrices (`6h` to `1y`) and reproducible ML training/backtesting pipelines.

---

## 6. Expected Impact & Future Roadmap

* **Immediate Impact:** Demonstrates a complete, production-structured prototype for the **Kelani River Basin** covering **7 gauging stations** and **67 GN divisions** across Colombo, Gampaha, Kegalle, and Nuwara Eliya districts.
* **Phase 2 Roadmap:**
  * Expand Firestore `rivers`, `stations`, and `administrative_zones` datasets to **Kalu River**, **Mahaweli River**, and **Gin Ganga**.
  * Integrate **Google Gemini API** natural-language situational summaries and multilingual SMS/WhatsApp voice alerts for elderly and offline residents.
  * Add Firebase Cloud Messaging (FCM) web/mobile push notifications.
