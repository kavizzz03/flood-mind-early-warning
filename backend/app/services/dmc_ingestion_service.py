"""Orchestrate DMC PDF fetching, extraction, Firestore ingestion, and ML forecasting."""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import tempfile
from typing import Any

from app.repositories.firestore_repo import FirestoreRepository
from app.services.dmc_pdf_extractor import extract_dmc_pdf
from app.services.dmc_scraper import download_report_pdf, fetch_latest_report_info

DMC_STATUS_COLLECTION = "dmc_ingestion_logs"
DMC_LATEST_DOC_ID = "latest"


def _local_status_path() -> Path:
    return Path(__file__).resolve().parents[3] / "database" / "dmc_ingestion_status.json"


def _load_local_status() -> dict[str, Any] | None:
    p = _local_status_path()
    if not p.exists():
        return None
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def _save_local_status(summary: dict[str, Any]) -> None:
    try:
        p = _local_status_path()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception:
        pass


def get_latest_db_water_levels(repo: FirestoreRepository) -> dict[str, Any]:
    """Read the latest water level & rainfall record per station from the DB (with 429-safe repo fallback)."""
    if not hasattr(repo, "_get_collection"):
        return {"last_db_updated_at": None, "db_counts_by_river": {}, "latest_db_readings": []}
    try:
        stations = repo._get_collection("stations")
        logs = repo._get_collection("water_level_logs")
    except Exception:
        return {"last_db_updated_at": None, "db_counts_by_river": {}, "latest_db_readings": []}

    if not isinstance(stations, list) or not isinstance(logs, list):
        return {"last_db_updated_at": None, "db_counts_by_river": {}, "latest_db_readings": []}

    latest_by_station: dict[int, dict[str, Any]] = {}
    for row in logs:
        if not isinstance(row, dict):
            continue
        try:
            sid = int(row.get("station_id", 0))
        except Exception:
            continue
        prev = latest_by_station.get(sid)
        if prev is None or str(row.get("recorded_at", "")) > str(prev.get("recorded_at", "")):
            latest_by_station[sid] = row

    readings: list[dict[str, Any]] = []
    db_counts: dict[str, int] = {"kelani": 0, "kalu": 0, "mahaweli": 0, "nilwala": 0}
    last_db_updated_at = ""

    sorted_stations = sorted(
        [s for s in stations if isinstance(s, dict)],
        key=lambda s: int(s.get("id", 0)),
    )
    for st in sorted_stations:
        sid = int(st.get("id", 0))
        rk = str(st.get("river_key") or "kelani").lower()
        latest = latest_by_station.get(sid)
        recorded_at = str(latest.get("recorded_at") or "") if latest else ""
        if recorded_at and recorded_at > last_db_updated_at:
            last_db_updated_at = recorded_at
        if latest and rk in db_counts:
            db_counts[rk] += 1
        readings.append(
            {
                "station_id": sid,
                "station_name": str(st.get("name") or f"Station {sid}"),
                "river_key": rk,
                "unit": "ft" if sid == 1 else "m",
                "water_level": round(float(latest.get("scaled_depth_meters", 0)), 2) if latest else None,
                "rainfall_mm": round(float(latest.get("rainfall") or 0), 2) if latest else 0.0,
                "alert_status": str(latest.get("alert_status") or "NORMAL") if latest else "NO DATA",
                "alert_flood_m": st.get("alert_flood_m"),
                "minor_flood_m": st.get("minor_flood_m"),
                "major_flood_m": st.get("major_flood_m"),
                "recorded_at": recorded_at,
            }
        )

    return {
        "last_db_updated_at": last_db_updated_at or None,
        "db_counts_by_river": db_counts,
        "latest_db_readings": readings,
    }


def get_latest_dmc_ingestion_status(repo: FirestoreRepository) -> dict[str, Any] | None:
    """Return the most recent DMC ingestion run metadata, with local fallback on Firestore 429 quota errors."""
    try:
        doc = repo.db.collection(DMC_STATUS_COLLECTION).document(DMC_LATEST_DOC_ID).get()
        if doc.exists:
            data = doc.to_dict()
            if isinstance(data, dict):
                _save_local_status(data)
                return data
            return data
        return None
    except Exception:
        return _load_local_status()


