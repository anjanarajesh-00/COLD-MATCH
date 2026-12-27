"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
FRONTEND_DIST_DIR = BASE_DIR.parent / "frontend" / "dist"
AUTH_UI_DIST_DIR = BASE_DIR.parent / "auth-ui" / "dist"


@dataclass(frozen=True)
class Settings:
    app_name: str = "CoolMatch Kerala v2"
    app_version: str = "2.1.0"
    db_path: Path = Path(os.getenv("COOLMATCH_DB_PATH", str(DATA_DIR / "coolmatch.db")))
    secret_key: str = os.getenv(
        "COOLMATCH_SECRET_KEY",
        "coolmatch-kerala-v2-dev-secret-change-in-production-9f8e7d6c5b4a",
    )
    session_ttl_seconds: int = int(os.getenv("COOLMATCH_SESSION_TTL", str(60 * 60 * 24 * 7)))
    verify_token_ttl_seconds: int = int(os.getenv("COOLMATCH_VERIFY_TTL", str(60 * 60 * 24)))
    reset_token_ttl_seconds: int = int(os.getenv("COOLMATCH_RESET_TTL", str(60 * 15)))
    bcrypt_rounds: int = int(os.getenv("COOLMATCH_BCRYPT_ROUNDS", "12"))
    cookie_name: str = "cm_session"
    cookie_secure: bool = os.getenv("COOLMATCH_COOKIE_SECURE", "0") == "1"
    dev_email_preview: bool = os.getenv("COOLMATCH_DEV_EMAIL_PREVIEW", "1") == "1"
    auth_base_url: str = os.getenv("COOLMATCH_AUTH_BASE_URL", "http://localhost:5174")
    rate_limit_enabled: bool = os.getenv("COOLMATCH_RATE_LIMIT_ENABLED", "1") == "1"
    cors_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv(
            "COOLMATCH_CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:8000,http://127.0.0.1:8000",
        ).split(",")
        if origin.strip()
    )


def get_settings() -> Settings:
    """Return fresh settings reflecting current environment variables."""
    return Settings(
        db_path=Path(os.getenv("COOLMATCH_DB_PATH", str(DATA_DIR / "coolmatch.db"))),
        secret_key=os.getenv(
            "COOLMATCH_SECRET_KEY",
            "coolmatch-kerala-v2-dev-secret-change-in-production-9f8e7d6c5b4a",
        ),
        session_ttl_seconds=int(os.getenv("COOLMATCH_SESSION_TTL", str(60 * 60 * 24 * 7))),
        verify_token_ttl_seconds=int(os.getenv("COOLMATCH_VERIFY_TTL", str(60 * 60 * 24))),
        reset_token_ttl_seconds=int(os.getenv("COOLMATCH_RESET_TTL", str(60 * 15))),
        bcrypt_rounds=int(os.getenv("COOLMATCH_BCRYPT_ROUNDS", "12")),
        cookie_secure=os.getenv("COOLMATCH_COOKIE_SECURE", "0") == "1",
        dev_email_preview=os.getenv("COOLMATCH_DEV_EMAIL_PREVIEW", "1") == "1",
        auth_base_url=os.getenv("COOLMATCH_AUTH_BASE_URL", "http://localhost:5174"),
        rate_limit_enabled=os.getenv("COOLMATCH_RATE_LIMIT_ENABLED", "1") == "1",
    )
