"""Builds seed.json - the demo barbershop every new account starts with.

Dates are stored relative to "now" (day offsets, minutes ago) so the demo
always looks current. Both backends turn them into real dates at sign-up.
Run: python3 make_seed.py > seed.json
"""
import json
import random

rng = random.Random(7)

business = {
    "name": "Northside Barber Co.",
    "type": "Barbershop",
    "tagline": "Sharp cuts, no waiting around.",
    "tone": "friendly",
    "phone": "0113 496 0721",
    "address": "14 Call Lane, Leeds LS1 6DT",
    "booking_link": "valcanto.app/book/northside",
    "hours": [
        {"day": "Mon", "open": "09:00", "close": "19:00"},
        {"day": "Tue", "open": "09:00", "close": "19:00"},
        {"day": "Wed", "open": "09:00", "close": "19:00"},
        {"day": "Thu", "open": "09:00", "close": "20:00"},
        {"day": "Fri", "open": "09:00", "close": "20:00"},
        {"day": "Sat", "open": "08:00", "close": "17:00"},
        {"day": "Sun", "open": "10:00", "close": "16:00"},
    ],
}

staff = [
    {"id": 1, "name": "Marcus Reid", "role": "Owner & barber", "color": "#E5484D"},
    {"id": 2, "name": "Jade Okafor", "role": "Senior stylist", "color": "#3E63DD"},
    {"id": 3, "name": "Tom Hartley", "role": "Barber", "color": "#30A46C"},
    {"id": 4, "name": "Priya Shah", "role": "Stylist", "color": "#F5A524"},
]

services = [
    {"id": 1, "name": "Skin fade", "duration": 45, "price": 24},
    {"id": 2, "name": "Classic cut", "duration": 30, "price": 20},
    {"id": 3, "name": "Beard trim & shape", "duration": 30, "price": 12},
    {"id": 4, "name": "Cut & beard", "duration": 60, "price": 32},
    {"id": 5, "name": "Hot towel shave", "duration": 30, "price": 22},
    {"id": 6, "name": "Kids cut", "duration": 30, "price": 15},
    {"id": 7, "name": "Colour & style", "duration": 90, "price": 55},
]

first = ["Jordan", "Callum", "Aisha", "Ryan", "Liam", "Kofi", "Ellie", "Danny", "Sam", "Zain",
         "Harvey", "Mia", "Josh", "Reece", "Imran", "Kieran", "Leah", "Owen", "Tariq", "Ben",
         "Nathan", "Chloe", "Ethan", "Marcel", "Adam", "Hassan", "Lewis", "Grace", "Theo", "Jamal",
         "Connor", "Ruby", "Malik", "Jack", "Freya", "Dev", "Alfie", "Noah", "Isaac", "Femi", "Lucy", "Yusuf"]
last = ["Walker", "Brennan", "Patel", "Murphy", "Doyle", "Mensah", "Clarke", "Hughes", "Bailey", "Akhtar",
        "Wood", "Turner", "Kelly", "Shaw", "Hussain", "Lynch", "Price", "Evans", "Malik", "Fox",
        "Green", "Ward", "Hall", "Dubois", "Barnes", "Ali", "Grant", "Hill", "Moss", "Campbell",
        "Reilly", "Cole", "Osei", "Taylor", "Wright", "Nair", "Cooper", "Hayes", "Rowe", "Adeyemi", "Knight", "Rahman"]
notes_pool = [
    "Skin fade, #1 on the sides, scissors on top. Likes it tight round the ears.",
    "Mid fade, keep the length on top. Always asks for the hot towel.",
    "Beard line-up every two weeks. Sensitive skin - use the aloe balm.",
    "Textured crop. Doesn't like the neck shaved, taper it instead.",
    "Brings his son in too (kids cut, usually Saturdays).",
    "Low taper, hard part on the left.",
    "Balayage touch-up every 8 weeks. Prefers Jade.",
    "Buzz cut #3 all over, beard to match.",
    "Running late is normal - give a 10 minute buffer.",
    "Classic side parting, finish with matte clay.",
    "",
    "",
]
tag_pool = ["VIP", "Regular", "Beard club", "Student", "New", "Kids", "Colour"]

clients = []
bookings = []
busy = {}  # (day, staff) -> list of (start_min, end_min)


def free(day, sid, start, dur):
    for a, b in busy.get((day, sid), []):
        if start < b and a < start + dur:
            return False
    return True