def run_dmc_ingestion(
    repo: FirestoreRepository,
    *,
    force: bool = False,
    run_predictions: bool = True,
) -> dict[str, Any]:
    """Fetch latest DMC PDF, extract 4-river readings, store in Firestore, delete temp PDF, and run ML forecast."""
    report_info = fetch_latest_report_info()
    tmp_dir = Path(tempfile.mkdtemp(prefix="floodmind_dmc_"))
    saved_pdf_path: Path | None = None
    pdf_deleted = False

    try:
        pdf_bytes, sha256_hex, saved_pdf_path = download_report_pdf(
            report_info.pdf_url,
            dest_dir=tmp_dir,
            filename=report_info.filename,
        )

        previous = get_latest_dmc_ingestion_status(repo)
        if not force and previous and previous.get("pdf_sha256") == sha256_hex:
            db_snapshot = get_latest_db_water_levels(repo)
            return {
                "status": "skipped",
                "reason": "Latest DMC PDF has already been ingested.",
                "pdf_url": report_info.pdf_url,
                "pdf_filename": report_info.filename,
                "pdf_sha256": sha256_hex,
                "pdf_deleted_after_ingest": True,
                "report_datetime": previous.get("report_datetime"),
                "ingested_at": previous.get("ingested_at"),
                "ingested_counts": previous.get("ingested_counts", {}),
                "total_ingested": previous.get("total_ingested", sum(previous.get("ingested_counts", {}).values())),
                **db_snapshot,
            }

        extraction = extract_dmc_pdf(pdf_bytes)
        ingested_counts: dict[str, int] = {"kelani": 0, "kalu": 0, "mahaweli": 0, "nilwala": 0}
        ingested_readings: list[dict[str, Any]] = []
        errors: list[str] = list(extraction.warnings)

        for river_key, readings in extraction.readings_by_river.items():
            for reading in readings:
                status_upper = (reading.status or "NORMAL").strip().upper()
                if "MAJOR" in status_upper:
                    alert_status = "MAJOR FLOOD"
                elif "MINOR" in status_upper:
                    alert_status = "MINOR FLOOD"
                elif "ALERT" in status_upper:
                    alert_status = "ALERT"
                else:
                    alert_status = "NORMAL"

                payload = {
                    "station_id": reading.station_id,
                    "raw_sensor_cm": reading.water_level_m,
                    "scaled_depth_meters": reading.water_level_m,
                    "rainfall": reading.rainfall_mm,
                    "alert_status": alert_status,
                    "water_level_m": reading.water_level_m,
                    "rainfall_mm": reading.rainfall_mm,
                    "status": reading.status,
                    "recorded_at": reading.recorded_at,
                }
                try:
                    repo.insert_water_level_log(payload)
                    ingested_counts[river_key] += 1
                    ingested_readings.append(
                        {
                            "station_id": reading.station_id,
                            "station_name": reading.station_name,
                            "river_key": river_key,
                            "unit": "ft" if reading.station_id == 1 else "m",
                            "water_level": round(float(reading.water_level_m), 2),
                            "rainfall_mm": round(float(reading.rainfall_mm), 2),
                            "alert_status": alert_status,
                            "recorded_at": reading.recorded_at,
                        }
                    )
                except Exception as exc:
                    errors.append(f"{reading.station_name}: {exc}")

        ml_result: dict[str, Any] | None = None
        if run_predictions and sum(ingested_counts.values()) > 0:
            try:
                ml_result = repo.run_ml_forecast(river_key="all", trigger="dmc_ingest")
            except Exception as exc:
                errors.append(f"ML forecast error: {exc}")
    finally:
        # Always delete the downloaded PDF & temp directory immediately after DB ingestion
        if saved_pdf_path is not None:
            try:
                saved_pdf_path.unlink(missing_ok=True)
            except Exception:
                pass
        try:
            shutil.rmtree(tmp_dir, ignore_errors=True)
            pdf_deleted = not tmp_dir.exists()
        except Exception:
            pdf_deleted = False

    ingested_readings.sort(key=lambda r: int(r["station_id"]))
    db_snapshot = get_latest_db_water_levels(repo)
    db_ts = str(db_snapshot.get("last_db_updated_at") or "")
    ingested_ts = str(extraction.report_datetime or "")
    use_ingested = bool(ingested_readings) and (ingested_ts >= db_ts)

    summary = {
        "status": "completed",
        "ingested_at": datetime.now(timezone.utc).isoformat(),
        "pdf_url": report_info.pdf_url,
        "pdf_filename": report_info.filename,
        "pdf_sha256": sha256_hex,
        "pdf_deleted_after_ingest": pdf_deleted,
        "report_datetime": extraction.report_datetime,
        "ingested_counts": ingested_counts,
        "total_ingested": sum(ingested_counts.values()),
        "ml_forecast_triggered": ml_result is not None,
        "errors": errors,
        "last_db_updated_at": ingested_ts if use_ingested else db_snapshot.get("last_db_updated_at"),
        "db_counts_by_river": ingested_counts if use_ingested else db_snapshot.get("db_counts_by_river", {}),
        "latest_db_readings": ingested_readings if use_ingested else db_snapshot.get("latest_db_readings", []),
    }

    _save_local_status(summary)
    try:
        repo.db.collection(DMC_STATUS_COLLECTION).document(DMC_LATEST_DOC_ID).set(summary)
    except Exception as exc:
        summary["errors"].append(f"Firestore status save skipped: {exc}")

    return summary
