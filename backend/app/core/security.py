"""Password hashing (PHP $2y$ compatible) and signed session cookie helpers."""

from datetime import timezone
from typing import Optional, Tuple

import bcrypt
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from app.core.config import get_settings


def hash_password(plain_password: str) -> str:
    """Hash a plain-text password using bcrypt."""
    hashed = bcrypt.hashpw(plain_password.encode("utf-8"), bcrypt.gensalt(rounds=10))
    return hashed.decode("utf-8")


def verify_password(plain_password: str, stored_hash: str) -> bool:
    """Verify a password against a bcrypt hash (supports legacy PHP $2y$ hashes)."""
    if not stored_hash:
        return False
    normalized = stored_hash.replace("$2y$", "$2b$", 1) if stored_hash.startswith("$2y$") else stored_hash
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), normalized.encode("utf-8"))
    except ValueError:
        return False


def _serializer(salt: str) -> URLSafeTimedSerializer:
    settings = get_settings()
    return URLSafeTimedSerializer(settings.session_secret_key, salt=salt)


def create_session_token(phone_number: str) -> str:
    """Create a signed session token for the authenticated subscriber."""
    return _serializer("floodmind-session").dumps({"user_phone": phone_number})


def read_session_token(token: Optional[str]) -> Optional[str]:
    """Validate a signed session token and return the subscriber's phone_number."""
    if not token:
        return None
    settings = get_settings()
    try:
        data = _serializer("floodmind-session").loads(token, max_age=settings.session_max_age_seconds)
        phone = data.get("user_phone")
        return str(phone) if phone else None
    except (BadSignature, SignatureExpired):
        return None


def create_admin_token(username: str) -> str:
    """Create a signed session token for an authenticated administrator."""
    return _serializer("floodmind-admin-session").dumps({"admin_username": username})


def read_admin_token_info(token: Optional[str]) -> Optional[Tuple[str, int]]:
    """Validate an admin session token (6-hour TTL) and return (username, expires_at_unix)."""
    if not token:
        return None
    settings = get_settings()
    max_age = int(settings.admin_session_max_age_seconds)
    try:
        data, issued_dt = _serializer("floodmind-admin-session").loads(
            token, max_age=max_age, return_timestamp=True
        )
        username = data.get("admin_username")
        if not username:
            return None
        issued_ts = int(issued_dt.replace(tzinfo=timezone.utc).timestamp()) if issued_dt.tzinfo is None else int(issued_dt.timestamp())
        return str(username), issued_ts + max_age
    except (BadSignature, SignatureExpired):
        return None


def read_admin_token(token: Optional[str]) -> Optional[str]:
    """Validate an admin session token (6-hour TTL) and return the username."""
    info = read_admin_token_info(token)
    return info[0] if info else None
