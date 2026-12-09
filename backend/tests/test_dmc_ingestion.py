"""Unit tests for DMC PDF scraping, 4-river extraction, and ingestion service."""

from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.dmc_ingestion_service import run_dmc_ingestion
from app.services.dmc_pdf_extractor import (
    DMCExtractionResult,
    ExtractedStationReading,
    _compute_status,
    _match_station,
)
from app.services.dmc_scraper import DMCReportInfo, parse_latest_report_from_html


def test_parse_latest_report_from_html():
    html = """
    <html><body>
      <a href="/about">About</a>
      <a href="/images/dmcreports/Flood_Warning_for_Mahaweli_River_-_No_02_-RED_2026.pdf">Flood Warning</a>
      <a href="/images/dmcreports/Water_level_2026.pdf">Download Latest</a>
      <a href="/images/dmcreports/Older.pdf">Older</a>
    </body></html>
    """
    info = parse_latest_report_from_html(html, base_url="https://www.dmc.gov.lk/index.php")
    assert info.pdf_url == "https://www.dmc.gov.lk/images/dmcreports/Water_level_2026.pdf"
    assert info.filename == "Water_level_2026.pdf"
    assert info.title == "Download Latest"


def test_match_station_all_four_rivers():
    assert _match_station("Nagalagam Street")[0:2] == ("kelani", 1)
    assert _match_station("Putupaula")[0:2] == ("kalu", 12)
    assert _match_station("Panadugama")[0:2] == ("nilwala", 14)
    assert _match_station("Manampitiya")[0:2] == ("mahaweli", 21)
    assert _match_station("Unknown Station") is None


def test_compute_status_levels():
    assert _compute_status(1.0, 0.9, 3.0, 4.0, 5.0, "") == "Normal"
    assert _compute_status(3.2, 3.0, 3.0, 4.0, 5.0, "Rising") == "Alert Rising"
    assert _compute_status(4.2, 4.5, 3.0, 4.0, 5.0, "") == "Minor Flood Falling"
    assert _compute_status(5.5, 5.5, 3.0, 4.0, 5.0, "") == "Major Flood"


def test_run_dmc_ingestion_skips_duplicate(tmp_path, monkeypatch):
    from app.services import dmc_ingestion_service

    monkeypatch.setattr(dmc_ingestion_service, "_local_status_path", lambda: tmp_path / "dmc_status.json")
    mock_repo = MagicMock()
    mock_doc = MagicMock()
    mock_doc.exists = True
    mock_doc.to_dict.return_value = {
        "pdf_sha256": "abc123",
        "report_datetime": "2026-12-07 12:30:00",
        "ingested_counts": {"kelani": 7, "kalu": 5, "mahaweli": 5, "nilwala": 4},
    }
    mock_repo.db.collection.return_value.document.return_value.get.return_value = mock_doc

    with (
        patch(
            "app.services.dmc_ingestion_service.fetch_latest_report_info",
            return_value=DMCReportInfo("Download", "https://example.com/a.pdf", "a.pdf"),
        ),
        patch(
            "app.services.dmc_ingestion_service.download_report_pdf",
            return_value=(b"%PDF-1.4", "abc123", None),
        ),
    ):
        res = run_dmc_ingestion(mock_repo, force=False)

    assert res["status"] == "skipped"
    mock_repo.insert_water_level_log.assert_not_called()


def test_run_dmc_ingestion_inserts_and_triggers_ml(tmp_path, monkeypatch):
    from app.services import dmc_ingestion_service

    monkeypatch.setattr(dmc_ingestion_service, "_local_status_path", lambda: tmp_path / "dmc_status.json")
    mock_repo = MagicMock()
    mock_doc = MagicMock()
    mock_doc.exists = False
    mock_repo.db.collection.return_value.document.return_value.get.return_value = mock_doc

    extraction = DMCExtractionResult(report_datetime="2026-12-07 12:30:00")
    extraction.readings_by_river["kalu"].append(
        ExtractedStationReading(
            river_key="kalu",
            station_id=12,
            station_name="Putupaula (Kalu Ganga)",
            raw_station="Putupaula",
            recorded_at="2026-12-07 12:30:00",
            water_level_m=0.93,
            previous_level_m=0.88,
            rainfall_mm=0.3,
            status="Normal",
            rising_or_falling="",
            remarks="Normal",
        )
    )

    with (
        patch(
            "app.services.dmc_ingestion_service.fetch_latest_report_info",
            return_value=DMCReportInfo("Download", "https://example.com/a.pdf", "a.pdf"),
        ),
        patch(
            "app.services.dmc_ingestion_service.download_report_pdf",
            return_value=(b"%PDF-1.4", "new_hash", None),
        ),
        patch(
            "app.services.dmc_ingestion_service.extract_dmc_pdf",
            return_value=extraction,
        ),
    ):
        res = run_dmc_ingestion(mock_repo, force=False, run_predictions=True)

    assert res["status"] == "completed"
    assert res["total_ingested"] == 1
    assert res["ml_forecast_triggered"] is True
    assert res["pdf_deleted_after_ingest"] is True
    mock_repo.insert_water_level_log.assert_called_once()
    inserted_payload = mock_repo.insert_water_level_log.call_args[0][0]
    assert inserted_payload["scaled_depth_meters"] == 0.93
    assert inserted_payload["raw_sensor_cm"] == 0.93
    assert inserted_payload["rainfall"] == 0.3
    assert inserted_payload["alert_status"] == "NORMAL"
    mock_repo.run_ml_forecast.assert_called_once_with(river_key="all", trigger="dmc_ingest")


