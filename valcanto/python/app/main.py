"""VALCANTO - Python edition (FastAPI)."""
import os
from pathlib import Path
from typing import Any

from fastapi import Body, Depends, FastAPI, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import ai, auth, logic
from .logic import ApiError
from .store import Store

WEB = Path(__file__).resolve().parents[2] / "web"
COOKIE = "valcanto_session"

app = FastAPI(title="VALCANTO", docs_url=None, redoc_url=None, openapi_url=None)
store = Store(Path(os.environ.get("VALCANTO_DB", Path(__file__).resolve().parents[1] / "valcanto.db")))
app.mount("/static", StaticFiles(directory=WEB / "static"), name="static")

Json = dict[str, Any]


@app.exception_handler(ApiError)
def api_error(_: Request, exc: ApiError):
    return JSONResponse({"error": exc.message}, status_code=exc.status)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "same-origin"
    return response


@app.get("/")
def landing():
    return FileResponse(WEB / "index.html")


@app.get("/app")
def app_shell():
    return FileResponse(WEB / "app.html")


# auth -----------------------------------------------------------------------

class Ctx:
    def __init__(self, user: dict):
        self.user = user
        self.ws = store.load(user["id"])

    def save(self) -> None:
        store.save(self.user["id"], self.ws)


def current(request: Request) -> Ctx:
    token = request.cookies.get(COOKIE)
    user = store.user_for_session(token) if token else None
    if not user:
        raise ApiError(401, "Sign in to continue.")
    return Ctx(user)


def public_user(user: dict) -> Json:
    return {"name": user["name"], "email": user["email"], "plan": user["plan"]}


def start_session(response: Response, user: dict) -> None:
    token = auth.new_token()
    store.add_session(token, user["id"])
    response.set_cookie(COOKIE, token, httponly=True, samesite="lax", max_age=60 * 60 * 24 * 30)


@app.post("/api/auth/signup", status_code=201)
def signup(response: Response, body: Json = Body(...)):
    name = str(body.get("name") or "").strip()
    email = str(body.get("email") or "").strip().lower()
    password = str(body.get("password") or "")
    business = str(body.get("business") or "").strip()
    if not name:
        raise ApiError(400, "Enter your name.")
    if not auth.valid_email(email):
        raise ApiError(400, "Enter an email address like you@yourshop.com.")
    if len(password) < 8:
        raise ApiError(400, "Use a password with at least 8 characters.")
    user = store.create_user(name, email, auth.hash_password(password), logic.seed_workspace(business or None))
    if not user:
        raise ApiError(409, "An account with that email already exists.")
    start_session(response, user)
    return {"user": public_user(user)}


@app.post("/api/auth/signin")
def signin(response: Response, body: Json = Body(...)):
    email = str(body.get("email") or "").strip().lower()
    user = store.user_by_email(email)
    if not user or not auth.check_password(str(body.get("password") or ""), user["password"]):
        raise ApiError(401, "That email and password don't match.")
    start_session(response, user)
    return {"user": public_user(user)}


@app.post("/api/auth/demo", status_code=201)
def demo(response: Response):
    email = f"guest-{auth.new_token()[:12]}@demo.valcanto.app"
    user = store.create_user("Guest", email, auth.hash_password(auth.new_token()), logic.seed_workspace(None))
    start_session(response, user)
    return {"user": public_user(user)}


@app.post("/api/auth/signout")
def signout(request: Request, response: Response):
    token = request.cookies.get(COOKIE)
    if token:
        store.drop_session(token)
    response.delete_cookie(COOKIE)
    return {"ok": True}


@app.get("/api/me")
def me(ctx: Ctx = Depends(current)):
    return {"user": public_user(ctx.user), "business": {"name": ctx.ws["business"]["name"]}}


# dashboard ------------------------------------------------------------------

@app.get("/api/dashboard")
def dashboard(ctx: Ctx = Depends(current)):
    return logic.dashboard(ctx.ws)


# clients --------------------------------------------------------------------

CLIENT_FIELDS = {"name": "", "phone": "", "email": "", "tags": [], "notes": "", "preferred_staff": 1, "birthday": ""}


