"""Shared SMTP email delivery and official anti-spam HTML+Text formatting utilities for FloodMind."""

from datetime import datetime, timedelta, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid
import html
import json
import re
import smtplib
import socket
import ssl
from typing import Any, Callable, Dict, List, Tuple
import urllib.error
import urllib.request

from app.core.alerts_i18n import load_alert_templates, normalize_language, render_email_alert
from app.core.config import Settings, get_settings

SL_TZ = timezone(timedelta(hours=5, minutes=30))


def _clean_secret(value: str | None) -> str:
    """Strip surrounding whitespace and accidental quotes from environment secrets."""
    return (value or "").strip().strip('"').strip("'").strip()


def active_mail_transport(settings: Settings | None = None) -> str:
    """Return active mail transport: resend | brevo | webhook | smtp | none."""
    cfg = settings or get_settings()
    if _clean_secret(cfg.resend_api_key):
        return "resend"
    if _clean_secret(cfg.brevo_api_key):
        return "brevo"
    if _clean_secret(cfg.mail_webhook_url):
        return "webhook"
    if (cfg.smtp_user or "").strip() and (cfg.smtp_password or "").strip():
        return "smtp"
    return "none"


def is_smtp_configured(settings: Settings | None = None) -> bool:
    """Return True when HTTPS mail API (Resend/Brevo/Webhook) or SMTP credentials are configured."""
    return active_mail_transport(settings) != "none"


def effective_from_email(settings: Settings | None = None) -> str:
    """Resolve sender address; prefer smtp_user when smtp_from_email is blank or default placeholder."""
    cfg = settings or get_settings()
    user = (cfg.smtp_user or "").strip()
    configured_from = (cfg.smtp_from_email or "").strip()
    if not configured_from:
        return user
    if user and configured_from.lower() in {"noreply@floodmind.lk", "colombomc09@gmail.com"} and user.lower() != configured_from.lower():
        return user
    return configured_from


def mask_email(addr: str) -> str:
    """Mask an email address for safe status display (never expose secrets)."""
    raw = (addr or "").strip()
    if "@" not in raw:
        return ""
    local, domain = raw.split("@", 1)
    if len(local) <= 2:
        return f"{local[0]}***@{domain}" if local else f"***@{domain}"
    return f"{local[:2]}***@{domain}"