def test_run_dmc_ingestion_deletes_downloaded_pdf_file(tmp_path, monkeypatch):
    from app.services import dmc_ingestion_service

    monkeypatch.setattr(dmc_ingestion_service, "_local_status_path", lambda: tmp_path / "dmc_status.json")
    created_files: list[Path] = []

    def fake_download(pdf_url, dest_dir=None, filename=None, timeout=30.0):
        saved = None
        if dest_dir is not None:
            dest_dir.mkdir(parents=True, exist_ok=True)
            saved = dest_dir / (filename or "report.pdf")
            saved.write_bytes(b"%PDF-1.4 dummy")
            created_files.append(saved)
        return b"%PDF-1.4 dummy", "hash_cleanup", saved

    mock_repo = MagicMock()
    mock_doc = MagicMock()
    mock_doc.exists = False
    mock_repo.db.collection.return_value.document.return_value.get.return_value = mock_doc
    mock_repo._get_collection.side_effect = lambda name: (
        [{"id": 12, "name": "Putupaula", "river_key": "kalu"}]
        if name == "stations"
        else [{"station_id": 12, "scaled_depth_meters": 0.93, "rainfall": 0.3, "alert_status": "NORMAL", "recorded_at": "2026-12-08 12:00:00"}]
    )

    extraction = DMCExtractionResult(report_datetime="2026-12-08 12:00:00")
    extraction.readings_by_river["kalu"].append(
        ExtractedStationReading(
            river_key="kalu",
            station_id=12,
            station_name="Putupaula",
            raw_station="Putupaula",
            recorded_at="2026-12-08 12:00:00",
            water_level_m=0.93,
            previous_level_m=0.88,
            rainfall_mm=0.3,
            status="Normal",
            rising_or_falling="",
            remarks="Normal",
        )
    )

    with (
        patch(
            "app.services.dmc_ingestion_service.fetch_latest_report_info",
            return_value=DMCReportInfo("Download", "https://example.com/a.pdf", "a.pdf"),
        ),
        patch("app.services.dmc_ingestion_service.download_report_pdf", side_effect=fake_download),
        patch("app.services.dmc_ingestion_service.extract_dmc_pdf", return_value=extraction),
    ):
        res = run_dmc_ingestion(mock_repo, force=False, run_predictions=False)

    assert res["pdf_deleted_after_ingest"] is True
    assert len(created_files) == 1
    assert not created_files[0].exists()
    assert res["last_db_updated_at"] == "2026-12-08 12:00:00"
    assert len(res["latest_db_readings"]) == 1
    assert res["latest_db_readings"][0]["water_level"] == 0.93


def test_get_latest_dmc_status_falls_back_on_429(tmp_path, monkeypatch):
    from app.services import dmc_ingestion_service

    cache_file = tmp_path / "dmc_ingestion_status.json"
    monkeypatch.setattr(dmc_ingestion_service, "_local_status_path", lambda: cache_file)
    dmc_ingestion_service._save_local_status({"status": "completed", "total_ingested": 21})

    mock_repo = MagicMock()
    mock_repo.db.collection.return_value.document.return_value.get.side_effect = RuntimeError("429 Quota exceeded.")
    status = dmc_ingestion_service.get_latest_dmc_ingestion_status(mock_repo)
    assert status is not None
    assert status["status"] == "completed"
    assert status["total_ingested"] == 21
