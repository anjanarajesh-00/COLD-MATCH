"""Pytest fixtures using an isolated temporary SQLite database (WAL mode)."""

from __future__ import annotations

import sys
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture()
def test_db_path(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    db_path = tmp_path / "test_coolmatch.db"
    monkeypatch.setenv("COOLMATCH_DB_PATH", str(db_path))
    monkeypatch.setenv("COOLMATCH_SECRET_KEY", "test-secret-key-for-pytest-only-123456")
    # Fast bcrypt rounds for tests (same bcrypt algorithm, cost 4 in CI)
    monkeypatch.setenv("COOLMATCH_BCRYPT_ROUNDS", "4")
    monkeypatch.setenv("COOLMATCH_RATE_LIMIT_ENABLED", "1")
    monkeypatch.setenv("COOLMATCH_DEV_EMAIL_PREVIEW", "1")
    from app.core.security import rate_limiter

    rate_limiter.reset()
    return db_path


@pytest.fixture()
def client(test_db_path: Path) -> Iterator[TestClient]:
    from app.db.seed import seed_db
    from app.main import create_app

    seed_db(test_db_path)
    app = create_app()
    with TestClient(app) as tc:
        yield tc


def auth_headers(client: TestClient, email: str, password: str = "demo") -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
