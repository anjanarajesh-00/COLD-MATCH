"""ColdMatch matching and ranking model explanation endpoints."""

from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.matching import EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER, URGENCY_WEIGHTS, find_matches

router = APIRouter(prefix="/api", tags=["matching"])


class MatchRequest(BaseModel):
    commodity: str = Field(..., min_length=1, max_length=100)
    quantity_tonnes: float = Field(..., gt=0, le=500)
    location: str = Field(default="alappuzha", min_length=1, max_length=100)
    lat: float | None = Field(default=None, ge=7.0, le=14.0)
    lng: float | None = Field(default=None, ge=73.0, le=79.0)
    start_date: str | None = None
    duration_days: int = Field(default=2, ge=1, le=30)
    urgency: str = Field(default="normal", pattern="^(normal|high|emergency)$")
    max_distance_km: float | None = Field(default=None, gt=0, le=800)


@router.post("/match")
def match_facilities(payload: MatchRequest) -> dict:
    return find_matches(
        commodity=payload.commodity,
        quantity_tonnes=payload.quantity_tonnes,
        location=payload.location,
        lat=payload.lat,
        lng=payload.lng,
        start_date=payload.start_date,
        duration_days=payload.duration_days,
        urgency=payload.urgency,
        max_distance_km=payload.max_distance_km,
    )


@router.get("/ranking-model")
def get_ranking_model() -> dict:
    return {
        "name": "ColdMatch Score v2",
        "range": [0, 100],
        "weights_by_urgency": URGENCY_WEIGHTS,
        "emergency_same_day_penalty_multiplier": EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER,
        "factors": [
            {"key": "temp_fit", "label": "Thermal Fit", "description": "Measures exact overlap between produce ideal band and chamber temperature envelope."},
            {"key": "distance", "label": "Distance", "description": "Exponential decay over Kerala road-adjusted Haversine distance from origin."},
            {"key": "price", "label": "Price Competitiveness", "description": "Compares chamber rate (INR/tonne/day) against baseline Kerala cold-chain tariff."},
            {"key": "reliability", "label": "Reliability", "description": "Historical uptime score combined with backup generator readiness."},
        ],
        "rescue_match_rule": "Triggered automatically whenever no single compatible chamber holds the requested load; greedily splits tonnage across highest-scoring chambers.",
        "privacy_rule": "Operator identity, phone, and email are masked across search, map, and assistant until a booking is accepted.",
    }
