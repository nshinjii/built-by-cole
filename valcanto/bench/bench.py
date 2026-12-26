"""Runs the same load against the Python and Rust servers and prints a table.

Usage, from valcanto/:  python3 bench/bench.py
Needs the Rust release build (cargo build --release in rust/) and the Python
requirements installed. Each server gets a fresh database in a temp folder.
"""
import asyncio
import os
import statistics
import subprocess
import tempfile
import time
from pathlib import Path

import httpx

HERE = Path(__file__).resolve().parent.parent
SERVERS = {
    "Python": (["uvicorn", "app.main:app", "--port", "8101", "--log-level", "warning"], HERE / "python", 8101),
    "Rust": ([str(HERE / "rust/target/release/valcanto")], HERE / "rust", 8102),
}
ROUTES = ["/api/dashboard", "/api/clients", "/api/bookings?from=2026-12-07&to=2026-12-13", "/api/conversations"]
SEQUENTIAL = 400      # per route, one at a time: latency
CONCURRENT = 4000     # spread over the routes, 32 at once: throughput
WORKERS = 32


def rss_mb(pid: int) -> float:
    for line in Path(f"/proc/{pid}/status").read_text().splitlines():
        if line.startswith("VmRSS:"):
            return int(line.split()[1]) / 1024
    return 0.0


async def run(name: str) -> dict:
    cmd, cwd, port = SERVERS[name]
    base = f"http://127.0.0.1:{port}"
    db = Path(tempfile.mkdtemp()) / "bench.db"
    env = {**os.environ, "PORT": str(port), "VALCANTO_DB": str(db)}
    t0 = time.perf_counter()
    proc = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with httpx.AsyncClient(base_url=base, timeout=10) as c:
            while True:
                try:
                    if (await c.get("/")).status_code == 200:
                        break
                except httpx.TransportError:
                    await asyncio.sleep(0.005)
            start_ms = (time.perf_counter() - t0) * 1000
            idle = rss_mb(proc.pid)

            t = time.perf_counter()
            r = await c.post("/api/auth/signup", json={"name": "Bench", "email": "bench@example.com", "password": "benchmark1"})
            signup_ms = (time.perf_counter() - t) * 1000
            assert r.status_code == 201, r.text

            for path in ROUTES:  # warm up
                await c.get(path)
            lat = {}
            for path in ROUTES:
                times = []
                for _ in range(SEQUENTIAL):
                    t = time.perf_counter()
                    r = await c.get(path)
                    times.append((time.perf_counter() - t) * 1000)
                    assert r.status_code == 200
                times.sort()
                lat[path] = (statistics.median(times), times[int(len(times) * 0.99)])

            queue = asyncio.Queue()
            for i in range(CONCURRENT):
                queue.put_nowait(ROUTES[i % len(ROUTES)])

            async def worker():
                while not queue.empty():
                    path = queue.get_nowait()
                    assert (await c.get(path)).status_code == 200

            t = time.perf_counter()
            await asyncio.gather(*(worker() for _ in range(WORKERS)))
            rps = CONCURRENT / (time.perf_counter() - t)
            loaded = rss_mb(proc.pid)
    finally:
        proc.terminate()
        proc.wait()
    return {"start_ms": start_ms, "signup_ms": signup_ms, "lat": lat, "rps": rps, "idle": idle, "loaded": loaded}


def loc(paths, ext):
    return sum(len(p.read_text().splitlines()) for root in paths for p in Path(root).rglob(f"*{ext}"))


async def main():
    results = {name: await run(name) for name in SERVERS}
    py, rs = results["Python"], results["Rust"]
    rows = [("Start-up until first page", f"{py['start_ms']:.0f} ms", f"{rs['start_ms']:.0f} ms"),
            ("Sign up (hash password, seed shop)", f"{py['signup_ms']:.0f} ms", f"{rs['signup_ms']:.0f} ms")]
    for path in ROUTES:
        short = path.split("?")[0]
        rows.append((f"GET {short} median / p99",
                     f"{py['lat'][path][0]:.2f} / {py['lat'][path][1]:.2f} ms",
                     f"{rs['lat'][path][0]:.2f} / {rs['lat'][path][1]:.2f} ms"))
    rows += [(f"Throughput, {WORKERS} at once", f"{py['rps']:.0f} req/s", f"{rs['rps']:.0f} req/s"),
             ("Memory idle / after load", f"{py['idle']:.0f} / {py['loaded']:.0f} MB", f"{rs['idle']:.0f} / {rs['loaded']:.0f} MB"),
             ("Lines of backend code", str(loc([HERE / "python/app"], ".py")), str(loc([HERE / "rust/src"], ".rs")))]
    print("| | Python | Rust |\n|---|---|---|")
    for r in rows:
        print(f"| {r[0]} | {r[1]} | {r[2]} |")


asyncio.run(main())
