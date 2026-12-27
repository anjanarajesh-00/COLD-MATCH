# Limitations & Future Scope

CoolMatch Kerala v2 is a clean rebuild intended for demonstration, prototyping, and academic/hackathon evaluation. Key known limitations:

1. **Synthetic Dataset**: All 20 facilities, 34 zones, operator identities, tariffs, certifications, and 30-day rolling capacities in `backend/app/db/seed.py` are synthetic demo data.
2. **Road Distance Approximation**: Distances use Haversine great-circle distance multiplied by a fixed `1.18×` Kerala road factor rather than live routing/traffic APIs (OSRM / Google Maps).
3. **Deterministic NL Parser & Assistant**: The parser and bilingual assistant are rule-based (EN, Malayalam script, Manglish) with zero external LLM calls. They are predictable, fast, offline-safe, and guaranteed not to leak operator contacts, though phrasing outside known patterns falls back gracefully.
4. **SQLite Single-Node Storage**: WAL mode with `BEGIN IMMEDIATE` provides safe atomic booking acceptance and concurrency for single-node deployments. Multi-region production scale would migrate to PostgreSQL with `SELECT ... FOR UPDATE`.
5. **Authentication Hardening**: Uses salted `scrypt` hashing and HMAC-SHA256 bearer tokens with a dev fallback secret (`COOLMATCH_SECRET_KEY`). Production deployments must set a strong random secret, HTTPS, refresh tokens, and rate limiting.
6. **Voice Input Browser Support**: Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) works best in Chromium-based browsers and gracefully falls back where unsupported.
7. **Live Map Tiles**: Leaflet map uses OpenStreetMap/CARTO basemap tiles; offline environments will still render markers and Rescue Match polylines over a light background.
