"""Business rules shared by the routes: seeding, bookings, dashboard maths, plans, CSV.
The rules are written down in ../shared/README.md."""
import copy
import datetime as dt
import json
from pathlib import Path

SHARED = Path(__file__).resolve().parents[2] / "shared"
SEED = json.loads((SHARED / "seed.json").read_text())

PLANS = [
    {"id": "free", "name": "Free", "price": 0, "clients": 50, "ai": 25},
    {"id": "starter", "name": "Starter", "price": 19, "clients": 500, "ai": 300},
    {"id": "pro", "name": "Pro", "price": 49, "clients": None, "ai": 2000},
    {"id": "business", "name": "Business", "price": 99, "clients": None, "ai": None},
]
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


class ApiError(Exception):
    def __init__(self, status: int, message: str):
        self.status = status
        self.message = message


def plan_info(plan_id: str) -> dict:
    return next(p for p in PLANS if p["id"] == plan_id)


# time helpers ---------------------------------------------------------------

def now() -> dt.datetime:
    return dt.datetime.now().replace(second=0, microsecond=0)


def today() -> dt.date:
    return now().date()


def fmt_dt(d: dt.datetime) -> str:
    return d.strftime("%Y-%m-%dT%H:%M")


def parse_dt(s: str) -> dt.datetime:
    try:
        return dt.datetime.strptime(s, "%Y-%m-%dT%H:%M")
    except (TypeError, ValueError):
        raise ApiError(400, "Use a start time like 2026-12-24T10:30.")


def booking_date(b: dict) -> dt.date:
    return dt.date.fromisoformat(b["start"][:10])


# seeding --------------------------------------------------------------------

def seed_workspace(business_name: str | None) -> dict:
    s = copy.deepcopy(SEED)
    n, t = now(), today()
    if business_name:
        s["business"]["name"] = business_name
    for c in s["clients"]:
        c["created"] = (t - dt.timedelta(days=c.pop("created_days_ago"))).isoformat()
    prices = {svc["id"]: svc["price"] for svc in s["services"]}
    for b in s["bookings"]:
        b["price"] = prices[b["service_id"]]
        day = t + dt.timedelta(days=b.pop("day"))
        b["start"] = f"{day.isoformat()}T{b.pop('time')}"
    for conv in s["conversations"]:
        for m in conv["messages"]:
            m["at"] = fmt_dt(n - dt.timedelta(minutes=m.pop("minutes_ago")))
    for a in s["activity"]:
        a["at"] = fmt_dt(n - dt.timedelta(minutes=a.pop("minutes_ago")))
    for c in s["campaigns"]:
        c["sent_at"] = (t - dt.timedelta(days=c.pop("days_ago"))).isoformat()
    for p in s["posts"]:
        p["date"] = (t - dt.timedelta(days=p.pop("days_ago"))).isoformat()
    s["usage"] = {"month": t.strftime("%Y-%m"), "ai": 0}
    s["next_id"] = 1000
    return s


def next_id(ws: dict) -> int:
    ws["next_id"] += 1
    return ws["next_id"]


def log(ws: dict, text: str) -> None:
    ws["activity"].insert(0, {"at": fmt_dt(now()), "text": text})
    del ws["activity"][50:]


def find(items: list, item_id: int, what: str) -> dict:
    for it in items:
        if it["id"] == item_id:
            return it
    raise ApiError(404, f"That {what} doesn't exist.")


def first_name(name: str) -> str:
    return name.split()[0] if name.split() else name


# clients --------------------------------------------------------------------

def client_summary(ws: dict, c: dict) -> dict:
    done = [b for b in ws["bookings"] if b["client_id"] == c["id"] and b["status"] == "done"]
    t = today().isoformat()
    upcoming = sorted(b["start"] for b in ws["bookings"]
                      if b["client_id"] == c["id"] and b["status"] == "booked" and b["start"][:10] >= t)
    return {
        **c,
        "visits": len(done),
        "last_visit": max((b["start"][:10] for b in done), default=None),
        "total_spend": sum(b["price"] for b in done),
        "next_booking": upcoming[0] if upcoming else None,
    }


