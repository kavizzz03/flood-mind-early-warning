# FloodMind — User & Administrator Manual

**Project:** FloodMind · **Team:** Team Fable Four · **Event:** DevFest AI Kasthiram 2026

---

## 1. Prerequisites & Installation

### System Requirements
* **Python** `3.11+`
* **Node.js** `20+` and `npm`
* **Google Firebase Project** with Cloud Firestore enabled (`serviceAccountKey.json` placed in `backend/`)

### Initial Setup
1. **Configure Backend Environment:**
   ```powershell
   cd backend
   copy .env.example .env
   ```
   Verify `backend/.env` contains:
   ```env
   DB_BACKEND=firebase
   FIREBASE_CREDENTIALS_PATH=./serviceAccountKey.json
   FIREBASE_DATABASE_ID=default
   ```
2. **Install Dependencies:**
   ```powershell
   pip install -r backend/requirements.txt
   cd frontend && npm install && cd ..
   ```
3. **Seed Cloud Firestore (First Run Only):**
   ```powershell
   npm run migrate:firestore
   ```

### Starting the Platform (Single Command)
From the root directory, run:
```powershell
npm run dev
```
* **Citizen & Admin Web App:** http://localhost:3000
* **Python FastAPI Swagger Docs:** http://127.0.0.1:8000/docs

---

## 2. Citizen User Guide

### Step 1: Select Language & River Basin (`/`)
1. Open **http://localhost:3000**.
2. Switch between **English**, **සිංහල (Sinhala)**, or **தமிழ் (Tamil)** using the language pills.
3. Choose an active river from the dropdown (populated live from the Firestore `rivers` collection, e.g., **Kelani River**) and click **View**.
4. The **Basin Splash Screen (`/splash`)** displays the real-time basin water level and 24-hour precipitation outlook before transitioning to the main dashboard (click **Skip →** anytime).

### Step 2: View Your Region's Water Level (`/dashboard`)
1. Locate the **Regional Station Targeting** panel on the dashboard.
2. Select in order:
   1. **River** *(e.g., Kelani River)*
   2. **District** *(Colombo, Gampaha, Kegalle, or Nuwara Eliya)*
   3. **Local Authority** *(e.g., Seethawaka Pradeshiya Sabha)*
   4. **GN Zone** *(e.g., Hanwella North (450))*
3. Once a GN Zone is selected:
   * FloodMind automatically resolves the **exact gauging station** serving your ward (e.g., `Station 2 - Hanwella`).
   * The **4 KPI cards** update to show **only that station's** live water level (`m`), rainfall (`mm`), temperature (`°C`), and humidity (`%`).
   * If the gauge exceeds Minor, Major, or Critical thresholds, an **automated Flood Warning Modal** appears immediately with safety guidance.
   * **Google Maps** centers directly on your station's coordinates (toggle between **Map** and **Satellite** or adjust zoom `+`/`−`).
   * Below the map, review the **4-Day Hydro-Meteorological Forecast** and **Past 7 Days Water Level Trend** for your station.

### Step 3: Register for Automated Early Warning Alerts
1. In the left **Subscriber Panel**, switch to the **Register** tab.
2. Enter your Sri Lankan mobile number in `947XXXXXXXX` format, full name, email address, postal address, target District → Local Authority → GN Zone, and password.
3. Click **Activate Profile**.
4. Whenever you sign in later, your registered GN Zone and local station water level **auto-load automatically**, and you can update your ward or terminate your subscription at any time.

### Step 4: Explore Analysis & Prediction Modules
From the **Data Analysis Tools** section on `/dashboard`:
* **Past Water Level Analysis (`/historical`)**: Compare multi-station water depth, rainfall, and humidity across `6H`, `24H`, `2D`, `4D`, `7D`, `2W`, `1M`, `6M`, and `1Y` horizons.
* **Future Water Level Prediction (`/predictions`)**: View Day `+1` to Day `+4` **XGBoost** water-level forecasts, risk badges, and dual-axis charts for every station. Click **Run ML Forecast** to trigger fresh model inference.
* **Station Analytics & Forecast (`/analytics`)**: Inspect individual station threshold curves (`24H`, `4 Days`, `7 Days`, `30 Days`) alongside live Open-Meteo 4-day precipitation & temperature ranges.
* **Live Water Monitor (`/water-monitor`)**: Full-screen station status grid auto-refreshing every 30 seconds.

---

## 3. Administrator Guide (`/admin`)

1. Click **Admin Hub** in the top-right header of `/dashboard` (or navigate to **http://localhost:3000/admin**).
2. Sign in with your administrator credentials (`admins` collection in Firestore).
3. Inside the **FloodMind Command Center**, use the four tabs:
   * **Station Telemetry**: Real-time overview of all gauging stations, current levels, and active/critical alert counts.
   * **Rivers Table**: View active rivers in Firestore and onboard additional Sri Lankan rivers (key, English/Sinhala/Tamil names, and coordinates) — newly added rivers immediately appear in the public river dropdowns.
   * **Subscriber Directory**: Search subscribers by name, phone, email, or GN zone; add new subscribers; edit locations; or remove records.
   * **Emergency Email Broadcast**: Filter recipients by target District (or select all subscribers), enter an advisory subject and message, and dispatch styled HTML emergency alerts via SMTP *(requires `SMTP_USER` and `SMTP_PASSWORD` in `backend/.env`)*.

---

## 4. Troubleshooting

| Symptom | Resolution |
|---|---|
| Dashboard shows *"Cannot reach the Python FastAPI backend (port 8000)"* | Run `npm run dev` from the repository root so both FastAPI (`8000`) and Next.js (`3000`) start together. |
| `/api/health` returns `503 degraded` | Verify `backend/serviceAccountKey.json` exists and `FIREBASE_DATABASE_ID=default` is set in `backend/.env`. |
| Email broadcast reports SMTP not configured | Add `SMTP_USER` and a Gmail App Password in `SMTP_PASSWORD` inside `backend/.env`, then restart the backend. |
