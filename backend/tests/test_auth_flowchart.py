"""End-to-end tests for the complete authentication flowchart & security requirements."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.security import rate_limiter
from app.db.database import get_db


def test_full_auth_flowchart_register_verify_login_reset_logout(client: TestClient) -> None:
    # 1. Weak password & mismatch validation rejected
    weak = client.post(
        "/api/auth/register",
        json={
            "full_name": "Anjana Test",
            "email": "flow@kerala.in",
            "password": "weak",
            "confirm_password": "weak",
        },
    )
    assert weak.status_code == 422 or weak.status_code == 400

    mismatch = client.post(
        "/api/auth/register",
        json={
            "full_name": "Anjana Test",
            "email": "flow@kerala.in",
            "password": "Valid@Password1",
            "confirm_password": "Other@Password1",
        },
    )
    assert mismatch.status_code == 400

    # 2. Valid registration -> bcrypt hash stored, is_verified=0, verification token returned
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Anjana Test",
            "email": "flow@kerala.in",
            "password": "Valid@Password1",
            "confirm_password": "Valid@Password1",
        },
    )
    assert reg.status_code == 201, reg.text
    body = reg.json()
    assert body["user"]["is_verified"] is False
    verify_token = body["dev_preview"]["verification_token"]

    # Confirm bcrypt hash (never plaintext) in SQLite users table
    with get_db() as conn:
        row = conn.execute("SELECT password_hash, is_verified FROM users WHERE email = ?", ("flow@kerala.in",)).fetchone()
        assert row["password_hash"].startswith("$2")
        assert "Valid@Password1" not in row["password_hash"]
        assert int(row["is_verified"]) == 0

    # 3. Duplicate email prevented (409 Conflict)
    dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Dup User",
            "email": "FLOW@kerala.in",
            "password": "Valid@Password1",
            "confirm_password": "Valid@Password1",
        },
    )
    assert dup.status_code == 409

    # 4. Login blocked before email verification (403)
    unverified_login = client.post(
        "/api/auth/login",
        json={"email": "flow@kerala.in", "password": "Valid@Password1"},
    )
    assert unverified_login.status_code == 403

    # 5. Invalid verify token rejected, valid token succeeds, replay rejected
    assert client.post("/api/auth/verify-email", json={"token": "bad-token-1234567890"}).status_code == 400
    ver = client.post("/api/auth/verify-email", json={"token": verify_token})
    assert ver.status_code == 200, ver.text
    assert ver.json()["user"]["is_verified"] is True
    assert client.post("/api/auth/verify-email", json={"token": verify_token}).status_code == 400

    # 6. Login succeeds, sets HttpOnly session cookie & Bearer token, /me accessible
    login_resp = client.post(
        "/api/auth/login",
        json={"email": "flow@kerala.in", "password": "Valid@Password1"},
    )
    assert login_resp.status_code == 200, login_resp.text
    assert "cm_session" in login_resp.cookies
    session_token = login_resp.json()["access_token"]

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "flow@kerala.in"
    assert me.json()["session"]["session_id"]

    # 7. Forgot password -> reset via 6-digit OTP -> revokes existing session!
    fp = client.post("/api/auth/forgot-password", json={"email": "flow@kerala.in"})
    assert fp.status_code == 200
    otp = fp.json()["dev_preview"]["otp"]
    assert len(otp) == 6

    bad_otp = client.post(
        "/api/auth/reset-password",
        json={
            "email": "flow@kerala.in",
            "otp": "000000" if otp != "000000" else "111111",
            "new_password": "NewStrong@Password2",
            "confirm_password": "NewStrong@Password2",
        },
    )
    assert bad_otp.status_code == 400

    reset_ok = client.post(
        "/api/auth/reset-password",
        json={
            "email": "flow@kerala.in",
            "otp": otp,
            "new_password": "NewStrong@Password2",
            "confirm_password": "NewStrong@Password2",
        },
    )
    assert reset_ok.status_code == 200, reset_ok.text

    # Previous session MUST now be revoked (401)
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {session_token}"}).status_code == 401

    # Old password fails, new password works
    assert client.post("/api/auth/login", json={"email": "flow@kerala.in", "password": "Valid@Password1"}).status_code == 401
    login2 = client.post("/api/auth/login", json={"email": "flow@kerala.in", "password": "NewStrong@Password2"})
    assert login2.status_code == 200
    tok2 = login2.json()["access_token"]

    # 8. Logout invalidates session row & clears cookie
    lo = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {tok2}"})
    assert lo.status_code == 200
    assert lo.json()["session_revoked"] is True
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok2}"}).status_code == 401


def test_reset_password_via_link_token(client: TestClient) -> None:
    fp = client.post("/api/auth/forgot-password", json={"email": "farmer@coolmatch.in"})
    assert fp.status_code == 200
    reset_token = fp.json()["dev_preview"]["reset_token"]
    ok = client.post(
        "/api/auth/reset-password",
        json={
            "token": reset_token,
            "new_password": "ResetLink@Password9",
            "confirm_password": "ResetLink@Password9",
        },
    )
    assert ok.status_code == 200
    assert client.post("/api/auth/login", json={"email": "farmer@coolmatch.in", "password": "ResetLink@Password9"}).status_code == 200
    # Replay token rejected
    assert (
        client.post(
            "/api/auth/reset-password",
            json={
                "token": reset_token,
                "new_password": "Another@Password9",
                "confirm_password": "Another@Password9",
            },
        ).status_code
        == 400
    )


def test_auth_rate_limiting_429(client: TestClient) -> None:
    rate_limiter.reset()
    statuses = []
    for _ in range(12):
        r = client.post("/api/auth/login", json={"email": "farmer@coolmatch.in", "password": "wrong"})
        statuses.append(r.status_code)
    assert 429 in statuses
