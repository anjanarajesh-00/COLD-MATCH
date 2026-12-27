"""Explainable ColdMatch Score (0–100) and multi-facility Rescue Match engine."""

from __future__ import annotations

import math
from datetime import date, timedelta
from typing import Any

from app.data.catalog import TOWNS, TOWN_MAP, classify_custom_commodity
from app.db.database import get_db
from app.services.privacy import build_contact_payload

# Adaptive urgency weights specified for CoolMatch Kerala v2
URGENCY_WEIGHTS: dict[str, dict[str, float]] = {
    "normal": {"temp_fit": 0.40, "distance": 0.30, "price": 0.20, "reliability": 0.10},
    "high": {"temp_fit": 0.50, "distance": 0.25, "price": 0.15, "reliability": 0.10},
    "emergency": {"temp_fit": 0.60, "distance": 0.20, "price": 0.10, "reliability": 0.10},
}

EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER = 0.90  # 0.9x penalty on same-day-ready chambers in Emergency mode


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in km with a conservative 1.18x Kerala road factor."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(r * c * 1.18, 1)


def resolve_origin(location: str | None, lat: float | None = None, lng: float | None = None) -> dict[str, Any]:
    if lat is not None and lng is not None:
        return {"id": "custom", "name": location or "Selected Location", "name_ml": location or "തിരഞ്ഞെടുത്ത സ്ഥലം", "district": "Custom", "lat": float(lat), "lng": float(lng)}
    raw = (location or "alappuzha").strip().lower()
    if raw in TOWN_MAP:
        return TOWN_MAP[raw]
    for town in TOWNS:
        if raw == town["name"].lower() or raw == town["name_ml"].lower() or raw in [a.lower() for a in town["aliases"]]:
            return town
    for town in TOWNS:
        if raw in town["name"].lower() or any(a.lower() in raw for a in town["aliases"] if len(a) >= 3):
            return town
    return TOWN_MAP["alappuzha"]


def compute_temp_fit_score(
    prod_min: float,
    prod_max: float,
    zone_min: float,
    zone_max: float,
) -> tuple[float, bool, str]:
    """Compute 0–100 thermal compatibility score between produce band and chamber band."""
    overlap_min = max(prod_min, zone_min)
    overlap_max = min(prod_max, zone_max)
    prod_span = max(0.5, prod_max - prod_min)
    prod_mid = (prod_min + prod_max) / 2.0
    zone_mid = (zone_min + zone_max) / 2.0
    mid_diff = abs(prod_mid - zone_mid)

    if overlap_max >= overlap_min:
        overlap_ratio = min(1.0, (overlap_max - overlap_min) / prod_span)
        # Ideal match covers the full product band with close midpoint
        score = 72.0 + 28.0 * overlap_ratio - min(10.0, mid_diff * 1.2)
        score = max(60.0, min(100.0, round(score, 1)))
        if zone_min <= prod_min and zone_max >= prod_max:
            reason = f"Exact thermal envelope ({zone_min:.1f}–{zone_max:.1f}°C covers {prod_min:.1f}–{prod_max:.1f}°C)."
        else:
            reason = f"Strong overlap ({overlap_min:.1f}–{overlap_max:.1f}°C) with ideal produce band."
        return score, True, reason

    # Non-overlapping: compute thermal gap penalty
    gap = max(prod_min - zone_max, zone_min - prod_max)
    if gap <= 2.5:
        score = max(35.0, round(60.0 - gap * 10.0, 1))
        return score, True, f"Near-compatible chamber (gap of {gap:.1f}°C; pre-cool adjustment advised)."
    return 0.0, False, f"Thermal mismatch (gap of {gap:.1f}°C)."


