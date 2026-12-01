# 🌊 FloodMind

> **Automated Flood Detection & Early Warning System for Sri Lanka's Main Rivers**
> Specifically designed to monitor Sri Lanka's major river basins in real time, predict 4-day inundation risks with AI/ML models, and deliver automated ward-level early warnings to communities before danger strikes.

Built for **[DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/)** *(DevFest Sri Lanka — Build something real with Google AI)* by **Team Fable Four**.

---

> [!IMPORTANT]
> **Branch Structure Notice:**
> This **main** branch holds official project overview documentation and licensing only while development is in progress. All active source code (Next.js 16 frontend, Python FastAPI + Firebase Firestore backend, 28 XGBoost ML models, datasets, Arduino IoT firmware, and automated test suites) is actively maintained on the **[develop](../../tree/develop)** branch.

---

## 🏆 Event & Team Attribution

* **Event**: [DevFest AI Kasthiram 2026](https://hack.devfest.lk/challenge/) *(DevFest Sri Lanka Official Google AI Buildathon)*
* **Team Name**: **Team Fable Four**
* **Contributors**:
  * **Kavindu Bogahawatte**
  * **Sachini Kavindya**
  * **Ridmi Van Cuylenburg**
  * **Dineth Nethsara**

---

## 🎯 Project Overview

**FloodMind** addresses recurring flood hazards across **Sri Lanka's main rivers** through three integrated pillars:

1. **Automated Flood Detection**: Continuous ingestion of ultrasonic river gauge heights, rainfall, temperature, and humidity across basin monitoring nodes, automatically classifying *Normal*, *Minor*, *Major*, and *Critical* flood thresholds.
2. **AI-Driven 4-Day Forecasting**: Multi-horizon machine learning models forecasting water-level trajectories 1 to 4 days ahead alongside localized precipitation forecasts.
3. **Automated Regional Early Warnings**: Hierarchical **River → District → Local Authority → GN Zone** targeting that maps citizens directly to their nearest river gauging station and dispatches automated alerts.

---

## 🛠️ Core Technology Stack

* **Web Platform**: Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Chart.js
* **API & Backend**: Python 3 · FastAPI · Pydantic v2
* **Cloud Database**: Google Firebase Cloud Firestore
* **AI / ML & Hardware**: XGBoost · scikit-learn · Open-Meteo API · Arduino Ultrasonic Telemetry Nodes

---

## 📄 License

Licensed under the [MIT License](LICENSE) — **Copyright © 2026 Team Fable Four** (*Kavindu Bogahawatte, Sachini Kavindya, Ridmi Van Cuylenburg, and Dineth Nethsara*), created for **DevFest AI Kasthiram 2026**.
