"""Tests for subscriber language normalization, missing-field fallback, and localized alert rendering."""

from app.core.alerts_i18n import (
    load_alert_templates,
    normalize_language,
    render_email_alert,
    render_sms_alert,
)


def test_normalize_language_defaults_to_en():
    assert normalize_language(None) == "en"
    assert normalize_language("") == "en"
    assert normalize_language("fr") == "en"
    assert normalize_language("SI") == "si"
    assert normalize_language("ta-LK") == "ta"
    assert normalize_language("en-LK") == "en"


def test_load_alert_templates_from_backend_dir():
    load_alert_templates.cache_clear()
    en = load_alert_templates("en")
    assert "minorSms" in en
    assert "majorSms" in en
    assert "criticalSms" in en


def test_render_sms_and_email_alerts():
    load_alert_templates.cache_clear()
    sms = render_sms_alert("en", "critical", "Hanwella", 10.25)
    assert "FloodMind" in sms
    assert "Hanwella" in sms
    assert "10.25" in sms
    assert len(sms) <= 140

    subj, body = render_email_alert("en", "major", "Nagalagam Street", 7.5, 7.0)
    assert "Nagalagam Street" in subj
    assert "7.50" in body
    assert "7.00" in body
