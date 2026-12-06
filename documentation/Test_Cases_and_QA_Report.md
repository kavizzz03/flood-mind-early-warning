# FloodMind — Test Cases & Quality Assurance Report

**Project:** FloodMind · **Team:** Team Fable Four · **Event:** DevFest AI Kasthiram 2026

---

## 1. Testing Strategy & Environment

FloodMind employs an automated multi-layer verification suite covering:
1. **REST API & Multi-Basin Filtering (`pytest` + FastAPI `TestClient`)**: Validates river-scoped endpoints across Kelani, Kalu, Nilwala, and Mahaweli, GN-to-station resolution, subscriber & Google Auth cookies, ML scheduler (`include_landslide_sync`) & accuracy endpoints, and admin route protection.
2. **DMC / NBRO Landslide Service & Endpoints (`pytest`)**: Validates deterministic `landslide_doc_id` duplicate prevention, DSD cell & superscript parsing, automatic PDF deletion after DB save, local 429-safe mirror fallback, pagination, and Admin CRUD (`GET/POST/PUT/DELETE /api/admin/landslides`, `GET /api/landslides`).
3. **Machine Learning Integrity (`pytest` + `joblib` + `xgboost`)**: Validates all 6 historical datasets, all **84 trained `.pkl` models** (`21 stations × Days 1..4`), negative-datum inference (`Weraganthota`), and `model_metrics.json` (`90.79%` overall accuracy).
4. **Official Anti-Spam & Render-Safe Mailer (`pytest` + mocked `smtplib`)**: Validates `mail-status`, `mail-test`, `broadcast`, `alerts/dispatch`, `mail-recipients` (Firestore + Firebase Auth merge), `auth-mail-action`, and Dual-MIME (`text/plain` + `text/html`) + RFC header (`Message-ID`, `Reply-To`, `X-Mailer`) generation.
5. **Cryptographic Security & SQL Migration (`pytest`)**: Validates `$2y$` bcrypt compatibility, cross-role token isolation, and parsing of `4` rivers, `21` stations, `458` GN zones, and `370` `water_level_logs`.
6. **Frontend Logic & Static Type Safety (`node:test` + `tsc --noEmit`)**: Validates flood severity classification, cascading zones, accuracy/scheduler bounds, and zero TypeScript errors across all Next.js 16 pages and components.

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
| `TC-004` | Zone Telemetry | Validate required `gn_zone` & resolve exact station | `GET /api/zone-data` vs `?gn_zone=Hanwella North (450)&river=kelani` | `400` when missing; resolves `Station 2 - Hanwella` & 4 forecast days | **PASS** |
| `TC-005` | ML Predictions & Scheduler | River-scoped ML run, accuracy & scheduler (`include_landslide_sync`) | `POST /api/predictions/run`, `GET /api/predictions/accuracy`, `POST /api/admin/ml-scheduler` | Returns `Asia/Colombo` forecasts, 4-basin accuracies, accepts `1h`–`1w`, rejects invalid intervals (`400`) | **PASS** |
| `TC-006` | Subscriber & Google Auth | Phone validation, register/logout lifecycle & Google Auth | `POST /api/auth` (`register`, `login`, `logout`, `google_auth`) | Enforces `947XXXXXXXX`, sets HTTP-only cookie, links/creates Google user | **PASS** |
| `TC-007` | Admin Security | Block unauthenticated access to admin routes | `GET /api/admin/stats` before/after login | Returns `401 Unauthorized` before login and `200 OK` after login | **PASS** |
| `TC-008` | Admin & Alert Mail | Mail status, test mail, broadcast & alert dispatch | `/api/admin/mail-status`, `/mail-test`, `/broadcast`, `/alerts/dispatch` | Requires admin auth; sends Dual-MIME `text/plain` + `text/html` with `Message-ID`, `Reply-To`, `X-Mailer` | **PASS** |
| `TC-009` | Unified Auth Mail | Merge Firestore + Firebase Auth users & send verification mail | `GET /api/admin/mail-recipients`, `POST /api/admin/auth-mail-action` | Merges Auth + DB users and dispatches official verification link | **PASS** |
| `TC-010` | Landslide Dedup & Cleanup | Deterministic doc ID, DSD parsing, dedup & PDF deletion | `test_landslide_service.py` (2 consecutive sync runs) | Run 1 saves `1` & deletes PDF (`deleted_pdfs == 1`, file unlinked); Run 2 skips (`newly_saved == 0`, `skipped_existing == 1`) | **PASS** |
| `TC-011` | Landslide API & CRUD | Public `/api/landslides`, admin paginated search/filter & CRUD | `GET/POST/PUT/DELETE /api/admin/landslides`, `POST /api/admin/landslides/sync` | Enforces admin auth (`401`); paginates, filters by district/level, creates/updates/deletes cleanly | **PASS** |
| `TC-012` | ML Datasets & 84 Models | Verify all 6 datasets, 84 `.pkl` models & `model_metrics.json` | `ml/datasets/*`, `21 stations × Days 1..4`, `model_metrics.json` | All 84 models exist; `total_models == 84`, `overall.accuracy_pct == 90.79%` | **PASS** |
| `TC-013` | ML Inference | Live XGBoost inference across all 4 basins (incl. negative datum) | `hanwella`, `magura`, `ellagawa`, `thalgahagoda`, `panadugama`, `manampitiya`, `peradeniya`, `weraganthota` `.pkl` | All 8 parametrized inference tests produce finite predictions | **PASS** |
| `TC-014` | i18n Alert Templates | Normalize languages & render trilingual SMS/Email alerts | `en`, `si`, `ta` across `minor`, `major`, `critical` | Renders localized alerts cleanly with English fallback | **PASS** |
| `TC-015` | Security Core | Bcrypt round-trip, `$2y$` compatibility & token isolation | Hash/verify passwords; cross-check subscriber vs. admin tokens | Valid hashes pass; tampered tokens fail; cross-role tokens rejected | **PASS** |
| `TC-016` | Data Migration | Parse seed SQL dump & enrich `river_key` | Parse `database/floodmind_kelani_latest.sql` | Parses `4` rivers, `21` stations, `458` GN zones, `370` `water_level_logs`, `493` predictions, `42` thresholds | **PASS** |
| `TC-017` | Frontend UI & TS | Alert severity classification, cascading zones, accuracy bounds & TS | `node --test` + `npx tsc --noEmit` | `3/3` unit tests pass; `0` TypeScript compiler errors | **PASS** |

---

## 3. Execution Summary

* **Backend, ML, Mail & Landslide Suite (`backend/tests/`)**: `29 passed, 0 failed`
* **Frontend Unit Suite (`frontend/tests/`)**: `3 passed, 0 failed`
* **TypeScript Compiler (`frontend/tsconfig.json`)**: `0 errors`
* **Overall QA Verdict**: **100% PASS**
