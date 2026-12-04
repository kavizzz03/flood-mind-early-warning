"""Migration script: adds `language` (default 'en') to existing subscribers in PostgreSQL or Firestore."""

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings


def migrate_postgres() -> int:
    from app.core.postgres import get_pg_conn

    sql_path = BACKEND_DIR.parent / "database" / "migrations" / "001_add_subscriber_language.sql"
    sql = sql_path.read_text(encoding="utf-8")
    with get_pg_conn() as conn, conn.cursor() as cur:
        cur.execute(sql)
        cur.execute("SELECT COUNT(*) AS cnt FROM user_subscribers WHERE language = 'en';")
        row = cur.fetchone()
        conn.commit()
    count = int(row["cnt"]) if row else 0
    print(f"[postgres] Migration applied. Subscribers with language='en': {count}")
    return count


def migrate_firestore() -> int:
    from app.core.firebase import get_firestore_client

    db = get_firestore_client()
    updated = 0
    for doc in db.collection("user_subscribers").stream():
        data = doc.to_dict() or {}
        lang = str(data.get("language") or "").strip().lower()
        if lang not in ("en", "si", "ta"):
            doc.reference.update({"language": "en"})
            updated += 1
    print(f"[firestore] Migration applied. Backfilled missing/invalid language on {updated} subscriber(s).")
    return updated


def main() -> None:
    backend = os.getenv("DB_BACKEND") or get_settings().db_backend
    mode = backend.strip().lower()
    if mode == "postgres":
        migrate_postgres()
    else:
        migrate_firestore()


if __name__ == "__main__":
    main()
