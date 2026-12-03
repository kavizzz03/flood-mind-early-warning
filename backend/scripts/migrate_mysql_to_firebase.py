"""One-time migration script: parse a phpMyAdmin MySQL dump and upload all rows to Firestore."""

import argparse
import re
import sys
from pathlib import Path
from typing import Any, Dict, List, Tuple

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

INSERT_RE = re.compile(
    r"INSERT\s+INTO\s+`(?P<table>\w+)`\s*\((?P<cols>[^)]+)\)\s*VALUES\s*(?P<values>(?:[^';]|'(?:\\.|[^'\\])*')+);",
    re.DOTALL | re.IGNORECASE,
)


def _split_tuples(values_block: str) -> List[str]:
    """Split `(a, b), (c, d)` into individual tuple strings without breaking on commas inside quotes."""
    tuples: List[str] = []
    in_quote = False
    escape = False
    depth = 0
    start = -1

    for idx, ch in enumerate(values_block):
        if escape:
            escape = False
            continue
        if ch == "\\" and in_quote:
            escape = True
            continue
        if ch == "'":
            in_quote = not in_quote
            continue
        if in_quote:
            continue
        if ch == "(":
            if depth == 0:
                start = idx + 1
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0 and start != -1:
                tuples.append(values_block[start:idx])
                start = -1
    return tuples


def _parse_row_values(tuple_str: str) -> List[Any]:
    """Parse a single SQL VALUES tuple into Python primitives."""
    fields: List[Any] = []
    buf: List[str] = []
    in_quote = False
    was_quoted = False
    escape = False

    def flush() -> None:
        nonlocal was_quoted
        raw = "".join(buf).strip()
        if was_quoted:
            fields.append(raw)
        elif raw.upper() == "NULL":
            fields.append(None)
        else:
            try:
                fields.append(int(raw) if "." not in raw else float(raw))
            except ValueError:
                fields.append(raw)
        buf.clear()
        was_quoted = False

    for ch in tuple_str:
        if escape:
            buf.append(ch)
            escape = False
            continue
        if ch == "\\" and in_quote:
            escape = True
            continue
        if ch == "'":
            in_quote = not in_quote
            was_quoted = True
            continue
        if ch == "," and not in_quote:
            flush()
            continue
        buf.append(ch)
    flush()
    return fields


def parse_sql_dump(sql_text: str) -> Dict[str, List[Dict[str, Any]]]:
    """Parse INSERT statements from a MySQL dump into {table: [row_dict, ...]}."""
    parsed: Dict[str, List[Dict[str, Any]]] = {}
    for match in INSERT_RE.finditer(sql_text):
        table = match.group("table")
        cols = [c.strip().strip("`") for c in match.group("cols").split(",")]
        rows = parsed.setdefault(table, [])
        for t in _split_tuples(match.group("values")):
            vals = _parse_row_values(t)
            if len(vals) == len(cols):
                rows.append(dict(zip(cols, vals)))
    return parsed


def _doc_id_for_row(table: str, row: Dict[str, Any]) -> str | None:
    if table == "rivers":
        return str(row.get("key") or row["id"])
    if table == "user_subscribers":
        return str(row["phone_number"])
    if table == "admins":
        return str(row["username"])
    if table == "weather_forecast_logs":
        return f"{row['station_id']}_{row['forecast_date']}"
    if "id" in row and row["id"] is not None:
        return str(row["id"])
    return None


def _enrich_row_for_river(table: str, row: Dict[str, Any]) -> Dict[str, Any]:
    """Ensure stations and administrative_zones carry river_id / river_key linkage."""
    if table == "rivers":
        row["is_active"] = bool(row.get("is_active", 1))
        return row
    if table in ("stations", "administrative_zones"):
        row.setdefault("river_id", 1)
        row.setdefault("river_key", "kelani")
    return row


def upload_to_firestore(tables: Dict[str, List[Dict[str, Any]]]) -> List[Tuple[str, int]]:
    """Write all parsed tables into Firestore using batched writes."""
    from app.core.firebase import get_firestore_client

    db = get_firestore_client()
    summary: List[Tuple[str, int]] = []

    for table, rows in tables.items():
        if not rows:
            continue
        batch = db.batch()
        ops = 0
        for raw_row in rows:
            row = _enrich_row_for_river(table, dict(raw_row))
            doc_id = _doc_id_for_row(table, row)
            ref = db.collection(table).document(doc_id) if doc_id else db.collection(table).document()
            batch.set(ref, row)
            ops += 1
            if ops >= 400:
                batch.commit()
                batch = db.batch()
                ops = 0
        if ops > 0:
            batch.commit()
        summary.append((table, len(rows)))
    return summary


def main() -> None:
    default_sql = BACKEND_ROOT.parent / "database" / "floodmind_kelani_latest.sql"
    parser = argparse.ArgumentParser(description="Migrate FloodMind MySQL dump to Firebase Firestore.")
    parser.add_argument("--sql-file", type=Path, default=default_sql, help="Path to MySQL .sql dump")
    parser.add_argument("--dry-run", action="store_true", help="Parse and print counts without writing to Firestore")
    args = parser.parse_args()

    if not args.sql_file.exists():
        raise SystemExit(f"SQL file not found: {args.sql_file}")

    sql_text = args.sql_file.read_text(encoding="utf-8")
    tables = parse_sql_dump(sql_text)

    if args.dry_run:
        print(f"Dry run parsed {len(tables)} populated tables from {args.sql_file.name}:")
        for table, rows in tables.items():
            print(f"  - {table}: {len(rows)} rows")
        return

    summary = upload_to_firestore(tables)
    print("Migration to Firebase Firestore complete:")
    for table, count in summary:
        print(f"  - {table}: {count} documents written")


if __name__ == "__main__":
    main()
