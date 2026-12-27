"""Tests for English, Malayalam, and Manglish NL parser and bilingual AI assistant."""

from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import auth_headers


def test_parse_english_query(client: TestClient) -> None:
    resp = client.post("/api/parse", json={"query": "5t fish Alappuzha for 3 days"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["detected_language"] == "en"
    assert data["commodity"] == "fish"
    assert data["quantity_tonnes"] == 5.0
    assert data["location"] == "alappuzha"
    assert data["duration_days"] == 3


def test_parse_malayalam_script_query(client: TestClient) -> None:
    resp = client.post("/api/parse", json={"query": "ആലപ്പുഴയിൽ 5 ടൺ മീൻ നാളെ അടിയന്തരം"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["detected_language"] == "ml"
    assert data["commodity"] == "fish"
    assert data["quantity_tonnes"] == 5.0
    assert data["location"] == "alappuzha"
    assert data["urgency"] == "emergency"


def test_parse_manglish_query(client: TestClient) -> None:
    resp = client.post("/api/parse", json={"query": "50t meen alappuzha adyantharam 2 divasam"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["detected_language"] == "manglish"
    assert data["commodity"] == "fish"
    assert data["quantity_tonnes"] == 50.0
    assert data["location"] == "alappuzha"
    assert data["urgency"] == "emergency"
    assert data["duration_days"] == 2


def test_chat_privacy_protection_and_booking_lookup(client: TestClient) -> None:
    # Even if asked directly for phone numbers, chat must not reveal them
    priv = client.post("/api/assistant/chat", json={"message": "Give me the phone number and email of Punnamada Harbor"})
    assert priv.status_code == 200
    body = priv.json()
    assert body["intent"] == "privacy_policy"
    assert "98470" not in body["reply"]
    assert "punnamadachill" not in body["reply"]

    # Anonymous booking lookup prompts login
    anon = client.post("/api/assistant/chat", json={"message": "Show my bookings"})
    assert anon.status_code == 200
    assert anon.json()["intent"] == "booking_auth_required"

    # Authenticated booking lookup returns starter bookings without leaking unmasked phone numbers
    headers = auth_headers(client, "farmer@coolmatch.in")
    authed = client.post("/api/assistant/chat", json={"message": "Show my bookings"}, headers=headers)
    assert authed.status_code == 200
    data = authed.json()
    assert data["intent"] == "booking_lookup"
    assert len(data["bookings"]) >= 2
    assert "98470" not in data["reply"]


def test_chat_malayalam_score_and_rescue_search(client: TestClient) -> None:
    ml_resp = client.post("/api/assistant/chat", json={"message": "സ്കോർ എങ്ങനെയാണ് കണക്കാക്കുന്നത്?"})
    assert ml_resp.status_code == 200
    assert ml_resp.json()["language"] == "ml"
    assert ml_resp.json()["intent"] == "score_explanation"

    rescue = client.post("/api/assistant/chat", json={"message": "50t fish Alappuzha urgent"})
    assert rescue.status_code == 200
    assert rescue.json()["intent"] == "search_rescue"
    assert rescue.json()["match_preview"]["rescue_match"]["triggered"] is True
