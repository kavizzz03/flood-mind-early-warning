# FloodMind — User & Administrator Manual

**Project:** FloodMind · **Team:** Team Fable Four · **Event:** DevFest AI Kasthiram 2026

---

## 1. Prerequisites & Installation

### System Requirements
* **Python** `3.11+`
* **Node.js** `20+` and `npm`
* **Google Firebase Project** with Cloud Firestore & Authentication enabled (`serviceAccountKey.json` placed in `backend/`)
* *(Optional)* **Docker & Docker Compose** for containerized deployment

### Initial Setup
1. **Configure Backend Environment:**
   ```powershell
   cd backend
   copy .env.example .env
   ```
   Configure `backend/.env`:
   ```env
   DB_BACKEND=firebase
   FIREBASE_CREDENTIALS_PATH=./serviceAccountKey.json
   FIREBASE_DATABASE_ID=default

   # Official SMTP Mailer (Gmail App Password required for live email delivery)
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your-gmail@gmail.com
   SMTP_PASSWORD=your-16-char-gmail-app-password
   SMTP_FROM_EMAIL=your-gmail@gmail.com
   SMTP_FROM_NAME=FloodMind Early Warning System
   ```
2. **Install Dependencies:**
   ```powershell
   pip install -r backend/requirements.txt
   cd frontend; npm install; cd ..
   ```
3. **Seed Cloud Firestore (First Run Only):**
   ```powershell
   npm run migrate:firestore
   ```

### Starting the Platform
* **Local Development (Single Command):**
  ```powershell
  npm run dev
  ```
* **Docker Compose:**
  ```powershell
  docker compose up --build
  ```
* **Citizen & Admin Web App:** http://localhost:3000
* **Python FastAPI Swagger Docs:** http://127.0.0.1:8000/docs

---

## 2. Citizen User Guide

### Step 1: Select Language & River Basin (`/`)
1. Open **http://localhost:3000**.
2. Switch between **English**, **සිංහල (Sinhala)**, or **தமிழ் (Tamil)** using the language pills.
3. Choose an active river basin from the dropdown (**Kelani River**, **Kalu Ganga**, **Nilwala Ganga**, or **Mahaweli Ganga**) and click **View**.
4. The **Basin Splash Screen (`/splash`)** displays the real-time basin water level and 24-hour precipitation outlook before transitioning to the dashboard (click **Skip →** anytime).

### Step 2: View Your Region's Water Level (`/dashboard`)
1. Locate the **Regional Station Targeting** panel on the dashboard.
2. Select in order:
   1. **River** *(Kelani, Kalu, Nilwala, or Mahaweli)*
   2. **District**
   3. **Local Authority** *(Municipal Council, Urban Council, or Pradeshiya Sabha)*
   4. **GN Zone** *(458 supported Grama Niladhari divisions)*
3. Once a GN Zone is selected:
   * FloodMind resolves the **exact governing gauging station** (out of 21 stations).
   * The **4 KPI cards** update to show **only that station's** live water level (`m`/`ft`), rainfall (`mm`), temperature (`°C`), and humidity (`%`).
   * If the gauge exceeds Alert, Minor, Major, or Critical thresholds, an **automated Flood Warning Modal** appears immediately with localized safety guidance.
   * **Google Maps** centers directly on your station's coordinates with Map/Satellite toggle and zoom controls.
   * Below the map, review the **4-Day Hydro-Meteorological Forecast** and **Past 7 Days Water Level Trend**.

### Step 3: Register or Sign In with Google
1. In the **Subscriber Panel**, choose **Register** (`947XXXXXXXX` mobile number, email, and GN zone) or click **Continue with Google** (Firebase Authentication).
2. Signed-in citizens have their registered GN Zone auto-loaded on every visit and receive localized flood alerts when thresholds are crossed.

### Step 4: Explore Analysis & Prediction Modules
* **Past Water Level Analysis (`/historical`)**: Compare multi-station water depth, rainfall, and humidity across `6H` to `1Y` horizons.
* **Future Water Level Prediction (`/predictions`)**: View Day `+1` to Day `+4` **XGBoost** water-level forecasts (`84` models) across all 4 basins.
* **Station Analytics & Forecast (`/analytics`)**: Inspect station threshold curves alongside live 4-day precipitation & temperature outlooks.
* **Live Water Monitor (`/water-monitor`)**: Auto-refreshing 30-second station status grid.

---

## 3. Administrator Guide (`/admin`)

1. Navigate to **http://localhost:3000/admin** and sign in on the frosted river-hero **Administrator Sign In** screen (with password visibility toggle and links to Public Home / Live Dashboard).
2. Navigate using the **fixed, collapsible left sidebar** (collapse/expand with `«` / `»` button) and the **hydrological navy top header** (module breadcrumb, `Firestore Live` badge, `Asia/Colombo` IST clock, quick links, and refresh button):
   * **Station Telemetry**: Basin KPIs (`Subscribers`, `Stations`, `Active Alerts`, `Critical Alerts`) and live station water-level table.
   * **ML Forecast & Scheduler**: Trigger on-demand 4-day XGBoost runs (All Rivers or per-basin), configure the `Asia/Colombo` **Auto-Scheduler** (`1h`, `2h`, `4h`, `6h`, `1d`, `2d`, `1w`), inspect **Prediction vs Actual** charts, and review **Model Performance** (`Accuracy %`, `MAE`, `RMSE`) per basin (`Kelani`, `Kalu`, `Nilwala`, `Mahaweli`).
   * **Rivers Management**: View and onboard rivers, stations, and GN zones.
   * **Subscriber Directory**: Search, add, edit, or delete subscribers, or click **Mail** on any row to open the Quick Official Mail popup pre-targeted to that user.
   * **Mail & Alert Center**:
     * **SMTP Status & Test**: Verify `backend/.env` SMTP readiness and click **Send Test Admin Email**.
     * **Automated Flood Alert Mail System**: View currently alerted stations and matched GN-zone subscribers, and click **Dispatch Active Flood Alerts** to send localized dual-MIME flood warnings + an admin summary.
     * **All DB & Authentication Mail Directory**: Search and filter recipients area-wise (**Source**: `All`, `Firestore Subscribers`, `Firebase Auth Users`, `Synced`; **River Basin**; **District**; **Local Authority**; **GN Zone**), multi-select with checkboxes, add extra emails, control Firebase Auth users (**Verify Mail**, **Reset Mail**, **Enable/Disable**), or open the **Quick Mail Popup** with 1-click presets (`Flood Alert`, `Evacuation`, `All-Clear`, `Auth Notice`).
   * **Translation Reports**: Review and moderate citizen translation feedback (`en` / `si` / `ta`).

---

## 4. Troubleshooting

| Symptom | Resolution |
|---|---|
| Dashboard cannot reach FastAPI backend (`8000`) | Run `npm run dev` from the repository root (or `docker compose up`) so both FastAPI (`8000`) and Next.js (`3000`) run together. |
| `/api/health` returns `503 degraded` | Verify `backend/serviceAccountKey.json` exists and `FIREBASE_DATABASE_ID=default` is set in `backend/.env`. |
| Mailer reports `SMTP credentials are not configured` | Set `SMTP_USER` and a 16-character Gmail App Password in `SMTP_PASSWORD` inside `backend/.env`, then restart the backend. |
| Emails land in spam | Ensure `SMTP_FROM_EMAIL` matches `SMTP_USER` (handled automatically by `effective_from_email` when default placeholder is present) and use a verified Gmail/domain sender; FloodMind sends dual-MIME (`text/plain` + `text/html`) with `Message-ID` and `Reply-To` headers. |
