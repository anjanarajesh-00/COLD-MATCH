"""Kerala produce profiles (14), towns across 14 districts (22), and custom commodity classifier."""

from __future__ import annotations

import re
from typing import Any

COMMODITIES: list[dict[str, Any]] = [
    {
        "id": "fish",
        "name": "Fresh Fish",
        "name_ml": "പച്ച മീൻ",
        "category": "fisheries",
        "min_temp_c": -1.0,
        "max_temp_c": 2.0,
        "ideal_temp_c": 0.5,
        "humidity_pct": 95,
        "shelf_life_ambient_hours": 8,
        "shelf_life_chilled_days": 5,
        "perishability": "critical",
        "storage_class": "chilled_seafood",
        "keywords": [
            "fish", "seafood", "sardine", "mackerel", "mathi", "ayala", "karimeen",
            "seer", "neymeen", "kingfish", "meen", "meenu", "matsya", "pachameen",
            "മീൻ", "മീന്", "മത്തി", "അയല", "കരിമീൻ", "നെയ്മീൻ", "ചൂര",
        ],
    },
    {
        "id": "prawns",
        "name": "Prawns & Shrimp",
        "name_ml": "ചെമ്മീൻ",
        "category": "fisheries",
        "min_temp_c": -2.0,
        "max_temp_c": 1.0,
        "ideal_temp_c": 0.0,
        "humidity_pct": 95,
        "shelf_life_ambient_hours": 6,
        "shelf_life_chilled_days": 4,
        "perishability": "critical",
        "storage_class": "chilled_seafood",
        "keywords": [
            "prawn", "prawns", "shrimp", "chemmeen", "chemeen", "konchu", "crab",
            "njandu", "squid", "koonthal", "lobster", "shellfish",
            "ചെമ്മീൻ", "കൊഞ്ച്", "ഞണ്ട്", "കൂന്തൽ",
        ],
    },
    {
        "id": "frozen_fish",
        "name": "Frozen Seafood / Tuna",
        "name_ml": "ഫ്രോസൺ മത്സ്യം / ചൂര",
        "category": "fisheries",
        "min_temp_c": -22.0,
        "max_temp_c": -18.0,
        "ideal_temp_c": -20.0,
        "humidity_pct": 90,
        "shelf_life_ambient_hours": 6,
        "shelf_life_chilled_days": 180,
        "perishability": "high",
        "storage_class": "frozen",
        "keywords": [
            "frozen fish", "frozen seafood", "frozen shrimp", "frozen prawns", "tuna",
            "export fish", "deep freeze", "iqf", "blast frozen", "choora", "frozen",
            "ഫ്രോസൺ", "തണുപ്പിച്ച", "ഫ്രോസൺ മീൻ",
        ],
    },
    {
        "id": "milk",
        "name": "Milk & Dairy",
        "name_ml": "പാൽ & പാലുൽപ്പന്നങ്ങൾ",
        "category": "dairy",
        "min_temp_c": 1.0,
        "max_temp_c": 4.0,
        "ideal_temp_c": 2.5,
        "humidity_pct": 85,
        "shelf_life_ambient_hours": 6,
        "shelf_life_chilled_days": 6,
        "perishability": "critical",
        "storage_class": "chilled_dairy",
        "keywords": [
            "milk", "dairy", "curd", "yogurt", "paneer", "butter", "cream", "cheese",
            "paal", "pal", "thairu", "venna", "പാൽ", "തൈര്", "പനീർ", "വെണ്ണ",
        ],
    },
    {
        "id": "meat",
        "name": "Poultry & Meat",
        "name_ml": "കോഴി & മാംസം",
        "category": "meat",
        "min_temp_c": -1.0,
        "max_temp_c": 3.0,
        "ideal_temp_c": 1.0,
        "humidity_pct": 88,
        "shelf_life_ambient_hours": 6,
        "shelf_life_chilled_days": 5,
        "perishability": "critical",
        "storage_class": "chilled_seafood",
        "keywords": [
            "meat", "poultry", "chicken", "beef", "mutton", "pork", "duck", "egg",
            "kozhi", "irachi", "erachi", "mutta", "കോഴി", "ഇറച്ചി", "മാംസം", "താറാവ്",
        ],
    },
    {
        "id": "banana",
        "name": "Nendran Banana",
        "name_ml": "നേന്ത്രപ്പഴം",
        "category": "horticulture",
        "min_temp_c": 12.0,
        "max_temp_c": 15.0,
        "ideal_temp_c": 13.5,
        "humidity_pct": 90,
        "shelf_life_ambient_hours": 72,
        "shelf_life_chilled_days": 21,
        "perishability": "moderate",
        "storage_class": "cool_horticulture",
        "keywords": [
            "banana", "nendran", "ethapazham", "vazha", "vazhapazham", "plantain",
            "poovan", "robusta", "njali poovan", "നേന്ത്രപ്പഴം", "വാഴപ്പഴം", "ഏത്തപ്പഴം", "പഴം",
        ],
    },
    {
        "id": "mango",
        "name": "Mangoes",
        "name_ml": "മാമ്പഴം",
        "category": "horticulture",
        "min_temp_c": 10.0,
        "max_temp_c": 13.0,
        "ideal_temp_c": 11.5,
        "humidity_pct": 88,
        "shelf_life_ambient_hours": 60,
        "shelf_life_chilled_days": 18,
        "perishability": "moderate",
        "storage_class": "cool_horticulture",
        "keywords": [
            "mango", "mangoes", "manga", "maanga", "mampazham", "alphonso", "priyoor",
            "മാമ്പഴം", "മാങ്ങ",
        ],
    },
    {
        "id": "pineapple",
        "name": "Vazhakulam Pineapple",
        "name_ml": "കൈതച്ചക്ക",
        "category": "horticulture",
        "min_temp_c": 7.0,
        "max_temp_c": 10.0,
        "ideal_temp_c": 8.5,
        "humidity_pct": 88,
        "shelf_life_ambient_hours": 72,
        "shelf_life_chilled_days": 21,
        "perishability": "moderate",
        "storage_class": "cool_horticulture",
        "keywords": [
            "pineapple", "pineapples", "kaithachakka", "annanas", "vazhakulam",
            "കൈതച്ചക്ക", "അന്നനാസ്",
        ],
    },
    {
        "id": "jackfruit",
        "name": "Jackfruit (Fresh/Pulp)",
        "name_ml": "ചക്ക",
        "category": "horticulture",
        "min_temp_c": 8.0,
        "max_temp_c": 12.0,
        "ideal_temp_c": 10.0,
        "humidity_pct": 85,
        "shelf_life_ambient_hours": 48,
        "shelf_life_chilled_days": 14,
        "perishability": "moderate",
        "storage_class": "cool_horticulture",
        "keywords": [
            "jackfruit", "chakka", "chakkappazham", "varikka", "koozha", "ചക്ക",
        ],
    },
    {
        "id": "vegetables",
        "name": "Leafy & Fresh Vegetables",
        "name_ml": "പച്ചക്കറികൾ",
        "category": "horticulture",
        "min_temp_c": 2.0,
        "max_temp_c": 6.0,
        "ideal_temp_c": 4.0,
        "humidity_pct": 92,
        "shelf_life_ambient_hours": 24,
        "shelf_life_chilled_days": 12,
        "perishability": "high",
        "storage_class": "chilled_produce",
        "keywords": [
            "vegetable", "vegetables", "veggies", "veg", "pachakari", "pachakkari",
            "greens", "spinach", "cheera", "carrot", "cabbage", "beans", "okra",
            "vendakka", "bitter gourd", "drumstick", "muringakka", "cucumber",
            "പച്ചക്കറി", "പച്ചക്കറികൾ", "ചീര", "കാരറ്റ്", "ബീൻസ്", "കാബേജ്",
        ],
    },
    {
        "id": "tomato",
        "name": "Tomatoes",
        "name_ml": "തക്കാളി",
        "category": "horticulture",
        "min_temp_c": 8.0,
        "max_temp_c": 12.0,
        "ideal_temp_c": 10.0,
        "humidity_pct": 88,
        "shelf_life_ambient_hours": 48,
        "shelf_life_chilled_days": 14,
        "perishability": "high",
        "storage_class": "cool_horticulture",
        "keywords": [
            "tomato", "tomatoes", "thakkali", "thakali", "തക്കാളി",
        ],
    },
    {
        "id": "spices",
        "name": "Spices (Pepper / Cardamom)",
        "name_ml": "സുഗന്ധവ്യഞ്ജനങ്ങൾ",
        "category": "spices",
        "min_temp_c": 10.0,
        "max_temp_c": 16.0,
        "ideal_temp_c": 13.0,
        "humidity_pct": 62,
        "shelf_life_ambient_hours": 240,
        "shelf_life_chilled_days": 180,
        "perishability": "low",
        "storage_class": "cool_horticulture",
        "keywords": [
            "spice", "spices", "pepper", "cardamom", "elakka", "kurumulaku",
            "clove", "nutmeg", "ginger", "inchi", "turmeric", "manjal", "cinnamon",
            "സുഗന്ധവ്യഞ്ജനം", "കുരുമുളക്", "ഏലക്ക", "ഇഞ്ചി", "മഞ്ഞൾ",
        ],
    },
    {
        "id": "flowers",
        "name": "Cut Flowers & Jasmine",
        "name_ml": "പൂക്കൾ / മുല്ലപ്പൂ",
        "category": "floriculture",
        "min_temp_c": 2.0,
        "max_temp_c": 5.0,
        "ideal_temp_c": 3.5,
        "humidity_pct": 92,
        "shelf_life_ambient_hours": 12,
        "shelf_life_chilled_days": 8,
        "perishability": "high",
        "storage_class": "chilled_produce",
        "keywords": [
            "flower", "flowers", "jasmine", "mulla", "mullappoo", "rose", "marigold",
            "orchid", "floriculture", "poovu", "pookkal", "പൂക്കൾ", "മുല്ലപ്പൂ", "പൂവ്",
        ],
    },
    {
        "id": "ice_cream",
        "name": "Ice Cream & Frozen Food",
        "name_ml": "ഐസ്ക്രീം & ഫ്രോസൺ",
        "category": "frozen",
        "min_temp_c": -24.0,
        "max_temp_c": -18.0,
        "ideal_temp_c": -21.0,
        "humidity_pct": 80,
        "shelf_life_ambient_hours": 1,
        "shelf_life_chilled_days": 240,
        "perishability": "critical",
        "storage_class": "frozen",
        "keywords": [
            "ice cream", "icecream", "gelato", "frozen food", "frozen veg", "peas",
            "nuggets", "parotta", "frozen snacks", "ഐസ്ക്രീം", "ഐസ് ക്രീം",
        ],
    },
]

