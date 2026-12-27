"""Complete authentication routes: register, verify-email, login, forgot-password, reset-password, logout, and me."""

from __future__ import annotations

import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.security import (
    constant_time_equals,
    create_session,
    enforce_rate_limit,
    extract_session_token,
    generate_opaque_token,
    generate_otp,
    get_current_user,
    hash_opaque_value,
    hash_password,
    validate_email_format,
    validate_password_strength,
    verify_password,
)
from app.db.database import atomic_transaction, get_db

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    name: str | None = Field(default=None, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str | None = Field(default=None, max_length=128)
    phone: str = Field(default="", max_length=32)
    role: str = Field(default="farmer", pattern="^(farmer|owner|dual)$")
    district: str = Field(default="Alappuzha", max_length=60)


class VerifyEmailRequest(BaseModel):
    token: str = Field(..., min_length=10, max_length=256)


class ResendVerificationRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)


class ResetPasswordRequest(BaseModel):
    token: str | None = Field(default=None, max_length=256)
    email: str | None = Field(default=None, max_length=160)
    otp: str | None = Field(default=None, max_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)


def _public_user(row: Any) -> dict[str, Any]:
    r = dict(row)
    full_name = r.get("full_name") or r.get("name") or ""
    return {
        "id": r["id"],
        "user_id": r["user_id"],
        "full_name": full_name,
        "name": full_name,
        "email": r["email"],
        "phone": r.get("phone") or "",
        "role": r.get("role") or "farmer",
        "district": r.get("district") or "Alappuzha",
        "is_verified": bool(r.get("is_verified")),
        "created_at": r["created_at"],
        "updated_at": r.get("updated_at") or r["created_at"],
    }


def _set_session_cookie(response: Response, raw_token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.cookie_name,
        value=raw_token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=settings.session_ttl_seconds,
        path="/",
    )


def _clear_session_cookie(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=settings.cookie_name,
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )


def _issue_verification_token(conn: Any, user_pk: int) -> tuple[str, str]:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expires = now + timedelta(seconds=settings.verify_token_ttl_seconds)
    raw_token = generate_opaque_token(32)
    conn.execute(
        "UPDATE auth_tokens SET used_at = ? WHERE user_id = ? AND purpose = 'verify_email' AND used_at IS NULL",
        (now.isoformat(), user_pk),
    )
    conn.execute(
        """
        INSERT INTO auth_tokens (user_id, purpose, token_hash, otp_hash, expires_at, used_at, created_at)
        VALUES (?, 'verify_email', ?, NULL, ?, NULL, ?)
        """,
        (user_pk, hash_opaque_value(raw_token), expires.isoformat(), now.isoformat()),
    )
    return raw_token, expires.isoformat()


def _issue_reset_token_and_otp(conn: Any, user_pk: int) -> tuple[str, str, str]:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expires = now + timedelta(seconds=settings.reset_token_ttl_seconds)
    raw_token = generate_opaque_token(32)
    otp = generate_otp(6)
    conn.execute(
        "UPDATE auth_tokens SET used_at = ? WHERE user_id = ? AND purpose = 'reset_password' AND used_at IS NULL",
        (now.isoformat(), user_pk),
    )
    conn.execute(
        """
        INSERT INTO auth_tokens (user_id, purpose, token_hash, otp_hash, expires_at, used_at, created_at)
        VALUES (?, 'reset_password', ?, ?, ?, NULL, ?)
        """,
        (user_pk, hash_opaque_value(raw_token), hash_opaque_value(otp), expires.isoformat(), now.isoformat()),
    )
    return raw_token, otp, expires.isoformat()


