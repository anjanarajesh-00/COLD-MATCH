"""Booking lifecycle routes with pending non-locking and BEGIN IMMEDIATE atomic accept/cancel."""

from __future__ import annotations

import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.security import get_current_user, require_owner
from app.data.catalog import classify_custom_commodity
from app.db.database import atomic_transaction, get_db
from app.services.privacy import build_contact_payload

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


class CreateBookingRequest(BaseModel):
    facility_id: int
    zone_id: int
    commodity: str = Field(..., min_length=1, max_length=100)
    quantity_tonnes: float = Field(..., gt=0, le=500)
    start_date: str | None = None
    duration_days: int = Field(default=2, ge=1, le=30)
    urgency: str = Field(default="normal", pattern="^(normal|high|emergency)$")
    match_score: float | None = Field(default=None, ge=0, le=100)
    rescue_group_id: str | None = Field(default=None, max_length=64)
    notes: str = Field(default="", max_length=400)


class BatchRescueBookingRequest(BaseModel):
    commodity: str = Field(..., min_length=1, max_length=100)
    start_date: str | None = None
    duration_days: int = Field(default=2, ge=1, le=30)
    urgency: str = Field(default="emergency", pattern="^(normal|high|emergency)$")
    notes: str = Field(default="", max_length=400)
    legs: list[dict[str, Any]] = Field(..., min_length=1, max_length=12)


def _booking_dates(start_date_str: str, duration_days: int) -> list[str]:
    start = date.fromisoformat(start_date_str)
    return [(start + timedelta(days=i)).isoformat() for i in range(duration_days)]