def compute_score_breakdown(
    *,
    urgency: str,
    temp_score: float,
    distance_km: float,
    rate_per_tonne_day: float,
    reliability: float,
    backup_power: bool,
    same_day_ready: bool,
    temp_reason: str,
) -> dict[str, Any]:
    urg = urgency if urgency in URGENCY_WEIGHTS else "normal"
    weights = URGENCY_WEIGHTS[urg]

    # Distance: 0 km → 100, 180+ km → ~12
    distance_score = round(max(8.0, min(100.0, 100.0 * math.exp(-distance_km / 105.0))), 1)

    # Price: ₹220/t/d → 100, ₹680/t/d → ~28
    price_score = round(max(15.0, min(100.0, 100.0 - max(0.0, rate_per_tonne_day - 220.0) * 0.16)), 1)

    # Reliability: 0.85..0.98 + backup power bonus
    rel_score = round(max(20.0, min(100.0, reliability * 92.0 + (8.0 if backup_power else 0.0))), 1)

    base_total = (
        temp_score * weights["temp_fit"]
        + distance_score * weights["distance"]
        + price_score * weights["price"]
        + rel_score * weights["reliability"]
    )

    same_day_bonus_applied = False
    penalty_multiplier = 1.0
    final_total = base_total

    if urg == "emergency" and same_day_ready:
        # Apply 0.9x penalty multiplier to the gap from 100 (reduces penalty by 10%)
        penalty = max(0.0, 100.0 - base_total)
        final_total = 100.0 - (penalty * EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER)
        same_day_bonus_applied = True
        penalty_multiplier = EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER

    final_total = round(max(0.0, min(100.0, final_total)), 1)

    reasons_en = [
        temp_reason,
        f"Estimated road distance: {distance_km:.1f} km from origin.",
        f"Tariff ₹{int(rate_per_tonne_day)}/tonne/day.",
        f"Reliability {int(round(reliability * 100))}%{' with backup power' if backup_power else ''}.",
    ]
    reasons_ml = [
        f"താപനില അനുയോജ്യത: {int(round(temp_score))}%",
        f"ദൂരം: {distance_km:.1f} കി.മീ.",
        f"നിരക്ക്: ₹{int(rate_per_tonne_day)}/ടൺ/ദിവസം",
        f"വിശ്വാസ്യത: {int(round(reliability * 100))}%",
    ]
    if same_day_bonus_applied:
        reasons_en.append("Emergency 0.9× penalty bonus applied for same-day intake readiness.")
        reasons_ml.append("അടിയന്തര 0.9× ബോണസ് (അതേ ദിവസം സംഭരണം ലഭ്യം) ബാധകമാക്കി.")

    return {
        "total_score": final_total,
        "base_score": round(base_total, 1),
        "temp_score": temp_score,
        "distance_score": distance_score,
        "price_score": price_score,
        "reliability_score": rel_score,
        "weights": weights,
        "urgency": urg,
        "same_day_ready": same_day_ready,
        "same_day_penalty_multiplier": penalty_multiplier,
        "same_day_bonus_applied": same_day_bonus_applied,
        "weighted_contributions": {
            "temp_fit": round(temp_score * weights["temp_fit"], 1),
            "distance": round(distance_score * weights["distance"], 1),
            "price": round(price_score * weights["price"], 1),
            "reliability": round(rel_score * weights["reliability"], 1),
        },
        "reasons_en": reasons_en,
        "reasons_ml": reasons_ml,
    }


def _date_window(start_date_str: str | None, duration_days: int) -> list[str]:
    try:
        start = date.fromisoformat(start_date_str) if start_date_str else date.today()
    except ValueError:
        start = date.today()
    return [(start + timedelta(days=i)).isoformat() for i in range(max(1, min(30, duration_days)))]


