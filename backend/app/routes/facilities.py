"""Facility listings, operator 14-day idle insights, and bulk capacity editor."""

from __future__ import annotations

import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.security import get_optional_user, require_owner
from app.db.database import atomic_transaction, get_db
from app.services.privacy import build_contact_payload

router = APIRouter(prefix="/api", tags=["facilities"])


class BulkCapacityRequest(BaseModel):
    zone_id: int
    start_date: str
    end_date: str
    available_tonnes: float = Field(..., ge=0, le=500)
    total_tonnes: float | None = Field(default=None, gt=0, le=500)


class CreateFacilityRequest(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    district: str = Field(..., min_length=2, max_length=60)
    town: str = Field(..., min_length=2, max_length=60)
    address: str = Field(..., min_length=5, max_length=200)
    lat: float = Field(..., ge=7.0, le=14.0)
    lng: float = Field(..., ge=73.0, le=79.0)
    operator_phone: str = Field(default="+91 98470 00000", max_length=32)
    operator_email: str | None = None
    zone_name: str = Field(default="Main Chill Chamber", max_length=80)
    storage_class: str = Field(default="chilled_produce", max_length=40)
    min_temp_c: float = Field(default=2.0, ge=-30.0, le=20.0)
    max_temp_c: float = Field(default=6.0, ge=-28.0, le=25.0)
    total_capacity_tonnes: float = Field(default=15.0, gt=0, le=500)
    rate_per_tonne_day_inr: float = Field(default=320.0, gt=0, le=5000)


@router.get("/facilities")
def list_facilities(user: dict[str, Any] | None = Depends(get_optional_user)) -> dict:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM facilities ORDER BY district, name"
        ).fetchall()
    result = []
    for f in rows:
        is_owner = bool(user and int(f["owner_id"]) == int(user["id"]))
        contact = build_contact_payload(
            facility_code=f["code"],
            operator_name=f["operator_name"],
            operator_phone=f["operator_phone"],
            operator_email=f["operator_email"],
            unlocked=is_owner,
        )
        result.append(
            {
                "id": f["id"],
                "code": f["code"],
                "name": f["name"],
                "district": f["district"],
                "town": f["town"],
                "lat": float(f["lat"]),
                "lng": float(f["lng"]),
                "reliability_score": float(f["reliability_score"]),
                "rating": float(f["rating"]),
                "backup_power": bool(f["backup_power"]),
                "certifications": [c for c in (f["certifications"] or "").split(",") if c],
                **contact,
            }
        )
    return {"count": len(result), "facilities": result}


