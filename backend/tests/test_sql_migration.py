"""Tests for SQL seed dump parsing and Firestore river linkage enrichment (Kelani, Kalu, Nilwala, Mahaweli)."""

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

    # Multi-river support: Kelani (1) + Kalu (2, RB 03) + Nilwala (3, RB 12) + Mahaweli (4, RB 60)
    assert len(tables["rivers"]) == 4
    river_keys = [r["key"] for r in tables["rivers"]]
    assert river_keys == ["kelani", "kalu", "nilwala", "mahaweli"]

    # 7 Kelani + 5 Kalu + 4 Nilwala + 5 Mahaweli = 21 stations
    assert len(tables["stations"]) == 21
    kalu_stations = [s for s in tables["stations"] if s.get("river_key") == "kalu"]
    assert len(kalu_stations) == 5
    magura = next(s for s in kalu_stations if s["id"] == 8)
    assert magura["alert_flood_m"] == 4.0
    assert magura["minor_flood_m"] == 6.0
    assert magura["major_flood_m"] == 7.5

    nilwala_stations = [s for s in tables["stations"] if s.get("river_key") == "nilwala"]
    assert len(nilwala_stations) == 4
    thalgahagoda = next(s for s in nilwala_stations if s["id"] == 13)
    assert thalgahagoda["alert_flood_m"] == 1.4
    assert thalgahagoda["minor_flood_m"] == 1.7
    assert thalgahagoda["major_flood_m"] == 2.8

    # 67 Kelani + 138 Kalu + 108 Nilwala + 145 Mahaweli GN zones = 458
    assert len(tables["administrative_zones"]) == 458
    kalu_zones = [z for z in tables["administrative_zones"] if z.get("river_key") == "kalu"]
    assert len(kalu_zones) == 138
    nilwala_zones = [z for z in tables["administrative_zones"] if z.get("river_key") == "nilwala"]
    assert len(nilwala_zones) == 108
    assert {z["district"] for z in nilwala_zones} == {"Matara", "Galle"}
    mahaweli_zones = [z for z in tables["administrative_zones"] if z.get("river_key") == "mahaweli"]
    assert len(mahaweli_zones) == 145
    assert {z["district"] for z in mahaweli_zones} == {
        "Kandy",
        "Nuwara Eliya",
        "Badulla",
        "Matale",
        "Polonnaruwa",
        "Trincomalee",
        "Batticaloa",
    }

    # 140 Kelani + 50 Kalu + 24 Nilwala + 30 Mahaweli + 42 (4-Dec) + 126 (6-Dec) + 42 (7-Dec 17:00/18:00) = 454
    assert len(tables["water_level_logs"]) == 454
    nagalagam_logs = [w for w in tables["water_level_logs"] if w["station_id"] == 1]
    assert nagalagam_logs[-1]["scaled_depth_meters"] == 1.10
    hanwella_logs = [w for w in tables["water_level_logs"] if w["station_id"] == 2]
    assert hanwella_logs[-1]["scaled_depth_meters"] == 2.58
    assert hanwella_logs[-1]["rainfall"] == 18.6
    magura_logs = [w for w in tables["water_level_logs"] if w["station_id"] == 8]
    assert magura_logs[-2]["scaled_depth_meters"] == 1.95
    assert magura_logs[-1]["scaled_depth_meters"] == 1.94
    assert magura_logs[-1]["alert_status"] == "NORMAL"
    assert magura_logs[-1]["rainfall"] == 0.0
    thalgahagoda_logs = [w for w in tables["water_level_logs"] if w["station_id"] == 13]
    assert thalgahagoda_logs[-1]["scaled_depth_meters"] == 1.70
    assert thalgahagoda_logs[-1]["alert_status"] == "MINOR FLOOD"
    panadugama_logs = [w for w in tables["water_level_logs"] if w["station_id"] == 14]
    assert panadugama_logs[-1]["scaled_depth_meters"] == 5.72
    assert panadugama_logs[-1]["alert_status"] == "ALERT"
    assert panadugama_logs[-1]["rainfall"] == 3.2
    weraganthota_logs = [w for w in tables["water_level_logs"] if w["station_id"] == 20]
    assert weraganthota_logs[-1]["scaled_depth_meters"] == 3.10
    assert weraganthota_logs[-1]["alert_status"] == "NORMAL"
    assert weraganthota_logs[-1]["rainfall"] == 25.9
    manampitiya_logs = [w for w in tables["water_level_logs"] if w["station_id"] == 21]
    assert manampitiya_logs[-1]["scaled_depth_meters"] == 5.20
    assert manampitiya_logs[-1]["alert_status"] == "MINOR FLOOD"
    assert manampitiya_logs[-1]["rainfall"] == 56.6

    assert len(tables["future_predictions"]) == 493
    assert len(tables["station_thresholds"]) == 42
    assert len(tables["impact_zones"]) == 14
    assert len(tables["weather_forecast_logs"]) == 56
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
