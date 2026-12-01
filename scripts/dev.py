"""Unified development launcher: starts both Python FastAPI (port 8000) and Next.js (port 3000)."""

import os
from pathlib import Path
import signal
import subprocess
import sys
import threading
import time

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"


def _stream_output(proc: subprocess.Popen, prefix: str) -> None:
    assert proc.stdout is not None
    for line in iter(proc.stdout.readline, ""):
        if not line:
            break
        print(f"[{prefix}] {line}", end="", flush=True)


def main() -> int:
    npm_bin = "npm.cmd" if os.name == "nt" else "npm"

    backend_cmd = [
        sys.executable,
        "-m",
        "uvicorn",
        "app.main:app",
        "--reload",
        "--host",
        "127.0.0.1",
        "--port",
        "8000",
    ]
    frontend_cmd = [npm_bin, "run", "dev"]

    print("============================================================")
    print("  FloodMind — Unified Dev Launcher (Team Fable Four | DevFest AI Kasthiram 2026)")
    print("  • Python FastAPI + Firestore -> http://127.0.0.1:8000")
    print("  • Next.js 16 Web Platform    -> http://localhost:3000")
    print("  Press Ctrl+C to stop both servers.")
    print("============================================================\n")

    procs: list[subprocess.Popen] = []
    try:
        backend_proc = subprocess.Popen(
            backend_cmd,
            cwd=str(BACKEND_DIR),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
        procs.append(backend_proc)

        frontend_proc = subprocess.Popen(
            frontend_cmd,
            cwd=str(FRONTEND_DIR),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
        procs.append(frontend_proc)

        t1 = threading.Thread(target=_stream_output, args=(backend_proc, "BACKEND"), daemon=True)
        t2 = threading.Thread(target=_stream_output, args=(frontend_proc, "FRONTEND"), daemon=True)
        t1.start()
        t2.start()

        while True:
            for p in procs:
                code = p.poll()
                if code is not None:
                    return code
            time.sleep(0.4)

    except KeyboardInterrupt:
        print("\n[LAUNCHER] Shutting down backend and frontend servers...")
        return 0
    finally:
        for p in procs:
            if p.poll() is None:
                try:
                    if os.name == "nt":
                        subprocess.run(
                            ["taskkill", "/F", "/T", "/PID", str(p.pid)],
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL,
                            check=False,
                        )
                    else:
                        os.kill(p.pid, signal.SIGTERM)
                except Exception:
                    p.terminate()


if __name__ == "__main__":
    raise SystemExit(main())
