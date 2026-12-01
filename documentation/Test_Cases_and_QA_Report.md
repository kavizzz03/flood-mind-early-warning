# FloodMind — Test Cases & Quality Assurance Report

**Project:** FloodMind · **Team:** Team Fable Four · **Event:** DevFest AI Kasthiram 2026

---

## 1. Testing Strategy & Environment

FloodMind employs an automated multi-layer verification suite covering:
1. **REST API & Regional Filtering (`pytest` + FastAPI `TestClient`)**: Validates river-scoped endpoints, GN-to-station resolution, error status codes, subscriber session cookies, and admin route protection.
2. **Machine Learning Integrity (`pytest` + `joblib` + `xgboost`)**: Validates the presence of all historical datasets, all 28 trained station-horizon `.pkl` models, and live 18-feature DataFrame inference.
3. **Cryptographic & Session Security (`pytest` + `bcrypt` + `itsdangerous`)**: Validates password hashing, legacy `$2y$` bcrypt compatibility, tamper rejection, and cross-role session isolation.
4. **Database Migration Parser (`pytest`)**: Validates SQL dump parsing accuracy, exact record counts, and Firestore document ID / `river_key` enrichment.
5. **Frontend Logic & Static Type Safety (`node:test` + `tsc --noEmit`)**: Validates flood severity classification thresholds, cascading **River → District → Local Authority → GN Zone** filtering, and zero TypeScript compilation errors across all Next.js 16 pages.

### Command to Execute All Test Suites
```powershell
npm test
cd frontend && npx tsc --noEmit
```

---

## 2. Executed Test Case Matrix

| Test ID | Module | Test Case Description | Input / Precondition | Expected Outcome | Status |
|---|---|---|---|---|---|
| `TC-001` | Rivers API | Fetch active rivers from `/api/rivers` | Seeded `rivers` store (`kelani`) | Returns HTTP `200` with `key: "kelani"`, trilingual names, and coordinates | **PASS** |
| `TC-002` | Stations API | Filter stations by valid vs. unknown river key | `GET /api/stations?river=kelani` vs `?river=nonexistent` | Returns stations for `kelani` and empty array `[]` for unknown river | **PASS** |
| `TC-003` | Locations API | Filter administrative zones by river key | `GET /api/locations?river=kelani` vs `?river=nonexistent` | Returns `kelani` GN zones with `station_id` and `[]` for unknown river | **PASS** |
| `TC-004` | Zone Telemetry | Validate required `gn_zone` query parameter | `GET /api/zone-data` (omitting `gn_zone`) | Returns HTTP `400 Bad Request` | **PASS** |
| `TC-005` | Zone Telemetry | Resolve GN division to exact regional station | `GET /api/zone-data?gn_zone=Hanwella North (450)&river=kelani` | Resolves `Station 2 - Hanwella` (`11.41 m`), thresholds, and 4 forecast days | **PASS** |
| `TC-006` | ML Predictions API | Retrieve 4-day XGBoost predictions per station | `GET /api/predictions?river=kelani` | Returns station nodes with `XGBoost` Day `+1..+4` forecast arrays | **PASS** |
| `TC-007` | Subscriber Auth | Reject malformed Sri Lankan phone number | `POST /api/auth` (`action: "register"`, phone `0771234567`) | Returns `success: false` enforcing `947XXXXXXXX` format | **PASS** |
| `TC-008` | Subscriber Auth | Full register → session check → logout lifecycle | Valid subscriber payload (`94771234567`) | Sets HTTP-only cookie, `/api/auth` returns profile, logout clears cookie | **PASS** |
| `TC-009` | Admin Security | Block unauthenticated access to `/api/admin/stats` | `GET /api/admin/stats` without admin cookie; then `POST /api/admin/login` | Returns `401 Unauthorized` before login and `200 OK` with KPIs after login | **PASS** |
| `TC-010` | ML Datasets | Verify all training/evaluation datasets exist | Inspect `ml/datasets/*.csv` and `.json` | All 4 dataset files exist and have size `> 0` bytes | **PASS** |
| `TC-011` | ML Model Store | Verify all 28 station-horizon `.pkl` models exist | 7 stations × Days `1..4` in `ml/models/` | All 28 `.pkl` files present on disk | **PASS** |
| `TC-012` | ML Inference | Run live XGBoost inference on 18-feature vector | Load `hanwella_day1_model.pkl` and call `model.predict(df)` | Produces finite floating-point water-level delta without schema errors | **PASS** |
| `TC-013` | Security Core | Bcrypt round-trip, `$2y$` compatibility & token isolation | Hash/verify passwords; cross-check subscriber vs. admin tokens | Valid hashes pass; tampered tokens fail; subscriber token rejected by admin reader | **PASS** |
| `TC-014` | Data Migration | Parse seed SQL dump & enrich `river_key` | Parse `database/floodmind_kelani_latest.sql` | Parses `1` river, `7` stations, `67` zones, `126` logs, `437` predictions, `1` admin, `1` subscriber | **PASS** |
| `TC-015` | Frontend UI & TS | Alert severity classification, cascading zones & TypeScript | `node --test` + `npx tsc --noEmit` | Classifies `Normal`/`MINOR`/`MAJOR`/`CRITICAL` accurately; `0` TS compiler errors | **PASS** |

---

## 3. Execution Summary

* **Backend & ML Suite (`backend/tests/`)**: `11 passed, 0 failed`
* **Frontend Unit Suite (`frontend/tests/`)**: `2 passed, 0 failed`
* **TypeScript Compiler (`frontend/tsconfig.json`)**: `0 errors`
* **Overall QA Verdict**: **100% PASS**