def clean_client(body: Json, base: Json) -> Json:
    out = dict(base)
    for key, default in CLIENT_FIELDS.items():
        if key in body:
            value = body[key]
            if key == "tags":
                value = [str(t).strip() for t in (value or []) if str(t).strip()]
            elif key == "preferred_staff":
                value = int(value or 1)
            else:
                value = str(value or "").strip()
            out[key] = value
        elif key not in out:
            out[key] = default
    if not out["name"]:
        raise ApiError(400, "Give the client a name.")
    return out


@app.get("/api/clients")
def list_clients(q: str = "", ctx: Ctx = Depends(current)):
    q = q.strip().lower()
    rows = [logic.client_summary(ctx.ws, c) for c in ctx.ws["clients"]]
    if q:
        rows = [r for r in rows if q in " ".join([r["name"], r["phone"], r["email"], *r["tags"]]).lower()]
    return sorted(rows, key=lambda r: r["name"])


@app.post("/api/clients", status_code=201)
def create_client(body: Json = Body(...), ctx: Ctx = Depends(current)):
    logic.client_limit_check(ctx.ws, ctx.user["plan"])
    client = clean_client(body, {"id": logic.next_id(ctx.ws), "created": logic.today().isoformat()})
    ctx.ws["clients"].append(client)
    logic.log(ctx.ws, f"New client {client['name']} added")
    ctx.save()
    return logic.client_summary(ctx.ws, client)


@app.get("/api/clients/{client_id}")
def get_client(client_id: int, ctx: Ctx = Depends(current)):
    c = logic.find(ctx.ws["clients"], client_id, "client")
    history = sorted((logic.enrich(ctx.ws, b) for b in ctx.ws["bookings"] if b["client_id"] == client_id),
                     key=lambda b: b["start"], reverse=True)
    convo = next((cv["id"] for cv in ctx.ws["conversations"] if cv["client_id"] == client_id), None)
    return {**logic.client_summary(ctx.ws, c), "bookings": history, "conversation_id": convo}


@app.put("/api/clients/{client_id}")
def update_client(client_id: int, body: Json = Body(...), ctx: Ctx = Depends(current)):
    c = logic.find(ctx.ws["clients"], client_id, "client")
    c.update(clean_client(body, c))
    ctx.save()
    return logic.client_summary(ctx.ws, c)


@app.delete("/api/clients/{client_id}")
def delete_client(client_id: int, ctx: Ctx = Depends(current)):
    logic.find(ctx.ws["clients"], client_id, "client")
    ws = ctx.ws
    ws["clients"] = [c for c in ws["clients"] if c["id"] != client_id]
    ws["bookings"] = [b for b in ws["bookings"] if b["client_id"] != client_id]
    ws["conversations"] = [cv for cv in ws["conversations"] if cv["client_id"] != client_id]
    ctx.save()
    return {"ok": True}


# bookings -------------------------------------------------------------------

STATUSES = {"booked", "done", "no_show", "cancelled"}


@app.get("/api/bookings")
def list_bookings(request: Request, ctx: Ctx = Depends(current)):
    lo = request.query_params.get("from", "")
    hi = request.query_params.get("to", "9999-12-31")
    rows = [logic.enrich(ctx.ws, b) for b in ctx.ws["bookings"] if lo <= b["start"][:10] <= hi]
    return sorted(rows, key=lambda b: b["start"])


def check_refs(ws: Json, client_id, staff_id, service_id) -> Json:
    if not any(c["id"] == client_id for c in ws["clients"]):
        raise ApiError(400, "Pick a client for this booking.")
    if not any(s["id"] == staff_id for s in ws["staff"]):
        raise ApiError(400, "Pick who's doing this booking.")
    svc = next((s for s in ws["services"] if s["id"] == service_id), None)
    if not svc:
        raise ApiError(400, "Pick a service for this booking.")
    return svc


@app.post("/api/bookings", status_code=201)
def create_booking(body: Json = Body(...), ctx: Ctx = Depends(current)):
    ws = ctx.ws
    svc = check_refs(ws, body.get("client_id"), body.get("staff_id"), body.get("service_id"))
    start = logic.parse_dt(body.get("start"))
    if logic.clashes(ws, body["staff_id"], start, svc["duration"]):
        raise ApiError(409, f"{logic.staff_first(ws, body['staff_id'])} is already booked at that time.")
    b = {"id": logic.next_id(ws), "client_id": body["client_id"], "staff_id": body["staff_id"],
         "service_id": svc["id"], "start": logic.fmt_dt(start), "status": "booked", "price": svc["price"]}
    ws["bookings"].append(b)
    logic.log(ws, f"{logic.client_name(ws, b['client_id'])} booked a {svc['name'].lower()} "
                  f"with {logic.staff_first(ws, b['staff_id'])}")
    ctx.save()
    return logic.enrich(ws, b)


