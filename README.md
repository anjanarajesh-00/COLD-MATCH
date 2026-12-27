# CoolMatch Kerala v2

Explainable cold-storage discovery, adaptive urgency matching, and multi-facility **Rescue Match** platform for Kerala's fisheries and horticulture supply chains.

## Architecture

- **Backend (`backend/`)**: FastAPI + Pydantic v2 + SQLite (WAL mode)
  - `app/core/config.py` & `security.py`: env-driven config, salted `scrypt` password hashing (`maxmem=64 MiB`), HMAC-SHA256 bearer tokens
  - `app/data/catalog.py`: 14 Kerala produce profiles, 22 towns across all 14 districts, custom commodity classifier
  - `app/db/database.py` & `seed.py`: WAL-mode SQLite with `BEGIN IMMEDIATE` atomic transactions; 20 synthetic facilities, 34 zones, 30 days rolling daily capacity
  - `app/services/matching.py`: ColdMatch Score (0–100) with full `ScoreBreakdown`, adaptive urgency weights, Emergency `0.9×` same-day penalty bonus, and greedy multi-facility **Rescue Match** splitter
  - `app/services/parser.py`: English, Malayalam script (`മലയാളം`), and Manglish NL parser
  - `app/services/chat.py`: Deterministic bilingual assistant with booking lookup and strict privacy protection
  - `app/routes/`: `health`, `catalog`, `matching`, `assistant`, `auth`, `bookings`, `facilities`
- **Frontend (`frontend/`)**: React 19 + Vite + Tailwind CSS v4 + Leaflet + Lucide icons
  - Smart EN/ML/Manglish search bar with Web Speech API voice input & live urgency weight preview
  - Expandable `ScoreBreakdown`, `RescueMatchCard`, interactive `KeralaMap` with dashed Rescue Match polylines
  - `BookingModal`, `BookingsPanel` (atomic accept/cancel, HTTP 409 conflict alerts, contact unlock on accept)
  - `OwnerConsole` with **14-day idle heatstrip** (`sm:grid-cols-14`) & bulk capacity editor
  - `ChatAssistant` slide-over drawer, `AuthModal`, `RankingModal`, EN/ML i18n

## Demo Accounts

All demo accounts share password **`demo`**:

| Email | Role | Purpose |
| --- | --- | --- |
| `farmer@coolmatch.in` | `farmer` | Search, Rescue Match, request bookings, inspect unlocked contacts |
| `owner@coolmatch.in` | `owner` | Operator Console, 14-day idle heatstrip, bulk capacity editor, atomic accept/reject |
| `dual@coolmatch.in` | `dual` | Both shipper and operator capabilities |

## ColdMatch Score (0–100)

| Urgency | Thermal Fit | Distance | Price | Reliability | Special Rule |
| --- | :---: | :---: | :---: | :---: | --- |
| Normal | 40% | 30% | 20% | 10% | — |
| High | 50% | 25% | 15% | 10% | — |
| Emergency | 60% | 20% | 10% | 10% | `0.9×` penalty multiplier on same-day-ready chambers |

## Privacy & Booking Semantics

- **Operator masking**: Operator name, phone, and email are masked across `/api/match`, `/api/availability-map`, and `/api/assistant/chat`. Direct contact details unlock **only** after a booking is accepted.
- **Pending bookings** do **not** lock capacity.
- **Acceptance** runs inside a SQLite `BEGIN IMMEDIATE` atomic transaction. Duplicate accepts or over-capacity accepts return **HTTP 409 Conflict**.
- **Cancelling an accepted booking** atomically restores daily chamber capacity.

## Quick Start

### Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
pytest -v
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev      # http://localhost:5173 (proxies /api -> :8000)
npm run build    # Production bundle (served automatically by FastAPI from frontend/dist)
```

On Windows, you can also run `./start.ps1` or `start.bat`.

## Testing Note

The pytest suite uses an isolated temporary SQLite WAL database (`tmp_path`), explicit short-lived connections (no shared cross-thread connection locks), and `COOLMATCH_SCRYPT_N=4096` so `test_demo_login_and_wrong_password` completes quickly without stalling.