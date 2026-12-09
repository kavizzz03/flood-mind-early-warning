"""Unit tests for password hashing ($2y$ compatibility) and signed session tokens."""

import time
import bcrypt

from app.core.config import Settings, get_settings
from app.core.mailer import active_mail_transport, is_smtp_configured
from app.core.security import (
    create_admin_token,
    create_session_token,
    hash_password,
    read_admin_token,
    read_admin_token_info,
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


def test_admin_session_expires_after_6_hours() -> None:
    settings = get_settings()
    assert settings.admin_session_max_age_seconds == 21600
    now = int(time.time())
    adm_token = create_admin_token("admin")
    info = read_admin_token_info(adm_token)
    assert info is not None
    username, expires_at = info
    assert username == "admin"
    assert abs((expires_at - now) - 21600) <= 5


def test_mail_transport_priority_supports_https_and_webhook() -> None:
    assert active_mail_transport(Settings(resend_api_key="re_123", smtp_user="", smtp_password="")) == "resend"
    assert active_mail_transport(Settings(resend_api_key="", brevo_api_key="xkeysib-123", smtp_user="", smtp_password="")) == "brevo"
    assert active_mail_transport(Settings(resend_api_key="", brevo_api_key="", mail_webhook_url="https://script.google.com/macros/s/abc/exec", smtp_user="", smtp_password="")) == "webhook"
    assert is_smtp_configured(Settings(resend_api_key="", brevo_api_key="", mail_webhook_url="https://script.google.com/macros/s/abc/exec", smtp_user="", smtp_password="")) is True
