"""Tests for ColdMatch scoring, adaptive urgency weights, Rescue Match, and privacy masking."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_catalog_counts_and_custom_classifier(client: TestClient) -> None:
    resp = client.get("/api/catalog")
    assert resp.status_code == 200
    data = resp.json()
    assert data["counts"]["commodities"] == 14
    assert data["counts"]["towns"] == 22
    assert data["counts"]["districts"] == 14

    cls = client.post("/api/catalog/classify", json={"query": "fresh rambutan fruit"})
    assert cls.status_code == 200
    body = cls.json()
    assert body["is_custom"] is True
    assert body["min_temp_c"] >= 4.0


def test_standard_match_score_breakdown_and_masked_contacts(client: TestClient) -> None:
    resp = client.post(
        "/api/match",
        json={
            "commodity": "fish",
            "quantity_tonnes": 5,
            "location": "alappuzha",
            "duration_days": 2,
            "urgency": "normal",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["single_match_count"] >= 3
    assert data["rescue_match"] is None

    top = data["matches"][0]
    assert 0 <= top["score"] <= 100
    bd = top["breakdown"]
    assert bd["weights"] == {"temp_fit": 0.40, "distance": 0.30, "price": 0.20, "reliability": 0.10}
    assert bd["same_day_bonus_applied"] is False

    # Operator privacy rule: masked across /api/match
    assert top["contact_unlocked"] is False
    assert "•" in top["operator_phone"]
    assert "***" in top["operator_email"]
    assert "Ramesh" not in top["operator_name"]


def test_adaptive_urgency_weights_and_emergency_bonus(client: TestClient) -> None:
    high = client.post(
        "/api/match",
        json={"commodity": "fish", "quantity_tonnes": 5, "location": "alappuzha", "urgency": "high"},
    ).json()
    assert high["query"]["weights"] == {"temp_fit": 0.50, "distance": 0.25, "price": 0.15, "reliability": 0.10}

    emerg = client.post(
        "/api/match",
        json={"commodity": "fish", "quantity_tonnes": 5, "location": "alappuzha", "urgency": "emergency"},
    ).json()
    assert emerg["query"]["weights"] == {"temp_fit": 0.60, "distance": 0.20, "price": 0.10, "reliability": 0.10}
    assert emerg["query"]["emergency_same_day_penalty_multiplier"] == 0.90
    same_day_matches = [m for m in emerg["matches"] if m["same_day_ready"]]
    assert len(same_day_matches) > 0
    assert same_day_matches[0]["breakdown"]["same_day_bonus_applied"] is True
    assert same_day_matches[0]["breakdown"]["total_score"] >= same_day_matches[0]["breakdown"]["base_score"]


def test_rescue_match_multi_facility_split_with_coordinates(client: TestClient) -> None:
    resp = client.post(
        "/api/match",
        json={
            "commodity": "fish",
            "quantity_tonnes": 50,
            "location": "alappuzha",
            "duration_days": 2,
            "urgency": "emergency",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["single_match_count"] == 0
    rm = data["rescue_match"]
    assert rm is not None
    assert rm["triggered"] is True
    assert rm["facility_count"] >= 3
    assert rm["coverage_pct"] == 100.0
    assert rm["allocated_tonnes"] == 50.0
    for leg in rm["legs"]:
        assert isinstance(leg["lat"], float)
        assert isinstance(leg["lng"], float)
        assert leg["contact_unlocked"] is False
        assert "•" in leg["operator_phone"]


def test_availability_map_masks_all_contacts(client: TestClient) -> None:
    resp = client.get("/api/availability-map")
    assert resp.status_code == 200
    data = resp.json()
    assert data["facility_count"] == 20
    assert data["zone_count"] == 34
    for fac in data["facilities"]:
        assert fac["contact_unlocked"] is False
        assert "•" in fac["operator_phone"]
        assert "***" in fac["operator_email"]
