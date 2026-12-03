"""Seed the LOCAL Firestore Emulator with minimal dev data (never touches production).

Usage (emulator must be running, `npm run emulators`):
    python backend/scripts/seed_firestore_emulator.py --email you@gmail.com --phone 94771234567

Creates: a river, a station + recent water-level logs, an admin (admin / admin123),
and one subscriber whose email matches your Google account so Google sign-in
(verified against production Firebase Auth) resolves to a local profile.
"""

import argparse
import os
import sys
from datetime import datetime, timedelta
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

HOST = os.environ.get("FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080")
if HOST.rsplit(":", 1)[0] not in {"127.0.0.1", "localhost"}:
    raise SystemExit(f"Refusing to seed non-local host: {HOST}")
os.environ["FIRESTORE_EMULATOR_HOST"] = HOST
os.environ["USE_FIRESTORE_EMULATOR"] = "true"

from app.core.firebase import get_firestore_client  # noqa: E402
from app.core.security import hash_password  # noqa: E402


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--email", required=True, help="Email of the Google account you sign in with")
    p.add_argument("--phone", default="94771234567")
    p.add_argument("--name", default="Local Dev User")
    args = p.parse_args()

    db = get_firestore_client()
    now = datetime.now()
    fmt = "%Y-%m-%d %H:%M:%S"

    db.collection("rivers").document("kelani").set({
        "id": 1, "key": "kelani", "name": "Kelani River",
        "latitude": 6.9481, "longitude": 79.96, "is_active": True,
    })
    db.collection("stations").document("1").set({
        "id": 1, "name": "Hanwella", "river_key": "kelani",
        "latitude": 6.9, "longitude": 80.08,
        "minor_flood_m": 7.5, "major_flood_m": 8.5, "critical_flood_m": 9.5,
    })
    for i in range(12):
        db.collection("water_level_logs").add({
            "station_id": 1,
            "scaled_depth_meters": round(5.0 + i * 0.1, 2),
            "alert_status": "Normal",
            "recorded_at": (now - timedelta(hours=12 - i)).strftime(fmt),
        })
    db.collection("admins").document("admin").set({
        "id": 1, "username": "admin", "full_name": "Local Admin",
        "email": "admin@example.local", "password_hash": hash_password("admin123"),
    })
    db.collection("user_subscribers").document(args.phone).set({
        "phone_number": args.phone, "password_hash": hash_password("password123"),
        "full_name": args.name, "email": args.email, "address": "Local Dev",
        "district": "Colombo", "local_authority": "Colombo MC", "gn_zone": "Dev Zone",
        "river_key": "kelani", "auth_provider": "google",
        "created_at": now.strftime(fmt), "updated_at": now.strftime(fmt),
    })
    print(f"Seeded emulator at {HOST}. Google login as {args.email}; phone login {args.phone}/password123; admin admin/admin123.")


if __name__ == "__main__":
    main()
