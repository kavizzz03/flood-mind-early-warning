"""FastAPI router exposing the complete FloodMind Kelani Python API backed by Firebase Firestore."""

from collections import defaultdict
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import html
import re
import smtplib
import ssl
import time
from typing import Any, Dict, List, Optional, Union

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse

from app.core.alerts_i18n import normalize_language, render_email_alert
from app.core.config import get_settings
from app.core.firebase import check_firebase_connection, get_firestore_client, verify_google_id_token
from app.core.postgres import check_postgres_connection
from app.core.security import (
    create_admin_token,
    create_session_token,
    hash_password,
    read_admin_token,
    read_session_token,
    verify_password,
)
from app.models.schemas import (
    AdminAuthResultOut,
    AdminLoginIn,
    AdminMeOut,
    AdminStatsOut,
    AdminSubscriberIn,
    AnalyticsSeriesOut,
    AuthActionIn,
    AuthMeOut,
    AuthResultOut,
    BroadcastIn,
    HistoryPointOut,
    LandingDataOut,
    MatrixStationOut,
    MLRunRequestIn,
    MLRunResultOut,
    MLSchedulerConfigIn,
    MLSchedulerStatusOut,
    PredictionAccuracyReportOut,
    ProfileOut,
    RiverCreateIn,
    RiverOut,
    SensorReadingIn,
    StationInfoOut,
    StationPredictionNodeOut,
    TranslationFeedbackIn,
    TranslationFeedbackOut,
    TranslationFeedbackPatchIn,
    ZoneDataOut,
    ZoneOut,
)
from app.repositories.firestore_repo import FirestoreRepository
from app.repositories.postgres_repo import PostgresRepository

router = APIRouter(prefix="/api", tags=["FloodMind API"])
PHONE_REGEX = re.compile(r"^947[01245678]\d{7}$")
ADMIN_COOKIE_NAME = "floodmind_admin_session"
RepoType = Union[FirestoreRepository, PostgresRepository]


def get_repo() -> RepoType:
    """Dependency returning the active repository (Firestore by default)."""
    backend = get_settings().db_backend.strip().lower()
    if backend == "postgres":
        return PostgresRepository()
    return FirestoreRepository(get_firestore_client())


def get_firestore_repo() -> FirestoreRepository:
    return FirestoreRepository(get_firestore_client())


def _current_phone(request: Request) -> Optional[str]:
    cookie_name = get_settings().session_cookie_name
    return read_session_token(request.cookies.get(cookie_name))


def _set_session_cookie(response: Response, phone_number: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.session_cookie_name,
        value=create_session_token(phone_number),
        httponly=True,
        samesite="lax",
        max_age=settings.session_max_age_seconds,
        path="/",
    )


