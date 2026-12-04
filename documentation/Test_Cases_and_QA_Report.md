# FloodMind — Test Cases & Quality Assurance Report

**Project:** FloodMind · **Team:** Team Fable Four · **Event:** DevFest AI Kasthiram 2026

---

## 1. Testing Strategy & Environment

FloodMind employs an automated multi-layer verification suite covering:
1. **REST API & Multi-Basin Filtering (`pytest` + FastAPI `TestClient`)**: Validates river-scoped endpoints across Kelani, Kalu, Nilwala, and Mahaweli, GN-to-station resolution, subscriber & Google Auth session cookies, ML scheduler/accuracy endpoints, and admin route protection.
2. **Machine Learning Integrity (`pytest` + `joblib` + `xgboost`)**: Validates all historical datasets (`Kelani`, `Kalu`, `Nilwala`, `Mahaweli`), all **84 trained station-horizon `.pkl` models** (`21 stations × Days 1..4`), negative-datum inference (`Weraganthota`), and `model_metrics.json` (`Asia/Colombo`).
3. **Official Anti-Spam & Auth Mail Systems (`pytest` + mocked `smtplib`)**: Validates `GET /api/admin/mail-status`, `POST /api/admin/mail-test`, `POST /api/admin/broadcast`, `POST /api/admin/alerts/dispatch`, `GET /api/admin/mail-recipients` (Firestore + Firebase Auth merge), `POST /api/admin/auth-mail-action`, and dual-MIME (`text/plain` + `text/html`) + RFC header (`Message-ID`, `Reply-To`, `X-Mailer`) generation.
4. **Cryptographic & Session Security (`pytest` + `bcrypt` + `itsdangerous`)**: Validates password hashing, legacy `$2y$` bcrypt compatibility, tamper rejection, and cross-role session isolation.
5. **Database Migration Parser (`pytest`)**: Validates SQL dump parsing accuracy across 4 rivers, 21 stations, 458 GN zones, and 286 `water_level_logs`.
6. **Frontend Logic & Static Type Safety (`node:test` + `tsc --noEmit`)**: Validates flood severity classification thresholds, cascading **River → District → Local Authority → GN Zone** filtering, accuracy/scheduler bounds, and zero TypeScript compilation errors across all Next.js 16 pages.

### Commands to Execute All Test Suites
```powershell
python -m pytest backend/tests -v
node --test frontend/tests/alert_and_zone.test.mjs
cd frontend; npx next typegen; npx tsc --noEmit --typeRoots ./node_modules/@types
```

---

## 2. Executed Test Case Matrix

| Test ID | Module | Test Case Description | Input / Precondition | Expected Outcome | Status |
|---|---|---|---|---|---|
| `TC-001` | Rivers API | Fetch active rivers from `/api/rivers` | Seeded `rivers` store | Returns HTTP `200` with active rivers, trilingual names, and coordinates | **PASS** |
| `TC-002` | Stations API | Filter stations by valid vs. unknown river key | `GET /api/stations?river=kalu` vs `?river=nonexistent` | Returns basin stations for valid river and `[]` for unknown river | **PASS** |
| `TC-003` | Locations API | Filter administrative zones by river key | `GET /api/locations?river=kalu` vs `?river=nonexistent` | Returns matching GN zones with `station_id` and `[]` for unknown river | **PASS** |
| `TC-004` | Zone Telemetry | Validate required `gn_zone` query parameter | `GET /api/zone-data` (omitting `gn_zone`) | Returns HTTP `400 Bad Request` | **PASS** |
| `TC-005` | Zone Telemetry | Resolve GN division to exact regional station | `GET /api/zone-data?gn_zone=Hanwella North (450)&river=kelani` | Resolves `Station 2 - Hanwella`, thresholds, and 4 forecast days | **PASS** |
| `TC-006` | ML Predictions & Scheduler | River-scoped ML run, accuracy report & scheduler intervals | `POST /api/predictions/run`, `GET /api/predictions/accuracy`, `POST /api/admin/ml-scheduler` | Returns `Asia/Colombo` forecasts, basin accuracies (`kelani`, `kalu`, `nilwala`, `mahaweli`), and rejects invalid intervals (`400`) | **PASS** |
| `TC-007` | Subscriber & Google Auth | Reject malformed phone, register lifecycle, Google Auth | `POST /api/auth` (`register`, `login`, `logout`, `google_auth`) | Enforces `947XXXXXXXX`, sets HTTP-only cookie, links/creates Google user | **PASS** |
| `TC-008` | Admin Security | Block unauthenticated access to `/api/admin/stats` | `GET /api/admin/stats` without admin cookie; then `POST /api/admin/login` | Returns `401 Unauthorized` before login and `200 OK` with KPIs after login | **PASS** |
| `TC-009` | Admin & Alert Mail | Mail status, test mail, broadcast & alert dispatch | `/api/admin/mail-status`, `/mail-test`, `/broadcast`, `/alerts/dispatch` | Requires admin auth (`401` when anon); sends dual-MIME `text/plain` + `text/html` with `Message-ID`, `Reply-To`, `X-Mailer` | **PASS** |
| `TC-010` | Unified Auth Mail | Merge Firestore + Firebase Auth users & send verification mail | `GET /api/admin/mail-recipients`, `POST /api/admin/auth-mail-action` | Merges Auth + DB users and dispatches official verification link via SMTP | **PASS** |
| `TC-011` | ML Datasets | Verify all training/evaluation datasets exist | Inspect `ml/datasets/*.csv` and `.json` | All 6 dataset files (`kelani`, `kalu`, `nilwala`, `mahaweli`, etc.) exist and are non-empty | **PASS** |
| `TC-012` | ML Model Store | Verify all 84 station-horizon `.pkl` models exist | `21 stations × Days 1..4` in `ml/models/` | All 84 `.pkl` files present on disk | **PASS** |
| `TC-013` | ML Metrics & Inference | Verify `model_metrics.json` & live inference (incl. negative datum) | Load `hanwella`, `magura`, `ellagawa`, `thalgahagoda`, `panadugama`, `manampitiya`, `peradeniya`, `weraganthota` `.pkl` | `total_models == 84`, `overall.accuracy_pct >= 80.0` (`90.79%`), all predictions finite | **PASS** |
| `TC-014` | i18n Alert Templates | Normalize languages & render trilingual SMS/Email alerts | `en`, `si`, `ta` across `minor`, `major`, `critical` | Renders localized alerts cleanly with English fallback | **PASS** |
| `TC-015` | Security Core | Bcrypt round-trip, `$2y$` compatibility & token isolation | Hash/verify passwords; cross-check subscriber vs. admin tokens | Valid hashes pass; tampered tokens fail; subscriber token rejected by admin reader | **PASS** |
| `TC-016` | Data Migration | Parse seed SQL dump & enrich `river_key` | Parse `database/floodmind_kelani_latest.sql` | Parses `4` rivers, `21` stations, `458` GN zones, `286` `water_level_logs`, `493` predictions, `42` thresholds, `14` impact zones, `56` weather logs | **PASS** |
| `TC-017` | Frontend UI & TS | Alert severity classification, cascading zones, accuracy bounds & TS | `node --test` + `npx tsc --noEmit` | `3/3` unit tests pass; `0` TypeScript compiler errors | **PASS** |

---

## 3. Execution Summary

* **Backend & ML Suite (`backend/tests/`)**: `25 passed, 0 failed`
* **Frontend Unit Suite (`frontend/tests/`)**: `3 passed, 0 failed`
* **TypeScript Compiler (`frontend/tsconfig.json`)**: `0 errors`
* **Overall QA Verdict**: **100% PASS**
