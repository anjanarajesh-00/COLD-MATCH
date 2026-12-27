"""Tests for atomic booking lifecycle: non-locking pending, 409 conflicts, unlock on accept, restore on cancel."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi.testclient import TestClient

from tests.conftest import auth_headers


def _get_zone_capacity(client: TestClient, zone_id: int, target_date: str) -> float:
    data = client.get(f"/api/availability-map?target_date={target_date}").json()
    for fac in data["facilities"]:
        for z in fac["zones"]:
            if z["id"] == zone_id:
                return float(z["available_tonnes"])
    raise AssertionError(f"Zone {zone_id} not found")


def test_booking_lifecycle_atomic_accept_409_unlock_and_cancel_restore(client: TestClient) -> None:
    farmer_hdr = auth_headers(client, "farmer@coolmatch.in")
    owner_hdr = auth_headers(client, "owner@coolmatch.in")

    target_date = (date.today() + timedelta(days=3)).isoformat()
    match_res = client.post(
        "/api/match",
        json={
            "commodity": "fish",
            "quantity_tonnes": 6,
            "location": "alappuzha",
            "start_date": target_date,
            "duration_days": 2,
            "urgency": "high",
        },
    ).json()
    chosen = next(m for m in match_res["matches"] if m["facility_code"] == "CM-ALP-01")
    fac_id = chosen["facility_id"]
    zone_id = chosen["zone_id"]
    before_cap = _get_zone_capacity(client, zone_id, target_date)

    # 1. Create pending booking -> MUST NOT lock capacity and contact stays masked
    create_resp = client.post(
        "/api/bookings",
        json={
            "facility_id": fac_id,
            "zone_id": zone_id,
            "commodity": "fish",
            "quantity_tonnes": 8,
            "start_date": target_date,
            "duration_days": 2,
            "urgency": "high",
        },
        headers=farmer_hdr,
    )
    assert create_resp.status_code == 201, create_resp.text
    b1 = create_resp.json()["booking"]
    assert create_resp.json()["capacity_locked"] is False
    assert b1["status"] == "pending"
    assert b1["contact_unlocked"] is False
    assert "•" in b1["operator_phone"]
    assert _get_zone_capacity(client, zone_id, target_date) == before_cap

    # 2. Second pending booking competing for more than remaining capacity after b1 accepts
    b2_resp = client.post(
        "/api/bookings",
        json={
            "facility_id": fac_id,
            "zone_id": zone_id,
            "commodity": "fish",
            "quantity_tonnes": before_cap - 2,
            "start_date": target_date,
            "duration_days": 2,
            "urgency": "normal",
        },
        headers=farmer_hdr,
    )
    assert b2_resp.status_code == 201
    b2 = b2_resp.json()["booking"]

    # 3. Accept b1 -> deducts capacity atomically & unlocks contact for farmer
    acc1 = client.post(f"/api/bookings/{b1['id']}/accept", headers=owner_hdr)
    assert acc1.status_code == 200, acc1.text
    assert acc1.json()["booking"]["status"] == "accepted"
    assert acc1.json()["capacity_locked"] is True

    after_accept_cap = _get_zone_capacity(client, zone_id, target_date)
    assert round(before_accept_diff := (before_cap - after_accept_cap), 2) == 8.0

    farmer_view = client.get(f"/api/bookings/{b1['id']}", headers=farmer_hdr).json()["booking"]
    assert farmer_view["contact_unlocked"] is True
    assert farmer_view["operator_phone"] == "+91 98470 21401"
    assert farmer_view["operator_email"] == "ramesh.nair@punnamadachill.in"

    # 4. Duplicate accept of b1 -> HTTP 409 Conflict
    dup = client.post(f"/api/bookings/{b1['id']}/accept", headers=owner_hdr)
    assert dup.status_code == 409

    # 5. Accepting over-capacity b2 -> HTTP 409 Conflict & capacity unchanged
    over = client.post(f"/api/bookings/{b2['id']}/accept", headers=owner_hdr)
    assert over.status_code == 409
    assert _get_zone_capacity(client, zone_id, target_date) == after_accept_cap

    # 6. Cancel accepted b1 -> atomically restores chamber capacity
    canc = client.post(f"/api/bookings/{b1['id']}/cancel", headers=farmer_hdr)
    assert canc.status_code == 200, canc.text
    assert canc.json()["capacity_restored"] is True
    assert canc.json()["booking"]["status"] == "cancelled"
    assert _get_zone_capacity(client, zone_id, target_date) == before_cap

    # 7. Double cancel -> HTTP 409
    assert client.post(f"/api/bookings/{b1['id']}/cancel", headers=farmer_hdr).status_code == 409
