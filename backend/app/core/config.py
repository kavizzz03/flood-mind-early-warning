"""Application settings loaded from environment variables / .env."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Typed runtime configuration for the FloodMind Kelani Python API."""

    db_backend: str = "postgres"
    database_url: str = "postgresql://postgres:postgres@127.0.0.1:5432/floodmind_kelani"

    firebase_credentials_path: str = "./serviceAccountKey.json"
    firebase_credentials_json: str = ""
    firebase_credentials_b64: str = ""
    firebase_database_id: str = "default"
    firebase_database_url: str = ""

    # Local development only: route Firestore (not Auth) to the Firebase Emulator.
    use_firestore_emulator: bool = False
    firestore_emulator_host: str = "127.0.0.1:8080"

    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = "noreply@floodmind.lk"
    smtp_from_name: str = "FloodMind Early Warning System"
    resend_api_key: str = ""
    brevo_api_key: str = ""
    mail_webhook_url: str = ""
    mail_webhook_secret: str = ""
    google_weather_api_key: str = ""

    app_host: str = "127.0.0.1"
    app_port: int = 8000
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    session_secret_key: str = "change-me-to-a-long-random-secret-key"
    session_cookie_name: str = "floodmind_session"
    session_max_age_seconds: int = 604800
    admin_session_max_age_seconds: int = 21600

    timezone: str = "Asia/Colombo"

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        """Return parsed list of allowed CORS origins."""
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def resolved_credentials_path(self) -> Path:
        """Resolve Firebase credentials path relative to python_backend root."""
        p = Path(self.firebase_credentials_path)
        return p if p.is_absolute() else (BASE_DIR / p).resolve()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
