"""PostgreSQL connection pool and health check helpers."""

from contextlib import contextmanager
from typing import Iterator, Optional

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.core.config import get_settings

_pool: Optional[ConnectionPool] = None


def get_pg_pool() -> ConnectionPool:
    """Return singleton psycopg ConnectionPool."""
    global _pool
    if _pool is None:
        settings = get_settings()
        _pool = ConnectionPool(
            conninfo=settings.database_url,
            min_size=1,
            max_size=10,
            kwargs={"row_factory": dict_row},
            open=True,
        )
    return _pool


@contextmanager
def get_pg_conn() -> Iterator:
    """Yield a pooled PostgreSQL connection with dict_row enabled."""
    pool = get_pg_pool()
    with pool.connection() as conn:
        yield conn


def check_postgres_connection() -> Optional[str]:
    """Verify PostgreSQL connectivity; return None if healthy or error message."""
    try:
        with get_pg_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1;")
                cur.fetchone()
        return None
    except Exception as exc:  # pragma: no cover - runtime connectivity check
        return str(exc)
