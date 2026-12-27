"""Catalog, custom commodity classification, and masked availability map endpoints."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from app.data.catalog import COMMODITIES, DISTRICTS, TOWNS, classify_custom_commodity
from app.db.database import get_db
from app.services.privacy import build_contact_payload

router = APIRouter(prefix="/api", tags=["catalog"])


class ClassifyRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=160)


@router.get("/catalog")
def get_catalog() -> dict:
    return {
        "commodities": COMMODITIES,
        "towns": TOWNS,
        "districts": DISTRICTS,
        "counts": {
            "commodities": len(COMMODITIES),
            "towns": len(TOWNS),
            "districts": len(DISTRICTS),
        },
    }


@router.get("/catalog/commodities")
def list_commodities() -> list[dict]:
    return COMMODITIES


@router.get("/catalog/towns")
def list_towns() -> list[dict]:
    return TOWNS


@router.post("/catalog/classify")
def classify_commodity(payload: ClassifyRequest) -> dict:
    return classify_custom_commodity(payload.query)


@router.get("/availability-map")
def get_availability_map(
    target_date: str | None = Query(default=None, description="ISO date (defaults to today)"),
) -> dict:
    """Return all facilities and chamber capacities for the map with operator contacts masked."""
    try:
        day_str = date.fromisoformat(target_date).isoformat() if target_date else date.today().isoformat()
    except ValueError:
        day_str = date.today().isoformat()

    with get_db() as conn:
        fac_rows = conn.execute(
            """
            SELECT id, code, name, district, town, address, lat, lng,
                   operator_name, operator_phone, operator_email,
                   reliability_score, rating, backup_power, has_dock_leveler,
                   certifications, operating_hours
            FROM facilities
            ORDER BY district, name
            """
        ).fetchall()

        zone_rows = conn.execute(
            """
            SELECT z.id, z.facility_id, z.code, z.name, z.storage_class,
                   z.min_temp_c, z.max_temp_c, z.humidity_pct,
                   z.total_capacity_tonnes, z.rate_per_tonne_day_inr, z.same_day_ready,
                   COALESCE(dc.available_tonnes, z.total_capacity_tonnes) AS available_tonnes,
                   COALESCE(dc.total_tonnes, z.total_capacity_tonnes) AS day_total_tonnes
            FROM zones z
            LEFT JOIN daily_capacity dc ON dc.zone_id = z.id AND dc.date = ?
            ORDER BY z.facility_id, z.id
            """,
            (day_str,),
        ).fetchall()

    zones_by_fac: dict[int, list[dict]] = {}
    for z in zone_rows:
        zones_by_fac.setdefault(z["facility_id"], []).append(
            {
                "id": z["id"],
                "code": z["code"],
                "name": z["name"],
                "storage_class": z["storage_class"],
                "min_temp_c": float(z["min_temp_c"]),
                "max_temp_c": float(z["max_temp_c"]),
                "humidity_pct": int(z["humidity_pct"]),
                "total_tonnes": float(z["day_total_tonnes"]),
                "available_tonnes": round(float(z["available_tonnes"]), 2),
                "rate_per_tonne_day_inr": float(z["rate_per_tonne_day_inr"]),
                "same_day_ready": bool(z["same_day_ready"]),
            }
        )

    facilities = []
    for f in fac_rows:
        f_zones = zones_by_fac.get(f["id"], [])
        total_cap = round(sum(z["total_tonnes"] for z in f_zones), 2)
        avail_cap = round(sum(z["available_tonnes"] for z in f_zones), 2)
        util_pct = round(((total_cap - avail_cap) / total_cap) * 100.0, 1) if total_cap > 0 else 0.0
        contact = build_contact_payload(
            facility_code=f["code"],
            operator_name=f["operator_name"],
            operator_phone=f["operator_phone"],
            operator_email=f["operator_email"],
            unlocked=False,
        )
        facilities.append(
            {
                "id": f["id"],
                "code": f["code"],
                "name": f["name"],
                "district": f["district"],
                "town": f["town"],
                "address": f["address"],
                "lat": float(f["lat"]),
                "lng": float(f["lng"]),
                "reliability_score": float(f["reliability_score"]),
                "rating": float(f["rating"]),
                "backup_power": bool(f["backup_power"]),
                "has_dock_leveler": bool(f["has_dock_leveler"]),
                "certifications": [c for c in (f["certifications"] or "").split(",") if c],
                "operating_hours": f["operating_hours"],
                "total_capacity_tonnes": total_cap,
                "available_tonnes": avail_cap,
                "utilization_pct": util_pct,
                "zones": f_zones,
                **contact,
            }
        )

    return {
        "date": day_str,
        "window_end": (date.fromisoformat(day_str) + timedelta(days=29)).isoformat(),
        "facility_count": len(facilities),
        "zone_count": len(zone_rows),
        "facilities": facilities,
    }
