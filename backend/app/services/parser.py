"""English, Malayalam script, and Manglish natural-language query parser."""

from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Any

from app.data.catalog import COMMODITIES, TOWNS, classify_custom_commodity

MALAYALAM_RE = re.compile(r"[\u0D00-\u0D7F]")

WORD_NUMBERS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50,
    "oru": 1, "onnu": 1, "randu": 2, "moonnu": 3, "naalu": 4, "anju": 5,
    "ഒന്ന്": 1, "രണ്ട്": 2, "മൂന്ന്": 3, "നാല്": 4, "അഞ്ച്": 5, "പത്ത്": 10,
}

MANGLISH_MARKERS = {
    "meen", "meenu", "chemmeen", "vazha", "manga", "paal", "pal", "kozhi", "thakkali",
    "pachakari", "chakka", "innu", "inn", "nale", "naale", "venam", "aduthulla", "evide",
    "adyantharam", "pettannu", "dwasam", "divasam", "thanne", "alapy", "karimeen", "mathi",
    "ayala", "nendran", "ethapazham", "mulla",
}

EMERGENCY_TERMS = [
    "emergency", "urgent!", "asap", "immediately", "critical", "spoiling", "rescue",
    "today itself", "right now", "അടിയന്തരം", "അടിയന്തിര", "ഇപ്പോൾ തന്നെ", "ഉടനെ",
    "adyantharam", "pettannu", "udane", "ippo thanne",
]
HIGH_TERMS = [
    "urgent", "high", "soon", "priority", "fast", "quick", "today",
    "വേഗം", "ഇന്ന്", "പ്രാധാന്യം", "innu", "inn", "vegam",
]

TOMORROW_TERMS = ["tomorrow", "next day", "നാളെ", "nale", "naale"]
DAY_AFTER_TERMS = ["day after tomorrow", "മറ്റന്നാൾ", "mattannal"]


def detect_language(text: str) -> str:
    if MALAYALAM_RE.search(text):
        return "ml"
    tokens = set(re.findall(r"[a-zA-Z]+", text.lower()))
    if tokens & MANGLISH_MARKERS:
        return "manglish"
    return "en"


def _extract_quantity(text: str) -> tuple[float, bool]:
    low = text.lower()
    # Check tonnes / tons / t / ടൺ
    m = re.search(
        r"(\d+(?:\.\d+)?)\s*(?:metric\s*)?(?:tonnes?|tons?|mt|t\b|ടൺ|ടണ്ണിന്|ടണ്‍)",
        low,
    )
    if m:
        return round(max(0.1, float(m.group(1))), 2), True

    # Check kg → tonnes
    m_kg = re.search(r"(\d+(?:\.\d+)?)\s*(?:kg|kilo|kilos|kilogram|കിലോ)", low)
    if m_kg:
        return round(max(0.1, float(m_kg.group(1)) / 1000.0), 2), True

    # Word numbers followed by ton/tonne
    for word, val in WORD_NUMBERS.items():
        if re.search(rf"{re.escape(word)}\s*(?:tonnes?|tons?|t\b|ടൺ)", low):
            return float(val), True

    # Standalone small-to-medium number (avoid dates/years)
    m_num = re.search(r"\b(\d{1,3}(?:\.\d+)?)\b", low)
    if m_num:
        val = float(m_num.group(1))
        if 0.1 <= val <= 200:
            return val, True

    return 5.0, False


def _extract_duration_days(text: str) -> tuple[int, bool]:
    low = text.lower()
    m = re.search(r"(\d+)\s*(?:days?|d\b|ദിവസം|ദിവസത്തേക്ക്|divasam|dwasam)", low)
    if m:
        return max(1, min(30, int(m.group(1)))), True
    m_wk = re.search(r"(\d+)\s*(?:weeks?|ആഴ്ച|aazhcha)", low)
    if m_wk:
        return max(1, min(30, int(m_wk.group(1)) * 7)), True
    if "a week" in low or "one week" in low:
        return 7, True
    return 2, False


def _extract_start_date(text: str) -> tuple[str, bool]:
    low = text.lower()
    today = date.today()
    iso_match = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", low)
    if iso_match:
        try:
            date.fromisoformat(iso_match.group(1))
            return iso_match.group(1), True
        except ValueError:
            pass
    if any(t in low for t in DAY_AFTER_TERMS):
        return (today + timedelta(days=2)).isoformat(), True
    if any(t in low for t in TOMORROW_TERMS):
        return (today + timedelta(days=1)).isoformat(), True
    if any(t in low for t in ["today", "innu", "ഇന്ന്"]):
        return today.isoformat(), True
    return today.isoformat(), False


