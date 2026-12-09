"""One-time migration script: apply PostgreSQL schema and load data from a MySQL dump."""

import argparse
import sys
from pathlib import Path
from typing import Any, Dict, List, Tuple

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from scripts.migrate_mysql_to_firebase import parse_sql_dump  # noqa: E402

TABLE_ORDER = [
    "rivers",
    "stations",
    "admins",
    "administrative_zones",
    "user_subscribers",
    "water_level_logs",
    "future_predictions",
    "weather_forecast_logs",
    "station_thresholds",
    "impact_zones",
    "flood_predictions",
    "predictions",
    "scheduled_jobs",
]

SERIAL_TABLES = [
    "rivers",
    "stations",
    "admins",
    "administrative_zones",
    "water_level_logs",
    "future_predictions",
    "weather_forecast_logs",
    "station_thresholds",
    "impact_zones",
    "flood_predictions",
    "predictions",
    "scheduled_jobs",
]


def load_into_postgres(schema_file: Path, tables: Dict[str, List[Dict[str, Any]]]) -> List[Tuple[str, int]]:
    """Create PostgreSQL schema and insert parsed rows in FK-safe order."""
    from app.core.postgres import get_pg_conn

    schema_sql = schema_file.read_text(encoding="utf-8")
    summary: List[Tuple[str, int]] = []

    with get_pg_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(schema_sql)

            ordered = [t for t in TABLE_ORDER if t in tables] + [t for t in tables if t not in TABLE_ORDER]
            for table in ordered:
                rows = tables.get(table, [])
                if not rows:
                    continue
                # Support multiple INSERT blocks with different column subsets (e.g., Kelani + Kalu Ganga)
                all_cols: List[str] = []
                for r in rows:
                    for k in r.keys():
                        if k not in all_cols:
                            all_cols.append(k)
                col_list = ", ".join(all_cols)
                placeholders = ", ".join(["%s"] * len(all_cols))
                insert_sql = f"INSERT INTO {table} ({col_list}) VALUES ({placeholders}) ON CONFLICT DO NOTHING;"
                values = [tuple(row.get(c) for c in all_cols) for row in rows]
                cur.executemany(insert_sql, values)
                summary.append((table, len(rows)))

            for table in SERIAL_TABLES:
                cur.execute(
                    f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), COALESCE((SELECT MAX(id) FROM {table}), 1), true);"
                )
        conn.commit()
    return summary


def main() -> None:
    default_sql = BACKEND_ROOT.parent / "database" / "floodmind_kelani_latest.sql"
    default_schema = BACKEND_ROOT.parent / "database" / "floodmind_kelani_postgres_schema.sql"

    parser = argparse.ArgumentParser(description="Migrate FloodMind MySQL dump to PostgreSQL.")
    parser.add_argument("--sql-file", type=Path, default=default_sql, help="Path to MySQL .sql dump")
    parser.add_argument("--schema-file", type=Path, default=default_schema, help="Path to PostgreSQL schema SQL")
    parser.add_argument("--dry-run", action="store_true", help="Parse and print counts without writing to PostgreSQL")
    args = parser.parse_args()

    if not args.sql_file.exists():
        raise SystemExit(f"SQL file not found: {args.sql_file}")
    if not args.schema_file.exists():
        raise SystemExit(f"Schema file not found: {args.schema_file}")

    tables = parse_sql_dump(args.sql_file.read_text(encoding="utf-8"))
    if args.dry_run:
        print(f"Dry run parsed {len(tables)} populated tables from {args.sql_file.name}:")
        for table, rows in tables.items():
            print(f"  - {table}: {len(rows)} rows")
        return

    summary = load_into_postgres(args.schema_file, tables)
    print("Migration to PostgreSQL complete:")
    for table, count in summary:
        print(f"  - {table}: {count} rows processed")


if __name__ == "__main__":
    main()