@router.get("/owner/insights")
def owner_insights(user: dict[str, Any] = Depends(require_owner)) -> dict:
    """Return 14-day idle capacity heatstrip and KPI summary for the signed-in operator."""
    today = date.today()
    days = [(today + timedelta(days=i)).isoformat() for i in range(14)]
    placeholders = ",".join("?" for _ in days)

    with get_db() as conn:
        fac_rows = conn.execute(
            "SELECT * FROM facilities WHERE owner_id = ? ORDER BY name",
            (user["id"],),
        ).fetchall()
        fac_ids = [r["id"] for r in fac_rows]
        if not fac_ids:
            return {
                "days": days,
                "kpis": {
                    "facility_count": 0,
                    "zone_count": 0,
                    "avg_utilization_pct": 0.0,
                    "total_idle_tonnes_14d": 0.0,
                    "pending_bookings": 0,
                    "accepted_bookings": 0,
                    "projected_revenue_inr": 0.0,
                },
                "facilities": [],
            }

        f_placeholders = ",".join("?" for _ in fac_ids)
        zones = conn.execute(
            f"SELECT * FROM zones WHERE facility_id IN ({f_placeholders}) ORDER BY facility_id, id",
            tuple(fac_ids),
        ).fetchall()

        zone_ids = [z["id"] for z in zones]
        z_placeholders = ",".join("?" for _ in zone_ids)
        cap_rows = conn.execute(
            f"""
            SELECT zone_id, date, total_tonnes, available_tonnes
            FROM daily_capacity
            WHERE zone_id IN ({z_placeholders}) AND date IN ({placeholders})
            """,
            (*zone_ids, *days),
        ).fetchall()

        cap_map: dict[tuple[int, str], dict[str, float]] = {
            (c["zone_id"], c["date"]): {
                "total": float(c["total_tonnes"]),
                "avail": float(c["available_tonnes"]),
            }
            for c in cap_rows
        }

        booking_stats = conn.execute(
            f"""
            SELECT
                SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_cnt,
                SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS accepted_cnt,
                COALESCE(SUM(CASE WHEN status = 'accepted' THEN estimated_cost_inr ELSE 0 END), 0) AS revenue
            FROM bookings
            WHERE facility_id IN ({f_placeholders})
            """,
            tuple(fac_ids),
        ).fetchone()

    total_cap_sum = 0.0
    total_avail_sum = 0.0
    zones_by_fac: dict[int, list[dict]] = {}

    for z in zones:
        heatstrip = []
        z_total_sum = 0.0
        z_avail_sum = 0.0
        for d in days:
            entry = cap_map.get(
                (z["id"], d),
                {"total": float(z["total_capacity_tonnes"]), "avail": float(z["total_capacity_tonnes"])},
            )
            tot = entry["total"]
            avail = entry["avail"]
            used = max(0.0, tot - avail)
            util_pct = round((used / tot) * 100.0, 1) if tot > 0 else 0.0
            idle_pct = round(100.0 - util_pct, 1)
            z_total_sum += tot
            z_avail_sum += avail
            total_cap_sum += tot
            total_avail_sum += avail
            heatstrip.append(
                {
                    "date": d,
                    "label": d[5:],
                    "total_tonnes": round(tot, 2),
                    "available_tonnes": round(avail, 2),
                    "used_tonnes": round(used, 2),
                    "utilization_pct": util_pct,
                    "idle_pct": idle_pct,
                }
            )
        avg_util = round(((z_total_sum - z_avail_sum) / z_total_sum) * 100.0, 1) if z_total_sum > 0 else 0.0
        zones_by_fac.setdefault(z["facility_id"], []).append(
            {
                "id": z["id"],
                "code": z["code"],
                "name": z["name"],
                "storage_class": z["storage_class"],
                "min_temp_c": float(z["min_temp_c"]),
                "max_temp_c": float(z["max_temp_c"]),
                "total_capacity_tonnes": float(z["total_capacity_tonnes"]),
                "rate_per_tonne_day_inr": float(z["rate_per_tonne_day_inr"]),
                "avg_utilization_pct": avg_util,
                "idle_tonnes_14d": round(z_avail_sum, 1),
                "heatstrip": heatstrip,
            }
        )

    avg_util_all = round(((total_cap_sum - total_avail_sum) / total_cap_sum) * 100.0, 1) if total_cap_sum > 0 else 0.0
    facilities_out = [
        {
            "id": f["id"],
            "code": f["code"],
            "name": f["name"],
            "district": f["district"],
            "town": f["town"],
            "rating": float(f["rating"]),
            "zones": zones_by_fac.get(f["id"], []),
        }
        for f in fac_rows
    ]

    return {
        "days": days,
        "kpis": {
            "facility_count": len(fac_rows),
            "zone_count": len(zones),
            "avg_utilization_pct": avg_util_all,
            "total_idle_tonnes_14d": round(total_avail_sum, 1),
            "pending_bookings": int(booking_stats["pending_cnt"] or 0),
            "accepted_bookings": int(booking_stats["accepted_cnt"] or 0),
            "projected_revenue_inr": round(float(booking_stats["revenue"] or 0.0), 2),
        },
        "facilities": facilities_out,
    }