def find_matches(
    *,
    commodity: str,
    quantity_tonnes: float,
    location: str = "alappuzha",
    lat: float | None = None,
    lng: float | None = None,
    start_date: str | None = None,
    duration_days: int = 2,
    urgency: str = "normal",
    max_distance_km: float | None = None,
) -> dict[str, Any]:
    """Run explainable matching and trigger multi-facility Rescue Match when needed."""
    urg = (urgency or "normal").strip().lower()
    if urg not in URGENCY_WEIGHTS:
        urg = "normal"

    qty = round(max(0.1, float(quantity_tonnes)), 2)
    duration = max(1, min(30, int(duration_days)))
    dates = _date_window(start_date, duration)
    profile = classify_custom_commodity(commodity)
    origin = resolve_origin(location, lat, lng)

    placeholders = ",".join("?" for _ in dates)
    with get_db() as conn:
        rows = conn.execute(
            f"""
            SELECT
                f.id AS facility_id,
                f.code AS facility_code,
                f.name AS facility_name,
                f.district,
                f.town,
                f.address,
                f.lat,
                f.lng,
                f.operator_name,
                f.operator_phone,
                f.operator_email,
                f.reliability_score,
                f.rating,
                f.backup_power,
                f.has_dock_leveler,
                f.certifications,
                f.operating_hours,
                z.id AS zone_id,
                z.code AS zone_code,
                z.name AS zone_name,
                z.storage_class,
                z.min_temp_c,
                z.max_temp_c,
                z.humidity_pct,
                z.total_capacity_tonnes,
                z.rate_per_tonne_day_inr,
                z.same_day_ready,
                MIN(dc.available_tonnes) AS min_available_tonnes,
                AVG(dc.available_tonnes) AS avg_available_tonnes,
                COUNT(dc.date) AS covered_days
            FROM zones z
            JOIN facilities f ON f.id = z.facility_id
            JOIN daily_capacity dc ON dc.zone_id = z.id AND dc.date IN ({placeholders})
            GROUP BY z.id
            HAVING covered_days = ?
            """,
            (*dates, len(dates)),
        ).fetchall()

    compatible_candidates: list[dict[str, Any]] = []
    single_matches: list[dict[str, Any]] = []

    for r in rows:
        distance_km = haversine_km(origin["lat"], origin["lng"], float(r["lat"]), float(r["lng"]))
        if max_distance_km is not None and distance_km > max_distance_km:
            continue

        temp_score, compatible, temp_reason = compute_temp_fit_score(
            float(profile["min_temp_c"]),
            float(profile["max_temp_c"]),
            float(r["min_temp_c"]),
            float(r["max_temp_c"]),
        )
        if not compatible:
            continue

        avail = round(float(r["min_available_tonnes"]), 2)
        if avail <= 0:
            continue

        rate = float(r["rate_per_tonne_day_inr"])
        breakdown = compute_score_breakdown(
            urgency=urg,
            temp_score=temp_score,
            distance_km=distance_km,
            rate_per_tonne_day=rate,
            reliability=float(r["reliability_score"]),
            backup_power=bool(r["backup_power"]),
            same_day_ready=bool(r["same_day_ready"]),
            temp_reason=temp_reason,
        )

        # Operator identity is strictly masked across /api/match
        contact = build_contact_payload(
            facility_code=r["facility_code"],
            operator_name=r["operator_name"],
            operator_phone=r["operator_phone"],
            operator_email=r["operator_email"],
            unlocked=False,
        )

        candidate = {
            "facility_id": r["facility_id"],
            "facility_code": r["facility_code"],
            "facility_name": r["facility_name"],
            "zone_id": r["zone_id"],
            "zone_code": r["zone_code"],
            "zone_name": r["zone_name"],
            "storage_class": r["storage_class"],
            "district": r["district"],
            "town": r["town"],
            "address": r["address"],
            "lat": float(r["lat"]),
            "lng": float(r["lng"]),
            "min_temp_c": float(r["min_temp_c"]),
            "max_temp_c": float(r["max_temp_c"]),
            "humidity_pct": int(r["humidity_pct"]),
            "total_capacity_tonnes": float(r["total_capacity_tonnes"]),
            "available_tonnes": avail,
            "rate_per_tonne_day_inr": rate,
            "estimated_cost_inr": round(qty * duration * rate, 2),
            "distance_km": distance_km,
            "reliability_score": float(r["reliability_score"]),
            "rating": float(r["rating"]),
            "backup_power": bool(r["backup_power"]),
            "has_dock_leveler": bool(r["has_dock_leveler"]),
            "same_day_ready": bool(r["same_day_ready"]),
            "certifications": [c for c in (r["certifications"] or "").split(",") if c],
            "operating_hours": r["operating_hours"],
            "score": breakdown["total_score"],
            "breakdown": breakdown,
            **contact,
        }
        compatible_candidates.append(candidate)
        if avail >= qty:
            single_matches.append(candidate)

    compatible_candidates.sort(key=lambda x: (-x["score"], x["distance_km"], x["estimated_cost_inr"]))
    single_matches.sort(key=lambda x: (-x["score"], x["distance_km"], x["estimated_cost_inr"]))

    # Trigger Rescue Match when no single chamber can fit the entire load
    rescue_match = None
    if not single_matches and compatible_candidates:
        remaining = qty
        legs: list[dict[str, Any]] = []
        total_cost = 0.0
        weighted_score_sum = 0.0
        used_facilities: set[int] = set()

        for cand in compatible_candidates:
            if remaining <= 0.001:
                break
            alloc = round(min(remaining, cand["available_tonnes"]), 2)
            if alloc <= 0:
                continue
            leg_cost = round(alloc * duration * cand["rate_per_tonne_day_inr"], 2)
            legs.append(
                {
                    "leg_number": len(legs) + 1,
                    "facility_id": cand["facility_id"],
                    "facility_code": cand["facility_code"],
                    "facility_name": cand["facility_name"],
                    "zone_id": cand["zone_id"],
                    "zone_code": cand["zone_code"],
                    "zone_name": cand["zone_name"],
                    "district": cand["district"],
                    "town": cand["town"],
                    "lat": cand["lat"],
                    "lng": cand["lng"],
                    "origin_lat": origin["lat"],
                    "origin_lng": origin["lng"],
                    "allocated_tonnes": alloc,
                    "available_tonnes": cand["available_tonnes"],
                    "distance_km": cand["distance_km"],
                    "min_temp_c": cand["min_temp_c"],
                    "max_temp_c": cand["max_temp_c"],
                    "rate_per_tonne_day_inr": cand["rate_per_tonne_day_inr"],
                    "estimated_cost_inr": leg_cost,
                    "score": cand["score"],
                    "breakdown": cand["breakdown"],
                    "same_day_ready": cand["same_day_ready"],
                    "contact_unlocked": False,
                    "operator_name": cand["operator_name"],
                    "operator_phone": cand["operator_phone"],
                    "operator_email": cand["operator_email"],
                }
            )
            used_facilities.add(cand["facility_id"])
            total_cost += leg_cost
            weighted_score_sum += cand["score"] * alloc
            remaining = round(max(0.0, remaining - alloc), 2)

        allocated_total = round(qty - remaining, 2)
        coverage_pct = round(min(100.0, (allocated_total / qty) * 100.0), 1)
        avg_score = round(weighted_score_sum / allocated_total, 1) if allocated_total > 0 else 0.0
        max_leg_dist = max((l["distance_km"] for l in legs), default=0.0)

        rescue_match = {
            "triggered": True,
            "reason": (
                f"No single compatible chamber can hold {qty:g}t of {profile['name']}. "
                f"Rescue Match split the load across {len(legs)} chambers ({len(used_facilities)} facilities)."
            ),
            "requested_tonnes": qty,
            "allocated_tonnes": allocated_total,
            "shortfall_tonnes": remaining,
            "coverage_pct": coverage_pct,
            "total_estimated_cost_inr": round(total_cost, 2),
            "combined_score": avg_score,
            "facility_count": len(used_facilities),
            "max_distance_km": max_leg_dist,
            "legs": legs,
        }

    return {
        "query": {
            "commodity": profile["id"],
            "commodity_profile": profile,
            "quantity_tonnes": qty,
            "origin": origin,
            "start_date": dates[0],
            "end_date": dates[-1],
            "duration_days": duration,
            "urgency": urg,
            "weights": URGENCY_WEIGHTS[urg],
            "emergency_same_day_penalty_multiplier": EMERGENCY_SAME_DAY_PENALTY_MULTIPLIER if urg == "emergency" else 1.0,
        },
        "total_compatible_chambers": len(compatible_candidates),
        "single_match_count": len(single_matches),
        "matches": single_matches[:12],
        "partial_options": [] if single_matches else compatible_candidates[:8],
        "rescue_match": rescue_match,
    }
