"""Authentication endpoints with scrypt password hashing and HMAC-SHA256 bearer tokens."""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.db.database import atomic_transaction, get_db

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=4, max_length=128)
    name: str = Field(..., min_length=2, max_length=100)
    phone: str = Field(default="", max_length=32)
    role: str = Field(default="farmer", pattern="^(farmer|owner|dual)$")
    district: str = Field(default="Alappuzha", max_length=60)


def _public_user(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "email": row["email"],
        "name": row["name"],
        "phone": row["phone"],
        "role": row["role"],
        "district": row["district"],
        "created_at": row["created_at"],
    }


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


@router.post("/login")
def login(payload: LoginRequest) -> dict:
    email = payload.email.strip().lower()
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, email, password_hash, name, phone, role, district, created_at FROM users WHERE lower(email) = ?",
            (email,),
        ).fetchone()

    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    user_dict = dict(row)
    token = create_access_token(
        user_id=user_dict["id"],
        email=user_dict["email"],
        role=user_dict["role"],
        name=user_dict["name"],
    )
    return {"access_token": token, "token_type": "bearer", "user": _public_user(user_dict)}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest) -> dict:
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@", 1)[-1]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please enter a valid email address.")

    now_iso = datetime.now(timezone.utc).isoformat()
    pw_hash = hash_password(payload.password)

    with get_db() as conn:
        try:
            with atomic_transaction(conn):
                cur = conn.execute(
                    """
                    INSERT INTO users (email, password_hash, name, phone, role, district, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        email,
                        pw_hash,
                        payload.name.strip(),
                        payload.phone.strip(),
                        payload.role,
                        payload.district.strip() or "Alappuzha",
                        now_iso,
                    ),
                )
                user_id = int(cur.lastrowid)
        except sqlite3.IntegrityError:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )

        row = conn.execute(
            "SELECT id, email, name, phone, role, district, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()

    user_dict = dict(row)
    token = create_access_token(
        user_id=user_dict["id"],
        email=user_dict["email"],
        role=user_dict["role"],
        name=user_dict["name"],
    )
    return {"access_token": token, "token_type": "bearer", "user": _public_user(user_dict)}


@router.get("/me")
def get_me(user: dict[str, Any] = Depends(get_current_user)) -> dict:
    return {"user": _public_user(user)}
