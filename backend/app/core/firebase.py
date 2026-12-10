"""Firebase Admin SDK initialization and Firestore client accessor."""

import base64
from datetime import datetime, timedelta, timezone
import json
import logging
import os
import threading
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, Optional

_SL_TZ = timezone(timedelta(hours=5, minutes=30))


def _fmt_epoch_ms(ms: Optional[int]) -> str:
    if not ms:
        return ""
    try:
        return datetime.fromtimestamp(ms / 1000.0, tz=_SL_TZ).strftime("%Y-%m-%d %H:%M:%S")
    except Exception:
        return ""

# Use the OS native DNS resolver for gRPC on Windows (avoids c-ares IPv4/IPv6 End-of-TCP-stream errors)
os.environ.setdefault("GRPC_DNS_RESOLVER", "native")

import firebase_admin
from firebase_admin import auth as firebase_auth, credentials, firestore
from google.cloud.firestore_v1 import Client as FirestoreClient

from app.core.config import get_settings

logger = logging.getLogger(__name__)
_init_lock = threading.Lock()


def _parse_credentials_json(raw: str) -> Dict[str, Any]:
    """Parse raw or base64-encoded serviceAccountKey JSON (fixing Render env-var newline escaping)."""
    cleaned = (raw or "").strip()
    if (cleaned.startswith("'") and cleaned.endswith("'")) or (cleaned.startswith('"') and cleaned.endswith('"')):
        if not cleaned.startswith('{"'):
            cleaned = cleaned[1:-1].strip()
    if cleaned and not cleaned.startswith("{"):
        cleaned = base64.b64decode(cleaned).decode("utf-8").strip()
    data = json.loads(cleaned)
    if isinstance(data, dict) and isinstance(data.get("private_key"), str):
        data["private_key"] = data["private_key"].replace("\\n", "\n")
    return data


def _initialize_firebase_app() -> firebase_admin.App:
    """Initialize Firebase Admin SDK once per process."""
    with _init_lock:
        if firebase_admin._apps:
            return firebase_admin.get_app()

        settings = get_settings()
        cred_path = settings.resolved_credentials_path

        options = {}
        if settings.firebase_database_url:
            options["databaseURL"] = settings.firebase_database_url

        if (settings.firebase_credentials_json or "").strip():
            cred = credentials.Certificate(_parse_credentials_json(settings.firebase_credentials_json))
            return firebase_admin.initialize_app(cred, options or None)

        if (settings.firebase_credentials_b64 or "").strip():
            cred = credentials.Certificate(_parse_credentials_json(settings.firebase_credentials_b64))
            return firebase_admin.initialize_app(cred, options or None)

        if cred_path.exists():
            cred = credentials.Certificate(str(cred_path))
            return firebase_admin.initialize_app(cred, options or None)

        gac = (os.environ.get("GOOGLE_APPLICATION_CREDENTIALS") or "").strip()
        if gac and Path(gac).exists():
            cred = credentials.Certificate(gac)
            return firebase_admin.initialize_app(cred, options or None)

        for secret_candidate in (
            Path("/etc/secrets/serviceAccountKey.json"),
            Path("/etc/secrets/firebase.json"),
        ):
            if secret_candidate.exists():
                cred = credentials.Certificate(str(secret_candidate))
                return firebase_admin.initialize_app(cred, options or None)

        # Fallback to Application Default Credentials (e.g. Cloud Run / GCP)
        return firebase_admin.initialize_app(options=options or None)


_LOCAL_HOSTS = {"127.0.0.1", "localhost", "[::1]", "::1"}


def _configure_firestore_emulator() -> None:
    """Opt-in (USE_FIRESTORE_EMULATOR=true): point Firestore at a local emulator.

    Only Firestore is redirected; Firebase Auth keeps using production unless
    FIREBASE_AUTH_EMULATOR_HOST is explicitly set. Non-loopback hosts are rejected.
    """
    settings = get_settings()
    if not settings.use_firestore_emulator:
        return
    host = settings.firestore_emulator_host.strip()
    if host.rsplit(":", 1)[0] not in _LOCAL_HOSTS:
        raise RuntimeError(
            f"Refusing to use non-local Firestore emulator host '{host}'. Use 127.0.0.1:<port>."
        )
    os.environ["FIRESTORE_EMULATOR_HOST"] = host
    logger.warning("Firestore EMULATOR enabled (%s). Production Firestore is NOT being used.", host)