def client_limit_check(ws: dict, plan_id: str) -> None:
    p = plan_info(plan_id)
    if p["clients"] is not None and len(ws["clients"]) >= p["clients"]:
        raise ApiError(403, f"Your {p['name']} plan includes {p['clients']} clients. Upgrade to add more.")


# bookings -------------------------------------------------------------------

def enrich(ws: dict, b: dict) -> dict:
    client = next((c for c in ws["clients"] if c["id"] == b["client_id"]), None)
    staff = next((s for s in ws["staff"] if s["id"] == b["staff_id"]), None)
    svc = next((s for s in ws["services"] if s["id"] == b["service_id"]), None)
    return {
        "id": b["id"], "client_id": b["client_id"],
        "client_name": client["name"] if client else "Deleted client",
        "staff_id": b["staff_id"], "staff_name": staff["name"] if staff else "",
        "service_id": b["service_id"], "service_name": svc["name"] if svc else "",
        "start": b["start"], "duration": b.get("duration") or (svc["duration"] if svc else 30),
        "price": b["price"], "status": b["status"],
    }


def clashes(ws: dict, staff_id: int, start: dt.datetime, duration: int, ignore: int | None = None) -> bool:
    end = start + dt.timedelta(minutes=duration)
    for b in ws["bookings"]:
        if b["id"] == ignore or b["staff_id"] != staff_id or b["status"] == "cancelled":
            continue
        bs = parse_dt(b["start"])
        be = bs + dt.timedelta(minutes=enrich(ws, b)["duration"])
        if start < be and bs < end:
            return True
    return False


def staff_first(ws: dict, staff_id: int) -> str:
    s = next((s for s in ws["staff"] if s["id"] == staff_id), None)
    return first_name(s["name"]) if s else "That team member"


def next_free_slot(ws: dict, staff_id: int) -> str:
    n = now()
    rounded = n + dt.timedelta(minutes=(-n.minute) % 15)
    for offset in range(14):
        day = n.date() + dt.timedelta(days=offset)
        hours = ws["business"]["hours"][day.weekday()]
        open_t = dt.datetime.combine(day, dt.time.fromisoformat(hours["open"]))
        close_t = dt.datetime.combine(day, dt.time.fromisoformat(hours["close"]))
        t = max(open_t, rounded) if offset == 0 else open_t
        while t + dt.timedelta(minutes=30) <= close_t:
            if not clashes(ws, staff_id, t, 30):
                label = "today" if offset == 0 else "tomorrow" if offset == 1 else WEEKDAYS[day.weekday()]
                return f"{label} at {t.strftime('%H:%M')}"
            t += dt.timedelta(minutes=15)
    return "later this week"


def quietest_day(ws: dict) -> tuple[dt.date, int]:
    t = today()
    best = None
    for offset in range(1, 8):
        day = t + dt.timedelta(days=offset)
        k = sum(1 for b in ws["bookings"] if b["status"] != "cancelled" and booking_date(b) == day)
        if best is None or k < best[1]:
            best = (day, k)
    return best


# dashboard ------------------------------------------------------------------

def plural(n: int, word: str) -> str:
    return f"{n} {word}" if n == 1 else f"{n} {word}s"


def overdue_clients(ws: dict) -> list[dict]:
    t = today()
    out = []
    for c in ws["clients"]:
        s = client_summary(ws, c)
        if s["last_visit"] and not s["next_booking"]:
            days = (t - dt.date.fromisoformat(s["last_visit"])).days
            if days > 42:
                out.append({"id": c["id"], "name": c["name"], "days_since": days,
                            "last_visit": s["last_visit"], "phone": c["phone"]})
    out.sort(key=lambda x: -x["days_since"])
    return out


def audience_count(ws: dict, audience: str) -> int:
    t = today()
    if audience == "all":
        return len(ws["clients"])
    if audience == "overdue":
        return len(overdue_clients(ws))
    if audience == "vip":
        return sum(1 for c in ws["clients"] if "VIP" in c["tags"])
    if audience == "new":
        return sum(1 for c in ws["clients"] if (t - dt.date.fromisoformat(c["created"])).days <= 30)
    raise ApiError(400, "Choose an audience: all, overdue, vip or new.")


