"""The VALCANTO writing engine. It fills templates from ../shared/ai.json using the
business profile and the client's history, following ../shared/README.md."""
import json
import re

from . import logic

AI = json.loads((logic.SHARED / "ai.json").read_text())
DAY_NAMES = [d.lower() for d in logic.WEEKDAYS]


def fill(template: str, values: dict) -> str:
    for key, value in values.items():
        template = template.replace("{" + key + "}", str(value))
    # "Northside Barber Co." at the end of a sentence would otherwise end in "..".
    return template.replace("..", ".")


def normalise(text: str) -> str:
    return text.lower().replace("&", "and")


def city(ws: dict) -> str:
    last_part = ws["business"]["address"].split(",")[-1].strip()
    return last_part.split()[0] if last_part else ""


def reply(ws: dict, conversation: dict, variant: int) -> str:
    client = next((c for c in ws["clients"] if c["id"] == conversation["client_id"]), None)
    from_client = [m for m in conversation["messages"] if m["from"] == "client"]
    text = (from_client or conversation["messages"] or [{"body": ""}])[-1]["body"].lower()

    intent = "default"
    for it in AI["reply"]["intents"]:
        if any(k in text for k in it["keywords"]):
            intent = it["id"]
            break
    tone = ws["business"].get("tone", "friendly")
    options = AI["reply"]["templates"][intent].get(tone) or AI["reply"]["templates"][intent]["friendly"]

    staff_id = client["preferred_staff"] if client and any(
        s["id"] == client["preferred_staff"] for s in ws["staff"]) else ws["staff"][0]["id"]

    norm = normalise(text)
    matched = [s for s in ws["services"] if normalise(s["name"]) in norm] or ws["services"][:3]
    price_list = ", ".join(f"{s['name']} is £{s['price']}" for s in matched)

    hours = ws["business"]["hours"]
    mentioned = next((i for i, d in enumerate(DAY_NAMES) if d in text), None)
    if mentioned is not None:
        h = hours[mentioned]
        hours_text = f"on {logic.WEEKDAYS[mentioned]} from {h['open']} to {h['close']}"
    else:
        h = hours[logic.today().weekday()]
        hours_text = f"today from {h['open']} to {h['close']}"

    values = {
        "first_name": logic.first_name(client["name"]) if client else "there",
        "business": ws["business"]["name"],
        "staff": logic.staff_first(ws, staff_id),
        "booking_link": ws["business"]["booking_link"],
        "phone": ws["business"]["phone"],
        "price_list": price_list,
        "hours": hours_text,
    }
    template = options[variant % len(options)]
    if "{next_slot}" in template:
        values["next_slot"] = logic.next_free_slot(ws, staff_id)
    return fill(template, values)


def campaign(ws: dict, goal: str, audience: str, variant: int) -> dict:
    goals = AI["campaign"]["goals"]
    if goal not in goals:
        raise logic.ApiError(400, "Choose a goal: winback, quiet_day, new_service or holiday.")
    count = logic.audience_count(ws, audience)
    day, _ = logic.quietest_day(ws)
    values = {
        "business": ws["business"]["name"],
        "booking_link": ws["business"]["booking_link"],
        "offer": AI["campaign"]["offers"][goal],
        "day": logic.WEEKDAYS[day.weekday()],
    }
    options = goals[goal]["templates"]
    return {
        "name": fill(goals[goal]["name"], values),
        "message": fill(options[variant % len(options)], values),
        "audience_count": count,
    }


def content(ws: dict, platform: str, topic: str, variant: int) -> dict:
    platforms = AI["content"]["platforms"]
    if platform not in platforms:
        raise logic.ApiError(400, "Choose a platform: instagram, tiktok, facebook or google.")
    topic = (topic or "").strip()
    if not 1 <= len(topic) <= 120:
        raise logic.ApiError(400, "Tell VALCANTO what the post is about (up to 120 characters).")
    town = city(ws)
    values = {
        "topic": topic, "business": ws["business"]["name"], "city": town,
        "phone": ws["business"]["phone"], "booking_link": ws["business"]["booking_link"],
    }
    options = platforms[platform]["templates"]
    caption = fill(options[variant % len(options)], values)
    caption = caption[:1].upper() + caption[1:]

    tags = list(AI["content"]["base_tags"])
    slug = re.sub(r"[^a-z0-9]", "", topic.lower())[:24]
    if slug:
        tags.append(f"#{slug}")
    tags.append(f"#{town.lower()}barber")
    tags.append(platforms[platform]["tag"])

    ideas_all = AI["content"]["ideas"]
    start = (variant * 3) % len(ideas_all)
    ideas = [ideas_all[(start + i) % len(ideas_all)] for i in range(3)]
    return {"caption": caption, "hashtags": tags, "ideas": ideas}