@lru_cache(maxsize=1)
def get_firestore_client() -> Optional[FirestoreClient]:
    """Return singleton Firestore client, or None if cloud credentials are missing (triggers resilient fallback)."""
    _configure_firestore_emulator()
    try:
        app = _initialize_firebase_app()
        db_id = (get_settings().firebase_database_id or "(default)").strip()
        return firestore.client(app=app, database_id=db_id)
    except Exception as exc:
        logger.error(
            "Firebase credentials not found (%s). Upload Render Secret File 'serviceAccountKey.json' "
            "or set FIREBASE_CREDENTIALS_JSON / FIREBASE_CREDENTIALS_B64. Running in fallback cache mode.",
            exc,
        )
        return None


def check_firebase_connection() -> Optional[str]:
    """Verify Firestore connectivity; return None if healthy or error message."""
    from google.api_core.exceptions import ResourceExhausted

    try:
        db = get_firestore_client()
        if db is None:
            return (
                "Firebase credentials not configured. On Render, add Secret File 'serviceAccountKey.json' "
                "or set FIREBASE_CREDENTIALS_JSON in Environment Variables."
            )
        # Lightweight read to confirm credentials & project access
        list(db.collection("stations").limit(1).stream(retry=None, timeout=5.0))
        return None
    except ResourceExhausted:
        # Credentials & Firestore database are reachable; Spark daily free-tier read quota active (seed cache serves reads)
        return None
    except Exception as exc:  # pragma: no cover - runtime connectivity check
        return str(exc)


def verify_google_id_token(id_token: str) -> Dict[str, Any]:
    """Verify a Firebase Auth Google ID token and return decoded claims."""
    app = _initialize_firebase_app()
    return firebase_auth.verify_id_token(id_token, app=app)


def list_firebase_auth_users(max_users: int = 1000) -> list[Dict[str, Any]]:
    """List Firebase Authentication users (for unified Auth + Firestore directory)."""
    try:
        app = _initialize_firebase_app()
        users: list[Dict[str, Any]] = []
        for u in firebase_auth.list_users(app=app).iterate_all():
            meta = getattr(u, "user_metadata", None)
            created_ms = getattr(meta, "creation_timestamp", None) if meta else None
            signin_ms = getattr(meta, "last_sign_in_timestamp", None) if meta else None
            users.append(
                {
                    "uid": u.uid,
                    "email": (u.email or "").strip(),
                    "display_name": (u.display_name or "").strip(),
                    "phone_number": (u.phone_number or "").strip(),
                    "email_verified": bool(u.email_verified),
                    "disabled": bool(u.disabled),
                    "providers": [p.provider_id for p in (u.provider_data or [])],
                    "created_at": _fmt_epoch_ms(created_ms),
                    "last_sign_in_at": _fmt_epoch_ms(signin_ms),
                }
            )
            if len(users) >= max_users:
                break
        return users
    except Exception as exc:
        logger.warning("Unable to list Firebase Auth users: %s", exc)
        return []


def create_firebase_auth_user(
    email: str,
    password: str,
    display_name: str = "",
    phone_number: str = "",
    email_verified: bool = False,
) -> Dict[str, Any]:
    """Create a Firebase Authentication user and return its normalized metadata."""
    app = _initialize_firebase_app()
    kwargs: Dict[str, Any] = {
        "email": email.strip(),
        "password": password,
        "email_verified": bool(email_verified),
    }
    if display_name.strip():
        kwargs["display_name"] = display_name.strip()
    clean_phone = phone_number.strip()
    if clean_phone:
        e164 = clean_phone if clean_phone.startswith("+") else f"+{clean_phone}"
        if len(e164) >= 11 and e164[1:].isdigit():
            kwargs["phone_number"] = e164
    try:
        rec = firebase_auth.create_user(app=app, **kwargs)
    except Exception as exc:
        # Retry without phone_number if phone is already used by another Auth account
        if "phone_number" in kwargs and "PHONE_NUMBER_EXISTS" in str(exc).upper():
            kwargs.pop("phone_number", None)
            rec = firebase_auth.create_user(app=app, **kwargs)
        else:
            raise
    return {
        "uid": rec.uid,
        "email": (rec.email or "").strip(),
        "display_name": (rec.display_name or "").strip(),
        "phone_number": (rec.phone_number or "").strip(),
        "email_verified": bool(rec.email_verified),
        "disabled": bool(rec.disabled),
        "providers": [p.provider_id for p in (rec.provider_data or [])],
    }


