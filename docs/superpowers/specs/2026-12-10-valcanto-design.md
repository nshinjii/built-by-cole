# VALCANTO – design

## Intent
VALCANTO is a SaaS app for barbershops, salons and other local service businesses.
It helps them talk to customers, manage client relationships and hand everyday
admin to AI. The website is a premium marketing landing page plus a working app
dashboard. The landing page wins interest; the app convinces people to subscribe,
so the app gets most of the effort.

Cole wants the same site built twice – once on a Python backend, once on a Rust
backend – to compare which comes out better.

## Goals
- Landing page: hero, features, how it works, live app preview, pricing (Free,
  Starter, Pro, Business), FAQ, sign-up call to action.
- App: Dashboard, Clients (CRM), AI Inbox, Bookings calendar (drag to reschedule),
  Automations, Campaigns, Content Studio (social previews), Business profile,
  Export (CSV / copy), Plans & billing page, sign-up / sign-in.
- Apple-inspired liquid glass look, dark and light themes, smooth motion.
- Custom VALCANTO wordmark; the V is a tick with an ember spark and works alone
  as the app icon.
- Name is always spelled VALCANTO.

## Non-goals
- Real payments, real SMS/email sending, real AI model calls.
- Deployment (GitHub Pages can't run either server).

## Anti-goals
- Looking like a generic AI landing page or a portfolio piece.
- The two versions drifting apart so the comparison stops being fair.

## Approaches considered
1. **One shared frontend, two backends with the same API** (chosen). Identical
   HTML/CSS/JS served by FastAPI and by Axum. Each backend does the real work:
   accounts, sessions, SQLite storage, demo seed data, the AI template engine
   and CSV export. Fair comparison of the backends; one place to polish the UI.
2. Server-rendered templates in each language (Jinja vs Askama). Shows more
   language-specific code, but doubles the UI work and the two would drift.
3. Frontend-only with a mock API. Fast, but then Python and Rust do almost
   nothing and there's nothing to compare.

## The how
- `valcanto/web/` – shared static frontend (vanilla JS, no build step).
- `valcanto/python/` – FastAPI + SQLite (stdlib sqlite3), password hashing with
  hashlib scrypt, cookie sessions.
- `valcanto/rust/` – Axum + rusqlite (bundled), scrypt/argon2, cookie sessions.
- Both expose the same JSON API under `/api/...` and the same seed data, so the
  frontend can't tell them apart.
- New accounts get a seeded demo shop ("Northside Barber Co.") so the app is
  full straight away.
- The "AI" is a deterministic template engine fed by the business profile
  (tone, services, offers) and the client's history.

## Left to the builder
Exact copy, colours within the ember/violet direction, chart details, animation
timing.