@app.put("/api/bookings/{booking_id}")
def update_booking(booking_id: int, body: Json = Body(...), ctx: Ctx = Depends(current)):
    ws = ctx.ws
    b = logic.find(ws["bookings"], booking_id, "booking")
    new = dict(b)
    if "start" in body:
        new["start"] = logic.fmt_dt(logic.parse_dt(body["start"]))
    if "staff_id" in body:
        new["staff_id"] = body["staff_id"]
    if "service_id" in body:
        new["service_id"] = body["service_id"]
    if "status" in body:
        if body["status"] not in STATUSES:
            raise ApiError(400, "Status must be booked, done, no_show or cancelled.")
        new["status"] = body["status"]
    svc = check_refs(ws, new["client_id"], new["staff_id"], new["service_id"])
    new["price"] = svc["price"] if new["service_id"] != b["service_id"] else b["price"]
    moved = new["start"] != b["start"] or new["staff_id"] != b["staff_id"] or new["service_id"] != b["service_id"]
    if moved and new["status"] != "cancelled" and logic.clashes(
            ws, new["staff_id"], logic.parse_dt(new["start"]), svc["duration"], ignore=b["id"]):
        raise ApiError(409, f"{logic.staff_first(ws, new['staff_id'])} is already booked at that time.")
    if new["start"] != b["start"]:
        when = logic.parse_dt(new["start"])
        logic.log(ws, f"Moved {logic.client_name(ws, b['client_id'])}'s booking to "
                      f"{logic.WEEKDAYS[when.weekday()]} {when.strftime('%H:%M')}")
    b.update(new)
    ctx.save()
    return logic.enrich(ws, b)


@app.delete("/api/bookings/{booking_id}")
def delete_booking(booking_id: int, ctx: Ctx = Depends(current)):
    logic.find(ctx.ws["bookings"], booking_id, "booking")
    ctx.ws["bookings"] = [b for b in ctx.ws["bookings"] if b["id"] != booking_id]
    ctx.save()
    return {"ok": True}


# inbox ----------------------------------------------------------------------

def convo_out(ws: Json, cv: Json, full: bool) -> Json:
    out = {"id": cv["id"], "client_id": cv["client_id"], "client_name": logic.client_name(ws, cv["client_id"]),
           "channel": cv["channel"], "unread": cv["unread"]}
    if full:
        client = next((c for c in ws["clients"] if c["id"] == cv["client_id"]), None)
        out["messages"] = cv["messages"]
        out["client"] = logic.client_summary(ws, client) if client else None
    else:
        out["last"] = cv["messages"][-1] if cv["messages"] else None
    return out


@app.get("/api/conversations")
def list_conversations(ctx: Ctx = Depends(current)):
    return [convo_out(ctx.ws, cv, False) for cv in logic.sort_conversations(ctx.ws)]


@app.get("/api/conversations/{cid}")
def get_conversation(cid: int, ctx: Ctx = Depends(current)):
    cv = logic.find(ctx.ws["conversations"], cid, "conversation")
    if cv["unread"]:
        cv["unread"] = False
        ctx.save()
    return convo_out(ctx.ws, cv, True)


@app.post("/api/conversations/{cid}/messages")
def send_message(cid: int, body: Json = Body(...), ctx: Ctx = Depends(current)):
    cv = logic.find(ctx.ws["conversations"], cid, "conversation")
    text = str(body.get("body") or "").strip()
    if not text:
        raise ApiError(400, "Write a message before sending.")
    cv["messages"].append({"from": "shop", "body": text, "at": logic.fmt_dt(logic.now())})
    cv["unread"] = False
    ctx.save()
    return convo_out(ctx.ws, cv, True)


