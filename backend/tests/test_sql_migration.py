"""Tests for SQL seed dump parsing and Firestore river linkage enrichment (Kelani & Kalu Ganga)."""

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

    # Multi-river support: Kelani River (id=1) + Kalu Ganga (id=2, RB 03)
    assert len(tables["rivers"]) == 2
    river_keys = [r["key"] for r in tables["rivers"]]
    assert river_keys == ["kelani", "kalu"]

    # 7 Kelani stations + 5 Kalu Ganga stations = 12
    assert len(tables["stations"]) == 12
    kalu_stations = [s for s in tables["stations"] if s.get("river_key") == "kalu"]
    assert len(kalu_stations) == 5
    magura = next(s for s in kalu_stations if s["id"] == 8)
    assert magura["alert_flood_m"] == 4.0
    assert magura["minor_flood_m"] == 6.0
    assert magura["major_flood_m"] == 7.5

    # 67 Kelani GN zones + 138 Kalu Ganga GN zones = 205
    assert len(tables["administrative_zones"]) == 205
    kalu_zones = [z for z in tables["administrative_zones"] if z.get("river_key") == "kalu"]
    assert len(kalu_zones) == 138

    # 140 Kelani logs + 50 Kalu Ganga logs = 190
    assert len(tables["water_level_logs"]) == 190
    nagalagam_logs = [w for w in tables["water_level_logs"] if w["station_id"] == 1]
    assert nagalagam_logs[-1]["scaled_depth_meters"] == 2.35
    hanwella_logs = [w for w in tables["water_level_logs"] if w["station_id"] == 2]
    assert hanwella_logs[-1]["scaled_depth_meters"] == 3.33
    assert hanwella_logs[-1]["rainfall"] == 28.9
    magura_logs = [w for w in tables["water_level_logs"] if w["station_id"] == 8]
    assert magura_logs[-2]["scaled_depth_meters"] == 3.40
    assert magura_logs[-1]["scaled_depth_meters"] == 3.54
    assert magura_logs[-1]["alert_status"] == "NORMAL"
    assert magura_logs[-1]["rainfall"] == 65.3

    assert len(tables["future_predictions"]) == 457
    assert len(tables["station_thresholds"]) == 15
    assert len(tables["impact_zones"]) == 5
    assert len(tables["weather_forecast_logs"]) == 20
    assert len(tables["admins"]) == 1
    assert len(tables["user_subscribers"]) == 1


def test_river_enrichment_and_document_ids() -> None:
    kelani_station = _enrich_row_for_river("stations", {"id": 2, "name": "Station 2 - Hanwella"})
    assert kelani_station["river_id"] == 1
    assert kelani_station["river_key"] == "kelani"
    assert _doc_id_for_row("stations", kelani_station) == "2"

    kalu_station = _enrich_row_for_river("stations", {"id": 8, "river_id": 2, "river_key": "kalu", "name": "Magura (Maguru Ganga)"})
    assert kalu_station["river_id"] == 2
    assert kalu_station["river_key"] == "kalu"
    assert _doc_id_for_row("stations", kalu_station) == "8"

    river = _enrich_row_for_river("rivers", {"id": 2, "key": "kalu", "is_active": 1})
    assert river["is_active"] is True
    assert _doc_id_for_row("rivers", river) == "kalu"

    sub = {"phone_number": "94740890730"}
    assert _doc_id_for_row("user_subscribers", sub) == "94740890730"
