"""Black-box tests for the VALCANTO API. Run against either backend:
BASE_URL=http://127.0.0.1:8001 pytest   (Python)
BASE_URL=http://127.0.0.1:8002 pytest   (Rust)
"""
import csv
import datetime as dt
import io

from conftest import new_client, signup


def future(days: int, time: str) -> str:
    return f"{(dt.date.today() + dt.timedelta(days=days)).isoformat()}T{time}"


# pages ---------------------------------------------------------------------

def test_pages_served(anon):
    r = anon.get("/")
    assert r.status_code == 200 and "VALCANTO" in r.text
    assert anon.get("/app").status_code == 200
    assert anon.get("/static/css/tokens.css").status_code == 200


# auth ----------------------------------------------------------------------

def test_requires_session(anon):
    for path in ["/api/me", "/api/clients", "/api/dashboard"]:
        r = anon.get(path)
        assert r.status_code == 401
        assert r.json()["error"] == "Sign in to continue."


def test_signup_signin_signout():
    with new_client() as c:
        acct = signup(c)
        assert acct["user"]["plan"] == "free"
        me = c.get("/api/me").json()
        assert me["user"]["email"] == acct["email"]
        assert me["business"]["name"] == "Fade Lab"
        assert c.post("/api/auth/signout").status_code == 200
        assert c.get("/api/me").status_code == 401
        bad = c.post("/api/auth/signin", json={"email": acct["email"], "password": "nope nope"})
        assert bad.status_code == 401
        assert bad.json()["error"] == "That email and password don't match."
        ok = c.post("/api/auth/signin", json={"email": acct["email"].upper(), "password": "correct horse"})
        assert ok.status_code == 200
        assert c.get("/api/me").status_code == 200


def test_duplicate_email_any_case():
    with new_client() as c:
        acct = signup(c)
        r = c.post("/api/auth/signup", json={"name": "X", "email": acct["email"].upper(),
                                              "password": "longenough"})
        assert r.status_code == 409
        assert r.json()["error"] == "An account with that email already exists."


def test_signup_validation(anon):
    r = anon.post("/api/auth/signup", json={"name": "A", "email": "a@b.co", "password": "short"})
    assert r.status_code == 400
    r = anon.post("/api/auth/signup", json={"name": "A", "email": "not-an-email", "password": "longenough"})
    assert r.status_code == 400


def test_demo_account(anon):
    r = anon.post("/api/auth/demo")
    assert r.status_code == 201
    me = anon.get("/api/me").json()
    assert me["user"]["name"] == "Guest"
    assert me["business"]["name"] == "Northside Barber Co."


# dashboard -----------------------------------------------------------------

def test_dashboard(api):
    d = api.get("/api/dashboard").json()
    assert set(d["stats"]) == {"revenue_week", "bookings_today", "rebook_rate", "new_clients_month"}
    assert len(d["revenue_series"]) == 14
    assert d["revenue_series"][-1]["date"] == dt.date.today().isoformat()
    assert d["stats"]["bookings_today"] == len(d["today"]) > 0
    assert d["overdue_count"] >= len(d["overdue"]) > 0
    ids = [s["id"] for s in d["suggestions"]]
    assert ids[:3] == ["inbox", "winback", "quiet"]
    assert d["suggestions"][0]["title"] == "Reply to 3 messages"
    assert len(d["activity"]) <= 8


# clients -------------------------------------------------------------------

def test_clients_crud(api):
    lst = api.get("/api/clients").json()
    assert len(lst) == 42
    assert [c["name"] for c in lst] == sorted(c["name"] for c in lst)
    assert all("visits" in c and "next_booking" in c for c in lst)
    found = api.get("/api/clients", params={"q": "aisha"}).json()
    assert [c["name"] for c in found] == ["Aisha Patel"]

    r = api.post("/api/clients", json={"name": "Kai Turner", "phone": "07000 000000", "tags": ["New"]})
    assert r.status_code == 201
    cid = r.json()["id"]
    r = api.put(f"/api/clients/{cid}", json={"notes": "Low fade"})
    assert r.json()["notes"] == "Low fade"
    detail = api.get(f"/api/clients/{cid}").json()
    assert detail["bookings"] == [] and detail["visits"] == 0
    assert api.delete(f"/api/clients/{cid}").status_code == 200
    assert api.get(f"/api/clients/{cid}").status_code == 404
    assert api.post("/api/clients", json={"name": "  "}).status_code == 400