def _clear_session_cookie(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(key=settings.session_cookie_name, path="/")


def _require_admin(request: Request, repo: FirestoreRepository) -> Dict[str, Any]:
    username = read_admin_token(request.cookies.get(ADMIN_COOKIE_NAME))
    if not username:
        raise HTTPException(status_code=401, detail="Admin authentication required")
    admin = repo.get_admin(username)
    if not admin:
        raise HTTPException(status_code=401, detail="Admin session invalid")
    return admin


@router.get("/health")
def health() -> Dict[str, Any]:
    """Health check verifying FastAPI and active database connectivity."""
    backend = get_settings().db_backend.strip().lower()
    if backend == "postgres":
        err = check_postgres_connection()
        db_name = "postgresql"
    else:
        err = check_firebase_connection()
        db_name = "firebase-firestore"
    if err:
        return JSONResponse(status_code=503, content={"status": "degraded", "database": db_name, "error": err})
    return {"status": "ok", "backend": "python-fastapi", "database": db_name}


@router.get("/rivers", response_model=List[RiverOut])
def get_rivers(repo: FirestoreRepository = Depends(get_firestore_repo)) -> List[Dict[str, Any]]:
    """Return all active rivers from the Firestore rivers collection."""
    return repo.list_rivers(only_active=True)


@router.get("/landing", response_model=LandingDataOut)
@router.get("/landing.php", response_model=LandingDataOut, include_in_schema=False)
def get_landing(
    river: str = Query(default=""),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    return repo.get_landing_summary(river or None)


@router.get("/locations", response_model=List[ZoneOut])
@router.get("/locations.php", response_model=List[ZoneOut], include_in_schema=False)
def get_locations(
    river: str = Query(default=""),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> List[Dict[str, Any]]:
    return repo.list_locations(river or None)


@router.get("/stations", response_model=List[StationInfoOut])
@router.get("/stations.php", response_model=List[StationInfoOut], include_in_schema=False)
def get_stations(
    river: str = Query(default=""),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> List[Dict[str, Any]]:
    return repo.list_stations_with_latest(river or None)


@router.get("/zone-data", response_model=ZoneDataOut)
@router.get("/zone_data.php", response_model=ZoneDataOut, include_in_schema=False)
def get_zone_data(
    gn_zone: str = Query(default=""),
    river: str = Query(default=""),
    district: str = Query(default=""),
    local_authority: str = Query(default=""),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    if not gn_zone.strip():
        raise HTTPException(status_code=400, detail="gn_zone required")
    return repo.get_zone_data(gn_zone, river or None, district or None, local_authority or None)


@router.get("/station-history", response_model=List[HistoryPointOut])
@router.get("/station_history.php", response_model=List[HistoryPointOut], include_in_schema=False)
def get_station_history(
    station_id: int = Query(default=0),
    days: int = Query(default=7, ge=1, le=365),
    end: Optional[str] = Query(default=None),
    repo: RepoType = Depends(get_repo),
) -> List[Dict[str, Any]]:
    return repo.get_station_history(station_id, days=days, end_before=end)


@router.get("/analytics-series", response_model=AnalyticsSeriesOut)
@router.get("/analytics_series.php", response_model=AnalyticsSeriesOut, include_in_schema=False)
def get_analytics_series(
    range: str = Query(default="24h"),
    station_id: int = Query(default=1),
    repo: RepoType = Depends(get_repo),
) -> Dict[str, Any]:
    return repo.get_analytics_series(range, station_id)


@router.get("/historical-matrix", response_model=List[MatrixStationOut])
@router.get("/historical_matrix.php", response_model=List[MatrixStationOut], include_in_schema=False)
def get_historical_matrix(
    range: str = Query(default="24h"),
    river: str = Query(default=""),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> List[Dict[str, Any]]:
    return repo.get_historical_matrix(range, river or None)


@router.get("/predictions", response_model=List[StationPredictionNodeOut])
def get_predictions(
    river: str = Query(default=""),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> List[Dict[str, Any]]:
    """Return 4-day ML inundation forecasts and current telemetry for stations in the selected river."""
    return repo.get_predictions_overview(river or None)


@router.post("/predictions/run", response_model=MLRunResultOut)
def trigger_ml_forecast(
    river: str = Query(default=""),
    body: Optional[MLRunRequestIn] = Body(default=None),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Execute the Python 4-day XGBoost forecast pipeline for a selected river or all rivers."""
    river_scope = (body.river_key if body and body.river_key else river) or "all"
    try:
        return repo.run_ml_forecast(river_key=river_scope, trigger="manual")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Forecast pipeline error: {exc}") from exc


@router.get("/predictions/accuracy", response_model=PredictionAccuracyReportOut)
def get_prediction_accuracy(
    river: str = Query(default=""),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Compare predicted water levels vs current actual DB water levels and validation metrics."""
    return repo.get_prediction_accuracy_report(river or None)


@router.post("/readings", status_code=201)
def create_reading(
    body: SensorReadingIn,
    repo: RepoType = Depends(get_repo),
) -> Dict[str, Any]:
    """Ingest a new hydrological sensor reading."""
    try:
        record = repo.insert_water_level_log(body.model_dump())
        return {"success": True, "reading": record}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ==============================================================================
# Subscriber Authentication & Profile
# ==============================================================================
@router.get("/auth", response_model=AuthMeOut)
@router.get("/auth.php", response_model=AuthMeOut, include_in_schema=False)
def auth_me(request: Request, repo: RepoType = Depends(get_repo)) -> Dict[str, Any]:
    return {"profile": repo.get_public_profile(_current_phone(request))}


@router.post("/auth", response_model=AuthResultOut)
@router.post("/auth.php", response_model=AuthResultOut, include_in_schema=False)
def auth_action(
    body: AuthActionIn,
    request: Request,
    response: Response,
    repo: RepoType = Depends(get_repo),
) -> Dict[str, Any]:
    signed_phone = _current_phone(request)
    action = body.action.strip()

    def fail(msg: str) -> Dict[str, Any]:
        return {
            "success": False,
            "type": "error",
            "message": msg,
            "profile": repo.get_public_profile(signed_phone),
        }

    def ok(msg: str, phone_override: Optional[str] = None) -> Dict[str, Any]:
        target_phone = phone_override if phone_override is not None else signed_phone
        return {
            "success": True,
            "type": "success",
            "message": msg,
            "profile": repo.get_public_profile(target_phone),
        }

    if action == "google_login":
        if not body.google_id_token.strip():
            return fail("Missing Google authentication token.")
        try:
            claims = verify_google_id_token(body.google_id_token.strip())
        except Exception:
            return fail("Google authentication failed: invalid or expired token.")

        google_uid = str(claims.get("uid") or claims.get("sub") or "")
        email = str(claims.get("email") or "").strip()
        name = str(claims.get("name") or "").strip()

        user = repo.get_subscriber_by_google_uid(google_uid) if hasattr(repo, "get_subscriber_by_google_uid") else None
        if not user and email and hasattr(repo, "get_subscriber_by_email"):
            user = repo.get_subscriber_by_email(email)
            if user and google_uid:
                repo.update_subscriber(user["phone_number"], {"google_uid": google_uid, "auth_provider": "google"})

        if user:
            _set_session_cookie(response, user["phone_number"])
            return ok("Signed in with Google.", user["phone_number"])

        return {
            "success": False,
            "type": "error",
            "message": "Google account verified! Complete your phone number, address, and GN zone to finish registration.",
            "profile": None,
            "needs_registration": True,
            "google_prefill": {
                "full_name": name,
                "email": email,
                "google_uid": google_uid,
            },
        }

    if action == "register":
        phone = re.sub(r"\s+", "", body.phone_number.strip())
        name = body.full_name.strip()
        email = body.email.strip()
        address = body.address.strip()
        district = body.district.strip()
        authority = body.local_authority.strip()
        gn = body.gn_zone.strip()
        password = body.password

        google_uid = ""
        auth_provider = "password"
        if body.google_id_token.strip():
            try:
                claims = verify_google_id_token(body.google_id_token.strip())
            except Exception:
                return fail("Google authentication failed: invalid or expired token.")
            google_uid = str(claims.get("uid") or claims.get("sub") or "")
            email = email or str(claims.get("email") or "").strip()
            name = name or str(claims.get("name") or "").strip()
            auth_provider = "google"

        if not PHONE_REGEX.match(phone):
            return fail("Phone number invalid. Use format 947XXXXXXXX.")
        if not all([name, email, district, authority, gn]):
            return fail("Missing required fields or location selection.")
        if auth_provider == "password" and not password:
            return fail("Password is required.")
        if repo.get_subscriber(phone):
            return fail("This phone number is already registered.")

        subscriber_payload: Dict[str, Any] = {
            "phone_number": phone,
            "password_hash": hash_password(password) if password else "",
            "full_name": name,
            "email": email,
            "address": address,
            "river_key": (body.river_key or "kelani").strip().lower(),
            "district": district,
            "local_authority": authority,
            "gn_zone": gn,
            "language": normalize_language(body.language),
            "auth_provider": auth_provider,
        }
        if google_uid:
            subscriber_payload["google_uid"] = google_uid

        repo.create_subscriber(subscriber_payload)
        _set_session_cookie(response, phone)
        return ok("Account registration complete. Early warning alerts are now active.", phone)

    if action == "login":
        phone = re.sub(r"\s+", "", body.phone_number.strip())
        user = repo.get_subscriber(phone)
        if user and verify_password(body.password, user.get("password_hash", "")):
            _set_session_cookie(response, user["phone_number"])
            return ok("Authentication verified.", user["phone_number"])
        return fail("Authentication rejected: phone or password incorrect.")

    if action == "update":
        if not signed_phone:
            return fail("Not signed in.")
        cur = repo.get_public_profile(signed_phone)
        if not cur:
            return fail("Not signed in.")
        name = body.full_name.strip()
        email = body.email.strip()
        address = body.address.strip()
        district = body.district.strip() or cur["district"]
        authority = body.local_authority.strip() or cur["local_authority"]
        gn = body.gn_zone.strip() or cur["gn_zone"]
        if not name or not email:
            return fail("Name and email cannot be empty.")

        repo.update_subscriber(signed_phone, {
            "full_name": name,
            "email": email,
            "address": address,
            "district": district,
            "local_authority": authority,
            "gn_zone": gn,
            "language": normalize_language(body.language or cur.get("language")),
        })
        return ok("Profile updated successfully.")

    if action == "delete":
        if not signed_phone:
            return fail("Not signed in.")
        repo.delete_subscriber(signed_phone)
        _clear_session_cookie(response)
        return {
            "success": True,
            "type": "success",
            "message": "Subscription terminated.",
            "profile": None,
        }

    if action == "logout":
        _clear_session_cookie(response)
        return {
            "success": True,
            "type": "success",
            "message": "",
            "profile": None,
        }

    raise HTTPException(status_code=400, detail="Unknown action")


# ==============================================================================
# Admin Command Center (replaces admin/*.php, user_operations.php, send_broadcast.php)
# ==============================================================================
@router.get("/admin/me", response_model=AdminMeOut)
def admin_me(request: Request, repo: FirestoreRepository = Depends(get_firestore_repo)) -> Dict[str, Any]:
    username = read_admin_token(request.cookies.get(ADMIN_COOKIE_NAME))
    if not username:
        return {"admin": None}
    admin = repo.get_admin(username)
    if not admin:
        return {"admin": None}
    return {
        "admin": {
            "id": int(admin.get("id", 1)),
            "username": str(admin["username"]),
            "full_name": str(admin.get("full_name", "Administrator")),
            "email": str(admin.get("email", "")),
        }
    }


@router.post("/admin/login", response_model=AdminAuthResultOut)
def admin_login(
    body: AdminLoginIn,
    response: Response,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    username = body.username.strip()
    admin = repo.get_admin(username)
    if not admin or not verify_password(body.password, str(admin.get("password_hash", ""))):
        return {"success": False, "message": "Invalid administrator credentials.", "admin": None}

    settings = get_settings()
    response.set_cookie(
        key=ADMIN_COOKIE_NAME,
        value=create_admin_token(username),
        httponly=True,
        samesite="lax",
        max_age=settings.session_max_age_seconds,
        path="/",
    )
    return {
        "success": True,
        "message": "Administrator session established.",
        "admin": {
            "id": int(admin.get("id", 1)),
            "username": str(admin["username"]),
            "full_name": str(admin.get("full_name", "Administrator")),
            "email": str(admin.get("email", "")),
        },
    }


@router.post("/admin/logout")
def admin_logout(response: Response) -> Dict[str, Any]:
    response.delete_cookie(key=ADMIN_COOKIE_NAME, path="/")
    return {"success": True}


@router.post("/admin/rivers", response_model=RiverOut)
def admin_create_river(
    body: RiverCreateIn,
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Create a new river entry in Firestore rivers collection."""
    _require_admin(request, repo)
    return repo.create_river(body.model_dump())


@router.get("/admin/stats", response_model=AdminStatsOut)
def admin_stats(
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, int]:
    _require_admin(request, repo)
    return repo.get_admin_stats()


@router.get("/admin/ml-scheduler", response_model=MLSchedulerStatusOut)
def admin_get_ml_scheduler(
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    _require_admin(request, repo)
    return repo.get_ml_scheduler_status()


@router.post("/admin/ml-scheduler", response_model=MLSchedulerStatusOut)
def admin_update_ml_scheduler(
    body: MLSchedulerConfigIn,
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    _require_admin(request, repo)
    try:
        return repo.update_ml_scheduler(
            enabled=body.enabled,
            interval_key=body.interval_key,
            river_key=body.river_key,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/admin/subscribers", response_model=List[ProfileOut])
def admin_list_subscribers(
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> List[Dict[str, Any]]:
    _require_admin(request, repo)
    return repo.list_subscribers()


@router.post("/admin/subscribers")
def admin_create_subscriber(
    body: AdminSubscriberIn,
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    _require_admin(request, repo)
    phone = re.sub(r"\s+", "", body.phone_number.strip())
    if not PHONE_REGEX.match(phone):
        return {"success": False, "message": "Phone number invalid. Use format 947XXXXXXXX."}
    if not body.password:
        return {"success": False, "message": "Password is required for a new subscriber."}
    if repo.get_subscriber(phone):
        return {"success": False, "message": "Phone number already registered."}

    repo.create_subscriber({
        "phone_number": phone,
        "password_hash": hash_password(body.password),
        "full_name": body.full_name.strip(),
        "email": body.email.strip(),
        "address": body.address.strip(),
        "district": body.district.strip(),
        "local_authority": body.local_authority.strip(),
        "gn_zone": body.gn_zone.strip(),
        "language": normalize_language(body.language),
    })
    return {"success": True, "message": "Subscriber added successfully."}


@router.put("/admin/subscribers/{phone_number}")
def admin_update_subscriber(
    phone_number: str,
    body: AdminSubscriberIn,
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    _require_admin(request, repo)
    existing = repo.get_subscriber(phone_number)
    if not existing:
        raise HTTPException(status_code=404, detail="Subscriber not found")

    updates: Dict[str, str] = {
        "full_name": body.full_name.strip(),
        "email": body.email.strip(),
        "address": body.address.strip(),
        "district": body.district.strip(),
        "local_authority": body.local_authority.strip(),
        "gn_zone": body.gn_zone.strip(),
        "language": normalize_language(body.language or existing.get("language")),
    }
    if body.password:
        updates["password_hash"] = hash_password(body.password)
    repo.update_subscriber(phone_number, updates)
    return {"success": True, "message": "Subscriber updated successfully."}


@router.delete("/admin/subscribers/{phone_number}")
def admin_delete_subscriber(
    phone_number: str,
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    _require_admin(request, repo)
    repo.delete_subscriber(phone_number)
    return {"success": True, "message": "Subscriber deleted."}


@router.post("/admin/broadcast")
def admin_send_broadcast(
    body: BroadcastIn,
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Dispatch HTML emergency flood broadcast emails via Python smtplib (localized per subscriber language)."""
    _require_admin(request, repo)
    settings = get_settings()
    use_template = body.severity in ("minor", "major", "critical") and bool(body.station_name)
    if not body.recipients or (not use_template and (not body.subject.strip() or not body.body.strip())):
        return {"success": False, "message": "Recipients, subject, and body are required."}

    if not settings.smtp_user or not settings.smtp_password:
        return {
            "success": False,
            "message": "SMTP credentials are not configured in python_backend/.env (set SMTP_USER and SMTP_PASSWORD).",
        }

    def build_html(raw_body: str, lang_code: str) -> str:
        formatted = raw_body if "<" in raw_body else html.escape(raw_body).replace("\n", "<br>")
        return f"""<!DOCTYPE html>
<html lang="{lang_code}"><body style="font-family:system-ui,sans-serif;background:#f8fafc;padding:24px;">
<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;">
  <div style="background:#0f172a;padding:24px 28px;border-bottom:3px solid #0284c7;color:#fff;">
    <div style="color:#38bdf8;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Official Automated Flood Early Warning</div>
    <h1 style="margin:6px 0 0;font-size:20px;">FloodMind</h1>
  </div>
  <div style="padding:28px;color:#334155;font-size:15px;line-height:1.6;">{formatted}</div>
</div></body></html>"""

    sent = 0
    failed = 0
    last_error = ""
    context = ssl.create_default_context()
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
            server.starttls(context=context)
            server.login(settings.smtp_user, settings.smtp_password)
            for r in body.recipients:
                try:
                    lang_code = normalize_language(r.language)
                    if use_template:
                        subj, content = render_email_alert(
                            lang_code,
                            body.severity,  # type: ignore[arg-type]
                            body.station_name or "",
                            float(body.water_level_m or 0.0),
                            float(body.threshold_m or 0.0),
                        )
                    else:
                        subj = body.subject.strip()
                        content = body.body
                    msg = MIMEMultipart("alternative")
                    msg["Subject"] = subj
                    msg["From"] = f"{settings.smtp_from_name} <{settings.smtp_from_email}>"
                    msg["To"] = r.email
                    msg.attach(MIMEText(build_html(content, lang_code), "html", "utf-8"))
                    server.sendmail(settings.smtp_from_email, [r.email], msg.as_string())
                    sent += 1
                except Exception as exc:
                    failed += 1
                    last_error = str(exc)
    except Exception as exc:
        return {"success": False, "message": f"SMTP connection error: {exc}"}

    return {"success": sent > 0, "sent": sent, "failed": failed, "last_error": last_error}


# ==============================================================================
# Translation Feedback (DB-backed; never writes to messages/*.json at runtime)
# ==============================================================================
_FEEDBACK_RATE_BUCKETS: Dict[str, List[float]] = defaultdict(list)
_FEEDBACK_RATE_LIMIT = 10
_FEEDBACK_RATE_WINDOW_SEC = 600.0


def _check_feedback_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    bucket = [ts for ts in _FEEDBACK_RATE_BUCKETS[client_ip] if now - ts < _FEEDBACK_RATE_WINDOW_SEC]
    if len(bucket) >= _FEEDBACK_RATE_LIMIT:
        raise HTTPException(status_code=429, detail="Too many feedback submissions. Please try again later.")
    bucket.append(now)
    _FEEDBACK_RATE_BUCKETS[client_ip] = bucket


@router.post("/translation-feedback", response_model=TranslationFeedbackOut, status_code=201)
def submit_translation_feedback(
    body: TranslationFeedbackIn,
    request: Request,
    repo: RepoType = Depends(get_repo),
) -> Dict[str, Any]:
    """Public, rate-limited & validated endpoint storing translation issue reports in DB."""
    client_ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "unknown")).split(",")[0].strip()
    _check_feedback_rate_limit(client_ip)
    return repo.create_translation_feedback(body.model_dump())


@router.get("/admin/translation-feedback", response_model=List[TranslationFeedbackOut])
def admin_list_translation_feedback(
    request: Request,
    status: Optional[str] = Query(default=None),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> List[Dict[str, Any]]:
    """Admin-protected list of translation feedback submissions."""
    _require_admin(request, repo)
    if status and status not in ("pending", "approved", "rejected"):
        raise HTTPException(status_code=400, detail="Invalid status filter")
    return repo.list_translation_feedback(status=status)


@router.patch("/admin/translation-feedback/{feedback_id}", response_model=TranslationFeedbackOut)
def admin_update_translation_feedback(
    feedback_id: str,
    body: TranslationFeedbackPatchIn,
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Admin-protected approval/rejection of translation feedback (never edits JSON files directly)."""
    _require_admin(request, repo)
    updated = repo.update_translation_feedback(feedback_id, body.model_dump())
    if not updated:
        raise HTTPException(status_code=404, detail="Feedback entry not found")
    return updated