@app.post("/api/ai/reply")
def ai_reply(body: Json = Body(...), ctx: Ctx = Depends(current)):
    cv = logic.find(ctx.ws["conversations"], body.get("conversation_id"), "conversation")
    logic.use_ai(ctx.ws, ctx.user["plan"])
    draft = ai.reply(ctx.ws, cv, int(body.get("variant") or 0))
    ctx.save()
    return {"draft": draft}


# automations ----------------------------------------------------------------

@app.get("/api/automations")
def list_automations(ctx: Ctx = Depends(current)):
    return ctx.ws["automations"]


@app.put("/api/automations/{aid}")
def update_automation(aid: int, body: Json = Body(...), ctx: Ctx = Depends(current)):
    a = logic.find(ctx.ws["automations"], aid, "automation")
    a["enabled"] = bool(body.get("enabled"))
    logic.log(ctx.ws, f"{a['name']} turned {'on' if a['enabled'] else 'off'}")
    ctx.save()
    return a


# campaigns ------------------------------------------------------------------

@app.get("/api/campaigns")
def list_campaigns(ctx: Ctx = Depends(current)):
    return sorted(ctx.ws["campaigns"], key=lambda c: -c["id"])


@app.post("/api/campaigns", status_code=201)
def create_campaign(body: Json = Body(...), ctx: Ctx = Depends(current)):
    name = str(body.get("name") or "").strip()
    message = str(body.get("message") or "").strip()
    audience = str(body.get("audience") or "")
    if not name or not message:
        raise ApiError(400, "Give the campaign a name and a message.")
    logic.audience_count(ctx.ws, audience)
    c = {"id": logic.next_id(ctx.ws), "name": name, "audience": audience, "message": message,
         "status": "draft", "sent_at": None, "sent_count": 0, "bookings": 0}
    ctx.ws["campaigns"].append(c)
    ctx.save()
    return c


@app.post("/api/campaigns/{cid}/send")
def send_campaign(cid: int, ctx: Ctx = Depends(current)):
    c = logic.find(ctx.ws["campaigns"], cid, "campaign")
    if c["status"] == "sent":
        raise ApiError(400, "This campaign has already been sent.")
    c.update(status="sent", sent_at=logic.today().isoformat(),
             sent_count=logic.audience_count(ctx.ws, c["audience"]))
    logic.log(ctx.ws, f"Campaign \"{c['name']}\" sent to {logic.plural(c['sent_count'], 'client')}")
    ctx.save()
    return c


@app.post("/api/ai/campaign")
def ai_campaign(body: Json = Body(...), ctx: Ctx = Depends(current)):
    goal, audience = str(body.get("goal") or ""), str(body.get("audience") or "")
    if goal not in ai.AI["campaign"]["goals"]:
        raise ApiError(400, "Choose a goal: winback, quiet_day, new_service or holiday.")
    logic.audience_count(ctx.ws, audience)
    logic.use_ai(ctx.ws, ctx.user["plan"])
    out = ai.campaign(ctx.ws, goal, audience, int(body.get("variant") or 0))
    ctx.save()
    return out


# content studio -------------------------------------------------------------

@app.post("/api/ai/content")
def ai_content(body: Json = Body(...), ctx: Ctx = Depends(current)):
    platform, topic = str(body.get("platform") or ""), str(body.get("topic") or "")
    if platform not in ai.AI["content"]["platforms"]:
        raise ApiError(400, "Choose a platform: instagram, tiktok, facebook or google.")
    if not 1 <= len(topic.strip()) <= 120:
        raise ApiError(400, "Tell VALCANTO what the post is about (up to 120 characters).")
    logic.use_ai(ctx.ws, ctx.user["plan"])
    out = ai.content(ctx.ws, platform, topic, int(body.get("variant") or 0))
    ctx.save()
    return out


@app.get("/api/posts")
def list_posts(ctx: Ctx = Depends(current)):
    return sorted(ctx.ws["posts"], key=lambda p: -p["id"])


@app.post("/api/posts", status_code=201)
def create_post(body: Json = Body(...), ctx: Ctx = Depends(current)):
    platform = str(body.get("platform") or "")
    caption = str(body.get("caption") or "").strip()
    status = str(body.get("status") or "draft")
    if platform not in ai.AI["content"]["platforms"] or not caption:
        raise ApiError(400, "A post needs a platform and a caption.")
    if status not in {"draft", "scheduled", "published"}:
        raise ApiError(400, "Status must be draft, scheduled or published.")
    p = {"id": logic.next_id(ctx.ws), "platform": platform, "caption": caption,
         "hashtags": [str(h) for h in body.get("hashtags") or []], "status": status,
         "date": str(body.get("date") or logic.today().isoformat())}
    ctx.ws["posts"].append(p)
    ctx.save()
    return p