def test_client_detail_history(api):
    d = api.get("/api/clients/1").json()
    assert d["visits"] > 0
    starts = [b["start"] for b in d["bookings"]]
    assert starts == sorted(starts, reverse=True)


def test_free_plan_client_limit(api):
    for i in range(8):
        assert api.post("/api/clients", json={"name": f"Extra {i}"}).status_code == 201
    r = api.post("/api/clients", json={"name": "One too many"})
    assert r.status_code == 403
    assert r.json()["error"] == "Your Free plan includes 50 clients. Upgrade to add more."
    assert api.put("/api/plan", json={"plan": "starter"}).status_code == 200
    assert api.post("/api/clients", json={"name": "One too many"}).status_code == 201


# bookings ------------------------------------------------------------------

def test_booking_clash(api):
    r = api.post("/api/bookings", json={"client_id": 1, "staff_id": 1, "service_id": 1, "start": future(20, "10:00")})
    assert r.status_code == 201, r.text
    b = r.json()
    assert b["service_name"] == "Skin fade" and b["price"] == 24 and b["duration"] == 45
    clash = api.post("/api/bookings", json={"client_id": 2, "staff_id": 1, "service_id": 2, "start": future(20, "10:30")})
    assert clash.status_code == 409
    assert clash.json()["error"] == "Marcus is already booked at that time."
    other = api.post("/api/bookings", json={"client_id": 2, "staff_id": 2, "service_id": 2, "start": future(20, "10:30")})
    assert other.status_code == 201
    moved = api.put(f"/api/bookings/{other.json()['id']}", json={"staff_id": 1})
    assert moved.status_code == 409
    ok = api.put(f"/api/bookings/{other.json()['id']}", json={"start": future(20, "11:00"), "staff_id": 1})
    assert ok.status_code == 200 and ok.json()["staff_name"] == "Marcus Reid"
    assert api.put(f"/api/bookings/{b['id']}", json={"status": "cancelled"}).json()["status"] == "cancelled"
    again = api.post("/api/bookings", json={"client_id": 3, "staff_id": 1, "service_id": 2, "start": future(20, "10:00")})
    assert again.status_code == 201
    day = (dt.date.today() + dt.timedelta(days=20)).isoformat()
    lst = api.get("/api/bookings", params={"from": day, "to": day}).json()
    assert len(lst) == 3


def test_booking_bad_refs(api):
    r = api.post("/api/bookings", json={"client_id": 999, "staff_id": 1, "service_id": 1, "start": future(20, "10:00")})
    assert r.status_code == 400


# inbox ---------------------------------------------------------------------

def test_conversations_and_ai_reply(api):
    convos = api.get("/api/conversations").json()
    assert len(convos) == 7
    assert sum(c["unread"] for c in convos) == 3
    first = api.get("/api/conversations/1").json()
    assert first["client_name"] == "Aisha Patel" and first["unread"] is False
    d0 = api.post("/api/ai/reply", json={"conversation_id": 1}).json()["draft"]
    d1 = api.post("/api/ai/reply", json={"conversation_id": 1, "variant": 1}).json()["draft"]
    assert "Aisha" in d0 and d0 != d1
    assert (" at " in d0) or ("later this week" in d0)
    price = api.post("/api/ai/reply", json={"conversation_id": 2}).json()["draft"]
    assert "Cut & beard is £32" in price
    r = api.post("/api/conversations/1/messages", json={"body": d0})
    assert r.json()["messages"][-1] == {**r.json()["messages"][-1], "from": "shop", "body": d0}
    assert api.post("/api/conversations/1/messages", json={"body": ""}).status_code == 400


def test_ai_monthly_limit(api):
    for _ in range(25):
        assert api.post("/api/ai/content", json={"platform": "instagram", "topic": "fade"}).status_code == 200
    r = api.post("/api/ai/reply", json={"conversation_id": 1})
    assert r.status_code == 403
    assert r.json()["error"] == "You've used all 25 AI drafts on the Free plan this month. Upgrade for more."
    plan = api.get("/api/plan").json()
    assert plan["usage"]["ai"] == 25 and plan["limits"]["ai"] == 25


# automations, campaigns, content ---------------------------------------------

