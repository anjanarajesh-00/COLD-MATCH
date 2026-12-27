"""CoolMatch Kerala v2 FastAPI application entrypoint."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import AUTH_UI_DIST_DIR, FRONTEND_DIST_DIR, get_settings
from app.db.seed import seed_db
from app.routes import assistant, auth, bookings, catalog, facilities, health, matching


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite schema and idempotent seed data on startup."""
    seed_db()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Explainable cold-storage discovery, capacity matching, Rescue Match, and complete authentication API.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(catalog.router)
    app.include_router(matching.router)
    app.include_router(assistant.router)
    app.include_router(auth.router)
    app.include_router(bookings.router)
    app.include_router(facilities.router)

    # Serve standalone Auth UI at /auth when auth-ui/dist is built
    auth_dist: Path = AUTH_UI_DIST_DIR
    if auth_dist.is_dir() and (auth_dist / "index.html").is_file():
        auth_assets = auth_dist / "assets"
        if auth_assets.is_dir():
            app.mount("/auth/assets", StaticFiles(directory=str(auth_assets)), name="auth-assets")

        @app.get("/auth", include_in_schema=False)
        @app.get("/auth/{sub_path:path}", include_in_schema=False)
        def serve_auth_ui(sub_path: str = "") -> FileResponse:
            candidate = (auth_dist / sub_path).resolve()
            if sub_path and candidate.is_file() and str(candidate).startswith(str(auth_dist.resolve())):
                return FileResponse(str(candidate))
            return FileResponse(str(auth_dist / "index.html"))

    # Optionally serve built React frontend when frontend/dist exists
    dist_dir: Path = FRONTEND_DIST_DIR
    if dist_dir.is_dir() and (dist_dir / "index.html").is_file():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str) -> FileResponse:
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API endpoint not found.")
            candidate = (dist_dir / full_path).resolve()
            if full_path and candidate.is_file() and str(candidate).startswith(str(dist_dir.resolve())):
                return FileResponse(str(candidate))
            return FileResponse(str(dist_dir / "index.html"))

    return app


app = create_app()
