"""Firebase Admin SDK initialization and Firestore client accessor."""

from functools import lru_cache
from typing import Optional

import firebase_admin
from firebase_admin import credentials, firestore
from google.cloud.firestore_v1 import Client as FirestoreClient

from app.core.config import get_settings


def _initialize_firebase_app() -> firebase_admin.App:
    """Initialize Firebase Admin SDK once per process."""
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


@lru_cache(maxsize=1)
def get_firestore_client() -> FirestoreClient:
    """Return singleton Firestore client bound to the configured database ID."""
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
