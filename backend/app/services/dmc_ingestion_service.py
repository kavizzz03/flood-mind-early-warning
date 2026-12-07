"""Orchestrate DMC PDF fetching, extraction, Firestore ingestion, and ML forecasting."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.repositories.firestore_repo import FirestoreRepository
from app.services.dmc_pdf_extractor import extract_dmc_pdf
from app.services.dmc_scraper import download_report_pdf, fetch_latest_report_info

DMC_STATUS_COLLECTION = "dmc_ingestion_logs"
DMC_LATEST_DOC_ID = "latest"


def get_latest_dmc_ingestion_status(repo: FirestoreRepository) -> dict[str, Any] | None:
    """Return the most recent DMC ingestion run metadata from Firestore."""
    doc = repo.db.collection(DMC_STATUS_COLLECTION).document(DMC_LATEST_DOC_ID).get()
    if doc.exists:
        return doc.to_dict()
    return None


def run_dmc_ingestion(
    repo: FirestoreRepository,
    *,
    force: bool = False,
    run_predictions: bool = True,
) -> dict[str, Any]:
    """Fetch latest DMC PDF, extract 4-river readings, store in Firestore, and run ML forecast."""
    report_info = fetch_latest_report_info()
    pdf_bytes, sha256_hex, _ = download_report_pdf(report_info.pdf_url)

    previous = get_latest_dmc_ingestion_status(repo)
    if not force and previous and previous.get("pdf_sha256") == sha256_hex:
        return {
            "status": "skipped",
            "reason": "Latest DMC PDF has already been ingested.",
            "pdf_url": report_info.pdf_url,
            "pdf_filename": report_info.filename,
            "pdf_sha256": sha256_hex,
            "report_datetime": previous.get("report_datetime"),
            "ingested_counts": previous.get("ingested_counts", {}),
        }

    extraction = extract_dmc_pdf(pdf_bytes)
    ingested_counts: dict[str, int] = {"kelani": 0, "kalu": 0, "mahaweli": 0, "nilwala": 0}
    errors: list[str] = list(extraction.warnings)

    for river_key, readings in extraction.readings_by_river.items():
        for reading in readings:
            payload = {
                "station_id": reading.station_id,
                "water_level_m": reading.water_level_m,
                "rainfall_mm": reading.rainfall_mm,
                "status": reading.status,
                "recorded_at": reading.recorded_at,
            }
            try:
                repo.insert_water_level_log(payload)
                ingested_counts[river_key] += 1
            except Exception as exc:
                errors.append(f"{reading.station_name}: {exc}")

    ml_result: dict[str, Any] | None = None
    if run_predictions and sum(ingested_counts.values()) > 0:
        try:
            ml_result = repo.run_ml_forecast(river_key="all", trigger="dmc_ingest")
        except Exception as exc:
            errors.append(f"ML forecast error: {exc}")

    summary = {
        "status": "completed",
        "ingested_at": datetime.now(timezone.utc).isoformat(),
        "pdf_url": report_info.pdf_url,
        "pdf_filename": report_info.filename,
        "pdf_sha256": sha256_hex,
        "report_datetime": extraction.report_datetime,
        "ingested_counts": ingested_counts,
        "total_ingested": sum(ingested_counts.values()),
        "ml_forecast_triggered": ml_result is not None,
        "errors": errors,
    }

    repo.db.collection(DMC_STATUS_COLLECTION).document(DMC_LATEST_DOC_ID).set(summary)
    return summary