COMMODITY_MAP: dict[str, dict[str, Any]] = {c["id"]: c for c in COMMODITIES}

# 22 Kerala towns spanning all 14 districts
TOWNS: list[dict[str, Any]] = [
    {"id": "thiruvananthapuram", "name": "Thiruvananthapuram", "name_ml": "തിരുവനന്തപുരം", "district": "Thiruvananthapuram", "lat": 8.5241, "lng": 76.9366, "aliases": ["tvm", "trivandrum", "thiru", "തിരുവനന്തപുരം"]},
    {"id": "vizhinjam", "name": "Vizhinjam", "name_ml": "വിഴിഞ്ഞം", "district": "Thiruvananthapuram", "lat": 8.3832, "lng": 76.9936, "aliases": ["vizhinjam", "vizhinjam harbour", "വിഴിഞ്ഞം"]},
    {"id": "kollam", "name": "Kollam", "name_ml": "കൊല്ലം", "district": "Kollam", "lat": 8.8932, "lng": 76.6141, "aliases": ["quilon", "klm", "കൊല്ലം"]},
    {"id": "neendakara", "name": "Neendakara", "name_ml": "നീണ്ടകര", "district": "Kollam", "lat": 8.9383, "lng": 76.5396, "aliases": ["neendakara", "shakthikulangara", "നീണ്ടകര"]},
    {"id": "pathanamthitta", "name": "Pathanamthitta", "name_ml": "പത്തനംതിട്ട", "district": "Pathanamthitta", "lat": 9.2648, "lng": 76.7870, "aliases": ["pta", "thiruvalla", "പത്തനംതിട്ട"]},
    {"id": "alappuzha", "name": "Alappuzha", "name_ml": "ആലപ്പുഴ", "district": "Alappuzha", "lat": 9.4981, "lng": 76.3388, "aliases": ["alleppey", "alapy", "alp", "ആലപ്പുഴ", "ആലപ്പി"]},
    {"id": "cherthala", "name": "Cherthala", "name_ml": "ചേർത്തല", "district": "Alappuzha", "lat": 9.6836, "lng": 76.3372, "aliases": ["cherthala", "shertallai", "ചേർത്തല"]},
    {"id": "kayamkulam", "name": "Kayamkulam", "name_ml": "കായംകുളം", "district": "Alappuzha", "lat": 9.1726, "lng": 76.5013, "aliases": ["kayamkulam", "കായംകുളം"]},
    {"id": "kottayam", "name": "Kottayam", "name_ml": "കോട്ടയം", "district": "Kottayam", "lat": 9.5916, "lng": 76.5222, "aliases": ["ktm", "pala", "കോട്ടയം"]},
    {"id": "munnar", "name": "Munnar", "name_ml": "മൂന്നാർ", "district": "Idukki", "lat": 10.0889, "lng": 77.0595, "aliases": ["munnar", "idukki", "മൂന്നാർ", "ഇടുക്കി"]},
    {"id": "thodupuzha", "name": "Thodupuzha", "name_ml": "തൊടുപുഴ", "district": "Idukki", "lat": 9.8959, "lng": 76.7184, "aliases": ["thodupuzha", "തൊടുപുഴ"]},
    {"id": "kochi", "name": "Kochi", "name_ml": "കൊച്ചി", "district": "Ernakulam", "lat": 9.9312, "lng": 76.2673, "aliases": ["cochin", "ernakulam", "ekm", "vyttila", "fort kochi", "കൊച്ചി", "എറണാകുളം"]},
    {"id": "aluva", "name": "Aluva", "name_ml": "ആലുവ", "district": "Ernakulam", "lat": 10.1004, "lng": 76.3570, "aliases": ["aluva", "alwaye", "ആലുവ"]},
    {"id": "perumbavoor", "name": "Perumbavoor", "name_ml": "പെരുമ്പാവൂർ", "district": "Ernakulam", "lat": 10.1076, "lng": 76.4730, "aliases": ["perumbavoor", "vazhakulam", "muvattupuzha", "പെരുമ്പാവൂർ"]},
    {"id": "thrissur", "name": "Thrissur", "name_ml": "തൃശ്ശൂർ", "district": "Thrissur", "lat": 10.5276, "lng": 76.2144, "aliases": ["trichur", "tsr", "തൃശ്ശൂർ", "തൃശൂർ"]},
    {"id": "chalakudy", "name": "Chalakudy", "name_ml": "ചാലക്കുടി", "district": "Thrissur", "lat": 10.3070, "lng": 76.3340, "aliases": ["chalakudy", "angamaly", "ചാലക്കുടി"]},
    {"id": "palakkad", "name": "Palakkad", "name_ml": "പാലക്കാട്", "district": "Palakkad", "lat": 10.7867, "lng": 76.6548, "aliases": ["palghat", "pkd", "പാലക്കാട്"]},
    {"id": "malappuram", "name": "Malappuram", "name_ml": "മലപ്പുറം", "district": "Malappuram", "lat": 11.0510, "lng": 76.0711, "aliases": ["mlp", "manjeri", "tirur", "മലപ്പുറം"]},
    {"id": "kozhikode", "name": "Kozhikode", "name_ml": "കോഴിക്കോട്", "district": "Kozhikode", "lat": 11.2588, "lng": 75.7804, "aliases": ["calicut", "kzd", "beypore", "കോഴിക്കോട്", "കാലിക്കറ്റ്"]},
    {"id": "kalpetta", "name": "Kalpetta", "name_ml": "കൽപ്പറ്റ", "district": "Wayanad", "lat": 11.6085, "lng": 76.0836, "aliases": ["wayanad", "kalpetta", "sulthan bathery", "വയനാട്", "കൽപ്പറ്റ"]},
    {"id": "kannur", "name": "Kannur", "name_ml": "കണ്ണൂർ", "district": "Kannur", "lat": 11.8745, "lng": 75.3704, "aliases": ["cannanore", "knr", "thalassery", "കണ്ണൂർ"]},
    {"id": "kasaragod", "name": "Kasaragod", "name_ml": "കാസർഗോഡ്", "district": "Kasaragod", "lat": 12.4996, "lng": 74.9869, "aliases": ["kasargod", "ksd", "kanhangad", "കാസർഗോഡ്", "കാസർകോട്"]},
]

