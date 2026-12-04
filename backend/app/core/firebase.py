"""Firebase Admin SDK initialization and Firestore client accessor."""

import logging
import os
import threading
from functools import lru_cache
from typing import Any, Dict, Optional

# Use the OS native DNS resolver for gRPC on Windows (avoids c-ares IPv4/IPv6 End-of-TCP-stream errors)
os.environ.setdefault("GRPC_DNS_RESOLVER", "native")

import firebase_admin
from firebase_admin import auth as firebase_auth, credentials, firestore
from google.cloud.firestore_v1 import Client as FirestoreClient

from app.core.config import get_settings

logger = logging.getLogger(__name__)
_init_lock = threading.Lock()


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

        if cred_path.exists():
            cred = credentials.Certificate(str(cred_path))
            return firebase_admin.initialize_app(cred, options or None)

        # Fallback to Application Default Credentials (e.g. Cloud Run / GCP / GOOGLE_APPLICATION_CREDENTIALS)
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
def get_firestore_client() -> FirestoreClient:
    """Return singleton Firestore client bound to the configured database ID."""
    _configure_firestore_emulator()
    app = _initialize_firebase_app()
    db_id = (get_settings().firebase_database_id or "(default)").strip()
    return firestore.client(app=app, database_id=db_id)


def check_firebase_connection() -> Optional[str]:
    """Verify Firestore connectivity; return None if healthy or error message."""
    from google.api_core.exceptions import ResourceExhausted

    try:
        db = get_firestore_client()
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
