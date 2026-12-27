"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
FRONTEND_DIST_DIR = BASE_DIR.parent / "frontend" / "dist"


@dataclass(frozen=True)
class Settings:
    app_name: str = "CoolMatch Kerala v2"
    app_version: str = "2.0.0"
    db_path: Path = Path(os.getenv("COOLMATCH_DB_PATH", str(DATA_DIR / "coolmatch.db")))
    secret_key: str = os.getenv(
        "COOLMATCH_SECRET_KEY",
        "coolmatch-kerala-v2-dev-secret-change-in-production-9f8e7d6c5b4a",
    )
    token_ttl_seconds: int = int(os.getenv("COOLMATCH_TOKEN_TTL", str(60 * 60 * 24 * 7)))
    cors_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv(
            "COOLMATCH_CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000",
        ).split(",")
        if origin.strip()
    )
    scrypt_n: int = int(os.getenv("COOLMATCH_SCRYPT_N", str(2**14)))
    scrypt_r: int = 8
    scrypt_p: int = 1


def get_settings() -> Settings:
    """Return fresh settings reflecting current environment variables."""
    return Settings(
        db_path=Path(os.getenv("COOLMATCH_DB_PATH", str(DATA_DIR / "coolmatch.db"))),
        secret_key=os.getenv(
            "COOLMATCH_SECRET_KEY",
            "coolmatch-kerala-v2-dev-secret-change-in-production-9f8e7d6c5b4a",
        ),
        token_ttl_seconds=int(os.getenv("COOLMATCH_TOKEN_TTL", str(60 * 60 * 24 * 7))),
        scrypt_n=int(os.getenv("COOLMATCH_SCRYPT_N", str(2**14))),
    )
