"""FastAPI application entrypoint for FloodMind."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.core.config import get_settings

settings = get_settings()

app = FastAPI(
    title="FloodMind Python API",
    description="Automated flood detection, 4-day AI forecasting, and early warning API for Sri Lanka's main rivers (Firebase Firestore).",
    version="2.0.0",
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
