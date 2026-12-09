"""FastAPI router exposing the complete FloodMind Kelani Python API backed by Firebase Firestore."""

from collections import defaultdict
import re
import time
from typing import Any, Dict, List, Optional, Tuple, Union

from fastapi import APIRouter, BackgroundTasks, Body, Depends, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse

from app.core.alerts_i18n import normalize_language
from app.core.config import get_settings
from app.core.firebase import (
    check_firebase_connection,
    get_firestore_client,
    list_firebase_auth_users,
    perform_firebase_auth_action,
    verify_google_id_token,
)
from app.core.mailer import (
    active_mail_transport,
    effective_from_email,
    is_smtp_configured,
    mask_email,
    render_station_alert_email,
    send_smtp_messages,
)
from app.core.postgres import check_postgres_connection
from app.core.security import (
    create_admin_token,
    create_session_token,
    hash_password,
    read_admin_token,
    read_admin_token_info,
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
    WeatherProviderConfigIn,
    WeatherProviderConfigOut,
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


def _resolve_river_key(
    repo: FirestoreRepository,
    explicit_river_key: str,
    district: str,
    authority: str,
    gn: str,
    fallback: str = "kelani",
) -> str:
    """Resolve the river_key for a subscriber from explicit input or their chosen zone."""
    cleaned = (explicit_river_key or "").strip().lower()
    if cleaned:
        return cleaned
    if district or authority or gn:
        d_low = district.strip().lower()
        a_low = authority.strip().lower()
        g_low = gn.strip().lower()
        for loc in repo.list_locations(None):
            if (
                str(loc.get("district") or "").strip().lower() == d_low
                and str(loc.get("local_authority") or "").strip().lower() == a_low
                and str(loc.get("gn_zone") or "").strip().lower() == g_low
            ):
                rk = str(loc.get("river_key") or "").strip().lower()
                if rk:
                    return rk
        for loc in repo.list_locations(None):
            if str(loc.get("gn_zone") or "").strip().lower() == g_low:
                rk = str(loc.get("river_key") or "").strip().lower()
                if rk:
                    return rk
    return (fallback or "kelani").strip().lower()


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
    send_alert_emails = bool(body.send_alert_emails) if body else False
    alert_email_scope = (body.alert_email_scope if body and body.alert_email_scope else "all")
    alert_email_rivers = list(body.alert_email_rivers) if body and body.alert_email_rivers else []
    try:
        return repo.run_ml_forecast(
            river_key=river_scope,
            trigger="manual",
            send_alert_emails=send_alert_emails,
            alert_email_scope=alert_email_scope,
            alert_email_rivers=alert_email_rivers,
        )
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

        resolved_river_key = _resolve_river_key(
            repo, body.river_key, district, authority, gn
        )
        subscriber_payload: Dict[str, Any] = {
            "phone_number": phone,
            "password_hash": hash_password(password) if password else "",
            "full_name": name,
            "email": email,
            "address": address,
            "river_key": resolved_river_key,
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

        resolved_river_key = _resolve_river_key(
            repo,
            body.river_key,
            district,
            authority,
            gn,
            fallback=str(cur.get("river_key") or "kelani"),
        )
        repo.update_subscriber(signed_phone, {
            "full_name": name,
            "email": email,
            "address": address,
            "river_key": resolved_river_key,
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
def admin_me(
    request: Request,
    response: Response,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    settings = get_settings()
    max_age = int(settings.admin_session_max_age_seconds)
    raw_cookie = request.cookies.get(ADMIN_COOKIE_NAME)
    info = read_admin_token_info(raw_cookie)
    if not info:
        if raw_cookie:
            response.delete_cookie(key=ADMIN_COOKIE_NAME, path="/")
        return {"admin": None, "session_expires_at": None, "session_max_age_seconds": max_age}
    username, expires_at = info
    admin = repo.get_admin(username)
    if not admin:
        response.delete_cookie(key=ADMIN_COOKIE_NAME, path="/")
        return {"admin": None, "session_expires_at": None, "session_max_age_seconds": max_age}
    return {
        "admin": {
            "id": int(admin.get("id", 1)),
            "username": str(admin["username"]),
            "full_name": str(admin.get("full_name", "Administrator")),
            "email": str(admin.get("email", "")),
        },
        "session_expires_at": expires_at,
        "session_max_age_seconds": max_age,
    }


@router.post("/admin/login", response_model=AdminAuthResultOut)
def admin_login(
    body: AdminLoginIn,
    response: Response,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    settings = get_settings()
    max_age = int(settings.admin_session_max_age_seconds)
    username = body.username.strip()
    admin = repo.get_admin(username)
    if not admin or not verify_password(body.password, str(admin.get("password_hash", ""))):
        return {
            "success": False,
            "message": "Invalid administrator credentials.",
            "admin": None,
            "session_expires_at": None,
            "session_max_age_seconds": max_age,
        }

    expires_at = int(time.time()) + max_age
    response.set_cookie(
        key=ADMIN_COOKIE_NAME,
        value=create_admin_token(username),
        httponly=True,
        samesite="lax",
        max_age=max_age,
        path="/",
    )
    return {
        "success": True,
        "message": "Administrator session established (valid for 6 hours).",
        "admin": {
            "id": int(admin.get("id", 1)),
            "username": str(admin["username"]),
            "full_name": str(admin.get("full_name", "Administrator")),
            "email": str(admin.get("email", "")),
        },
        "session_expires_at": expires_at,
        "session_max_age_seconds": max_age,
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
            include_landslide_sync=body.include_landslide_sync,
            auto_send_alert_emails=body.auto_send_alert_emails,
            alert_email_scope=body.alert_email_scope,
            alert_email_rivers=body.alert_email_rivers,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/admin/weather-provider", response_model=WeatherProviderConfigOut)
def admin_get_weather_provider(
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    _require_admin(request, repo)
    return repo.get_weather_provider_config()


@router.post("/admin/weather-provider", response_model=WeatherProviderConfigOut)
def admin_update_weather_provider(
    body: WeatherProviderConfigIn,
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    _require_admin(request, repo)
    try:
        return repo.update_weather_provider_config(
            provider=body.provider,
            auto_fallback=body.auto_fallback,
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

    resolved_river_key = _resolve_river_key(
        repo,
        getattr(body, "river_key", ""),
        body.district.strip(),
        body.local_authority.strip(),
        body.gn_zone.strip(),
    )
    repo.create_subscriber({
        "phone_number": phone,
        "password_hash": hash_password(body.password),
        "full_name": body.full_name.strip(),
        "email": body.email.strip(),
        "address": body.address.strip(),
        "river_key": resolved_river_key,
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


def _find_active_alert_stations_and_targets(
    repo: FirestoreRepository,
    river_key: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Identify stations currently in Alert/Minor/Major/Critical and subscribers in their zones."""
    stations = repo.list_stations_with_latest(river_key or None)
    locations = repo.list_locations(river_key or None)
    subscribers = repo.list_subscribers()

    alerted: List[Dict[str, Any]] = []
    station_zones: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
    for loc in locations:
        sid = loc.get("station_id")
        if sid is not None:
            station_zones[int(sid)].append(loc)

    for st in stations:
        status_str = str(st.get("alert_status") or "").strip()
        status_low = status_str.lower()
        if status_low in ("normal", "", "unknown"):
            continue
        alerted.append(st)

    targets: List[Dict[str, Any]] = []
    seen_emails: set[str] = set()

    for st in alerted:
        sid = int(st["id"])
        zones = station_zones.get(sid, [])
        gn_set = {str(z.get("gn_zone") or "").strip().lower() for z in zones if z.get("gn_zone")}
        la_set = {str(z.get("local_authority") or "").strip().lower() for z in zones if z.get("local_authority")}
        dist_set = {str(z.get("district") or "").strip().lower() for z in zones if z.get("district")}

        status_low = str(st.get("alert_status") or "").strip().lower()
        level_m = float(st.get("water_level_m") or st.get("scaled_depth_meters") or 0.0)
        if "critical" in status_low:
            thr_m = float(st.get("critical_flood_m") or 0.0)
        elif "major" in status_low:
            thr_m = float(st.get("major_flood_m") or 0.0)
        elif "minor" in status_low:
            thr_m = float(st.get("minor_flood_m") or 0.0)
        else:
            thr_m = float(st.get("alert_flood_m") or st.get("minor_flood_m") or 0.0)

        for sub in subscribers:
            email_addr = str(sub.get("email") or "").strip()
            if not email_addr or email_addr.lower() in seen_emails:
                continue
            sub_gn = str(sub.get("gn_zone") or "").strip().lower()
            sub_la = str(sub.get("local_authority") or "").strip().lower()
            sub_dist = str(sub.get("district") or "").strip().lower()
            if (sub_gn and sub_gn in gn_set) or (sub_la and sub_la in la_set) or (sub_dist and sub_dist in dist_set):
                seen_emails.add(email_addr.lower())
                targets.append(
                    {
                        "email": email_addr,
                        "name": sub.get("full_name") or "Subscriber",
                        "language": sub.get("language") or "en",
                        "station_name": st.get("name") or f"Station {sid}",
                        "alert_status": st.get("alert_status") or "Alert",
                        "water_level_m": level_m,
                        "threshold_m": thr_m,
                    }
                )

    return alerted, targets


@router.get("/admin/mail-recipients")
def admin_list_mail_recipients(
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> List[Dict[str, Any]]:
    """Return merged mail recipients from Firestore subscribers and Firebase Authentication users."""
    _require_admin(request, repo)
    subs = repo.list_subscribers()
    auth_users = list_firebase_auth_users()

    by_email: Dict[str, Dict[str, Any]] = {}
    for s in subs:
        email = str(s.get("email") or "").strip()
        if not email:
            continue
        key = email.lower()
        by_email[key] = {
            "email": email,
            "name": s.get("full_name") or "Subscriber",
            "phone_number": s.get("phone_number") or "",
            "river_key": s.get("river_key") or "",
            "district": s.get("district") or "",
            "local_authority": s.get("local_authority") or "",
            "gn_zone": s.get("gn_zone") or "",
            "language": s.get("language") or "en",
            "source": "firestore",
            "uid": s.get("google_uid") or "",
            "email_verified": False,
            "disabled": False,
            "providers": [],
        }

    for au in auth_users:
        email = str(au.get("email") or "").strip()
        if not email:
            continue
        key = email.lower()
        if key in by_email:
            by_email[key]["source"] = "both"
            by_email[key]["uid"] = au.get("uid") or by_email[key]["uid"]
            by_email[key]["email_verified"] = bool(au.get("email_verified"))
            by_email[key]["disabled"] = bool(au.get("disabled"))
            by_email[key]["providers"] = au.get("providers") or []
            if by_email[key]["name"] == "Subscriber" and au.get("display_name"):
                by_email[key]["name"] = au["display_name"]
        else:
            by_email[key] = {
                "email": email,
                "name": au.get("display_name") or email.split("@")[0],
                "phone_number": au.get("phone_number") or "",
                "river_key": "",
                "district": "",
                "local_authority": "",
                "gn_zone": "",
                "language": "en",
                "source": "firebase_auth",
                "uid": au.get("uid") or "",
                "email_verified": bool(au.get("email_verified")),
                "disabled": bool(au.get("disabled")),
                "providers": au.get("providers") or [],
            }

    return sorted(by_email.values(), key=lambda x: (str(x.get("name") or "").lower(), str(x.get("email") or "").lower()))


@router.post("/admin/auth-mail-action")
def admin_auth_mail_action(
    request: Request,
    payload: Dict[str, Any] = Body(default_factory=dict),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Control Firebase Authentication emails (verification/reset) and account status via official SMTP."""
    _require_admin(request, repo)
    target = str(payload.get("email_or_uid") or payload.get("email") or "").strip()
    action = str(payload.get("action") or "").strip().lower()
    if not target or not action:
        return {"success": False, "message": "email_or_uid and action are required."}

    try:
        res = perform_firebase_auth_action(target, action)
    except Exception as exc:
        return {"success": False, "message": f"Auth action failed: {exc}"}

    if action in ("send_verification", "send_password_reset"):
        link = res.get("link") or ""
        to_email = res.get("email") or target
        to_name = res.get("display_name") or "User"
        is_verify = action == "send_verification"

        def build_auth_email(_rec: Dict[str, Any], _lang: str) -> Tuple[str, str]:
            if is_verify:
                return (
                    "FloodMind Official Account Verification",
                    f"Dear {to_name},\n\n"
                    "Please verify your email address for your FloodMind Early Warning account by opening the official link below:\n\n"
                    f"{link}\n\n"
                    "If you did not request this, you can safely ignore this message.",
                )
            return (
                "FloodMind Official Password Reset Request",
                f"Dear {to_name},\n\n"
                "An administrator initiated a password reset for your FloodMind Early Warning account. "
                "Use the official link below to set a new password:\n\n"
                f"{link}\n\n"
                "If you did not request this, please contact support.",
            )

        mail_res = send_smtp_messages(
            [{"email": to_email, "name": to_name, "language": "en"}],
            build_auth_email,
            header_title="Official FloodMind Account Security",
        )
        mail_res["action"] = action
        mail_res["email"] = to_email
        return mail_res

    return {"success": True, "action": action, **res, "message": f"Updated account status for {res.get('email') or target}."}


@router.get("/admin/mail-status")
def admin_mail_status(
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Return SMTP readiness and count of active flood alert stations/affected subscribers."""
    admin = _require_admin(request, repo)
    settings = get_settings()
    alerted, targets = _find_active_alert_stations_and_targets(repo)
    return {
        "smtp_configured": is_smtp_configured(settings),
        "mail_transport": active_mail_transport(settings),
        "smtp_host": settings.smtp_host,
        "smtp_port": settings.smtp_port,
        "smtp_user_masked": mask_email(settings.smtp_user),
        "smtp_from_email": effective_from_email(settings),
        "admin_email": admin.get("email") or "",
        "active_alert_stations": len(alerted),
        "alert_station_names": [str(s.get("name") or "") for s in alerted],
        "affected_subscribers": len(targets),
    }


@router.post("/admin/mail-test")
def admin_send_test_mail(
    request: Request,
    payload: Dict[str, Any] = Body(default_factory=dict),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Send a diagnostic test email to the admin email (or specified to_email)."""
    admin = _require_admin(request, repo)
    to_email = str(payload.get("to_email") or admin.get("email") or "").strip()
    if not to_email or "@" not in to_email:
        return {"success": False, "message": "A valid recipient email is required."}

    def build_test(_rec: Dict[str, Any], _lang: str) -> Tuple[str, str]:
        return (
            "FloodMind Admin Mail System — Test Verification",
            "This is a test email from the FloodMind Early Warning Admin Mail System.\n\n"
            "Your SMTP configuration is active and delivering HTML alerts correctly.",
        )

    return send_smtp_messages(
        [{"email": to_email, "name": admin.get("full_name") or "Admin", "language": "en"}],
        build_test,
        header_title="Admin Mail System Diagnostic",
    )


@router.post("/admin/alerts/dispatch")
def admin_dispatch_flood_alerts(
    request: Request,
    payload: Dict[str, Any] = Body(default_factory=dict),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Dispatch localized flood alert emails for all currently alerted stations to affected subscribers and admins."""
    admin = _require_admin(request, repo)
    river_key = str(payload.get("river_key") or "").strip().lower() or None
    include_admin = bool(payload.get("notify_admin", True))

    alerted, targets = _find_active_alert_stations_and_targets(repo, river_key=river_key)
    if not alerted:
        return {
            "success": True,
            "alert_stations": 0,
            "affected_subscribers": 0,
            "sent": 0,
            "failed": 0,
            "message": "No stations are currently in Alert, Minor, Major, or Critical status.",
        }

    recipients: List[Dict[str, Any]] = list(targets)
    admin_email = str(admin.get("email") or "").strip()
    if include_admin and admin_email and "@" in admin_email and all(r["email"].lower() != admin_email.lower() for r in recipients):
        summary_lines = [
            f"- {s.get('name')}: {float(s.get('water_level_m') or 0.0):.2f} m ({s.get('alert_status')})"
            for s in alerted
        ]
        recipients.append(
            {
                "email": admin_email,
                "name": admin.get("full_name") or "Admin",
                "language": "en",
                "is_admin_summary": True,
                "summary_text": "\n".join(summary_lines),
            }
        )

    if not recipients:
        return {
            "success": True,
            "alert_stations": len(alerted),
            "affected_subscribers": 0,
            "sent": 0,
            "failed": 0,
            "message": f"{len(alerted)} station(s) in Alert status, but no subscribers matched their GN zones.",
        }

    def build_alert(rec: Dict[str, Any], lang_code: str) -> Tuple[str, str]:
        if rec.get("is_admin_summary"):
            return (
                f"FloodMind Alert Dispatch Summary — {len(alerted)} Active Station(s)",
                f"Automated flood alert emails were triggered for {len(alerted)} station(s) and {len(targets)} subscriber(s):\n\n"
                f"{rec.get('summary_text')}",
            )
        return render_station_alert_email(
            lang_code,
            str(rec.get("alert_status") or "Alert"),
            str(rec.get("station_name") or ""),
            float(rec.get("water_level_m") or 0.0),
            float(rec.get("threshold_m") or 0.0),
        )

    res = send_smtp_messages(recipients, build_alert, header_title="Automated Station Flood Alert")
    res["alert_stations"] = len(alerted)
    res["affected_subscribers"] = len(targets)
    return res


@router.post("/admin/broadcast")
def admin_send_broadcast(
    body: BroadcastIn,
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Dispatch HTML emergency flood broadcast emails via Python smtplib (localized per subscriber language)."""
    _require_admin(request, repo)
    use_template = body.severity in ("alert", "minor", "major", "critical") and bool(body.station_name)
    if not body.recipients or (not use_template and (not body.subject.strip() or not body.body.strip())):
        return {"success": False, "message": "Recipients, subject, and body are required."}

    def build_msg(rec: Dict[str, Any], lang_code: str) -> Tuple[str, str]:
        if use_template:
            return render_station_alert_email(
                lang_code,
                str(body.severity),
                body.station_name or "",
                float(body.water_level_m or 0.0),
                float(body.threshold_m or 0.0),
            )
        return body.subject.strip(), body.body

    recipients = [{"email": r.email, "name": r.name, "language": r.language} for r in body.recipients]
    return send_smtp_messages(recipients, build_msg)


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


# ==============================================================================
# Landslide Early Warning (DMC / NBRO Sync, Dedup, PDF Cleanup & Admin CRUD)
# ==============================================================================
@router.get("/landslides")
def get_public_landslides(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    district: str = Query(default=""),
    level: str = Query(default=""),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Public paginated active landslide alerts."""
    return repo.list_landslide_reports(
        page=page,
        page_size=page_size,
        district=district,
        level=level,
        active_only=True,
    )


@router.get("/admin/landslides")
def admin_list_landslides(
    request: Request,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    search: str = Query(default=""),
    district: str = Query(default=""),
    level: str = Query(default=""),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Admin-protected paginated, searchable landslide reports for large-data handling."""
    _require_admin(request, repo)
    return repo.list_landslide_reports(
        page=page,
        page_size=page_size,
        search=search,
        district=district,
        level=level,
        active_only=False,
    )


@router.post("/admin/landslides/sync")
def admin_sync_landslides(
    request: Request,
    payload: Dict[str, Any] = Body(default_factory=dict),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Scrape DMC reports, store only new ones in Firestore, and delete downloaded PDFs."""
    _require_admin(request, repo)
    limit = int(payload.get("limit") or 5)
    only_new = bool(payload.get("only_new", True))
    return repo.sync_landslide_reports(limit=limit, only_new=only_new)


@router.post("/admin/landslides")
def admin_create_landslide(
    request: Request,
    payload: Dict[str, Any] = Body(...),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Admin-protected manual landslide alert/marking creation."""
    _require_admin(request, repo)
    return {"success": True, "item": repo.upsert_landslide_report(None, payload)}


@router.put("/admin/landslides/{doc_id}")
def admin_update_landslide(
    doc_id: str,
    request: Request,
    payload: Dict[str, Any] = Body(...),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Admin-protected update of an existing landslide report/marking."""
    _require_admin(request, repo)
    return {"success": True, "item": repo.upsert_landslide_report(doc_id, payload)}


@router.delete("/admin/landslides/{doc_id}")
def admin_delete_landslide(
    doc_id: str,
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Admin-protected deletion of a landslide report."""
    _require_admin(request, repo)
    repo.delete_landslide_report(doc_id)
    return {"success": True, "message": "Landslide report deleted."}


@router.post("/admin/ingest-dmc")
def admin_ingest_dmc(
    request: Request,
    background_tasks: BackgroundTasks,
    force: bool = Query(default=False),
    run_predictions: bool = Query(default=True),
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Admin-protected endpoint to fetch latest DMC PDF, ingest 4-river data, and queue ML forecast."""
    _require_admin(request, repo)
    from app.services.dmc_ingestion_service import run_dmc_ingestion

    try:
        result = run_dmc_ingestion(repo, force=force, run_predictions=False)
        if run_predictions and result.get("status") == "completed" and int(result.get("total_ingested") or 0) > 0:
            sched_cfg = repo.get_ml_scheduler_status()
            background_tasks.add_task(
                repo.run_ml_forecast,
                river_key="all",
                trigger="dmc_ingest",
                send_alert_emails=bool(sched_cfg.get("auto_send_alert_emails", False)),
                alert_email_scope=str(sched_cfg.get("alert_email_scope") or "all"),
                alert_email_rivers=list(sched_cfg.get("alert_email_rivers") or []),
            )
            result["ml_forecast_triggered"] = True
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"DMC ingestion failed: {exc}") from exc


@router.get("/admin/ingest-dmc/status")
def admin_ingest_dmc_status(
    request: Request,
    repo: FirestoreRepository = Depends(get_firestore_repo),
) -> Dict[str, Any]:
    """Return the latest DMC PDF ingestion status plus latest DB water level records."""
    _require_admin(request, repo)
    from app.services.dmc_ingestion_service import get_latest_db_water_levels, get_latest_dmc_ingestion_status

    try:
        status_doc = get_latest_dmc_ingestion_status(repo) or {"status": "never_run"}
        db_snapshot = get_latest_db_water_levels(repo)
        status_ts = str(status_doc.get("last_db_updated_at") or "")
        db_ts = str(db_snapshot.get("last_db_updated_at") or "")
        if status_doc.get("latest_db_readings") and status_ts > db_ts:
            return status_doc
        return {**status_doc, **db_snapshot}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"DMC status check failed: {exc}") from exc