@router.get("/demo-accounts")
def demo_accounts() -> dict:
    return {
        "password": "demo",
        "accounts": [
            {"email": "farmer@coolmatch.in", "role": "farmer", "label": "Farmer / Shipper (Kavya Krishnan)"},
            {"email": "owner@coolmatch.in", "role": "owner", "label": "Facility Operator (Ramesh Nair)"},
            {"email": "dual@coolmatch.in", "role": "dual", "label": "Dual Role (Arun Varma)"},
        ],
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request) -> dict:
    """Create account with bcrypt password hash, duplicate check, and time-limited verification link."""
    enforce_rate_limit(request, "register", limit=10, window_seconds=60)

    full_name = (payload.full_name or payload.name or "").strip()
    if len(full_name) < 2:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Full name must be at least 2 characters.")

    email = validate_email_format(payload.email)
    validate_password_strength(payload.password)

    if payload.confirm_password is not None and payload.password != payload.confirm_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Passwords do not match.")

    now_iso = datetime.now(timezone.utc).isoformat()
    user_uuid = f"usr-{uuid.uuid4().hex}"
    pw_hash = hash_password(payload.password)

    with get_db() as conn:
        try:
            with atomic_transaction(conn):
                cur = conn.execute(
                    """
                    INSERT INTO users (
                        user_id, full_name, name, email, password_hash,
                        phone, role, district, is_verified, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
                    """,
                    (
                        user_uuid,
                        full_name,
                        full_name,
                        email,
                        pw_hash,
                        payload.phone.strip(),
                        payload.role,
                        payload.district.strip() or "Alappuzha",
                        now_iso,
                        now_iso,
                    ),
                )
                user_pk = int(cur.lastrowid)
                raw_verify_token, verify_expires = _issue_verification_token(conn, user_pk)
        except sqlite3.IntegrityError:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )

        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_pk,)).fetchone()

    settings = get_settings()
    resp: dict[str, Any] = {
        "message": "Account created. Please verify your email using the link sent to your inbox.",
        "user": _public_user(row),
        "verification_required": True,
        "verification_expires_at": verify_expires,
    }
    if settings.dev_email_preview:
        resp["dev_preview"] = {
            "verification_token": raw_verify_token,
            "verification_url": f"{settings.auth_base_url}/verify-email?token={raw_verify_token}",
            "note": "Dev preview only — in production send via SMTP/transactional email provider.",
        }
    return resp


@router.post("/verify-email")
def verify_email(payload: VerifyEmailRequest, request: Request) -> dict:
    """Verify a user's email address with a single-use, time-limited token."""
    enforce_rate_limit(request, "verify_email", limit=15, window_seconds=60)
    token_hash = hash_opaque_value(payload.token.strip())
    now_iso = datetime.now(timezone.utc).isoformat()

    with get_db() as conn:
        with atomic_transaction(conn):
            tok = conn.execute(
                """
                SELECT * FROM auth_tokens
                WHERE token_hash = ? AND purpose = 'verify_email'
                """,
                (token_hash,),
            ).fetchone()
            if not tok:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid verification link or token.")
            if tok["used_at"] is not None:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This verification link has already been used.")
            if tok["expires_at"] <= now_iso:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Verification link has expired. Request a new one.")

            conn.execute("UPDATE auth_tokens SET used_at = ? WHERE id = ?", (now_iso, tok["id"]))
            conn.execute(
                "UPDATE users SET is_verified = 1, updated_at = ? WHERE id = ?",
                (now_iso, tok["user_id"]),
            )
            row = conn.execute("SELECT * FROM users WHERE id = ?", (tok["user_id"],)).fetchone()

    return {
        "message": "Email verified successfully. You can now sign in.",
        "user": _public_user(row),
    }


