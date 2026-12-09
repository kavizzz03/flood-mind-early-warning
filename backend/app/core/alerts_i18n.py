"""Localized flood alert renderer (SMS & Email) loaded strictly from backend/app/core/alerts_messages/."""

from functools import lru_cache
import json
from pathlib import Path
from typing import Dict, Literal, Tuple

SUPPORTED_LANGUAGES = ("en", "si", "ta")
AlertSeverity = Literal["minor", "major", "critical"]

ALERTS_DIR = Path(__file__).resolve().parent / "alerts_messages"


def normalize_language(raw: str | None) -> str:
    """Normalize a subscriber language code to 'en', 'si', or 'ta' (default 'en')."""
    if not raw:
        return "en"
    code = str(raw).strip().lower()[:2]
    return code if code in SUPPORTED_LANGUAGES else "en"


@lru_cache(maxsize=4)
def load_alert_templates(language: str) -> Dict[str, str]:
    """Load alert templates from backend/app/core/alerts_messages/{lang}.json."""
    lang = normalize_language(language)
    en_path = ALERTS_DIR / "en.json"
    en_data: Dict[str, str] = json.loads(en_path.read_text(encoding="utf-8")) if en_path.exists() else {}

    if lang == "en":
        return en_data

    lang_path = ALERTS_DIR / f"{lang}.json"
    if not lang_path.exists():
        return en_data

    lang_data: Dict[str, str] = json.loads(lang_path.read_text(encoding="utf-8"))
    return {**en_data, **lang_data}


def _safe_format(template: str, **kwargs: str) -> str:
    result = template
    for key, val in kwargs.items():
        result = result.replace("{" + key + "}", str(val))
    return result


def render_sms_alert(
    language: str | None,
    severity: AlertSeverity,
    station: str,
    level_m: float,
) -> str:
    """Render a short SMS alert in the subscriber's language (UCS-2 friendly for si/ta)."""
    templates = load_alert_templates(normalize_language(language))
    key = f"{severity}Sms"
    tpl = templates.get(key) or load_alert_templates("en").get(key, "")
    return _safe_format(tpl, station=station, level=f"{level_m:.2f}")


def render_email_alert(
    language: str | None,
    severity: AlertSeverity,
    station: str,
    level_m: float,
    threshold_m: float,
) -> Tuple[str, str]:
    """Render (subject, body) for an email flood alert in the subscriber's language."""
    templates = load_alert_templates(normalize_language(language))
    en_templates = load_alert_templates("en")
    subj_key = f"{severity}EmailSubject"
    body_key = f"{severity}EmailBody"

    subj_tpl = templates.get(subj_key) or en_templates.get(subj_key, "")
    body_tpl = templates.get(body_key) or en_templates.get(body_key, "")

    params = {
        "station": station,
        "level": f"{level_m:.2f}",
        "threshold": f"{threshold_m:.2f}",
    }
    return _safe_format(subj_tpl, **params), _safe_format(body_tpl, **params)