@app.delete("/api/posts/{pid}")
def delete_post(pid: int, ctx: Ctx = Depends(current)):
    logic.find(ctx.ws["posts"], pid, "post")
    ctx.ws["posts"] = [p for p in ctx.ws["posts"] if p["id"] != pid]
    ctx.save()
    return {"ok": True}


# profile & plan -------------------------------------------------------------

TONES = {"friendly", "professional", "laid_back"}


@app.get("/api/profile")
def get_profile(ctx: Ctx = Depends(current)):
    ws = ctx.ws
    return {"business": ws["business"], "staff": ws["staff"], "services": ws["services"]}


@app.put("/api/profile")
def update_profile(body: Json = Body(...), ctx: Ctx = Depends(current)):
    ws = ctx.ws
    if "business" in body:
        biz = {**ws["business"], **(body["business"] or {})}
        if not str(biz.get("name") or "").strip():
            raise ApiError(400, "Your business needs a name.")
        if biz.get("tone") not in TONES:
            raise ApiError(400, "Tone must be friendly, professional or laid_back.")
        if len(biz.get("hours") or []) != 7:
            raise ApiError(400, "Opening hours need all seven days.")
        ws["business"] = biz
    if "staff" in body:
        if not body["staff"]:
            raise ApiError(400, "Keep at least one team member.")
        ws["staff"] = body["staff"]
    if "services" in body:
        if not body["services"]:
            raise ApiError(400, "Keep at least one service.")
        ws["services"] = body["services"]
    ctx.save()
    return get_profile(ctx)


def plan_out(ctx: Ctx, plan_id: str) -> Json:
    p = logic.plan_info(plan_id)
    month = logic.today().strftime("%Y-%m")
    used = ctx.ws["usage"]["ai"] if ctx.ws["usage"]["month"] == month else 0
    return {"plan": plan_id, "plans": logic.PLANS,
            "usage": {"clients": len(ctx.ws["clients"]), "ai": used},
            "limits": {"clients": p["clients"], "ai": p["ai"]}}


@app.get("/api/plan")
def get_plan(ctx: Ctx = Depends(current)):
    return plan_out(ctx, ctx.user["plan"])


@app.put("/api/plan")
def set_plan(body: Json = Body(...), ctx: Ctx = Depends(current)):
    plan_id = str(body.get("plan") or "")
    if plan_id not in {p["id"] for p in logic.PLANS}:
        raise ApiError(400, "Choose a plan: free, starter, pro or business.")
    store.set_plan(ctx.user["id"], plan_id)
    logic.log(ctx.ws, f"Switched to the {logic.plan_info(plan_id)['name']} plan")
    ctx.save()
    return plan_out(ctx, plan_id)


# export ---------------------------------------------------------------------

def csv_response(name: str, text: str) -> Response:
    return Response(text, media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="valcanto-{name}.csv"'})


@app.get("/api/export/clients.csv")
def export_clients(ctx: Ctx = Depends(current)):
    rows = [logic.client_summary(ctx.ws, c) for c in sorted(ctx.ws["clients"], key=lambda c: c["name"])]
    return csv_response("clients", logic.to_csv(
        ["name", "phone", "email", "tags", "visits", "last_visit", "total_spend", "notes"],
        [[r["name"], r["phone"], r["email"], "; ".join(r["tags"]), r["visits"], r["last_visit"],
          r["total_spend"], r["notes"]] for r in rows]))


@app.get("/api/export/bookings.csv")
def export_bookings(ctx: Ctx = Depends(current)):
    rows = sorted((logic.enrich(ctx.ws, b) for b in ctx.ws["bookings"]), key=lambda b: b["start"])
    return csv_response("bookings", logic.to_csv(
        ["date", "time", "client", "service", "staff", "price", "status"],
        [[b["start"][:10], b["start"][11:], b["client_name"], b["service_name"], b["staff_name"],
          b["price"], b["status"]] for b in rows]))
