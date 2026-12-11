"""Makes the same calls on both servers and prints any response that differs."""
import json
import sys
import uuid

import httpx

CALLS = [
    ("GET", "/api/dashboard", None), ("GET", "/api/clients", None), ("GET", "/api/clients/3", None),
    ("GET", "/api/bookings", None), ("GET", "/api/conversations", None), ("GET", "/api/conversations/3", None),
    ("POST", "/api/ai/reply", {"conversation_id": 1}), ("POST", "/api/ai/reply", {"conversation_id": 2, "variant": 1}),
    ("POST", "/api/ai/reply", {"conversation_id": 3}), ("POST", "/api/ai/reply", {"conversation_id": 4}),
    ("POST", "/api/ai/campaign", {"goal": "quiet_day", "audience": "vip"}),
    ("POST", "/api/ai/content", {"platform": "tiktok", "topic": "Beard trims & hot towels", "variant": 5}),
    ("GET", "/api/automations", None), ("GET", "/api/campaigns", None), ("GET", "/api/posts", None),
    ("GET", "/api/profile", None), ("GET", "/api/plan", None),
    ("GET", "/api/export/clients.csv", None), ("GET", "/api/export/bookings.csv", None),
]

out = {}
for port in (8001, 8002):
    with httpx.Client(base_url=f"http://127.0.0.1:{port}") as c:
        c.post("/api/auth/signup", json={"name": "P", "email": f"p{uuid.uuid4().hex}@x.co", "password": "12345678"})
        responses = [c.request(m, p, json=b) for m, p, b in CALLS]
        out[port] = [(r.status_code, r.text) for r in responses]

diffs = 0
for (m, p, _), (sa, ta), (sb, tb) in zip(CALLS, out[8001], out[8002]):
    try:
        same = sa == sb and json.loads(ta) == json.loads(tb)
    except ValueError:
        same = sa == sb and ta == tb
    if not same:
        diffs += 1
        print("DIFF", m, p, sa, sb, "\n  py:", ta[:300], "\n  rs:", tb[:300])
print(f"{len(CALLS) - diffs}/{len(CALLS)} identical")
sys.exit(1 if diffs else 0)