def _html_to_plain_text(raw: str) -> str:
    """Convert HTML or plain text into clean readable plain-text for multipart/alternative."""
    text = re.sub(r"<br\s*/?>", "\n", raw, flags=re.IGNORECASE)
    text = re.sub(r"</p>|</div>|</tr>|</li>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text)
    lines = [line.strip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line)


def build_official_plain_text(
    raw_body: str,
    header_title: str = "Official FloodMind Early Warning Notification",
) -> str:
    """Build the official plain-text alternative part to prevent spam filtering."""
    sl_now = datetime.now(SL_TZ).strftime("%Y-%m-%d %H:%M IST")
    clean_body = _html_to_plain_text(raw_body)
    return (
        f"{header_title}\n"
        f"FloodMind Early Warning System (Sri Lanka)\n"
        f"Issued: {sl_now}\n"
        f"{'-' * 48}\n\n"
        f"{clean_body}\n\n"
        f"{'-' * 48}\n"
        f"Sri Lanka Disaster Management Emergency Hotline: 117\n"
        f"This is an official automated notification from FloodMind."
    )


def build_flood_email_html(
    raw_body: str,
    lang_code: str = "en",
    header_title: str = "Official FloodMind Early Warning Notification",
) -> str:
    """Wrap plain text or HTML body in the official FloodMind responsive email template."""
    sl_now = datetime.now(SL_TZ).strftime("%Y-%m-%d %H:%M IST")
    formatted = raw_body if "<" in raw_body else html.escape(raw_body).replace("\n", "<br>")
    return f"""<!DOCTYPE html>
<html lang="{lang_code}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;padding:24px;margin:0;color:#1e293b;">
<div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;">
  <div style="background:#0f294a;padding:22px 28px;border-bottom:3px solid #0284c7;color:#ffffff;">
    <div style="color:#7dd3fc;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;">{html.escape(header_title)}</div>
    <h1 style="margin:6px 0 2px;font-size:20px;font-weight:700;">FloodMind Early Warning System</h1>
    <div style="color:#cbd5e1;font-size:12px;">Sri Lanka River Basin Telemetry &amp; Advisory Service &bull; {sl_now}</div>
  </div>
  <div style="padding:26px 28px;color:#334155;font-size:15px;line-height:1.65;">{formatted}</div>
  <div style="padding:14px 28px;background:#f1f5f9;color:#475569;font-size:12px;border-top:1px solid #e2e8f0;">
    <strong>Official Sri Lanka Emergency Hotline:</strong> 117 &bull; Sent by FloodMind Early Warning Operations
  </div>
</div>
</body>
</html>"""


def render_station_alert_email(
    language: str | None,
    alert_status: str,
    station_name: str,
    water_level_m: float,
    threshold_m: float,
) -> Tuple[str, str]:
    """Render (subject, body) for any flood alert status (Alert, Minor, Major, Critical)."""
    lang = normalize_language(language)
    status_low = (alert_status or "").strip().lower()
    if "critical" in status_low:
        return render_email_alert(lang, "critical", station_name, water_level_m, threshold_m)
    if "major" in status_low:
        return render_email_alert(lang, "major", station_name, water_level_m, threshold_m)
    if "minor" in status_low:
        return render_email_alert(lang, "minor", station_name, water_level_m, threshold_m)

    tpl = load_alert_templates(lang)
    title = tpl.get("modalAlertTitle", "Flood Alert — Rising Water Level")
    msg = (
        tpl.get("modalAlertMessage", "Water level at {station} ({level} m) has crossed the official ALERT threshold ({threshold} m).")
        .replace("{station}", station_name)
        .replace("{level}", f"{water_level_m:.2f}")
        .replace("{threshold}", f"{threshold_m:.2f}")
    )
    action = tpl.get("modalAlertAction", "Stay vigilant along low-lying areas and monitor official advisories.")
    subject = f"FloodMind Official Advisory: {title} — {station_name}"
    body = f"{msg}\n\n{action}\n\nEmergency Hotline: 117"
    return subject, body


def _send_via_https_api(
    cfg: Settings,
    sender: str,
    recipients: List[Dict[str, Any]],
    build_message: Callable[[Dict[str, Any], str], Tuple[str, str]],
    header_title: str,
) -> Dict[str, Any]:
    """Send official emails over HTTPS (port 443) via Resend, Brevo, or Webhook (works on Render Free Tier)."""
    resend_key = _clean_secret(cfg.resend_api_key)
    brevo_key = _clean_secret(cfg.brevo_api_key)
    webhook_url = _clean_secret(cfg.mail_webhook_url)
    webhook_secret = _clean_secret(cfg.mail_webhook_secret)

    # Guard against the most common Brevo 401 mistake (pasting an SMTP key 'xsmtpsib-' instead of API key 'xkeysib-')
    if not resend_key and brevo_key.startswith("xsmtpsib-"):
        return {
            "success": False,
            "sent": 0,
            "failed": len(recipients),
            "last_error": "Invalid Brevo key type",
            "message": (
                "Brevo 401 Unauthorized: You pasted a Brevo SMTP Key ('xsmtpsib-...'). "
                "Please generate a Brevo API Key ('xkeysib-...') in Brevo -> SMTP & API -> API Keys tab and set it as BREVO_API_KEY."
            ),
        }

    sent = 0
    failed = 0
    last_error = ""
    provider_label = "Resend" if resend_key else ("Brevo" if brevo_key else "Webhook")

    for r in recipients:
        to_email = str(r.get("email") or "").strip()
        to_name = str(r.get("name") or "").strip()
        if not to_email or "@" not in to_email:
            failed += 1
            last_error = f"Invalid recipient email: {to_email!r}"
            continue
        try:
            lang_code = normalize_language(r.get("language"))
            subj, content = build_message(r, lang_code)
            plain_part = build_official_plain_text(content, header_title=header_title)
            html_part = build_flood_email_html(content, lang_code, header_title=header_title)

            if resend_key:
                sender_domain = sender.split("@", 1)[1].lower() if "@" in sender else ""
                if not sender_domain or sender_domain in ("gmail.com", "yahoo.com", "outlook.com", "hotmail.com"):
                    from_addr = "onboarding@resend.dev"
                else:
                    from_addr = sender
                body = json.dumps(
                    {
                        "from": f"{cfg.smtp_from_name} <{from_addr}>",
                        "to": [to_email],
                        "subject": subj.strip(),
                        "html": html_part,
                        "text": plain_part,
                    }
                ).encode("utf-8")
                req = urllib.request.Request(
                    "https://api.resend.com/emails",
                    data=body,
                    headers={
                        "Authorization": f"Bearer {resend_key}",
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "User-Agent": "FloodMind-EarlyWarning/2.0",
                    },
                    method="POST",
                )
            elif brevo_key:
                body = json.dumps(
                    {
                        "sender": {"name": cfg.smtp_from_name, "email": sender},
                        "to": [{"email": to_email, "name": to_name or to_email}],
                        "subject": subj.strip(),
                        "htmlContent": html_part,
                        "textContent": plain_part,
                    }
                ).encode("utf-8")
                req = urllib.request.Request(
                    "https://api.brevo.com/v3/smtp/email",
                    data=body,
                    headers={
                        "api-key": brevo_key,
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "User-Agent": "FloodMind-EarlyWarning/2.0",
                    },
                    method="POST",
                )
            else:
                body = json.dumps(
                    {
                        "secret": webhook_secret,
                        "to": to_email,
                        "to_name": to_name or to_email,
                        "from_name": cfg.smtp_from_name,
                        "from_email": sender,
                        "subject": subj.strip(),
                        "html": html_part,
                        "text": plain_part,
                    }
                ).encode("utf-8")
                req = urllib.request.Request(
                    webhook_url,
                    data=body,
                    headers={
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "User-Agent": "FloodMind-EarlyWarning/2.0",
                    },
                    method="POST",
                )

            with urllib.request.urlopen(req, timeout=20) as resp:
                if 200 <= resp.status < 300:
                    sent += 1
                else:
                    failed += 1
                    last_error = f"{provider_label} HTTP {resp.status}"
        except urllib.error.HTTPError as exc:
            failed += 1
            detail = ""
            try:
                raw = exc.read().decode("utf-8", errors="ignore").strip()
                if raw:
                    try:
                        parsed = json.loads(raw)
                        detail = str(parsed.get("message") or parsed.get("error") or raw)[:220]
                    except Exception:
                        detail = raw[:220]
            except Exception:
                detail = ""
            hint = ""
            if exc.code == 401 and provider_label == "Brevo":
                hint = " — Verify BREVO_API_KEY is a valid 'xkeysib-...' key from Brevo -> SMTP & API -> API Keys (not an SMTP key) with no extra spaces."
            elif exc.code == 401 and provider_label == "Resend":
                hint = " — Verify RESEND_API_KEY starts with 're_' and is active in Resend -> API Keys."
            elif exc.code == 401 and provider_label == "Webhook":
                hint = " — In Google Apps Script Deploy -> Web App, set 'Who has access' to 'Anyone'."
            last_error = f"{provider_label} HTTP {exc.code}: {detail or exc.reason}{hint}"
        except Exception as exc:
            failed += 1
            last_error = f"{provider_label} error: {exc}"

    return {
        "success": sent > 0,
        "sent": sent,
        "failed": failed,
        "last_error": last_error,
        "message": f"Sent {sent} official email(s) via {provider_label} HTTPS API." if sent > 0 else (last_error or "No emails sent."),
    }


def _open_ipv4_smtp_connection(host: str, port: int, context: ssl.SSLContext, timeout: int = 15):
    """Connect to SMTP using IPv4 first to avoid IPv6 [Errno 101] Network is unreachable on Docker/Render."""
    ipv4_addr = host
    try:
        infos = socket.getaddrinfo(host, port, socket.AF_INET, socket.SOCK_STREAM)
        if infos:
            ipv4_addr = infos[0][4][0]
    except Exception:
        ipv4_addr = host

    if port == 465:
        conn = smtplib.SMTP_SSL(ipv4_addr, port, timeout=timeout, context=context)
        return conn

    conn = smtplib.SMTP(ipv4_addr, port, timeout=timeout)
    if hasattr(conn, "_host"):
        conn._host = host  # Preserve TLS SNI hostname when connecting via resolved IPv4
    conn.starttls(context=context)
    return conn


def send_smtp_messages(
    recipients: List[Dict[str, Any]],
    build_message: Callable[[Dict[str, Any], str], Tuple[str, str]],
    header_title: str = "Official FloodMind Early Warning Notification",
    settings: Settings | None = None,
) -> Dict[str, Any]:
    """Send official multipart (plain + HTML) emails via HTTPS API (Render-safe) or SMTP (587/465)."""
    cfg = settings or get_settings()
    if not is_smtp_configured(cfg):
        return {
            "success": False,
            "sent": 0,
            "failed": len(recipients),
            "message": "Mail credentials not configured in backend/.env (set RESEND_API_KEY, BREVO_API_KEY, or SMTP_USER + SMTP_PASSWORD).",
        }

    sender = effective_from_email(cfg)
    if active_mail_transport(cfg) in ("resend", "brevo", "webhook"):
        return _send_via_https_api(cfg, sender, recipients, build_message, header_title)

    sender_domain = sender.split("@", 1)[1] if "@" in sender else "floodmind.lk"
    sent = 0
    failed = 0
    last_error = ""
    context = ssl.create_default_context()

    ports_to_try = [int(cfg.smtp_port)]
    if int(cfg.smtp_port) == 587:
        ports_to_try.append(465)

    connected_exc: Exception | None = None
    for port in ports_to_try:
        try:
            with _open_ipv4_smtp_connection(cfg.smtp_host, port, context=context, timeout=15) as server:
                server.login(cfg.smtp_user.strip(), cfg.smtp_password)

                for r in recipients:
                    to_email = str(r.get("email") or "").strip()
                    to_name = str(r.get("name") or "").strip()
                    if not to_email or "@" not in to_email:
                        failed += 1
                        last_error = f"Invalid recipient email: {to_email!r}"
                        continue
                    try:
                        lang_code = normalize_language(r.get("language"))
                        subj, content = build_message(r, lang_code)

                        msg = MIMEMultipart("alternative")
                        msg["Subject"] = subj.strip()
                        msg["From"] = formataddr((cfg.smtp_from_name, sender))
                        msg["To"] = formataddr((to_name, to_email)) if to_name else to_email
                        msg["Reply-To"] = formataddr((cfg.smtp_from_name, sender))
                        msg["Date"] = formatdate(localtime=True)
                        msg["Message-ID"] = make_msgid(domain=sender_domain)
                        msg["MIME-Version"] = "1.0"
                        msg["X-Mailer"] = "FloodMind-EarlyWarning/2.0"

                        plain_part = build_official_plain_text(content, header_title=header_title)
                        html_part = build_flood_email_html(content, lang_code, header_title=header_title)
                        msg.attach(MIMEText(plain_part, "plain", "utf-8"))
                        msg.attach(MIMEText(html_part, "html", "utf-8"))

                        server.sendmail(sender, [to_email], msg.as_string())
                        sent += 1
                    except Exception as exc:
                        failed += 1
                        last_error = str(exc)
            connected_exc = None
            break
        except Exception as exc:
            connected_exc = exc
            continue

    if connected_exc is not None:
        return {
            "success": False,
            "sent": sent,
            "failed": len(recipients) - sent,
            "message": (
                f"SMTP connection error: {connected_exc}. "
                "Render Free Tier blocks outbound SMTP ports 587/465. Set BREVO_API_KEY, RESEND_API_KEY, or MAIL_WEBHOOK_URL in Render Environment Variables to send via HTTPS (port 443)."
            ),
        }

    return {
        "success": sent > 0,
        "sent": sent,
        "failed": failed,
        "last_error": last_error,
        "message": f"Sent {sent} official email(s)." if sent > 0 else (last_error or "No emails sent."),
    }
