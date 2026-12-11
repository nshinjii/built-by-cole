# VALCANTO

VALCANTO is an AI front desk for barbershops, salons and other local service businesses. It answers messages in the shop's own voice, fills the calendar, wins back regulars and writes social posts.

This folder holds the same website built twice: once with a **Python** backend and once with a **Rust** backend. Both serve the same landing page and the same app from `web/`, follow the same rules in `shared/README.md`, and pass the same tests. That way the only difference between them is the backend language.

```
valcanto/
  web/       landing page (index.html) and the app (app.html), plain HTML, CSS and JS
  shared/    demo shop data, AI templates and the rules both backends follow
  python/    FastAPI + SQLite backend, port 8001
  rust/      Axum + SQLite backend, port 8002
  tests/     contract tests and a parity check that run against either backend
  bench/     the speed and size comparison below
```

## Run it

Python (needs Python 3.11 or newer; `run.sh` installs FastAPI and uvicorn first):

```bash
cd valcanto/python && ./run.sh
```

Then open http://localhost:8001

Rust (needs Rust 1.85 or newer):

```bash
cd valcanto/rust && ./run.sh
```

Then open http://localhost:8002

On either one, click **Try the live demo** to land in a ready-made shop, Northside Barber Co. in Leeds. It has 42 clients, 300-odd bookings, an inbox and campaigns. You can also make your own account. A new account starts with the same demo shop, under your own business name.

### Or just open one file

`dist/valcanto.html` is the whole site, landing page and app, in a single file. Double-click it and it opens in your browser, with no server needed. Here the API runs inside the page (`standalone/mock-api.js` follows the same rules as both backends), and your shop is saved in your browser. Rebuild it after changing `web/` with `python3 standalone/build.py`.

## What's in the app

- **Today**: takings, bookings, rebook rate, a 14-day takings chart, today's chairs, who's due a visit, and suggestions from VALCANTO.
- **Inbox**: texts, Instagram and WhatsApp messages in one place. "Write it for me" drafts a reply in your shop's tone.
- **Calendar**: day view (one column per barber), week view and month view. Drag a booking to move it; clashes are refused.
- **Clients**: search, tags, visit history, spend, usual gap between visits, and notes that save as you type.
- **Campaigns**: pick a goal (win back regulars, fill a quiet day, launch a service, holiday rush) and an audience. VALCANTO writes the text and shows a phone preview.
- **Automations**: reminders, rebooking nudges, review requests, birthday treats, no-show follow-ups and welcome messages.
- **Content Studio**: posts for Instagram, TikTok, Facebook and Google, with live previews and a library.
- **Business profile**: hours, team, services and the tone VALCANTO writes in.
- **Plan & billing**: the Free, Starter, Pro and Business plans, with real limits on clients and AI drafts.
- **Export**: clients and bookings as CSV.
- Plus a light and a dark theme, ⌘K search, notifications, and a phone layout with a bottom tab bar.

The "AI" is a set of templates (`shared/ai.json`), so the demo works offline, costs nothing and gives the same answer on both backends. Swapping in a real model later only touches `ai.py` and `ai.rs`.

## Test it

Start a server, then point the tests at it:

```bash
cd valcanto/tests && BASE_URL=http://127.0.0.1:8001 python3 -m pytest -q
```

```bash
cd valcanto/tests && BASE_URL=http://127.0.0.1:8002 python3 -m pytest -q
```

With both servers running, `python3 parity.py` makes the same calls to each and checks the answers match.

Latest run: 21 of 21 tests pass on both backends, and 19 of 19 parity checks match.

## Python vs Rust

Measured with `python3 bench/bench.py` on a 4-core Linux cloud machine. Each server gets a fresh database and the same account and requests. Python runs one uvicorn worker, which is how `run.sh` starts it.

| | Python | Rust |
|---|---|---|
| Start-up until first page | 362 ms | 14 ms |
| Sign up (hash password, seed shop) | 76 ms | 57 ms |
| GET /api/dashboard median / p99 | 6.80 / 10.76 ms | 2.29 / 3.87 ms |
| GET /api/clients median / p99 | 4.81 / 7.88 ms | 1.45 / 2.67 ms |
| GET /api/bookings median / p99 | 3.47 / 6.33 ms | 1.35 / 2.14 ms |
| GET /api/conversations median / p99 | 3.04 / 4.21 ms | 1.38 / 2.17 ms |
| Throughput, 32 at once | 244 req/s | 970 req/s |
| Memory idle / after load | 48 / 63 MB | 7 / 10 MB |
| Lines of backend code | 1,066 | 1,571 |
| What you ship | Python 3.13 + 15 MB of packages | one 4.9 MB binary |
| Dependencies | 2 direct (FastAPI, uvicorn), about a dozen packages in all | 118 crates, compiled into the binary |
| First build | none | about 1 to 2 minutes; then a few seconds |

The load comes from a Python client, so Rust's throughput figure is held back by the client, not the server. Rust's real ceiling is higher.

### What came out better

- **Rust is the faster, lighter server.** Every request is about 3x quicker, it handles about 4x the load, it starts in 14 ms, and it uses about a sixth of the memory. On a small cloud plan that means more shops per server and no cold-start pause.
- **Python was quicker to write and is easier to change.** It needs about a third less code. Changes show up on restart with no compile step, and the code is easier to read for someone new.
- **The person using the app can't tell them apart.** Both answer in single-digit milliseconds, well below what anyone notices. They share the same frontend, and that is where most of the polish lives.

Our pick: build new features in Python while the product is still changing week to week. Run Rust in production once the API settles, or as soon as hosting cost or cold starts start to matter. The shared contract tests make that switch safe, because any backend that passes them behaves the same.

## Notes

- Sessions are HttpOnly, SameSite=Lax cookies. Passwords are hashed with scrypt, and both backends can read each other's hashes.
- Every account owns one workspace, stored as a JSON document in SQLite. Set `VALCANTO_DB` to choose the file and `PORT` to choose the Rust port.
- The fonts (Bricolage Grotesque and Instrument Sans) and Motion are vendored with their licences, so nothing loads from a CDN.
