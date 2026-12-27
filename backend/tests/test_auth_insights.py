"""Tests for auth (scrypt + HMAC bearer tokens), role guards, owner 14-day insights, and bulk capacity."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi.testclient import TestClient

from tests.conftest import auth_headers


def test_demo_login_and_wrong_password(client: TestClient) -> None:
    for email, expected_role in [
        ("farmer@coolmatch.in", "farmer"),
        ("owner@coolmatch.in", "owner"),
        ("dual@coolmatch.in", "dual"),
    ]:
        ok = client.post("/api/auth/login", json={"email": email, "password": "demo"})
        assert ok.status_code == 200, ok.text
        body = ok.json()
        assert body["token_type"] == "bearer"
        assert body["user"]["role"] == expected_role

        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
        assert me.status_code == 200
        assert me.json()["user"]["email"] == email

    bad = client.post("/api/auth/login", json={"email": "farmer@coolmatch.in", "password": "wrong"})
    assert bad.status_code == 401


def test_register_and_duplicate_email_409(client: TestClient) -> None:
    payload = {
        "full_name": "Meera Nair",
        "email": "newfarmer@kerala.in",
        "password": "Strong@Password1",
        "confirm_password": "Strong@Password1",
        "phone": "+91 98470 55555",
        "role": "farmer",
        "district": "Kottayam",
    }
    r1 = client.post("/api/auth/register", json=payload)
    assert r1.status_code == 201, r1.text
    assert r1.json()["user"]["email"] == "newfarmer@kerala.in"
    assert r1.json()["user"]["is_verified"] is False
    assert r1.json()["user"]["user_id"].startswith("usr-")

    r2 = client.post("/api/auth/register", json=payload)
    assert r2.status_code == 409


def test_owner_insights_role_guard_and_14_day_heatstrip(client: TestClient) -> None:
    # Unauthenticated -> 401
    assert client.get("/api/owner/insights").status_code == 401

    # Farmer -> 403
    farmer_hdr = auth_headers(client, "farmer@coolmatch.in")
    assert client.get("/api/owner/insights", headers=farmer_hdr).status_code == 403

    # Owner -> 200 with 14-day heatstrip
    owner_hdr = auth_headers(client, "owner@coolmatch.in")
    resp = client.get("/api/owner/insights", headers=owner_hdr)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert len(data["days"]) == 14
    assert data["kpis"]["facility_count"] >= 4
    first_zone = data["facilities"][0]["zones"][0]
    assert len(first_zone["heatstrip"]) == 14


def test_bulk_capacity_update(client: TestClient) -> None:
    owner_hdr = auth_headers(client, "owner@coolmatch.in")
    insights = client.get("/api/owner/insights", headers=owner_hdr).json()
    zone = insights["facilities"][0]["zones"][0]

    start = (date.today() + timedelta(days=5)).isoformat()
    end = (date.today() + timedelta(days=7)).isoformat()
    upd = client.post(
        "/api/owner/capacity/bulk",
        json={
            "zone_id": zone["id"],
            "start_date": start,
            "end_date": end,
            "available_tonnes": 11.5,
            "total_tonnes": 20.0,
        },
        headers=owner_hdr,
    )
    assert upd.status_code == 200, upd.text
    assert upd.json()["updated_days"] == 3
    assert upd.json()["available_tonnes"] == 11.5

    refreshed = client.get(f"/api/availability-map?target_date={start}").json()
    found = next(
        z for fac in refreshed["facilities"] for z in fac["zones"] if z["id"] == zone["id"]
    )
    assert found["available_tonnes"] == 11.5
    assert found["total_tonnes"] == 20.0
