# 🌊 FloodMind Kelani

> **Advanced Hydrological Telemetry & Early Warning Command Framework**
> Real-time river basin monitoring and disaster risk mitigation gateway engineered for the Kelani River Basin, Sri Lanka.

## Architecture

| Folder | What it is |
|---|---|
| `frontend/` | **Next.js (App Router, TypeScript, Tailwind v4, Chart.js)** – splash, dashboard, historical analysis, analytics, live water monitor |
| `backend/` | PHP + MySQL: JSON API in `backend/api/`, alert/mail scripts, sensor ingestion, Python ML/bridge scripts |
| `admin/` | PHP admin portal (login, dashboard, subscriber management, email broadcast) |
| `legacy/frontend-php/` | The original PHP frontend pages (kept for reference) |
| `DB/` | MySQL dump (`floodmind kelani` database) |

The Next.js app never talks to MySQL directly. Requests to `/php/*` are proxied (see `frontend/next.config.ts`)
to `http://localhost/floodmind/backend/api/*`, which keeps PHP session cookies same-origin.

## Running locally

1. Start **Apache** and **MySQL** in XAMPP; import `DB/floodmind_kelani (3).sql` into a database named `floodmind kelani`.
2. Copy/sync `backend/` and `admin/` to `C:\xampp\htdocs\floodmind\`.
3. Frontend:
   ```bash
   cd frontend
   npm install
   npm run dev        # http://localhost:3000
   ```
   Use `BACKEND_API_URL` (server-side) and `NEXT_PUBLIC_PHP_URL` to point at a different PHP host.

| Page | URL |
|---|---|
| Splash | http://localhost:3000/ |
| Dashboard | http://localhost:3000/dashboard |
| Historical analysis | http://localhost:3000/historical |
| Station analytics | http://localhost:3000/analytics |
| Live water monitor | http://localhost:3000/water-monitor |
| Admin login | http://localhost/floodmind/admin/admin_login.php |

## JSON API (`backend/api/`)

`landing.php`, `locations.php`, `zone_data.php?gn_zone=`, `station_history.php?station_id=`, `stations.php`,
`analytics_series.php?range=&station_id=`, `historical_matrix.php?range=`, `auth.php` (GET profile / POST register·login·update·delete·logout).

## Tech stack

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Chart.js · PHP 8 + PDO · MySQL/MariaDB · scikit-learn models · PHPMailer · Open-Meteo API · Arduino sensors.
