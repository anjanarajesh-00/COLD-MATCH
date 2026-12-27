"""SQLite WAL-mode database helpers with thread-safe connections, auth tokens, sessions, and BEGIN IMMEDIATE transactions."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from app.core.config import get_settings

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL CHECK (role IN ('farmer', 'owner', 'dual')),
    district TEXT NOT NULL DEFAULT 'Alappuzha',
    is_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_verified IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
    token_hash TEXT NOT NULL UNIQUE,
    otp_hash TEXT,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL UNIQUE,
    token_hash TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    ip_address TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS facilities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    owner_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    district TEXT NOT NULL,
    town TEXT NOT NULL,
    address TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    operator_name TEXT NOT NULL,
    operator_phone TEXT NOT NULL,
    operator_email TEXT NOT NULL,
    reliability_score REAL NOT NULL DEFAULT 0.90,
    rating REAL NOT NULL DEFAULT 4.5,
    backup_power INTEGER NOT NULL DEFAULT 1,
    has_dock_leveler INTEGER NOT NULL DEFAULT 1,
    certifications TEXT NOT NULL DEFAULT 'FSSAI',
    operating_hours TEXT NOT NULL DEFAULT '24x7',
    created_at TEXT NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS zones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    facility_id INTEGER NOT NULL,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    storage_class TEXT NOT NULL,
    min_temp_c REAL NOT NULL,
    max_temp_c REAL NOT NULL,
    humidity_pct INTEGER NOT NULL DEFAULT 88,
    total_capacity_tonnes REAL NOT NULL,
    rate_per_tonne_day_inr REAL NOT NULL,
    same_day_ready INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (facility_id) REFERENCES facilities (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS daily_capacity (
    zone_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    total_tonnes REAL NOT NULL,
    available_tonnes REAL NOT NULL,
    PRIMARY KEY (zone_id, date),
    FOREIGN KEY (zone_id) REFERENCES zones (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_ref TEXT NOT NULL UNIQUE,
    farmer_id INTEGER NOT NULL,
    facility_id INTEGER NOT NULL,
    zone_id INTEGER NOT NULL,
    commodity TEXT NOT NULL,
    commodity_label TEXT NOT NULL,
    quantity_tonnes REAL NOT NULL CHECK (quantity_tonnes > 0),
    start_date TEXT NOT NULL,
    duration_days INTEGER NOT NULL CHECK (duration_days >= 1 AND duration_days <= 30),
    urgency TEXT NOT NULL CHECK (urgency IN ('normal', 'high', 'emergency')),
    status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
    estimated_cost_inr REAL NOT NULL,
    match_score REAL,
    rescue_group_id TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    accepted_at TEXT,
    cancelled_at TEXT,
    FOREIGN KEY (farmer_id) REFERENCES users (id) ON DELETE CASCADE,
    FOREIGN KEY (facility_id) REFERENCES facilities (id) ON DELETE CASCADE,
    FOREIGN KEY (zone_id) REFERENCES zones (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens (user_id, purpose);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_daily_capacity_date ON daily_capacity (date);
CREATE INDEX IF NOT EXISTS idx_bookings_farmer ON bookings (farmer_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_facility ON bookings (facility_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_zone_dates ON bookings (zone_id, start_date, status);
"""


def _connect(db_path: Path | None = None) -> sqlite3.Connection:
    path = db_path or get_settings().db_path
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(
        str(path),
        timeout=15.0,
        isolation_level=None,
        check_same_thread=False,
    )
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    conn.execute("PRAGMA busy_timeout=5000;")
    return conn


@contextmanager
def get_db(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    """Open a short-lived WAL-mode SQLite connection and always close it cleanly."""
    conn = _connect(db_path)
    try:
        yield conn
    finally:
        conn.close()


@contextmanager
def atomic_transaction(conn: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    """Execute a write critical section using SQLite BEGIN IMMEDIATE for atomicity."""
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield conn
        conn.execute("COMMIT")
    except Exception:
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise


def init_db(db_path: Path | None = None) -> None:
    """Create database tables and indexes idempotently."""
    with get_db(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