def dashboard(ws: dict) -> dict:
    t = today()
    done = [b for b in ws["bookings"] if b["status"] == "done"]
    series = []
    for offset in range(13, -1, -1):
        day = t - dt.timedelta(days=offset)
        series.append({"date": day.isoformat(),
                       "amount": sum(b["price"] for b in done if booking_date(b) == day)})
    todays = sorted((enrich(ws, b) for b in ws["bookings"]
                     if b["status"] != "cancelled" and booking_date(b) == t), key=lambda b: b["start"])

    recent, rebooked = 0, 0
    for c in ws["clients"]:
        s = client_summary(ws, c)
        if s["last_visit"] and (t - dt.date.fromisoformat(s["last_visit"])).days <= 60:
            recent += 1
            rebooked += 1 if s["next_booking"] else 0
    overdue = overdue_clients(ws)

    suggestions = []
    unread = [cv for cv in sort_conversations(ws) if cv["unread"]]
    if unread:
        names = [first_name(client_name(ws, cv["client_id"])) for cv in unread[:2]]
        suggestions.append({"id": "inbox", "title": f"Reply to {plural(len(unread), 'message')}",
                            "body": f"{' and '.join(names)} {'is' if len(names) == 1 else 'are'} waiting. VALCANTO has replies ready.",
                            "action": "inbox"})
    if overdue:
        suggestions.append({"id": "winback", "title": f"Win back {plural(len(overdue), 'client')}",
                            "body": "They're past their usual visit. Send them a \"We miss you\" offer?",
                            "action": "campaign:winback"})
    qday, k = quietest_day(ws)
    suggestions.append({"id": "quiet", "title": f"Fill {WEEKDAYS[qday.weekday()]}'s empty chairs",
                        "body": (f"Only {plural(k, 'booking')} so far." if k else "Nothing booked yet.")
                        + " A quiet-day offer usually fills 4 to 6 slots.",
                        "action": "campaign:quiet_day"})
    week = {(t + dt.timedelta(days=i)).strftime("%m-%d") for i in range(7)}
    bdays = sum(1 for c in ws["clients"] if c.get("birthday") in week)
    if bdays:
        suggestions.append({"id": "birthdays", "title": f"{plural(bdays, 'birthday')} this week",
                            "body": "Turn on Birthday treat to send 20% off automatically.",
                            "action": "automations"})

    month = t.strftime("%Y-%m")
    return {
        "stats": {
            "revenue_week": sum(b["price"] for b in done if 0 <= (t - booking_date(b)).days <= 6),
            "bookings_today": len(todays),
            "rebook_rate": (rebooked * 100) // recent if recent else 0,
            "new_clients_month": sum(1 for c in ws["clients"] if c["created"][:7] == month),
        },
        "revenue_series": series,
        "today": todays,
        "overdue": overdue[:6],
        "overdue_count": len(overdue),
        "suggestions": suggestions,
        "activity": ws["activity"][:8],
    }


# conversations --------------------------------------------------------------

def client_name(ws: dict, client_id: int) -> str:
    c = next((c for c in ws["clients"] if c["id"] == client_id), None)
    return c["name"] if c else "Deleted client"


def sort_conversations(ws: dict) -> list[dict]:
    return sorted(ws["conversations"], key=lambda cv: cv["messages"][-1]["at"] if cv["messages"] else "",
                  reverse=True)


# usage ----------------------------------------------------------------------

def use_ai(ws: dict, plan_id: str) -> None:
    month = today().strftime("%Y-%m")
    if ws["usage"]["month"] != month:
        ws["usage"] = {"month": month, "ai": 0}
    p = plan_info(plan_id)
    if p["ai"] is not None and ws["usage"]["ai"] >= p["ai"]:
        raise ApiError(403, f"You've used all {p['ai']} AI drafts on the {p['name']} plan this month. Upgrade for more.")
    ws["usage"]["ai"] += 1


# csv ------------------------------------------------------------------------

def csv_field(value) -> str:
    s = "" if value is None else str(value)
    if any(ch in s for ch in ',"\n\r'):
        return '"' + s.replace('"', '""') + '"'
    return s


def to_csv(header: list[str], rows: list[list]) -> str:
    return "".join(",".join(csv_field(v) for v in row) + "\r\n" for row in [header, *rows])
