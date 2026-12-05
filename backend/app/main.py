"""FastAPI application entrypoint for FloodMind."""

import asyncio
from contextlib import asynccontextmanager
import os
import urllib.request

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.core.config import get_settings
from app.core.firebase import get_firestore_client
from app.repositories.firestore_repo import FirestoreRepository

settings = get_settings()


async def _ml_scheduler_loop() -> None:
    """Periodically check if a scheduled ML forecast is due in Asia/Colombo timezone."""
    while True:
        try:
            await asyncio.sleep(30)
            repo = FirestoreRepository(get_firestore_client())
            await asyncio.to_thread(repo.run_due_scheduled_forecast)
        except asyncio.CancelledError:
            break
        except Exception:
            await asyncio.sleep(30)


async def _render_keepalive_loop() -> None:
    """Keep Render Web Service awake by pinging RENDER_EXTERNAL_URL/api/health every 10 minutes."""
    external_url = os.getenv("RENDER_EXTERNAL_URL", "").strip().rstrip("/")
    if not external_url:
        return
    health_url = f"{external_url}/api/health"
    while True:
        try:
            await asyncio.sleep(600)
            await asyncio.to_thread(lambda: urllib.request.urlopen(health_url, timeout=15).read())
        except asyncio.CancelledError:
            break
        except Exception:
            await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ml_task = asyncio.create_task(_ml_scheduler_loop())
    keepalive_task = asyncio.create_task(_render_keepalive_loop())
    try:
        yield
    finally:
        for t in (ml_task, keepalive_task):
            t.cancel()
            try:
                await t
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title="FloodMind Python API",
    description="Automated flood detection, 4-day AI forecasting, and early warning API for Sri Lanka's main rivers (Firebase Firestore).",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/", tags=["Root"])
def root() -> dict:
    """Service metadata endpoint."""
    return {
        "service": "FloodMind Python Backend",
        "team": "Team Fable Four",
        "event": "DevFest AI Kasthiram 2026",
        "database": "Firebase Firestore",
        "docs": "/docs",
        "health": "/api/health",
    }
