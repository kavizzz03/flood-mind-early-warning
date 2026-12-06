# FloodMind — User & Administrator Manual

**Project:** FloodMind · **Team:** Team Fable Four · **Event:** DevFest AI Kasthiram 2026

---

## 1. Prerequisites & Installation

### System Requirements
* **Python** `3.11+` (`3.12` in Docker)
* **Node.js** `22+` and `npm`
* **Google Firebase Project** with Cloud Firestore & Authentication enabled (`serviceAccountKey.json` placed in `backend/`, or `FIREBASE_CREDENTIALS_JSON` on Render)

### Initial Setup (`backend/.env`)
```env
DB_BACKEND=firebase
FIREBASE_CREDENTIALS_PATH=./serviceAccountKey.json
FIREBASE_DATABASE_ID=default
TIMEZONE=Asia/Colombo

# Option 1 (Recommended for Render Free Tier — sends over HTTPS port 443):
RESEND_API_KEY=re_xxxxxxxxxxxxx
# or BREVO_API_KEY=xkeysib-xxxxxxxxxxxxx
SMTP_FROM_EMAIL=your-verified-sender@example.com
SMTP_FROM_NAME=FloodMind Early Warning System

# Option 2 (Local / Paid Hosting — Gmail SMTP with 16-char App Password):
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-gmail@gmail.com
SMTP_PASSWORD=your-16-char-gmail-app-password
```

### Starting the Platform
* **Local Development:**
  ```powershell
  pip install -r backend/requirements.txt
  cd frontend; npm install; cd ..
  npm run dev
  ```
* **Docker Compose:**
  ```powershell
  docker compose up --build
  ```
* **Render Deployment:** Deploy `backend/Dockerfile` (`Health Check: /api/health`) and `frontend/Dockerfile` (`BACKEND_API_URL=https://<backend>.onrender.com/api`, plus `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` and `NEXT_PUBLIC_FIREBASE_*`).

---

## 2. Citizen User Guide

### Step 1: Select Language & River Basin (`/`)
1. Open the web app and choose **English**, **සිංහල**, or **தமிழ்**.
2. Select **Kelani River**, **Kalu Ganga**, **Nilwala Ganga**, or **Mahaweli Ganga** and click **View**.

### Step 2: Regional Water Levels & Landslide Early Warnings (`/dashboard`)
1. Select **River → District → Local Authority → GN Zone** (458 supported GN divisions) to view **strictly your local gauging station's** live water level, rainfall, temperature, humidity, Google Map pin, 4-day forecast, and 7-day trend.
2. Click **Landslides** (`නායයෑම්` / `நிலச்சரிவு`) in the **top header navigation bar** (or scroll to the **Landslide Early Warning & Road Safety** section):
   * Displays **Current 24-Hour Landslide Announcements** from **DMC & NBRO** with Level 3 (Red), Level 2 (Amber), and Level 1 (Yellow) DSDs, validity period, special attention areas, and an animated landslide/roadblock visual.
   * If no announcement was issued in the last 24 hours, clearly shows **"No Active Landslide Warnings Issued in the Last 24 Hours"** and lists **Past Landslide Warning Announcements** for reference.
   * When your selected or logged-in **District** has an active 24-hour landslide warning, a **District Landslide Warning Popup** appears automatically with affected DSDs and `117` emergency guidance.

### Step 3: Register / Google Sign-In & Analysis Tools
* Register via `947XXXXXXXX` or **Continue with Google** (Firebase Auth).
* Explore **Forecast (`/predictions`)**, **History (`/historical`)**, **Analytics (`/analytics`)**, **Live Monitor (`/water-monitor`)**, and **AskFlow AI**.

---

## 3. Administrator Guide (`/admin`)

1. Sign in at `/admin` on the frosted river-hero **Administrator Sign In** screen.
2. Navigate using the **fixed, non-scrolling collapsible sidebar** (`«` / `»` toggle, **FloodMind Dev Team** footer) and **hydrological navy top header**:
   * **Station Telemetry**: Live KPIs and station water-level table across all 4 basins.
   * **ML Forecast & Scheduler**:
     * Run 4-Day XGBoost forecasts (`All Rivers`, per-basin, `All Rivers + DMC Landslide Auto-Sync`, or `DMC Landslide Auto-Script Only`).
     * Configure the `Asia/Colombo` **Auto-Scheduler** (`1h`–`1w`) with the **"Also run DMC Landslide Auto-Script"** toggle (fetches only new reports, skips duplicates, auto-deletes downloaded PDFs).
   * **Landslide Alerts** *(New Sidebar Module)*:
     * Click **Sync New DMC Reports** to scrape `dmc.gov.lk`, parse NBRO PDFs, save new records to Firestore + local 429-safe mirror, and delete temporary PDFs.
     * Search, filter by District / Warning Level, adjust page size (`10`–`100` rows/page for large datasets), **Inspect** full District/DSD details, **Add Manual Marking**, toggle Active/Archived, or Delete.
   * **Rivers Management**: Onboard rivers, stations, and GN zones.
   * **Subscriber Directory**: Manage subscribers or click **Mail** to open the Quick Mail Popup.
   * **Mail & Alert Center**: Check HTTPS/SMTP status, send test admin mail, dispatch automated zone-matched flood alerts, search/filter the **All DB & Authentication Mail Directory**, and control Firebase Auth emails (`Verify Mail`, `Reset Mail`, `Enable`/`Disable`).
   * **Translation Reports**: Moderate citizen translation feedback (`en` / `si` / `ta`).

---

## 4. Troubleshooting

| Symptom | Resolution |
|---|---|
| Render Free Tier SMTP timeout / blocked | Set `RESEND_API_KEY` or `BREVO_API_KEY` in Render Backend Environment Variables to send official emails over HTTPS (`443`). |
| Firebase Spark 429 Quota Exceeded | FloodMind automatically serves cached/mirrored data (`database/floodmind_kelani_latest.sql` and `database/landslide_reports.json`) until daily quota resets. |
| Google Maps shows *"Oops! Something went wrong"* | Add `https://<your-frontend>.onrender.com/*` to **Google Cloud Console → Credentials → Maps API Key → Website Restrictions**. |
