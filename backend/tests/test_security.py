"""Unit tests for password hashing ($2y$ compatibility) and signed session tokens."""

import bcrypt

from app.core.security import (
    create_admin_token,
    create_session_token,
    hash_password,
    read_admin_token,
    read_session_token,
    verify_password,
)


def test_password_hash_and_verify_roundtrip() -> None:
    hashed = hash_password("DevFest2026!")
    assert hashed.startswith("$2b$")
    assert verify_password("DevFest2026!", hashed) is True
    assert verify_password("WrongPassword", hashed) is False


def test_php_2y_bcrypt_hash_compatibility() -> None:
    raw = bcrypt.hashpw(b"fablefour", bcrypt.gensalt(rounds=10)).decode("utf-8")
    php_style_hash = raw.replace("$2b$", "$2y$", 1)
    assert php_style_hash.startswith("$2y$")
    assert verify_password("fablefour", php_style_hash) is True
    assert verify_password("invalid", php_style_hash) is False


def test_subscriber_and_admin_session_token_isolation() -> None:
    sub_token = create_session_token("94771234567")
    assert read_session_token(sub_token) == "94771234567"
    assert read_session_token(sub_token + "tampered") is None
    # Subscriber token must NOT validate as an admin token
    assert read_admin_token(sub_token) is None

    adm_token = create_admin_token("admin")
    assert read_admin_token(adm_token) == "admin"
    assert read_session_token(adm_token) is None