TOWN_MAP: dict[str, dict[str, Any]] = {t["id"]: t for t in TOWNS}
DISTRICTS: list[str] = sorted({t["district"] for t in TOWNS})


def classify_custom_commodity(text: str) -> dict[str, Any]:
    """Classify an arbitrary/custom produce string into a safe cold-chain profile.

    Checks exact/keyword matches against the 14 Kerala profiles first, then uses
    heuristic domain cues (frozen, seafood, dairy, leafy, fruit, spice, pharma/vaccine).
    """
    raw = (text or "").strip()
    low = raw.lower()
    if not low:
        return {
            **COMMODITY_MAP["vegetables"],
            "is_custom": True,
            "confidence": 0.4,
            "classification_reason": "Defaulted to general chilled produce (2–6°C) because no commodity was specified.",
        }

    # Direct match by id or keyword
    for prof in COMMODITIES:
        if low == prof["id"] or low == prof["name"].lower() or low == prof["name_ml"].lower():
            return {
                **prof,
                "is_custom": False,
                "confidence": 0.99,
                "classification_reason": f"Exact catalog match for {prof['name']}.",
            }
    for prof in COMMODITIES:
        for kw in sorted(prof["keywords"], key=len, reverse=True):
            if re.search(rf"(?<!\w){re.escape(kw)}(?!\w)", low) if kw.isascii() else kw in low:
                return {
                    **prof,
                    "is_custom": False,
                    "confidence": 0.92,
                    "classification_reason": f"Matched keyword '{kw}' to {prof['name']} profile.",
                }

    # Heuristic classification for unlisted commodities
    if any(w in low for w in ("frozen", "blast", "ice", "iqf", "gelato", "popsicle", "deep")):
        return {
            "id": "custom_frozen",
            "name": raw.title(),
            "name_ml": raw,
            "category": "frozen",
            "min_temp_c": -22.0,
            "max_temp_c": -18.0,
            "ideal_temp_c": -20.0,
            "humidity_pct": 85,
            "shelf_life_ambient_hours": 2,
            "shelf_life_chilled_days": 180,
            "perishability": "high",
            "storage_class": "frozen",
            "keywords": [],
            "is_custom": True,
            "confidence": 0.78,
            "classification_reason": "Heuristic classified as deep-frozen storage (-22°C to -18°C).",
        }
    if any(w in low for w in ("vaccine", "pharma", "medicine", "insulin", "biologic", "serum", "blood")):
        return {
            "id": "custom_pharma",
            "name": raw.title(),
            "name_ml": raw,
            "category": "pharma",
            "min_temp_c": 2.0,
            "max_temp_c": 8.0,
            "ideal_temp_c": 5.0,
            "humidity_pct": 60,
            "shelf_life_ambient_hours": 4,
            "shelf_life_chilled_days": 90,
            "perishability": "critical",
            "storage_class": "chilled_dairy",
            "keywords": [],
            "is_custom": True,
            "confidence": 0.8,
            "classification_reason": "Heuristic classified as cold-chain pharma/biologics (2°C to 8°C).",
        }
    if any(w in low for w in ("sea", "marine", "catch", "fillet", "mussel", "clam", "oyster", "kallumakkaya", "octopus")):
        return {
            "id": "custom_seafood",
            "name": raw.title(),
            "name_ml": raw,
            "category": "fisheries",
            "min_temp_c": -1.0,
            "max_temp_c": 2.0,
            "ideal_temp_c": 0.5,
            "humidity_pct": 95,
            "shelf_life_ambient_hours": 6,
            "shelf_life_chilled_days": 4,
            "perishability": "critical",
            "storage_class": "chilled_seafood",
            "keywords": [],
            "is_custom": True,
            "confidence": 0.76,
            "classification_reason": "Heuristic classified as perishable seafood (-1°C to 2°C).",
        }
    if any(w in low for w in ("fruit", "berry", "grape", "apple", "orange", "papaya", "guava", "avocado", "rambutan", "mangosteen", "melon", "pazham")):
        return {
            "id": "custom_fruit",
            "name": raw.title(),
            "name_ml": raw,
            "category": "horticulture",
            "min_temp_c": 6.0,
            "max_temp_c": 12.0,
            "ideal_temp_c": 9.0,
            "humidity_pct": 88,
            "shelf_life_ambient_hours": 48,
            "shelf_life_chilled_days": 14,
            "perishability": "moderate",
            "storage_class": "cool_horticulture",
            "keywords": [],
            "is_custom": True,
            "confidence": 0.72,
            "classification_reason": "Heuristic classified as tropical/fresh fruit (6°C to 12°C).",
        }
    if any(w in low for w in ("seed", "dry", "grain", "nut", "cashew", "coffee", "tea", "cocoa", "chocolate", "copra", "coconut")):
        return {
            "id": "custom_dry_cool",
            "name": raw.title(),
            "name_ml": raw,
            "category": "spices",
            "min_temp_c": 10.0,
            "max_temp_c": 16.0,
            "ideal_temp_c": 13.0,
            "humidity_pct": 65,
            "shelf_life_ambient_hours": 168,
            "shelf_life_chilled_days": 120,
            "perishability": "low",
            "storage_class": "cool_horticulture",
            "keywords": [],
            "is_custom": True,
            "confidence": 0.7,
            "classification_reason": "Heuristic classified as cool dry storage (10°C to 16°C).",
        }
    if any(w in low for w in ("cream", "milk", "lassi", "kefir", "ghee", "cake", "pastry", "sweet", "payasam")):
        return {
            "id": "custom_dairy",
            "name": raw.title(),
            "name_ml": raw,
            "category": "dairy",
            "min_temp_c": 1.0,
            "max_temp_c": 5.0,
            "ideal_temp_c": 3.0,
            "humidity_pct": 85,
            "shelf_life_ambient_hours": 6,
            "shelf_life_chilled_days": 6,
            "perishability": "critical",
            "storage_class": "chilled_dairy",
            "keywords": [],
            "is_custom": True,
            "confidence": 0.74,
            "classification_reason": "Heuristic classified as chilled dairy/confectionery (1°C to 5°C).",
        }

    # Safe general chilled fallback
    return {
        "id": "custom_produce",
        "name": raw.title(),
        "name_ml": raw,
        "category": "horticulture",
        "min_temp_c": 2.0,
        "max_temp_c": 8.0,
        "ideal_temp_c": 5.0,
        "humidity_pct": 88,
        "shelf_life_ambient_hours": 24,
        "shelf_life_chilled_days": 10,
        "perishability": "high",
        "storage_class": "chilled_produce",
        "keywords": [],
        "is_custom": True,
        "confidence": 0.55,
        "classification_reason": f"Unlisted commodity '{raw}' assigned safe general chilled band (2°C to 8°C).",
    }
