"""Health check endpoint."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter

from app.core.config import get_settings
from app.db.database import get_db

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
def health_check() -> dict:
    settings = get_settings()
    with get_db() as conn:
        facilities = conn.execute("SELECT COUNT(*) FROM facilities").fetchone()[0]
        zones = conn.execute("SELECT COUNT(*) FROM zones").fetchone()[0]
        bookings = conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0]
        wal_mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "database_mode": wal_mode,
        "counts": {
            "facilities": facilities,
            "zones": zones,
            "bookings": bookings,
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