@router.post("/resend-verification")
def resend_verification(payload: ResendVerificationRequest, request: Request) -> dict:
    enforce_rate_limit(request, "resend_verify", limit=5, window_seconds=60)
    email = validate_email_format(payload.email)
    settings = get_settings()
    resp: dict[str, Any] = {
        "message": "If an unverified account matches that email, a fresh verification link has been sent."
    }

    with get_db() as conn:
        with atomic_transaction(conn):
            row = conn.execute("SELECT id, is_verified FROM users WHERE lower(email) = ?", (email,)).fetchone()
            if row and int(row["is_verified"]) == 0:
                raw_token, expires_at = _issue_verification_token(conn, int(row["id"]))
                if settings.dev_email_preview:
                    resp["dev_preview"] = {
                        "verification_token": raw_token,
                        "verification_url": f"{settings.auth_base_url}/verify-email?token={raw_token}",
                        "expires_at": expires_at,
                    }
    return resp


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response) -> dict:
    """Authenticate credentials against bcrypt hash, require verified email, and create revocable session."""
    enforce_rate_limit(request, "login", limit=10, window_seconds=60)
    email = payload.email.strip().lower()

    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if not row or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password.",
            )
        if int(row["is_verified"]) == 0:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Please verify your email address before signing in.",
            )
        with atomic_transaction(conn):
            raw_token, session_id, expires_at = create_session(
                conn,
                user_id=int(row["id"]),
                user_agent=request.headers.get("User-Agent", ""),
                ip_address=request.client.host if request.client else "",
            )

    _set_session_cookie(response, raw_token)
    return {
        "access_token": raw_token,
        "token_type": "bearer",
        "session_id": session_id,
        "expires_at": expires_at,
        "user": _public_user(row),
    }


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, request: Request) -> dict:
    """Generate a time-limited password reset link and 6-digit OTP without disclosing account existence."""
    enforce_rate_limit(request, "forgot_password", limit=5, window_seconds=60)
    email = validate_email_format(payload.email)
    settings = get_settings()
    resp: dict[str, Any] = {
        "message": "If an account exists for that email, a password reset link and 6-digit OTP have been sent."
    }

    with get_db() as conn:
        with atomic_transaction(conn):
            row = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
            if row:
                raw_token, otp, expires_at = _issue_reset_token_and_otp(conn, int(row["id"]))
                if settings.dev_email_preview:
                    resp["dev_preview"] = {
                        "reset_token": raw_token,
                        "otp": otp,
                        "reset_url": f"{settings.auth_base_url}/reset-password?token={raw_token}",
                        "expires_at": expires_at,
                        "note": "Dev preview only — in production send via SMTP/SMS provider.",
                    }
    return resp


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, request: Request) -> dict:
    """Verify reset token or email+OTP, hash new password with bcrypt, update DB, and revoke all active sessions."""
    enforce_rate_limit(request, "reset_password", limit=10, window_seconds=60)
    validate_password_strength(payload.new_password)
    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Passwords do not match.")

    now_iso = datetime.now(timezone.utc).isoformat()
    new_hash = hash_password(payload.new_password)

    with get_db() as conn:
        with atomic_transaction(conn):
            tok = None
            if payload.token and payload.token.strip():
                t_hash = hash_opaque_value(payload.token.strip())
                tok = conn.execute(
                    "SELECT * FROM auth_tokens WHERE token_hash = ? AND purpose = 'reset_password'",
                    (t_hash,),
                ).fetchone()
            elif payload.email and payload.otp:
                email = validate_email_format(payload.email)
                user_row = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
                if user_row:
                    otp_hash = hash_opaque_value(payload.otp.strip())
                    cand = conn.execute(
                        """
                        SELECT * FROM auth_tokens
                        WHERE user_id = ? AND purpose = 'reset_password' AND used_at IS NULL
                        ORDER BY id DESC LIMIT 1
                        """,
                        (user_row["id"],),
                    ).fetchone()
                    if cand and cand["otp_hash"] and constant_time_equals(cand["otp_hash"], otp_hash):
                        tok = cand
            else:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Provide either a reset token or both registered email and 6-digit OTP.",
                )

            if not tok:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid reset link or OTP.")
            if tok["used_at"] is not None:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This reset token/OTP has already been used.")
            if tok["expires_at"] <= now_iso:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset link or OTP has expired. Request a new one.")

            conn.execute("UPDATE auth_tokens SET used_at = ? WHERE id = ?", (now_iso, tok["id"]))
            conn.execute(
                "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
                (new_hash, now_iso, tok["user_id"]),
            )
            # Invalidate ALL existing sessions for this user upon password reset
            conn.execute(
                "UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
                (now_iso, tok["user_id"]),
            )

    return {"message": "Password updated successfully. All previous sessions were signed out. Please sign in."}


@router.post("/logout")
def logout(request: Request, response: Response) -> dict:
    """Invalidate the current server-side session and clear the HttpOnly session cookie."""
    raw_token = extract_session_token(request)
    revoked = False
    if raw_token:
        t_hash = hash_opaque_value(raw_token)
        now_iso = datetime.now(timezone.utc).isoformat()
        with get_db() as conn:
            with atomic_transaction(conn):
                cur = conn.execute(
                    "UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
                    (now_iso, t_hash),
                )
                revoked = cur.rowcount > 0

    _clear_session_cookie(response)
    return {"message": "Signed out and session invalidated.", "session_revoked": revoked}


@router.get("/me")
def get_me(user: dict[str, Any] = Depends(get_current_user)) -> dict:
    return {
        "user": _public_user(user),
        "session": {
            "session_id": user.get("session_id"),
            "expires_at": user.get("expires_at"),
        },
    }
