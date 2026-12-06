"""Tests for DMC / NBRO landslide parsing, deduplication, PDF cleanup, and large-data pagination."""

from pathlib import Path
from types import SimpleNamespace

from app.core.landslide_service import (
    ReportEntry,
    clean_update_text,
    landslide_doc_id,
    parse_dsd_cell,
)
from app.repositories.firestore_repo import FirestoreRepository


def test_landslide_doc_id_is_deterministic_and_prevents_duplicates() -> None:
    url = "https://www.dmc.gov.lk/images/dmcreports/Landslide_EW_Report_at_1645hrs_on_2026__1796557732.pdf"
    id1 = landslide_doc_id(url, "Landslide_EW_Report_at_1645hrs_on_2026__1796557732.pdf")
    id2 = landslide_doc_id(url.upper(), "Landslide_EW_Report_at_1645hrs_on_2026__1796557732.pdf")
    assert id1 == id2


def test_parse_dsd_cell_and_update_normalization() -> None:
    assert clean_update_text("2\nnd update") == "2nd update"
    parsed = parse_dsd_cell("Ududumbara,\n*Medadumbara and\n↑Pathadumbara")
    assert [p["dsd"] for p in parsed] == ["Ududumbara", "Medadumbara", "Pathadumbara"]
    assert parsed[1]["change_code"] == "newly_added"
    assert parsed[2]["change_code"] == "shifted_one_level_up"


class _FakeDoc:
    def __init__(self, store: dict, doc_id: str):
        self._store = store
        self._doc_id = doc_id

    @property
    def exists(self) -> bool:
        return self._doc_id in self._store

    def to_dict(self):
        return self._store.get(self._doc_id)

    def get(self):
        return self

    def set(self, data: dict):
        self._store[self._doc_id] = dict(data)

    def delete(self):
        self._store.pop(self._doc_id, None)


class _FakeCollection:
    def __init__(self, store: dict):
        self._store = store

    def document(self, doc_id: str):
        return _FakeDoc(self._store, doc_id)

    def stream(self, **_kwargs):
        return [SimpleNamespace(to_dict=lambda v=v: dict(v)) for v in self._store.values()]


class _FakeDB:
    def __init__(self):
        self.cols: dict[str, dict] = {}

    def collection(self, name: str):
        return _FakeCollection(self.cols.setdefault(name, {}))


def test_sync_landslide_dedups_and_deletes_downloaded_pdf(monkeypatch, tmp_path: Path) -> None:
    from app.core import landslide_service

    db = _FakeDB()
    repo = FirestoreRepository(db)
    monkeypatch.setattr(repo, "_local_landslides_path", lambda: tmp_path / "landslide_reports.json")

    entry = ReportEntry(
        title="Landslide EW Report",
        date="2026-12-06",
        time="16:45",
        pdf_url="https://www.dmc.gov.lk/images/dmcreports/test_report.pdf",
        filename="test_report.pdf",
        published_iso="2026-12-06 16:45",
    )

    created_pdfs: list[Path] = []

    def fake_download(ent, downloads_dir: Path, timeout: int = 60) -> Path:
        p = Path(downloads_dir) / ent.filename
        p.write_bytes(b"%PDF-1.4 fake")
        created_pdfs.append(p)
        return p

    def fake_analyze(pdf_path: Path, source_entry=None) -> dict:
        return {
            "analyzed_at": "2026-12-06 22:00:00",
            "timezone": "Asia/Colombo",
            "pdf_filename": pdf_path.name,
            "pdf_url": source_entry["pdf_url"],
            "title": source_entry["title"],
            "published_date": source_entry["date"],
            "published_time": source_entry["time"],
            "published_iso": source_entry["published_iso"],
            "is_active": True,
            "source_type": "dmc_auto",
            "metadata": {"message_id": "LEWM-06-12-2026-1645-01"},
            "summary": {
                "total_affected_districts": 1,
                "total_affected_dsds": 1,
                "level_3_red_count": 1,
                "level_2_amber_count": 0,
                "level_1_yellow_count": 0,
            },
            "districts": [
                {
                    "district": "Kandy",
                    "level_3_red": [{"dsd": "Ududumbara", "marker": "*", "change_code": "newly_added", "change_description": "New"}],
                    "level_2_amber": [],
                    "level_1_yellow": [],
                }
            ],
            "alerts_by_level": {
                "level_3_red": [{"district": "Kandy", "dsd": "Ududumbara"}],
                "level_2_amber": [],
                "level_1_yellow": [],
            },
        }

    monkeypatch.setattr(landslide_service, "fetch_report_list", lambda: [entry])
    monkeypatch.setattr(landslide_service, "download_report", fake_download)
    monkeypatch.setattr(landslide_service, "analyze_pdf", fake_analyze)

    # First sync saves 1 report and deletes the downloaded PDF
    res1 = repo.sync_landslide_reports(limit=5, only_new=True)
    assert res1["newly_saved"] == 1
    assert res1["deleted_pdfs"] == 1
    assert all(not p.exists() for p in created_pdfs)

    # Second sync skips duplicate without re-downloading or storing twice
    res2 = repo.sync_landslide_reports(limit=5, only_new=True)
    assert res2["newly_saved"] == 0
    assert res2["skipped_existing"] == 1
    assert len(db.cols["landslide_reports"]) == 1

    # Pagination & filtering test (large data handling)
    for i in range(15):
        repo.upsert_landslide_report(
            f"manual_{i}",
            {
                "title": f"Manual Test {i}",
                "published_date": f"2026-12-{10 + (i % 15):02d}",
                "districts": [
                    {
                        "district": "Ratnapura" if i % 2 == 0 else "Kandy",
                        "level_1_yellow": [{"dsd": f"DSD-{i}"}],
                        "level_2_amber": [],
                        "level_3_red": [],
                    }
                ],
            },
        )

    page1 = repo.list_landslide_reports(page=1, page_size=5, district="Ratnapura")
    assert page1["page"] == 1
    assert page1["page_size"] == 5
    assert len(page1["items"]) == 5
    assert page1["total"] == 8
    assert page1["total_pages"] == 2
