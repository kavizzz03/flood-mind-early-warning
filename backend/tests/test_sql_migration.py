"""Tests for SQL seed dump parsing and Firestore river linkage enrichment."""

from pathlib import Path

from scripts.migrate_mysql_to_firebase import (
    _doc_id_for_row,
    _enrich_row_for_river,
    parse_sql_dump,
)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SQL_DUMP = PROJECT_ROOT / "database" / "floodmind_kelani_latest.sql"


def test_sql_dump_parses_all_expected_tables_and_counts() -> None:
    assert SQL_DUMP.exists(), f"Missing SQL dump at {SQL_DUMP}"
    tables = parse_sql_dump(SQL_DUMP.read_text(encoding="utf-8"))

    assert len(tables["rivers"]) == 1
    assert tables["rivers"][0]["key"] == "kelani"
    assert len(tables["stations"]) == 7
    assert len(tables["administrative_zones"]) == 67
    assert len(tables["water_level_logs"]) == 126
    assert len(tables["future_predictions"]) == 437
    assert len(tables["admins"]) == 1
    assert len(tables["user_subscribers"]) == 1


def test_river_enrichment_and_document_ids() -> None:
    station = _enrich_row_for_river("stations", {"id": 2, "name": "Station 2 - Hanwella"})
    assert station["river_id"] == 1
    assert station["river_key"] == "kelani"
    assert _doc_id_for_row("stations", station) == "2"

    river = _enrich_row_for_river("rivers", {"id": 1, "key": "kelani", "is_active": 1})
    assert river["is_active"] is True
    assert _doc_id_for_row("rivers", river) == "kelani"

    sub = {"phone_number": "94740890730"}
    assert _doc_id_for_row("user_subscribers", sub) == "94740890730"