@router.post("/owner/capacity/bulk")
def bulk_update_capacity(
    payload: BulkCapacityRequest,
    user: dict[str, Any] = Depends(require_owner),
) -> dict:
    """Update daily available/total capacity for an owned zone across a date range."""
    try:
        d_start = date.fromisoformat(payload.start_date)
        d_end = date.fromisoformat(payload.end_date)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid date format (expected YYYY-MM-DD).")

    if d_end < d_start:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="end_date must be on or after start_date.")
    span = (d_end - d_start).days + 1
    if span > 30:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Bulk update range cannot exceed 30 days.")

    target_dates = [(d_start + timedelta(days=i)).isoformat() for i in range(span)]

    with get_db() as conn:
        zone = conn.execute(
            """
            SELECT z.id, z.name, z.total_capacity_tonnes, f.owner_id, f.name AS facility_name
            FROM zones z
            JOIN facilities f ON f.id = z.facility_id
            WHERE z.id = ?
            """,
            (payload.zone_id,),
        ).fetchone()
        if not zone:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Zone not found.")
        if int(zone["owner_id"]) != int(user["id"]):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not own this zone.")

        new_total = float(payload.total_tonnes) if payload.total_tonnes is not None else float(zone["total_capacity_tonnes"])
        if payload.available_tonnes > new_total:
            new_total = float(payload.available_tonnes)

        with atomic_transaction(conn):
            if payload.total_tonnes is not None:
                conn.execute(
                    "UPDATE zones SET total_capacity_tonnes = ? WHERE id = ?",
                    (round(new_total, 2), payload.zone_id),
                )
            for d in target_dates:
                conn.execute(
                    """
                    INSERT INTO daily_capacity (zone_id, date, total_tonnes, available_tonnes)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(zone_id, date) DO UPDATE SET
                        total_tonnes = excluded.total_tonnes,
                        available_tonnes = excluded.available_tonnes
                    """,
                    (payload.zone_id, d, round(new_total, 2), round(float(payload.available_tonnes), 2)),
                )

    return {
        "zone_id": payload.zone_id,
        "zone_name": zone["name"],
        "facility_name": zone["facility_name"],
        "updated_days": len(target_dates),
        "start_date": target_dates[0],
        "end_date": target_dates[-1],
        "total_tonnes": round(new_total, 2),
        "available_tonnes": round(float(payload.available_tonnes), 2),
    }


@router.post("/owner/facilities", status_code=status.HTTP_201_CREATED)
def create_facility(
    payload: CreateFacilityRequest,
    user: dict[str, Any] = Depends(require_owner),
) -> dict:
    if payload.max_temp_c <= payload.min_temp_c:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="max_temp_c must be greater than min_temp_c.")
    now_iso = datetime.now(timezone.utc).isoformat()
    code = f"CM-{payload.district[:3].upper()}-{secrets.token_hex(2).upper()}"
    zone_code = f"Z-{code[3:]}-A"
    today = date.today()

    with get_db() as conn:
        with atomic_transaction(conn):
            cur = conn.execute(
                """
                INSERT INTO facilities (
                    code, owner_id, name, district, town, address, lat, lng,
                    operator_name, operator_phone, operator_email,
                    reliability_score, rating, backup_power, has_dock_leveler,
                    certifications, operating_hours, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.90, 4.5, 1, 1, 'FSSAI', '24x7', ?)
                """,
                (
                    code,
                    user["id"],
                    payload.name.strip(),
                    payload.district.strip(),
                    payload.town.strip(),
                    payload.address.strip(),
                    payload.lat,
                    payload.lng,
                    user["name"],
                    payload.operator_phone.strip(),
                    (payload.operator_email or user["email"]).strip(),
                    now_iso,
                ),
            )
            fac_id = int(cur.lastrowid)
            z_cur = conn.execute(
                """
                INSERT INTO zones (
                    facility_id, code, name, storage_class,
                    min_temp_c, max_temp_c, humidity_pct,
                    total_capacity_tonnes, rate_per_tonne_day_inr, same_day_ready
                ) VALUES (?, ?, ?, ?, ?, ?, 88, ?, ?, 1)
                """,
                (
                    fac_id,
                    zone_code,
                    payload.zone_name.strip(),
                    payload.storage_class,
                    payload.min_temp_c,
                    payload.max_temp_c,
                    payload.total_capacity_tonnes,
                    payload.rate_per_tonne_day_inr,
                ),
            )
            zone_id = int(z_cur.lastrowid)
            for i in range(30):
                day_str = (today + timedelta(days=i)).isoformat()
                conn.execute(
                    "INSERT INTO daily_capacity (zone_id, date, total_tonnes, available_tonnes) VALUES (?, ?, ?, ?)",
                    (zone_id, day_str, payload.total_capacity_tonnes, payload.total_capacity_tonnes),
                )

    return {"facility_id": fac_id, "zone_id": zone_id, "code": code, "name": payload.name}
