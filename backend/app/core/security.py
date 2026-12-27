"""bcrypt password hashing, SHA-256 token/OTP digests, revocable DB sessions, and sliding-window rate limiting."""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
from fastapi import Depends, HTTPException, Request, status

from app.core.config import get_settings

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")


def validate_email_format(email: str) -> str:
    clean = (email or "").strip().lower()
    if not clean or len(clean) > 160 or not EMAIL_RE.match(clean):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid email address.",
        )
    return clean


def validate_password_strength(password: str) -> None:
    if len(password) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 8 characters long.",
        )
    if not re.search(r"[A-Z]", password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must include at least one uppercase letter.",
        )
    if not re.search(r"[a-z]", password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must include at least one lowercase letter.",
        )
    if not re.search(r"\d", password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must include at least one number.",
        )
    if not re.search(r"[^A-Za-z0-9]", password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must include at least one special character.",
        )


def hash_password(password: str) -> str:
    """Hash a password using bcrypt (never store plaintext)."""
    rounds = max(4, min(14, get_settings().bcrypt_rounds))
    salt = bcrypt.gensalt(rounds=rounds)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a password against a stored bcrypt hash in constant time."""
    if not password or not stored_hash or not stored_hash.startswith("$2"):
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), stored_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def hash_opaque_value(raw: str) -> str:
    """Compute a keyed SHA-256 hex digest for storing tokens, OTPs, and session IDs."""
    key = get_settings().secret_key.encode("utf-8")
    return hmac.new(key, raw.encode("utf-8"), hashlib.sha256).hexdigest()


def generate_opaque_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def generate_otp(digits: int = 6) -> str:
    return f"{secrets.randbelow(10 ** digits):0{digits}d}"


def constant_time_equals(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))


# ---------- Sliding-Window In-Memory Rate Limiter ----------
class SlidingWindowRateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str, *, limit: int, window_seconds: int) -> None:
        if not get_settings().rate_limit_enabled:
            return
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_after = max(1, int(window_seconds - (now - bucket[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Too many attempts. Please wait {retry_after}s and try again.",
                    headers={"Retry-After": str(retry_after)},
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def enforce_rate_limit(request: Request, bucket_name: str, *, limit: int, window_seconds: int) -> None:
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"{bucket_name}:{client_ip}", limit=limit, window_seconds=window_seconds)


# ---------- Server-Side Revocable Sessions ----------
def create_session(
    conn: Any,
    *,
    user_id: int,
    user_agent: str = "",
    ip_address: str = "",
) -> tuple[str, str, str]:
    """Create a persistent revocable session row and return (raw_token, session_id, expires_iso)."""
    settings = get_settings()
    raw_token = generate_opaque_token(32)
    session_id = secrets.token_hex(16)
    token_hash = hash_opaque_value(raw_token)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(seconds=settings.session_ttl_seconds)
    conn.execute(
        """
        INSERT INTO sessions (session_id, token_hash, user_id, expires_at, revoked_at, created_at, user_agent, ip_address)
        VALUES (?, ?, ?, ?, NULL, ?, ?, ?)
        """,
        (session_id, token_hash, user_id, expires.isoformat(), now.isoformat(), user_agent[:200], ip_address[:64]),
    )
    return raw_token, session_id, expires.isoformat()


def extract_session_token(request: Request) -> str | None:
    """Read session token from Authorization Bearer header or HttpOnly session cookie."""
    auth_header = request.headers.get("Authorization")
    if auth_header:
        parts = auth_header.split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer":
            tok = parts[1].strip()
            if tok:
                return tok
    cookie_tok = request.cookies.get(get_settings().cookie_name)
    return cookie_tok.strip() if cookie_tok else None


def get_optional_user(request: Request) -> dict[str, Any] | None:
    """Look up an active, non-expired, non-revoked session from DB."""
    from app.db.database import get_db

    raw_token = extract_session_token(request)
    if not raw_token:
        return None
    token_hash = hash_opaque_value(raw_token)
    now_iso = datetime.now(timezone.utc).isoformat()

    with get_db() as conn:
        row = conn.execute(
            """
            SELECT
                u.id, u.user_id, u.email, u.full_name, u.name, u.phone,
                u.role, u.district, u.is_verified, u.created_at, u.updated_at,
                s.session_id, s.expires_at, s.revoked_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ?
            """,
            (token_hash,),
        ).fetchone()

    if not row or row["revoked_at"] is not None or row["expires_at"] <= now_iso:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid, expired, or revoked session. Please sign in again.",
        )

    return dict(row)


def get_current_user(user: dict[str, Any] | None = Depends(get_optional_user)) -> dict[str, Any]:
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in.",
        )
    return user


def require_owner(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if user["role"] not in ("owner", "dual"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operator/owner account access required.",
        )
    return user
