"""Deterministic bilingual (EN / ML) AI Assistant with privacy protection and booking lookup."""

from __future__ import annotations

import re
from typing import Any

from app.db.database import get_db
from app.services.matching import URGENCY_WEIGHTS, find_matches
from app.services.parser import MALAYALAM_RE, parse_query
from app.services.privacy import build_contact_payload


def _is_malayalam(text: str) -> bool:
    return bool(MALAYALAM_RE.search(text or ""))


def _contains_any(low: str, terms: list[str]) -> bool:
    return any(t in low for t in terms)


def respond_chat(
    *,
    message: str,
    user: dict[str, Any] | None = None,
    context_query: dict[str, Any] | None = None,
) -> dict[str, Any]:
    raw = (message or "").strip()
    low = raw.lower()
    ml = _is_malayalam(raw)

    # 1. Privacy guard: never leak operator phone/email/name through chat
    if _contains_any(low, ["phone", "number", "email", "contact", "call", "owner name", "operator name", "ഫോൺ", "നമ്പർ", "ഇമെയിൽ", "കോൺടാക്ട്"]):
        reply = (
            "സ്വകാര്യതാ നയം: ഒരു ബുക്കിംഗ് ഓപ്പറേറ്റർ **അംഗീകരിച്ചാൽ (Accepted)** മാത്രമേ ഓപ്പറേറ്ററുടെ പേരും ഫോൺ നമ്പറും ഇമെയിലും ലഭ്യമാകൂ. "
            "നിങ്ങളുടെ അംഗീകരിച്ച ബുക്കിംഗുകൾ കാണാൻ **Bookings** ടാബ് തുറക്കുക."
            if ml
            else (
                "Privacy rule: Operator name, phone, and email are masked across search, map, and chat. "
                "Contacts are unlocked **only after** a booking is accepted by the facility operator. "
                "Open the **Bookings** tab to view unlocked contacts for any accepted booking."
            )
        )
        return {
            "reply": reply,
            "language": "ml" if ml else "en",
            "intent": "privacy_policy",
            "suggestions": [
                "Show my bookings",
                "Explain ColdMatch Score",
                "5t fish Alappuzha",
            ],
        }

    # 2. Booking lookup intent
    if _contains_any(low, ["booking", "my bookings", "status", "reservation", "cm-demo", "cm-", "ബുക്കിംഗ്", "സ്റ്റാറ്റസ്"]):
        if not user:
            reply = (
                "നിങ്ങളുടെ ബുക്കിംഗുകൾ പരിശോധിക്കാൻ ദയവായി സൈൻ ഇൻ ചെയ്യുക (ഡെമോ: farmer@coolmatch.in / demo)."
                if ml
                else "Please sign in to look up your bookings (demo accounts: `farmer@coolmatch.in`, `owner@coolmatch.in`, or `dual@coolmatch.in`, password `demo`)."
            )
            return {
                "reply": reply,
                "language": "ml" if ml else "en",
                "intent": "booking_auth_required",
                "bookings": [],
                "suggestions": ["5t fish Alappuzha", "Explain ColdMatch Score"],
            }

        with get_db() as conn:
            if user["role"] == "farmer":
                rows = conn.execute(
                    """
                    SELECT b.*, f.code AS facility_code, f.name AS facility_name, f.operator_name,
                           f.operator_phone, f.operator_email, z.name AS zone_name
                    FROM bookings b
                    JOIN facilities f ON f.id = b.facility_id
                    JOIN zones z ON z.id = b.zone_id
                    WHERE b.farmer_id = ?
                    ORDER BY b.created_at DESC LIMIT 6
                    """,
                    (user["id"],),
                ).fetchall()
            elif user["role"] == "owner":
                rows = conn.execute(
                    """
                    SELECT b.*, f.code AS facility_code, f.name AS facility_name, f.operator_name,
                           f.operator_phone, f.operator_email, z.name AS zone_name
                    FROM bookings b
                    JOIN facilities f ON f.id = b.facility_id
                    JOIN zones z ON z.id = b.zone_id
                    WHERE f.owner_id = ?
                    ORDER BY b.created_at DESC LIMIT 6
                    """,
                    (user["id"],),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT b.*, f.code AS facility_code, f.name AS facility_name, f.operator_name,
                           f.operator_phone, f.operator_email, z.name AS zone_name
                    FROM bookings b
                    JOIN facilities f ON f.id = b.facility_id
                    JOIN zones z ON z.id = b.zone_id
                    WHERE b.farmer_id = ? OR f.owner_id = ?
                    ORDER BY b.created_at DESC LIMIT 6
                    """,
                    (user["id"], user["id"]),
                ).fetchall()

        booking_summaries = []
        for r in rows:
            # Always keep contact masked inside chat responses for extra safety
            masked = build_contact_payload(
                facility_code=r["facility_code"],
                operator_name=r["operator_name"],
                operator_phone=r["operator_phone"],
                operator_email=r["operator_email"],
                unlocked=False,
            )
            booking_summaries.append(
                {
                    "booking_ref": r["booking_ref"],
                    "facility_name": r["facility_name"],
                    "zone_name": r["zone_name"],
                    "commodity_label": r["commodity_label"],
                    "quantity_tonnes": r["quantity_tonnes"],
                    "start_date": r["start_date"],
                    "duration_days": r["duration_days"],
                    "status": r["status"],
                    "contact_note": "Unlocked in Bookings tab" if r["status"] == "accepted" else masked["operator_name"],
                }
            )

        if not booking_summaries:
            reply = "നിങ്ങൾക്ക് നിലവിൽ ബുക്കിംഗുകളൊന്നുമില്ല." if ml else "You do not have any bookings yet. Run a search and request a chamber to create one."
        else:
            lines = [
                f"- **{b['booking_ref']}**: {b['quantity_tonnes']:g}t {b['commodity_label']} at {b['facility_name']} ({b['start_date']}, {b['duration_days']}d) — **{b['status'].upper()}**"
                for b in booking_summaries
            ]
            header = "നിങ്ങളുടെ ഏറ്റവും പുതിയ ബുക്കിംഗുകൾ:" if ml else f"Here are your latest {len(booking_summaries)} booking(s):"
            note = (
                "\n\nസുരക്ഷാ കാരണങ്ങളാൽ, അംഗീകരിച്ച ബുക്കിംഗുകളുടെ ഓപ്പറേറ്റർ കോൺടാക്റ്റ് **Bookings** ടാബിൽ മാത്രം കാണാം."
                if ml
                else "\n\nFor privacy, direct operator phone/email for accepted bookings are shown inside the **Bookings** tab only."
            )
            reply = header + "\n" + "\n".join(lines) + note

        return {
            "reply": reply,
            "language": "ml" if ml else "en",
            "intent": "booking_lookup",
            "bookings": booking_summaries,
            "suggestions": ["Explain ColdMatch Score", "How does Rescue Match work?"],
        }

    # 3. Score / weights explanation intent
    if _contains_any(low, ["score", "weight", "ranking", "formula", "how do you rank", "സ്കോർ", "ഭാരം", "റാങ്ക്"]):
        reply = (
            "CoolMatch സ്കോർ (0–100) 4 ഘടകങ്ങളെ അടിസ്ഥാനമാക്കിയാണ്:\n"
            "- **സാധാരണ (Normal)**: താപനില 40% · ദൂരം 30% · വില 20% · വിശ്വാസ്യത 10%\n"
            "- **ഉയർന്ന (High)**: താപനില 50% · ദൂരം 25% · വില 15% · വിശ്വാസ്യത 10%\n"
            "- **അടിയന്തരം (Emergency)**: താപനില 60% · ദൂരം 20% · വില 10% · വിശ്വാസ്യത 10% + അതേ ദിവസം ലഭ്യമായ ചേമ്പറുകൾക്ക് **0.9× പെനാൽറ്റി ബോണസ്**."
            if ml
            else (
                "**ColdMatch Score (0–100)** adapts weights by urgency:\n"
                "- **Normal**: Thermal Fit 40% · Distance 30% · Price 20% · Reliability 10%\n"
                "- **High**: Thermal Fit 50% · Distance 25% · Price 15% · Reliability 10%\n"
                "- **Emergency**: Thermal Fit 60% · Distance 20% · Price 10% · Reliability 10% + **0.9× penalty bonus** on same-day-ready chambers.\n\n"
                "Expand any result card to inspect its exact score breakdown."
            )
        )
        return {
            "reply": reply,
            "language": "ml" if ml else "en",
            "intent": "score_explanation",
            "weights": URGENCY_WEIGHTS,
            "suggestions": ["50t fish Alappuzha urgent", "Best temp for prawns?"],
        }

    # 4. Rescue Match explanation
    if _contains_any(low, ["rescue", "split", "multi-facility", "multi facility", "റെസ്ക്യൂ", "വിഭജിക്കുക"]):
        reply = (
            "ഒരു ഒറ്റ ചേമ്പറിൽ നിങ്ങളുടെ മുഴുവൻ ചരക്കും കൊള്ളില്ലെങ്കിൽ **Rescue Match** സ്വയമേവ പ്രവർത്തനക്ഷമമാകും. "
            "അത് ഏറ്റവും മികച്ച താപനിലയും അകലവും ഉള്ള ഒന്നിലധികം കേന്ദ്രങ്ങളിലായി ലോഡ് വിഭജിച്ച് മാപ്പിൽ ഡാഷ്ഡ് ലൈനുകളിൽ കാണിക്കും."
            if ml
            else (
                "**Rescue Match** triggers automatically whenever no single compatible chamber can hold your entire load. "
                "It greedily splits tonnage across the top-scoring compatible Kerala chambers and draws dashed polylines on the map showing each leg's coordinates, distance, and allocation."
            )
        )
        return {
            "reply": reply,
            "language": "ml" if ml else "en",
            "intent": "rescue_explanation",
            "suggestions": ["50t fish Alappuzha urgent", "5t banana Kochi"],
        }

    # 5. Temperature & shelf-life guidance (check if asking about temp/store)
    is_temp_question = _contains_any(low, ["temp", "temperature", "celsius", "shelf life", "how cold", "store", "താപനില", "എത്ര ഡിഗ്രി"])
    if is_temp_question:
        parsed = parse_query(raw)
        prof = parsed["commodity_profile"]
        reply = (
            f"**{prof['name_ml']}** ({prof['name']}) സംഭരിക്കാൻ അനുയോജ്യമായ താപനില: "
            f"**{prof['min_temp_c']:.1f}°C മുതൽ {prof['max_temp_c']:.1f}°C വരെ** (ആർദ്രത ~{prof['humidity_pct']}%). "
            f"പുറത്തെ ആയുസ്സ് ~{prof['shelf_life_ambient_hours']} മണിക്കൂർ, കോൾഡ് സ്റ്റോറേജിൽ ~{prof['shelf_life_chilled_days']} ദിവസം."
            if ml
            else (
                f"**{prof['name']}** ({prof['name_ml']}) stores best at **{prof['min_temp_c']:.1f}°C to {prof['max_temp_c']:.1f}°C** "
                f"(humidity ~{prof['humidity_pct']}%). "
                f"Estimated ambient shelf life: **{prof['shelf_life_ambient_hours']}h**, chilled shelf life: **{prof['shelf_life_chilled_days']} days**.\n"
                f"_{prof['classification_reason']}_"
            )
        )
        return {
            "reply": reply,
            "language": "ml" if ml else "en",
            "intent": "temp_guidance",
            "commodity_profile": prof,
            "suggestions": [f"5t {prof['id']} Alappuzha", "Explain ColdMatch Score"],
        }

    # 6. Check if message looks like a storage search / match request
    has_qty = bool(re.search(r"\d+\s*(?:t|ton|tons|tonne|tonnes|kg|ടൺ)", low))
    has_search_hint = _contains_any(low, ["find", "search", "need", "want", "storage", "chamber", "chiller", "freez", "meen", "fish", "prawn", "chemmeen", "milk", "banana", "mango", "tomato", "alappuzha", "kochi", "kozhikode", "kollam", "thrissur", "ആലപ്പുഴ", "കൊച്ചി", "മീൻ", "ചെമ്മീൻ", "വേണം"])
    if has_qty or has_search_hint:
        parsed = parse_query(raw)
        result = find_matches(
            commodity=parsed["commodity"],
            quantity_tonnes=parsed["quantity_tonnes"],
            location=parsed["location"],
            start_date=parsed["start_date"],
            duration_days=parsed["duration_days"],
            urgency=parsed["urgency"],
        )
        if result["rescue_match"]:
            rm = result["rescue_match"]
            leg_lines = [
                f"- Leg {l['leg_number']}: **{l['facility_name']}** ({l['district']}, {l['distance_km']} km) — {l['allocated_tonnes']:g}t · ₹{int(l['estimated_cost_inr']):,} · {l['operator_name']}"
                for l in rm["legs"][:4]
            ]
            reply = (
                f"**Rescue Match പ്രവർത്തനക്ഷമമാക്കി!** {parsed['quantity_tonnes']:g}t {parsed['commodity_profile']['name_ml']} "
                f"ഒറ്റ ചേമ്പറിൽ കൊള്ളാത്തതിനാൽ {rm['facility_count']} കേന്ദ്രങ്ങളിലായി വിഭജിച്ചു ({rm['coverage_pct']}% കവറേജ്):\n"
                + "\n".join(leg_lines)
                + "\n\nഓപ്പറേറ്റർ ഫോൺ/ഇമെയിൽ ബുക്കിംഗ് അംഗീകരിച്ചാൽ മാത്രമേ കാണൂ."
                if ml
                else (
                    f"**Rescue Match triggered!** No single chamber fits {parsed['quantity_tonnes']:g}t of {parsed['commodity_profile']['name']} "
                    f"near {parsed['town']['name']}. Split across **{rm['facility_count']} facilities** ({rm['coverage_pct']}% coverage):\n"
                    + "\n".join(leg_lines)
                    + "\n\nOperator contacts remain masked until booking acceptance."
                )
            )
            return {
                "reply": reply,
                "language": "ml" if ml else "en",
                "intent": "search_rescue",
                "parsed": parsed,
                "match_preview": {"rescue_match": rm, "matches": []},
                "suggestions": ["How does Rescue Match work?", "Show my bookings"],
            }

        top = result["matches"][:3]
        lines = [
            f"- **{m['facility_name']}** ({m['zone_name']}, {m['distance_km']} km) — Score **{m['score']}**/100 · {m['available_tonnes']:g}t free · ₹{int(m['rate_per_tonne_day_inr'])}/t/day · {m['operator_name']}"
            for m in top
        ]
        reply = (
            f"{parsed['town']['name_ml']} സമീപത്ത് മികച്ച {len(top)} ചേമ്പറുകൾ:\n" + "\n".join(lines) + "\n\nഓപ്പറേറ്റർ വിവരങ്ങൾ മറച്ചിരിക്കുന്നു."
            if ml
            else (
                f"Top {len(top)} match(es) for **{parsed['quantity_tonnes']:g}t {parsed['commodity_profile']['name']}** "
                f"near **{parsed['town']['name']}** ({parsed['urgency']} urgency):\n"
                + ("\n".join(lines) if lines else "No compatible chambers found for this window.")
                + "\n\n_Operator contacts are masked until a booking is accepted._"
            )
        )
        return {
            "reply": reply,
            "language": "ml" if ml else "en",
            "intent": "search_match",
            "parsed": parsed,
            "match_preview": {"matches": top, "rescue_match": None},
            "suggestions": ["Explain ColdMatch Score", "Show my bookings"],
        }

    # 7. Default helpful greeting
    reply = (
        "നമസ്കാരം! ഞാൻ **CoolMatch Assistant**. ഇംഗ്ലീഷ്, മലയാളം, മംഗ്ലീഷ് എന്നിവയിൽ ചോദ്യങ്ങൾ ചോദിക്കാം:\n"
        "- \"5 ടൺ മീൻ ആലപ്പുഴ നാളെ\"\n"
        "- \"50t fish Alappuzha urgent\"\n"
        "- \"ചെമ്മീൻ എത്ര ഡിഗ്രിയിൽ സൂക്ഷിക്കണം?\"\n"
        "- \"എന്റെ ബുക്കിംഗുകൾ കാണിക്കൂ\""
        if ml
        else (
            "Hi! I'm the **CoolMatch Assistant** (English, Malayalam & Manglish). Try asking:\n"
            "- `5t fish Alappuzha` or `ആലപ്പുഴയിൽ 5 ടൺ മീൻ`\n"
            "- `50t fish Alappuzha urgent` (triggers multi-facility Rescue Match)\n"
            "- `What temperature for prawns?`\n"
            "- `Explain ColdMatch Score` or `Show my bookings`"
        )
    )
    return {
        "reply": reply,
        "language": "ml" if ml else "en",
        "intent": "help",
        "suggestions": [
            "5t fish Alappuzha",
            "50t fish Alappuzha urgent",
            "Explain ColdMatch Score",
            "What temperature for banana?",
        ],
    }
