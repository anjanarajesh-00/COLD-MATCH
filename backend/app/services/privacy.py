"""Operator privacy masking helpers."""

from __future__ import annotations

from typing import Any


def mask_name(name: str, facility_code: str) -> str:
    """Return an anonymized label without revealing personal operator identity."""
    return f"Verified Operator · {facility_code}"


def mask_phone(phone: str) -> str:
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    suffix = digits[-2:] if len(digits) >= 2 else "••"
    return f"+91 ••••• •••{suffix}"


def mask_email(email: str) -> str:
    raw = (email or "").strip()
    if "@" not in raw:
        return "hidden@coolmatch.in"
    local, domain = raw.split("@", 1)
    prefix = local[:1] if local else "o"
    domain_hint = domain.split(".", 1)[0][:2]
    return f"{prefix}***@{domain_hint}***"


def build_contact_payload(
    *,
    facility_code: str,
    operator_name: str,
    operator_phone: str,
    operator_email: str,
    unlocked: bool,
) -> dict[str, Any]:
    if unlocked:
        return {
            "contact_unlocked": True,
            "operator_name": operator_name,
            "operator_phone": operator_phone,
            "operator_email": operator_email,
            "privacy_note": "Booking accepted — direct operator contact unlocked.",
        }
    return {
        "contact_unlocked": False,
        "operator_name": mask_name(operator_name, facility_code),
        "operator_phone": mask_phone(operator_phone),
        "operator_email": mask_email(operator_email),
        "privacy_note": "Operator contact stays masked until a booking is accepted.",
    }