def place(day, sid, dur, lo=9 * 60, hi=18 * 60):
    slots = list(range(lo, hi - dur + 1, 15))
    rng.shuffle(slots)
    for s in slots:
        if free(day, sid, s, dur):
            busy.setdefault((day, sid), []).append((s, s + dur))
            return s
    return None


bid = 0
for i in range(42):
    cid = i + 1
    pref = rng.choice([1, 1, 2, 2, 3, 4])
    fav = rng.choice([1, 1, 2, 4, 4, 3, 5]) if pref in (1, 3) else rng.choice([2, 7, 7, 1])
    cadence = rng.choice([14, 21, 28, 28, 35, 42])
    overdue = i % 6 == 5
    tags = sorted(set(rng.sample(tag_pool, rng.choice([0, 1, 1, 2]))))
    if cadence <= 21 and "Regular" not in tags:
        tags.append("Regular")
    created = -rng.randint(20, 400)
    if i >= 38:
        created = -rng.randint(2, 25)
        tags = ["New"]
    bmonth = rng.randint(1, 12)
    bday = rng.randint(1, 28)
    clients.append({
        "id": cid,
        "name": f"{first[i]} {last[i]}",
        "phone": f"07{rng.randint(100, 999)} {rng.randint(100000, 999999)}",
        "email": f"{first[i].lower()}.{last[i].lower()}@example.com",
        "tags": tags,
        "notes": notes_pool[i % len(notes_pool)],
        "preferred_staff": pref,
        "birthday": f"{bmonth:02d}-{bday:02d}",
        "created_days_ago": -created,
    })
    # past visits
    last_visit = -rng.randint(45, 80) if overdue else -rng.randint(1, cadence)
    day = last_visit
    visits = []
    while day >= max(created, -120):
        visits.append(day)
        day -= cadence + rng.randint(-3, 3)
    for d in visits:
        svc = fav if rng.random() < 0.8 else rng.choice([1, 2, 3, 4])
        dur = services[svc - 1]["duration"]
        s = place(d, pref, dur)
        if s is None:
            continue
        bid += 1
        status = "no_show" if rng.random() < 0.04 else "done"
        bookings.append({"id": bid, "client_id": cid, "staff_id": pref, "service_id": svc,
                         "day": d, "time": f"{s // 60:02d}:{s % 60:02d}", "status": status})
    # next visit
    if not overdue:
        nxt = last_visit + cadence
        if 0 <= nxt <= 14 or (nxt < 0 and rng.random() < 0.5):
            nxt = max(nxt, rng.randint(0, 6))
            svc = fav
            dur = services[svc - 1]["duration"]
            s = place(nxt, pref, dur)
            if s is not None:
                bid += 1
                bookings.append({"id": bid, "client_id": cid, "staff_id": pref, "service_id": svc,
                                 "day": nxt, "time": f"{s // 60:02d}:{s % 60:02d}", "status": "booked"})

# walk-ins and extra visits over the last three weeks, so the diary looks like a busy shop
for day in range(-20, 0):
    for cid in rng.sample([c for c in range(1, 43) if c % 6 != 0], rng.randint(5, 9)):
        c = clients[cid - 1]
        svc = rng.choice([1, 1, 2, 4, 4, 3, 5, 7])
        s = place(day, c["preferred_staff"], services[svc - 1]["duration"])
        if s is not None:
            bid += 1
            bookings.append({"id": bid, "client_id": cid, "staff_id": c["preferred_staff"], "service_id": svc,
                             "day": day, "time": f"{s // 60:02d}:{s % 60:02d}", "status": "done"})

# make sure today is busy
for cid in rng.sample(range(1, 43), 14):
    c = clients[cid - 1]
    if any(b["client_id"] == cid and b["day"] >= 0 for b in bookings):
        continue
    svc = rng.choice([1, 2, 4, 3])
    sid = c["preferred_staff"]
    s = place(0, sid, services[svc - 1]["duration"])
    if s is not None:
        bid += 1
        bookings.append({"id": bid, "client_id": cid, "staff_id": sid, "service_id": svc,
                         "day": 0, "time": f"{s // 60:02d}:{s % 60:02d}", "status": "booked"})

bookings.sort(key=lambda b: (b["day"], b["time"]))
for n, b in enumerate(bookings, 1):
    b["id"] = n


def convo(cid, channel, unread, msgs):
    return {"client_id": cid, "channel": channel, "unread": unread,
            "messages": [{"from": f, "body": body, "minutes_ago": m} for f, body, m in msgs]}