def test_automations_toggle(api):
    autos = api.get("/api/automations").json()
    assert len(autos) == 6
    r = api.put("/api/automations/4", json={"enabled": True})
    assert r.json()["enabled"] is True
    assert api.put("/api/automations/99", json={"enabled": True}).status_code == 404


def test_campaigns(api):
    draft = api.post("/api/ai/campaign", json={"goal": "winback", "audience": "overdue"}).json()
    assert draft["name"] == "We miss you" and draft["audience_count"] > 0
    assert "{first_name}" in draft["message"] and "£5 off" in draft["message"]
    quiet = api.post("/api/ai/campaign", json={"goal": "quiet_day", "audience": "all"}).json()
    assert quiet["name"].startswith("Fill ") and quiet["audience_count"] == 42
    assert api.post("/api/ai/campaign", json={"goal": "nope", "audience": "all"}).status_code == 400
    r = api.post("/api/campaigns", json={"name": draft["name"], "audience": "overdue", "message": draft["message"]})
    assert r.status_code == 201 and r.json()["status"] == "draft"
    cid = r.json()["id"]
    sent = api.post(f"/api/campaigns/{cid}/send").json()
    assert sent["status"] == "sent" and sent["sent_count"] == draft["audience_count"]
    again = api.post(f"/api/campaigns/{cid}/send")
    assert again.status_code == 400
    assert again.json()["error"] == "This campaign has already been sent."
    assert api.get("/api/campaigns").json()[0]["id"] == cid


def test_social_content_and_posts(api):
    r = api.post("/api/ai/content", json={"platform": "instagram", "topic": "skin fade"}).json()
    assert r["caption"].startswith("Skin fade at Fade Lab")
    assert r["hashtags"] == ["#barbershop", "#freshcut", "#skinfade", "#leedsbarber", "#instabarber"]
    assert len(r["ideas"]) == 3
    assert api.post("/api/ai/content", json={"platform": "instagram", "topic": "   "}).status_code == 400
    assert api.post("/api/ai/content", json={"platform": "myspace", "topic": "x"}).status_code == 400
    p = api.post("/api/posts", json={"platform": "instagram", "caption": r["caption"],
                                     "hashtags": r["hashtags"], "status": "draft"})
    assert p.status_code == 201
    assert api.get("/api/posts").json()[0]["id"] == p.json()["id"]
    assert api.delete(f"/api/posts/{p.json()['id']}").status_code == 200


# profile, plan, export -------------------------------------------------------

def test_profile(api):
    prof = api.get("/api/profile").json()
    assert len(prof["staff"]) == 4 and len(prof["services"]) == 7
    biz = {**prof["business"], "name": "Fade Lab Leeds", "tone": "professional"}
    assert api.put("/api/profile", json={"business": biz}).status_code == 200
    assert api.get("/api/me").json()["business"]["name"] == "Fade Lab Leeds"
    d = api.post("/api/ai/reply", json={"conversation_id": 2}).json()["draft"]
    assert d.startswith("Thank you for getting in touch")
    bad = {**biz, "tone": "shouty"}
    assert api.put("/api/profile", json={"business": bad}).status_code == 400


def test_plans(api):
    p = api.get("/api/plan").json()
    assert p["plan"] == "free"
    assert [x["id"] for x in p["plans"]] == ["free", "starter", "pro", "business"]
    assert [x["price"] for x in p["plans"]] == [0, 19, 49, 99]
    assert api.put("/api/plan", json={"plan": "gold"}).status_code == 400
    up = api.put("/api/plan", json={"plan": "pro"}).json()
    assert up["plan"] == "pro" and up["limits"]["clients"] is None


def test_csv_export_escapes(api):
    notes = 'Says "tight", always\nsecond line'
    api.post("/api/clients", json={"name": "Quote, Person", "notes": notes})
    r = api.get("/api/export/clients.csv")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    rows = list(csv.DictReader(io.StringIO(r.text)))
    assert len(rows) == 43
    row = next(x for x in rows if x["name"] == "Quote, Person")
    assert row["notes"] == notes
    b = api.get("/api/export/bookings.csv")
    header = next(csv.reader(io.StringIO(b.text)))
    assert header == ["date", "time", "client", "service", "staff", "price", "status"]


def test_not_found(api):
    assert api.get("/api/clients/9999").status_code == 404
    assert api.get("/api/conversations/9999").status_code == 404