def sync_subscriber_to_firebase_auth(
    email: str,
    password: str,
    display_name: str = "",
    phone_number: str = "",
) -> Optional[str]:
    """Best-effort sync of a newly registered subscriber into Firebase Authentication; returns UID or None."""
    clean_email = (email or "").strip()
    if not clean_email or "@" not in clean_email:
        return None
    try:
        app = _initialize_firebase_app()
        try:
            existing = firebase_auth.get_user_by_email(clean_email, app=app)
            return existing.uid
        except Exception:
            pass
        if not password or len(password) < 6:
            return None
        created = create_firebase_auth_user(
            email=clean_email,
            password=password,
            display_name=display_name,
            phone_number=phone_number,
        )
        return str(created.get("uid") or "") or None
    except Exception as exc:
        logger.info("Best-effort Firebase Auth sync skipped for %s: %s", clean_email, exc)
        return None


def update_firebase_auth_user(
    uid: str,
    *,
    email: Optional[str] = None,
    display_name: Optional[str] = None,
    password: Optional[str] = None,
    disabled: Optional[bool] = None,
    email_verified: Optional[bool] = None,
) -> Dict[str, Any]:
    """Update a Firebase Authentication user by UID."""
    app = _initialize_firebase_app()
    kwargs: Dict[str, Any] = {}
    if email is not None and email.strip():
        kwargs["email"] = email.strip()
    if display_name is not None:
        kwargs["display_name"] = display_name.strip()
    if password is not None and password:
        if len(password) < 6:
            raise ValueError("Firebase Authentication password must be at least 6 characters.")
        kwargs["password"] = password
    if disabled is not None:
        kwargs["disabled"] = bool(disabled)
    if email_verified is not None:
        kwargs["email_verified"] = bool(email_verified)
    rec = firebase_auth.update_user(uid.strip(), app=app, **kwargs)
    return {
        "uid": rec.uid,
        "email": (rec.email or "").strip(),
        "display_name": (rec.display_name or "").strip(),
        "phone_number": (rec.phone_number or "").strip(),
        "email_verified": bool(rec.email_verified),
        "disabled": bool(rec.disabled),
        "providers": [p.provider_id for p in (rec.provider_data or [])],
    }


def delete_firebase_auth_user(uid: str) -> None:
    """Delete a Firebase Authentication user by UID."""
    app = _initialize_firebase_app()
    firebase_auth.delete_user(uid.strip(), app=app)


def perform_firebase_auth_action(email_or_uid: str, action: str) -> Dict[str, Any]:
    """Generate official Auth email links or toggle disabled status for a Firebase Auth user."""
    app = _initialize_firebase_app()
    target = (email_or_uid or "").strip()
    if "@" in target:
        user_rec = firebase_auth.get_user_by_email(target, app=app)
    else:
        user_rec = firebase_auth.get_user(target, app=app)

    email = (user_rec.email or "").strip()
    if action == "send_verification":
        if not email:
            raise ValueError("Firebase Auth user does not have an email address.")
        link = firebase_auth.generate_email_verification_link(email, app=app)
        return {"uid": user_rec.uid, "email": email, "display_name": user_rec.display_name or "", "link": link}
    if action == "send_password_reset":
        if not email:
            raise ValueError("Firebase Auth user does not have an email address.")
        link = firebase_auth.generate_password_reset_link(email, app=app)
        return {"uid": user_rec.uid, "email": email, "display_name": user_rec.display_name or "", "link": link}
    if action in ("enable_user", "disable_user"):
        disabled = action == "disable_user"
        firebase_auth.update_user(user_rec.uid, disabled=disabled, app=app)
        return {"uid": user_rec.uid, "email": email, "disabled": disabled}
    raise ValueError(f"Unsupported auth action: {action}")