conversations = [
    convo(3, "sms", True, [
        ("client", "Hiya, have you got anything tomorrow after 5? Need a fade before the weekend", 6),
    ]),
    convo(12, "instagram", True, [
        ("client", "How much is a cut and beard? First time coming in", 24),
    ]),
    convo(8, "whatsapp", True, [
        ("shop", "Hi Danny, just a reminder you're booked in with Marcus tomorrow at 10:30.", 1440),
        ("client", "Can't make it tomorrow sorry, work's gone mad. Can I move it?", 52),
    ]),
    convo(21, "sms", False, [
        ("client", "What time do you shut on Sunday?", 300),
        ("shop", "We're open 10 till 4 on Sundays, Nathan. See you soon!", 290),
        ("client", "Cheers", 285),
    ]),
    convo(9, "instagram", False, [
        ("client", "That fade was unreal, thanks Tom", 1500),
        ("shop", "Glad you liked it Sam! Tag us if you post it", 1480),
    ]),
    convo(30, "sms", False, [
        ("shop", "Hi Jamal, it's been a while! Fancy booking in this week? Reply YES and we'll find you a slot.", 4300),
        ("client", "Yes go on, Thursday?", 4100),
        ("shop", "Booked you in Thursday 6:15 with Marcus. See you then!", 4080),
    ]),
    convo(16, "whatsapp", False, [
        ("client", "Do you do gift vouchers?", 7200),
        ("shop", "We do! Any amount, just pop in or we can send you a link.", 7150),
    ]),
]
for n, c in enumerate(conversations, 1):
    c["id"] = n

automations = [
    {"id": 1, "name": "Appointment reminders", "description": "Text clients 24 hours before their booking, with a link to move it.", "trigger": "24h before a booking", "enabled": True, "sent": 412},
    {"id": 2, "name": "Rebooking nudge", "description": "When a client is a week past their usual gap, send a friendly nudge with their barber's next free slots.", "trigger": "Usual gap + 7 days", "enabled": True, "sent": 138},
    {"id": 3, "name": "Review requests", "description": "Ask happy clients for a Google review two hours after their visit.", "trigger": "2h after a visit", "enabled": True, "sent": 296},
    {"id": 4, "name": "Birthday treat", "description": "Send 20% off in the client's birthday week.", "trigger": "Birthday week", "enabled": False, "sent": 41},
    {"id": 5, "name": "No-show follow-up", "description": "Check in after a missed booking and offer to rebook.", "trigger": "30 min after a no-show", "enabled": False, "sent": 12},
    {"id": 6, "name": "Welcome new clients", "description": "Say thanks after a first visit and save their booking link.", "trigger": "After a first visit", "enabled": True, "sent": 87},
]

campaigns = [
    {"id": 1, "name": "Quiet Tuesday", "audience": "all", "message": "Tuesdays are quiet at Northside - book any cut before 2pm and get a free beard tidy. Reply BOOK or tap the link.", "status": "sent", "days_ago": 12, "sent_count": 38, "bookings": 9},
    {"id": 2, "name": "We miss you", "audience": "overdue", "message": "It's been a minute! Your chair's waiting - here's £5 off your next cut this month.", "status": "sent", "days_ago": 30, "sent_count": 11, "bookings": 4},
]

posts = [
    {"id": 1, "platform": "instagram", "caption": "Fresh skin fade from Tom this morning. Sharp lines, zero rush. Book in through the link in bio.", "hashtags": ["#skinfade", "#leedsbarber", "#northsidebarber"], "status": "published", "days_ago": 3},
    {"id": 2, "platform": "tiktok", "caption": "60 seconds of a hot towel shave. You can thank us later.", "hashtags": ["#hottowelshave", "#barbertok", "#asmr"], "status": "scheduled", "days_ago": -2},
]

activity = [
    {"text": "Jordan Walker booked a skin fade with Marcus", "minutes_ago": 18},
    {"text": "Review request sent to Ellie Clarke", "minutes_ago": 75},
    {"text": "Reminder sent to 9 clients for tomorrow", "minutes_ago": 190},
    {"text": "Campaign \"Quiet Tuesday\" brought in 9 bookings", "minutes_ago": 1450},
    {"text": "New client Lucy Knight joined", "minutes_ago": 2900},
]

print(json.dumps({
    "business": business, "staff": staff, "services": services, "clients": clients,
    "bookings": bookings, "conversations": conversations, "automations": automations,
    "campaigns": campaigns, "posts": posts, "activity": activity,
}, indent=1, ensure_ascii=False))