def _serialize_booking(row: Any, viewer: dict[str, Any]) -> dict[str, Any]:
    is_owner_of_fac = int(row["owner_id"]) == int(viewer["id"])
    # Operator identity unlocked ONLY after booking is accepted (or for the facility's own owner)
    unlocked = row["status"] == "accepted" or is_owner_of_fac
    contact = build_contact_payload(
        facility_code=row["facility_code"],
        operator_name=row["operator_name"],
        operator_phone=row["operator_phone"],
        operator_email=row["operator_email"],
        unlocked=unlocked,
    )
    return {
        "id": row["id"],
        "booking_ref": row["booking_ref"],
        "farmer_id": row["farmer_id"],
        "farmer_name": row["farmer_name"],
        "farmer_email": row["farmer_email"],
        "farmer_phone": row["farmer_phone"] if is_owner_of_fac else "",
        "facility_id": row["facility_id"],
        "facility_code": row["facility_code"],
        "facility_name": row["facility_name"],
        "district": row["district"],
        "town": row["town"],
        "address": row["address"] if unlocked else f"{row['town']}, {row['district']}",
        "zone_id": row["zone_id"],
        "zone_name": row["zone_name"],
        "min_temp_c": float(row["min_temp_c"]),
        "max_temp_c": float(row["max_temp_c"]),
        "rate_per_tonne_day_inr": float(row["rate_per_tonne_day_inr"]),
        "commodity": row["commodity"],
        "commodity_label": row["commodity_label"],
        "quantity_tonnes": float(row["quantity_tonnes"]),
        "start_date": row["start_date"],
        "duration_days": int(row["duration_days"]),
        "urgency": row["urgency"],
        "status": row["status"],
        "estimated_cost_inr": float(row["estimated_cost_inr"]),
        "match_score": row["match_score"],
        "rescue_group_id": row["rescue_group_id"],
        "notes": row["notes"],
        "is_owner_view": is_owner_of_fac,
        "is_farmer_view": int(row["farmer_id"]) == int(viewer["id"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "accepted_at": row["accepted_at"],
        "cancelled_at": row["cancelled_at"],
        **contact,
    }


BOOKING_SELECT = """
    SELECT
        b.*,
        u.name AS farmer_name,
        u.email AS farmer_email,
        u.phone AS farmer_phone,
        f.code AS facility_code,
        f.owner_id AS owner_id,
        f.name AS facility_name,
        f.district,
        f.town,
        f.address,
        f.operator_name,
        f.operator_phone,
        f.operator_email,
        z.name AS zone_name,
        z.min_temp_c,
        z.max_temp_c,
        z.rate_per_tonne_day_inr
    FROM bookings b
    JOIN users u ON u.id = b.farmer_id
    JOIN facilities f ON f.id = b.facility_id
    JOIN zones z ON z.id = b.zone_id
"""


@router.get("")
def list_bookings(
    status_filter: str | None = None,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict:
    params: list[Any] = [user["id"], user["id"]]
    where = "(b.farmer_id = ? OR f.owner_id = ?)"
    if status_filter in ("pending", "accepted", "rejected", "cancelled"):
        where += " AND b.status = ?"
        params.append(status_filter)

    with get_db() as conn:
        rows = conn.execute(
            f"{BOOKING_SELECT} WHERE {where} ORDER BY b.id DESC",
            tuple(params),
        ).fetchall()

    bookings = [_serialize_booking(r, user) for r in rows]
    return {"count": len(bookings), "bookings": bookings}


@router.get("/{booking_id}")
def get_booking(
    booking_id: int,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict:
    with get_db() as conn:
        row = conn.execute(f"{BOOKING_SELECT} WHERE b.id = ?", (booking_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
    if int(row["farmer_id"]) != int(user["id"]) and int(row["owner_id"]) != int(user["id"]):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this booking.")
    return {"booking": _serialize_booking(row, user)}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: CreateBookingRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict:
    """Create a pending booking request. Pending bookings do NOT lock chamber capacity."""
    try:
        start_str = date.fromisoformat(payload.start_date).isoformat() if payload.start_date else date.today().isoformat()
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid start_date format (expected YYYY-MM-DD).")

    dates = _booking_dates(start_str, payload.duration_days)
    profile = classify_custom_commodity(payload.commodity)
    now_iso = datetime.now(timezone.utc).isoformat()
    booking_ref = f"CM-{date.today().strftime('%m%d')}-{secrets.token_hex(2).upper()}"

    with get_db() as conn:
        zone_row = conn.execute(
            """
            SELECT z.id, z.facility_id, z.rate_per_tonne_day_inr, z.total_capacity_tonnes
            FROM zones z
            WHERE z.id = ? AND z.facility_id = ?
            """,
            (payload.zone_id, payload.facility_id),
        ).fetchone()
        if not zone_row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Facility or chamber zone not found.")

        # Advisory availability check only — do NOT lock capacity on pending creation
        placeholders = ",".join("?" for _ in dates)
        cap_row = conn.execute(
            f"SELECT COUNT(*) AS cnt, MIN(available_tonnes) AS min_avail FROM daily_capacity WHERE zone_id = ? AND date IN ({placeholders})",
            (payload.zone_id, *dates),
        ).fetchone()
        if cap_row["cnt"] < len(dates):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Requested dates fall outside the 30-day rolling capacity window.",
            )

        est_cost = round(float(payload.quantity_tonnes) * payload.duration_days * float(zone_row["rate_per_tonne_day_inr"]), 2)
        with atomic_transaction(conn):
            cur = conn.execute(
                """
                INSERT INTO bookings (
                    booking_ref, farmer_id, facility_id, zone_id,
                    commodity, commodity_label, quantity_tonnes, start_date, duration_days,
                    urgency, status, estimated_cost_inr, match_score, rescue_group_id,
                    notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)
                """,
                (
                    booking_ref,
                    user["id"],
                    payload.facility_id,
                    payload.zone_id,
                    profile["id"],
                    profile["name"],
                    round(float(payload.quantity_tonnes), 2),
                    start_str,
                    payload.duration_days,
                    payload.urgency,
                    est_cost,
                    payload.match_score,
                    payload.rescue_group_id,
                    payload.notes.strip(),
                    now_iso,
                    now_iso,
                ),
            )
            booking_id = int(cur.lastrowid)

        row = conn.execute(f"{BOOKING_SELECT} WHERE b.id = ?", (booking_id,)).fetchone()

    return {
        "booking": _serialize_booking(row, user),
        "capacity_locked": False,
        "message": "Booking request submitted as pending. Capacity is reserved only once the operator accepts.",
    }


@router.post("/rescue-batch", status_code=status.HTTP_201_CREATED)
def create_rescue_batch(
    payload: BatchRescueBookingRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict:
    """Create linked pending bookings for all legs of a Rescue Match split."""
    group_id = f"RM-{secrets.token_hex(3).upper()}"
    created: list[dict] = []
    for leg in payload.legs:
        req = CreateBookingRequest(
            facility_id=int(leg["facility_id"]),
            zone_id=int(leg["zone_id"]),
            commodity=payload.commodity,
            quantity_tonnes=float(leg["allocated_tonnes"]),
            start_date=payload.start_date,
            duration_days=payload.duration_days,
            urgency=payload.urgency,
            match_score=float(leg.get("score")) if leg.get("score") is not None else None,
            rescue_group_id=group_id,
            notes=payload.notes or f"Rescue Match split group {group_id}",
        )
        res = create_booking(req, user)
        created.append(res["booking"])
    return {
        "rescue_group_id": group_id,
        "count": len(created),
        "bookings": created,
        "capacity_locked": False,
    }


@router.post("/{booking_id}/accept")
def accept_booking(
    booking_id: int,
    user: dict[str, Any] = Depends(require_owner),
) -> dict:
    """Atomically accept a pending booking using SQLite BEGIN IMMEDIATE.

    Returns HTTP 409 Conflict if booking is not pending or if any day lacks capacity.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_db() as conn:
        with atomic_transaction(conn):
            row = conn.execute(
                """
                SELECT b.*, f.owner_id
                FROM bookings b
                JOIN facilities f ON f.id = b.facility_id
                WHERE b.id = ?
                """,
                (booking_id,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
            if int(row["owner_id"]) != int(user["id"]):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the facility owner can accept this booking.")
            if row["status"] != "pending":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Cannot accept booking in '{row['status']}' state. Only pending bookings can be accepted.",
                )

            dates = _booking_dates(row["start_date"], int(row["duration_days"]))
            qty = float(row["quantity_tonnes"])
            placeholders = ",".join("?" for _ in dates)
            cap_rows = conn.execute(
                f"SELECT date, available_tonnes FROM daily_capacity WHERE zone_id = ? AND date IN ({placeholders})",
                (row["zone_id"], *dates),
            ).fetchall()

            if len(cap_rows) < len(dates):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Capacity calendar is missing entries for one or more requested dates.",
                )

            shortfalls = [
                {"date": c["date"], "available_tonnes": round(float(c["available_tonnes"]), 2)}
                for c in cap_rows
                if float(c["available_tonnes"]) + 1e-6 < qty
            ]
            if shortfalls:
                first = shortfalls[0]
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Insufficient capacity for {qty:g}t on {first['date']} "
                        f"(only {first['available_tonnes']:g}t available)."
                    ),
                )

            for d in dates:
                conn.execute(
                    """
                    UPDATE daily_capacity
                    SET available_tonnes = ROUND(MAX(0.0, available_tonnes - ?), 2)
                    WHERE zone_id = ? AND date = ?
                    """,
                    (qty, row["zone_id"], d),
                )

            conn.execute(
                """
                UPDATE bookings
                SET status = 'accepted', accepted_at = ?, updated_at = ?
                WHERE id = ?
                """,
                (now_iso, now_iso, booking_id),
            )

        updated = conn.execute(f"{BOOKING_SELECT} WHERE b.id = ?", (booking_id,)).fetchone()

    return {
        "booking": _serialize_booking(updated, user),
        "capacity_locked": True,
        "message": "Booking accepted atomically. Capacity reserved and operator contact unlocked for the farmer.",
    }


@router.post("/{booking_id}/reject")
def reject_booking(
    booking_id: int,
    user: dict[str, Any] = Depends(require_owner),
) -> dict:
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_db() as conn:
        with atomic_transaction(conn):
            row = conn.execute(
                "SELECT b.id, b.status, f.owner_id FROM bookings b JOIN facilities f ON f.id = b.facility_id WHERE b.id = ?",
                (booking_id,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
            if int(row["owner_id"]) != int(user["id"]):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the facility owner can reject this booking.")
            if row["status"] != "pending":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Cannot reject booking in '{row['status']}' state.",
                )
            conn.execute(
                "UPDATE bookings SET status = 'rejected', updated_at = ? WHERE id = ?",
                (now_iso, booking_id),
            )
        updated = conn.execute(f"{BOOKING_SELECT} WHERE b.id = ?", (booking_id,)).fetchone()
    return {"booking": _serialize_booking(updated, user)}


@router.post("/{booking_id}/cancel")
def cancel_booking(
    booking_id: int,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict:
    """Cancel a booking. If previously accepted, atomically restores chamber capacity."""
    now_iso = datetime.now(timezone.utc).isoformat()
    restored = False
    with get_db() as conn:
        with atomic_transaction(conn):
            row = conn.execute(
                """
                SELECT b.*, f.owner_id
                FROM bookings b
                JOIN facilities f ON f.id = b.facility_id
                WHERE b.id = ?
                """,
                (booking_id,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
            if int(row["farmer_id"]) != int(user["id"]) and int(row["owner_id"]) != int(user["id"]):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to cancel this booking.")
            if row["status"] in ("cancelled", "rejected"):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Booking is already '{row['status']}'.",
                )

            if row["status"] == "accepted":
                dates = _booking_dates(row["start_date"], int(row["duration_days"]))
                qty = float(row["quantity_tonnes"])
                for d in dates:
                    conn.execute(
                        """
                        UPDATE daily_capacity
                        SET available_tonnes = ROUND(MIN(total_tonnes, available_tonnes + ?), 2)
                        WHERE zone_id = ? AND date = ?
                        """,
                        (qty, row["zone_id"], d),
                    )
                restored = True

            conn.execute(
                """
                UPDATE bookings
                SET status = 'cancelled', cancelled_at = ?, updated_at = ?
                WHERE id = ?
                """,
                (now_iso, now_iso, booking_id),
            )
        updated = conn.execute(f"{BOOKING_SELECT} WHERE b.id = ?", (booking_id,)).fetchone()

    return {
        "booking": _serialize_booking(updated, user),
        "capacity_restored": restored,
        "message": (
            "Accepted booking cancelled and chamber capacity restored."
            if restored
            else "Pending booking cancelled."
        ),
    }
