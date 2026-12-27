"""Idempotent seed data: 3 demo accounts, 20 facilities, 34 zones, 30 days of rolling capacity."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from app.core.security import hash_password
from app.db.database import atomic_transaction, get_db, init_db

# 20 facilities across all 14 districts of Kerala with 34 total chambers/zones.
# Capacities are deliberately sized so:
#   - Standard 5t fish query in Alappuzha returns strong single-chamber matches.
#   - Urgent 50t fish query in Alappuzha exceeds every single chilled seafood chamber,
#     triggering multi-facility Rescue Match with dashed polylines across nearby hubs.
FACILITY_SEED: list[dict[str, Any]] = [
    {
        "code": "CM-ALP-01",
        "owner_email": "owner@coolmatch.in",
        "name": "Punnamada Harbor Chill Hub",
        "district": "Alappuzha",
        "town": "Alappuzha",
        "address": "Fishing Harbour Road, Thumpoly, Alappuzha 688008",
        "lat": 9.5124,
        "lng": 76.3228,
        "operator_name": "Ramesh Nair",
        "operator_phone": "+91 98470 21401",
        "operator_email": "ramesh.nair@punnamadachill.in",
        "reliability_score": 0.96,
        "rating": 4.8,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,HACCP,MPEDA",
        "zones": [
            {"code": "Z-ALP-01A", "name": "Marine Chill Bay A", "storage_class": "chilled_seafood", "min_temp_c": -1.5, "max_temp_c": 2.5, "humidity_pct": 95, "cap": 18.0, "rate": 420, "same_day": 1},
            {"code": "Z-ALP-01B", "name": "Blast Freeze Cell B", "storage_class": "frozen", "min_temp_c": -23.0, "max_temp_c": -18.0, "humidity_pct": 88, "cap": 16.0, "rate": 610, "same_day": 1},
        ],
    },
    {
        "code": "CM-ALP-02",
        "owner_email": "owner@coolmatch.in",
        "name": "Cherthala Coastal Cold Park",
        "district": "Alappuzha",
        "town": "Cherthala",
        "address": "NH-66 Industrial Estate, Cherthala 688524",
        "lat": 9.6712,
        "lng": 76.3291,
        "operator_name": "Sujatha Menon",
        "operator_phone": "+91 98470 21402",
        "operator_email": "sujatha@cherthalacold.in",
        "reliability_score": 0.93,
        "rating": 4.6,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,MPEDA",
        "zones": [
            {"code": "Z-ALP-02A", "name": "Seafood Ice-Hold 1", "storage_class": "chilled_seafood", "min_temp_c": -1.0, "max_temp_c": 2.0, "humidity_pct": 94, "cap": 16.0, "rate": 390, "same_day": 1},
            {"code": "Z-ALP-02B", "name": "Produce Cool Room 2", "storage_class": "chilled_produce", "min_temp_c": 2.0, "max_temp_c": 7.0, "humidity_pct": 91, "cap": 20.0, "rate": 310, "same_day": 1},
        ],
    },
    {
        "code": "CM-ALP-03",
        "owner_email": "dual@coolmatch.in",
        "name": "Kayamkulam FreshLock Vault",
        "district": "Alappuzha",
        "town": "Kayamkulam",
        "address": "KSEB Junction, Kayamkulam 690502",
        "lat": 9.1815,
        "lng": 76.4980,
        "operator_name": "Arun Varma",
        "operator_phone": "+91 98470 21403",
        "operator_email": "arun@freshlockkerala.in",
        "reliability_score": 0.89,
        "rating": 4.4,
        "backup_power": 1,
        "has_dock_leveler": 0,
        "certifications": "FSSAI",
        "zones": [
            {"code": "Z-ALP-03A", "name": "Fish Chiller Vault", "storage_class": "chilled_seafood", "min_temp_c": -1.0, "max_temp_c": 3.0, "humidity_pct": 93, "cap": 14.0, "rate": 360, "same_day": 1},
        ],
    },
    {
        "code": "CM-EKM-01",
        "owner_email": "owner@coolmatch.in",
        "name": "Willingdon Island ReefHub",
        "district": "Ernakulam",
        "town": "Kochi",
        "address": "Port Trust Cargo Zone, Willingdon Island, Kochi 682003",
        "lat": 9.9566,
        "lng": 76.2654,
        "operator_name": "Joseph Mathew",
        "operator_phone": "+91 98470 21404",
        "operator_email": "joseph@reefhubkochi.in",
        "reliability_score": 0.98,
        "rating": 4.9,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,HACCP,EU-Export,MPEDA",
        "zones": [
            {"code": "Z-EKM-01A", "name": "Export Seafood Bay", "storage_class": "chilled_seafood", "min_temp_c": -2.0, "max_temp_c": 2.0, "humidity_pct": 96, "cap": 24.0, "rate": 490, "same_day": 1},
            {"code": "Z-EKM-01B", "name": "Deep Freeze Block 1", "storage_class": "frozen", "min_temp_c": -25.0, "max_temp_c": -18.0, "humidity_pct": 85, "cap": 30.0, "rate": 640, "same_day": 1},
        ],
    },
    {
        "code": "CM-EKM-02",
        "owner_email": "dual@coolmatch.in",
        "name": "Aluva AgriChill Logistics",
        "district": "Ernakulam",
        "town": "Aluva",
        "address": "Edayar Industrial Area, Aluva 683502",
        "lat": 10.0951,
        "lng": 76.3422,
        "operator_name": "Fathima Beevi",
        "operator_phone": "+91 98470 21405",
        "operator_email": "fathima@aluvaagrichill.in",
        "reliability_score": 0.94,
        "rating": 4.6,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,ISO-22000",
        "zones": [
            {"code": "Z-EKM-02A", "name": "Dairy & Veggie Suite", "storage_class": "chilled_dairy", "min_temp_c": 1.0, "max_temp_c": 5.0, "humidity_pct": 88, "cap": 22.0, "rate": 380, "same_day": 1},
            {"code": "Z-EKM-02B", "name": "Horticulture Cool Chamber", "storage_class": "cool_horticulture", "min_temp_c": 8.0, "max_temp_c": 15.0, "humidity_pct": 86, "cap": 28.0, "rate": 290, "same_day": 1},
        ],
    },
    {
        "code": "CM-EKM-03",
        "owner_email": "dual@coolmatch.in",
        "name": "Vazhakulam GreenPack Cold",
        "district": "Ernakulam",
        "town": "Perumbavoor",
        "address": "MC Road Corridor, Perumbavoor 683542",
        "lat": 10.1120,
        "lng": 76.4810,
        "operator_name": "Binu George",
        "operator_phone": "+91 98470 21406",
        "operator_email": "binu@greenpack.in",
        "reliability_score": 0.90,
        "rating": 4.4,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,GAP",
        "zones": [
            {"code": "Z-EKM-03A", "name": "Pineapple & Fruit Room", "storage_class": "cool_horticulture", "min_temp_c": 7.0, "max_temp_c": 14.0, "humidity_pct": 88, "cap": 26.0, "rate": 270, "same_day": 1},
        ],
    },
    {
        "code": "CM-KLM-01",
        "owner_email": "owner@coolmatch.in",
        "name": "Neendakara CatchGuard Cold",
        "district": "Kollam",
        "town": "Neendakara",
        "address": "Harbour Jetty Lane, Neendakara, Kollam 691582",
        "lat": 8.9422,
        "lng": 76.5441,
        "operator_name": "Suresh Kumar",
        "operator_phone": "+91 98470 21407",
        "operator_email": "suresh@catchguard.in",
        "reliability_score": 0.95,
        "rating": 4.7,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,MPEDA,HACCP",
        "zones": [
            {"code": "Z-KLM-01A", "name": "Harbour Chiller 1", "storage_class": "chilled_seafood", "min_temp_c": -1.5, "max_temp_c": 2.0, "humidity_pct": 95, "cap": 20.0, "rate": 405, "same_day": 1},
            {"code": "Z-KLM-01B", "name": "IQF Freeze Tunnel", "storage_class": "frozen", "min_temp_c": -24.0, "max_temp_c": -18.0, "humidity_pct": 86, "cap": 18.0, "rate": 595, "same_day": 1},
        ],
    },
    {
        "code": "CM-KLM-02",
        "owner_email": "dual@coolmatch.in",
        "name": "Ashtamudi Cold & Spice",
        "district": "Kollam",
        "town": "Kollam",
        "address": "Chinnakada Logistics Park, Kollam 691001",
        "lat": 8.8878,
        "lng": 76.6225,
        "operator_name": "Meera Pillai",
        "operator_phone": "+91 98470 21408",
        "operator_email": "meera@ashtamudicold.in",
        "reliability_score": 0.88,
        "rating": 4.3,
        "backup_power": 1,
        "has_dock_leveler": 0,
        "certifications": "FSSAI",
        "zones": [
            {"code": "Z-KLM-02A", "name": "Spices & Produce Bay", "storage_class": "cool_horticulture", "min_temp_c": 9.0, "max_temp_c": 16.0, "humidity_pct": 64, "cap": 24.0, "rate": 250, "same_day": 1},
        ],
    },
    {
        "code": "CM-KTM-01",
        "owner_email": "dual@coolmatch.in",
        "name": "Vembanad Agri Store",
        "district": "Kottayam",
        "town": "Kottayam",
        "address": "Kanjikuzhy Bypass, Kottayam 686004",
        "lat": 9.5855,
        "lng": 76.5408,
        "operator_name": "Thomas Kurian",
        "operator_phone": "+91 98470 21409",
        "operator_email": "thomas@vembanadagri.in",
        "reliability_score": 0.91,
        "rating": 4.5,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,ISO-22000",
        "zones": [
            {"code": "Z-KTM-01A", "name": "Dairy Chiller", "storage_class": "chilled_dairy", "min_temp_c": 1.0, "max_temp_c": 4.5, "humidity_pct": 85, "cap": 15.0, "rate": 350, "same_day": 1},
            {"code": "Z-KTM-01B", "name": "Nendran Ripening Vault", "storage_class": "cool_horticulture", "min_temp_c": 11.0, "max_temp_c": 15.0, "humidity_pct": 90, "cap": 20.0, "rate": 265, "same_day": 1},
        ],
    },
    {
        "code": "CM-PTA-01",
        "owner_email": "dual@coolmatch.in",
        "name": "Pamba Valley Cold Depot",
        "district": "Pathanamthitta",
        "town": "Pathanamthitta",
        "address": "Ring Road Yard, Pathanamthitta 689645",
        "lat": 9.2720,
        "lng": 76.7810,
        "operator_name": "Anitha Rajan",
        "operator_phone": "+91 98470 21410",
        "operator_email": "anitha@pambacold.in",
        "reliability_score": 0.86,
        "rating": 4.2,
        "backup_power": 0,
        "has_dock_leveler": 0,
        "certifications": "FSSAI",
        "zones": [
            {"code": "Z-PTA-01A", "name": "Fresh Greens Room", "storage_class": "chilled_produce", "min_temp_c": 2.0, "max_temp_c": 6.5, "humidity_pct": 92, "cap": 12.0, "rate": 295, "same_day": 1},
        ],
    },
    {
        "code": "CM-TVM-01",
        "owner_email": "owner@coolmatch.in",
        "name": "Vizhinjam Maritime Cold",
        "district": "Thiruvananthapuram",
        "town": "Vizhinjam",
        "address": "Breakwater Port Road, Vizhinjam 695521",
        "lat": 8.3890,
        "lng": 76.9890,
        "operator_name": "Rajanathan Pillai",
        "operator_phone": "+91 98470 21411",
        "operator_email": "rajan@vizhinjamcold.in",
        "reliability_score": 0.96,
        "rating": 4.8,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,MPEDA,HACCP",
        "zones": [
            {"code": "Z-TVM-01A", "name": "Deep-Sea Catch Chill", "storage_class": "chilled_seafood", "min_temp_c": -1.5, "max_temp_c": 2.0, "humidity_pct": 95, "cap": 22.0, "rate": 430, "same_day": 1},
            {"code": "Z-TVM-01B", "name": "Export Tuna Freeze", "storage_class": "frozen", "min_temp_c": -24.0, "max_temp_c": -18.0, "humidity_pct": 88, "cap": 24.0, "rate": 620, "same_day": 1},
        ],
    },
    {
        "code": "CM-TVM-02",
        "owner_email": "dual@coolmatch.in",
        "name": "Kazhakootam SmartChill",
        "district": "Thiruvananthapuram",
        "town": "Thiruvananthapuram",
        "address": "Technopark Phase II Bypass, TVM 695581",
        "lat": 8.5562,
        "lng": 76.8810,
        "operator_name": "Lakshmi S",
        "operator_phone": "+91 98470 21412",
        "operator_email": "lakshmi@smartchilltvm.in",
        "reliability_score": 0.93,
        "rating": 4.6,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,ISO-22000",
        "zones": [
            {"code": "Z-TVM-02A", "name": "Dairy & Flower Suite", "storage_class": "chilled_dairy", "min_temp_c": 1.5, "max_temp_c": 5.0, "humidity_pct": 90, "cap": 16.0, "rate": 365, "same_day": 1},
            {"code": "Z-TVM-02B", "name": "Multi-Crop Cool Bay", "storage_class": "cool_horticulture", "min_temp_c": 8.0, "max_temp_c": 14.0, "humidity_pct": 86, "cap": 18.0, "rate": 285, "same_day": 0},
        ],
    },
    {
        "code": "CM-IDK-01",
        "owner_email": "dual@coolmatch.in",
        "name": "HighRange Spice & Veg Vault",
        "district": "Idukki",
        "town": "Munnar",
        "address": "Kochi-Dhanushkodi Highway, Munnar 685612",
        "lat": 10.0810,
        "lng": 77.0640,
        "operator_name": "Manoj Jacob",
        "operator_phone": "+91 98470 21413",
        "operator_email": "manoj@highrangevault.in",
        "reliability_score": 0.92,
        "rating": 4.5,
        "backup_power": 1,
        "has_dock_leveler": 0,
        "certifications": "FSSAI,SpicesBoard",
        "zones": [
            {"code": "Z-IDK-01A", "name": "Cool Hill Veggies", "storage_class": "chilled_produce", "min_temp_c": 2.0, "max_temp_c": 6.0, "humidity_pct": 92, "cap": 16.0, "rate": 275, "same_day": 1},
            {"code": "Z-IDK-01B", "name": "Cardamom Low-RH Vault", "storage_class": "cool_horticulture", "min_temp_c": 10.0, "max_temp_c": 16.0, "humidity_pct": 60, "cap": 18.0, "rate": 320, "same_day": 1},
        ],
    },
    {
        "code": "CM-TSR-01",
        "owner_email": "owner@coolmatch.in",
        "name": "Central Kerala ColdHub",
        "district": "Thrissur",
        "town": "Thrissur",
        "address": "Mannuthy NH-544 Corridor, Thrissur 680651",
        "lat": 10.5332,
        "lng": 76.2610,
        "operator_name": "Gopakumar V",
        "operator_phone": "+91 98470 21414",
        "operator_email": "gopakumar@centralcoldhub.in",
        "reliability_score": 0.94,
        "rating": 4.6,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,ISO-22000",
        "zones": [
            {"code": "Z-TSR-01A", "name": "Chilled Produce Hall", "storage_class": "chilled_produce", "min_temp_c": 1.5, "max_temp_c": 5.5, "humidity_pct": 91, "cap": 20.0, "rate": 320, "same_day": 1},
            {"code": "Z-TSR-01B", "name": "Banana & Mango Room", "storage_class": "cool_horticulture", "min_temp_c": 10.0, "max_temp_c": 15.0, "humidity_pct": 89, "cap": 24.0, "rate": 255, "same_day": 1},
        ],
    },
    {
        "code": "CM-TSR-02",
        "owner_email": "dual@coolmatch.in",
        "name": "Chalakudy River Cold Chain",
        "district": "Thrissur",
        "town": "Chalakudy",
        "address": "Koratty Industrial Zone, Chalakudy 680308",
        "lat": 10.2990,
        "lng": 76.3410,
        "operator_name": "Deepa Paul",
        "operator_phone": "+91 98470 21415",
        "operator_email": "deepa@chalakudycold.in",
        "reliability_score": 0.90,
        "rating": 4.4,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI",
        "zones": [
            {"code": "Z-TSR-02A", "name": "Chilled Dairy & Meat", "storage_class": "chilled_seafood", "min_temp_c": -1.0, "max_temp_c": 3.0, "humidity_pct": 89, "cap": 15.0, "rate": 395, "same_day": 1},
        ],
    },
    {
        "code": "CM-PKD-01",
        "owner_email": "dual@coolmatch.in",
        "name": "Kanjikode Mega Agro Cold",
        "district": "Palakkad",
        "town": "Palakkad",
        "address": "KINFRA Park, Kanjikode, Palakkad 678621",
        "lat": 10.7892,
        "lng": 76.7420,
        "operator_name": "Haridas K",
        "operator_phone": "+91 98470 21416",
        "operator_email": "haridas@kanjikodecold.in",
        "reliability_score": 0.92,
        "rating": 4.5,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,ISO-22000",
        "zones": [
            {"code": "Z-PKD-01A", "name": "Vegetable Bulk Chiller", "storage_class": "chilled_produce", "min_temp_c": 2.0, "max_temp_c": 6.5, "humidity_pct": 92, "cap": 28.0, "rate": 265, "same_day": 1},
            {"code": "Z-PKD-01B", "name": "Frozen Goods Chamber", "storage_class": "frozen", "min_temp_c": -22.0, "max_temp_c": -18.0, "humidity_pct": 84, "cap": 20.0, "rate": 560, "same_day": 0},
        ],
    },
    {
        "code": "CM-MLP-01",
        "owner_email": "dual@coolmatch.in",
        "name": "Malabar FreshGrid Cold",
        "district": "Malappuram",
        "town": "Malappuram",
        "address": "Kakkanchery Food Park, Malappuram 673634",
        "lat": 11.1510,
        "lng": 75.8930,
        "operator_name": "Noufal P",
        "operator_phone": "+91 98470 21417",
        "operator_email": "noufal@freshgridmalabar.in",
        "reliability_score": 0.91,
        "rating": 4.5,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,HACCP",
        "zones": [
            {"code": "Z-MLP-01A", "name": "Poultry & Dairy Bay", "storage_class": "chilled_dairy", "min_temp_c": 0.5, "max_temp_c": 4.0, "humidity_pct": 88, "cap": 18.0, "rate": 360, "same_day": 1},
            {"code": "Z-MLP-01B", "name": "Mango & Banana Suite", "storage_class": "cool_horticulture", "min_temp_c": 10.0, "max_temp_c": 14.5, "humidity_pct": 89, "cap": 19.0, "rate": 260, "same_day": 1},
        ],
    },
    {
        "code": "CM-KZD-01",
        "owner_email": "owner@coolmatch.in",
        "name": "Beypore Coastal Reefers",
        "district": "Kozhikode",
        "town": "Kozhikode",
        "address": "Beypore Fishing Harbour, Kozhikode 673015",
        "lat": 11.1670,
        "lng": 75.8050,
        "operator_name": "Abdulla Kutty",
        "operator_phone": "+91 98470 21418",
        "operator_email": "abdulla@beyporereefers.in",
        "reliability_score": 0.95,
        "rating": 4.7,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,MPEDA,HACCP",
        "zones": [
            {"code": "Z-KZD-01A", "name": "Marine Catch Chill A", "storage_class": "chilled_seafood", "min_temp_c": -1.5, "max_temp_c": 2.0, "humidity_pct": 95, "cap": 21.0, "rate": 410, "same_day": 1},
            {"code": "Z-KZD-01B", "name": "Blast Freeze Vault B", "storage_class": "frozen", "min_temp_c": -24.0, "max_temp_c": -18.0, "humidity_pct": 87, "cap": 22.0, "rate": 605, "same_day": 1},
        ],
    },
    {
        "code": "CM-WYD-01",
        "owner_email": "dual@coolmatch.in",
        "name": "Wayanad MistCool Co-op",
        "district": "Wayanad",
        "town": "Kalpetta",
        "address": "NH-766 Agri Yard, Kalpetta 673121",
        "lat": 11.6152,
        "lng": 76.0888,
        "operator_name": "Sindhu M",
        "operator_phone": "+91 98470 21419",
        "operator_email": "sindhu@mistcoolwayanad.in",
        "reliability_score": 0.89,
        "rating": 4.4,
        "backup_power": 1,
        "has_dock_leveler": 0,
        "certifications": "FSSAI,Organic",
        "zones": [
            {"code": "Z-WYD-01A", "name": "Organic Veg & Flower Bay", "storage_class": "chilled_produce", "min_temp_c": 2.0, "max_temp_c": 6.0, "humidity_pct": 92, "cap": 15.0, "rate": 280, "same_day": 1},
            {"code": "Z-WYD-01B", "name": "Pepper & Coffee Coolroom", "storage_class": "cool_horticulture", "min_temp_c": 10.0, "max_temp_c": 16.0, "humidity_pct": 63, "cap": 20.0, "rate": 240, "same_day": 1},
        ],
    },
    {
        "code": "CM-KNR-01",
        "owner_email": "dual@coolmatch.in",
        "name": "Azhikkal North Sea Cold",
        "district": "Kannur",
        "town": "Kannur",
        "address": "Azhikkal Port Approach Rd, Kannur 670009",
        "lat": 11.9420,
        "lng": 75.3180,
        "operator_name": "Prakashan C",
        "operator_phone": "+91 98470 21420",
        "operator_email": "prakash@northseacold.in",
        "reliability_score": 0.90,
        "rating": 4.4,
        "backup_power": 1,
        "has_dock_leveler": 1,
        "certifications": "FSSAI,MPEDA",
        "zones": [
            {"code": "Z-KNR-01A", "name": "Coastal Seafood Chill", "storage_class": "chilled_seafood", "min_temp_c": -1.0, "max_temp_c": 2.5, "humidity_pct": 94, "cap": 16.0, "rate": 385, "same_day": 1},
        ],
    },
]


def seed_db(db_path: Path | None = None, *, base_date: date | None = None) -> None:
    """Initialize schema and seed demo users, 20 facilities, 34 zones, and 30 days of capacity."""
    init_db(db_path)
    today = base_date or date.today()
    now_iso = datetime.now(timezone.utc).isoformat()

    with get_db(db_path) as conn:
        existing_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if existing_users > 0:
            # Ensure rolling 30-day window has rows for all zones without overwriting existing bookings
            _ensure_rolling_capacity(conn, today)
            return

        demo_pw_hash = hash_password("demo")
        demo_users = [
            ("usr-demo-farmer", "farmer@coolmatch.in", demo_pw_hash, "Kavya Krishnan", "+91 94460 11223", "farmer", "Alappuzha"),
            ("usr-demo-owner", "owner@coolmatch.in", demo_pw_hash, "Ramesh Nair", "+91 98470 21401", "owner", "Alappuzha"),
            ("usr-demo-dual", "dual@coolmatch.in", demo_pw_hash, "Arun Varma", "+91 98470 21403", "dual", "Ernakulam"),
        ]

        with atomic_transaction(conn):
            user_ids: dict[str, int] = {}
            for uid_str, email, pw_hash, name, phone, role, district in demo_users:
                cur = conn.execute(
                    """
                    INSERT INTO users (user_id, full_name, name, email, password_hash, phone, role, district, is_verified, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                    """,
                    (uid_str, name, name, email, pw_hash, phone, role, district, now_iso, now_iso),
                )
                user_ids[email] = int(cur.lastrowid)

            zone_lookup: dict[str, tuple[int, int, float]] = {}
            for f_idx, fac in enumerate(FACILITY_SEED):
                cur = conn.execute(
                    """
                    INSERT INTO facilities (
                        code, owner_id, name, district, town, address, lat, lng,
                        operator_name, operator_phone, operator_email,
                        reliability_score, rating, backup_power, has_dock_leveler,
                        certifications, operating_hours, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '24x7', ?)
                    """,
                    (
                        fac["code"],
                        user_ids[fac["owner_email"]],
                        fac["name"],
                        fac["district"],
                        fac["town"],
                        fac["address"],
                        fac["lat"],
                        fac["lng"],
                        fac["operator_name"],
                        fac["operator_phone"],
                        fac["operator_email"],
                        fac["reliability_score"],
                        fac["rating"],
                        fac["backup_power"],
                        fac["has_dock_leveler"],
                        fac["certifications"],
                        now_iso,
                    ),
                )
                fac_id = int(cur.lastrowid)

                for z_idx, z in enumerate(fac["zones"]):
                    z_cur = conn.execute(
                        """
                        INSERT INTO zones (
                            facility_id, code, name, storage_class,
                            min_temp_c, max_temp_c, humidity_pct,
                            total_capacity_tonnes, rate_per_tonne_day_inr, same_day_ready
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            fac_id,
                            z["code"],
                            z["name"],
                            z["storage_class"],
                            z["min_temp_c"],
                            z["max_temp_c"],
                            z["humidity_pct"],
                            z["cap"],
                            z["rate"],
                            z["same_day"],
                        ),
                    )
                    zone_id = int(z_cur.lastrowid)
                    zone_lookup[z["code"]] = (fac_id, zone_id, float(z["rate"]))

                    # Seed 30 rolling days with realistic slight utilization variation
                    for d_offset in range(30):
                        day_str = (today + timedelta(days=d_offset)).isoformat()
                        total = float(z["cap"])
                        # Keep deterministic varied availability (65%–95% free) for rich 14-day heatstrip
                        wave = ((f_idx * 7 + z_idx * 13 + d_offset * 3) % 7) * 0.045
                        avail = round(max(total * 0.55, total * (0.94 - wave)), 2)
                        conn.execute(
                            """
                            INSERT INTO daily_capacity (zone_id, date, total_tonnes, available_tonnes)
                            VALUES (?, ?, ?, ?)
                            """,
                            (zone_id, day_str, total, avail),
                        )

            # Seed 2 starter bookings for realistic demo UX (pending + accepted)
            farmer_id = user_ids["farmer@coolmatch.in"]
            fac1_id, z1_id, z1_rate = zone_lookup["Z-ALP-01A"]
            fac2_id, z2_id, z2_rate = zone_lookup["Z-ALP-02B"]
            conn.execute(
                """
                INSERT INTO bookings (
                    booking_ref, farmer_id, facility_id, zone_id,
                    commodity, commodity_label, quantity_tonnes, start_date, duration_days,
                    urgency, status, estimated_cost_inr, match_score, notes,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)
                """,
                (
                    "CM-DEMO-1001",
                    farmer_id,
                    fac1_id,
                    z1_id,
                    "fish",
                    "Fresh Fish",
                    3.0,
                    (today + timedelta(days=1)).isoformat(),
                    2,
                    "high",
                    round(3.0 * 2 * z1_rate, 2),
                    92.4,
                    "Morning catch from Thumpoly landing centre.",
                    now_iso,
                    now_iso,
                ),
            )
            conn.execute(
                """
                INSERT INTO bookings (
                    booking_ref, farmer_id, facility_id, zone_id,
                    commodity, commodity_label, quantity_tonnes, start_date, duration_days,
                    urgency, status, estimated_cost_inr, match_score, notes,
                    created_at, updated_at, accepted_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'accepted', ?, ?, ?, ?, ?, ?)
                """,
                (
                    "CM-DEMO-1002",
                    farmer_id,
                    fac2_id,
                    z2_id,
                    "vegetables",
                    "Leafy & Fresh Vegetables",
                    4.0,
                    today.isoformat(),
                    3,
                    "normal",
                    round(4.0 * 3 * z2_rate, 2),
                    88.1,
                    "Harvest crates pre-cooled before dispatch.",
                    now_iso,
                    now_iso,
                    now_iso,
                ),
            )


def _ensure_rolling_capacity(conn: Any, today: date) -> None:
    zones = conn.execute("SELECT id, total_capacity_tonnes FROM zones").fetchall()
    with atomic_transaction(conn):
        for z in zones:
            for d_offset in range(30):
                day_str = (today + timedelta(days=d_offset)).isoformat()
                conn.execute(
                    """
                    INSERT OR IGNORE INTO daily_capacity (zone_id, date, total_tonnes, available_tonnes)
                    VALUES (?, ?, ?, ?)
                    """,
                    (z["id"], day_str, float(z["total_capacity_tonnes"]), float(z["total_capacity_tonnes"])),
                )