def _extract_urgency(text: str, qty: float) -> tuple[str, bool]:
    low = text.lower()
    if any(term in low for term in EMERGENCY_TERMS):
        return "emergency", True
    # Manglish / EN combo like "50t fish Alappuzha urgent" → emergency if huge load + urgent
    if "urgent" in low and qty >= 30:
        return "emergency", True
    if any(term in low for term in HIGH_TERMS):
        return "high", True
    return "normal", False


def _extract_town(text: str) -> tuple[dict[str, Any], bool]:
    low = text.lower()
    best_town = None
    best_len = 0
    for town in TOWNS:
        candidates = [town["id"], town["name"].lower(), town["name_ml"].lower(), *[a.lower() for a in town["aliases"]]]
        for c in candidates:
            if not c:
                continue
            matched = (
                bool(re.search(rf"(?<!\w){re.escape(c)}(?!\w)", low))
                if c.isascii()
                else c in low
            )
            if matched and len(c) > best_len:
                best_town = town
                best_len = len(c)
    if best_town:
        return best_town, True
    # Fallback default: Alappuzha
    default = next(t for t in TOWNS if t["id"] == "alappuzha")
    return default, False


def _extract_commodity(text: str) -> tuple[dict[str, Any], bool]:
    low = text.lower()
    best_profile = None
    best_kw_len = 0
    best_kw = ""
    for prof in COMMODITIES:
        for kw in prof["keywords"]:
            kw_low = kw.lower()
            matched = (
                bool(re.search(rf"(?<!\w){re.escape(kw_low)}(?!\w)", low))
                if kw_low.isascii()
                else kw_low in low
            )
            if matched and len(kw_low) > best_kw_len:
                best_profile = prof
                best_kw_len = len(kw_low)
                best_kw = kw
    if best_profile:
        return {
            **best_profile,
            "is_custom": False,
            "matched_keyword": best_kw,
            "confidence": 0.94,
            "classification_reason": f"Matched '{best_kw}' to {best_profile['name']}.",
        }, True

    # Try classifying remaining text heuristically
    classified = classify_custom_commodity(text)
    return classified, False


def parse_query(text: str) -> dict[str, Any]:
    """Parse an English, Malayalam, or Manglish storage query into structured parameters."""
    raw = (text or "").strip()
    lang = detect_language(raw)
    qty, qty_explicit = _extract_quantity(raw)
    duration, dur_explicit = _extract_duration_days(raw)
    start_date, date_explicit = _extract_start_date(raw)
    urgency, urg_explicit = _extract_urgency(raw, qty)
    town, town_explicit = _extract_town(raw)
    commodity_profile, comm_explicit = _extract_commodity(raw)

    chips = [
        {"label": "Commodity", "value": commodity_profile["name"], "explicit": comm_explicit},
        {"label": "Load", "value": f"{qty:g} t", "explicit": qty_explicit},
        {"label": "Location", "value": town["name"], "explicit": town_explicit},
        {"label": "Urgency", "value": urgency.capitalize(), "explicit": urg_explicit},
        {"label": "Duration", "value": f"{duration}d from {start_date}", "explicit": dur_explicit or date_explicit},
    ]

    if lang == "ml":
        summary = (
            f"{town['name_ml']} സമീപത്ത് {qty:g} ടൺ {commodity_profile['name_ml']} "
            f"({commodity_profile['min_temp_c']:.0f}–{commodity_profile['max_temp_c']:.0f}°C) "
            f"{duration} ദിവസത്തേക്ക് · മുൻഗണന: {urgency}."
        )
    else:
        summary = (
            f"Parsed {qty:g}t of {commodity_profile['name']} "
            f"({commodity_profile['min_temp_c']:.0f}–{commodity_profile['max_temp_c']:.0f}°C) "
            f"near {town['name']} for {duration} day(s) · urgency: {urgency}."
        )

    return {
        "raw_query": raw,
        "detected_language": lang,
        "commodity": commodity_profile["id"],
        "commodity_profile": commodity_profile,
        "quantity_tonnes": qty,
        "location": town["id"],
        "town": town,
        "lat": town["lat"],
        "lng": town["lng"],
        "start_date": start_date,
        "duration_days": duration,
        "urgency": urgency,
        "summary": summary,
        "chips": chips,
    }
