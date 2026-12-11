//! Business rules shared by the routes: seeding, bookings, dashboard maths, plans, CSV.
//! The rules are written down in ../shared/README.md.
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use chrono::{Datelike, Duration, Local, NaiveDate, NaiveDateTime, NaiveTime, Timelike};
use serde_json::{Value, json};

use crate::model::*;

pub const WEEKDAYS: [&str; 7] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

pub struct ApiError(pub StatusCode, pub String);

impl ApiError {
    pub fn new(status: u16, message: impl Into<String>) -> ApiError {
        ApiError(StatusCode::from_u16(status).unwrap(), message.into())
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, axum::Json(json!({ "error": self.1 }))).into_response()
    }
}

pub type ApiResult<T> = Result<T, ApiError>;

// time helpers -----------------------------------------------------------------

pub fn now() -> NaiveDateTime {
    let n = Local::now().naive_local();
    n.with_second(0).unwrap().with_nanosecond(0).unwrap()
}

pub fn today() -> NaiveDate {
    now().date()
}

pub fn fmt_dt(d: NaiveDateTime) -> String {
    d.format("%Y-%m-%dT%H:%M").to_string()
}

pub fn parse_dt(s: &str) -> ApiResult<NaiveDateTime> {
    NaiveDateTime::parse_from_str(s, "%Y-%m-%dT%H:%M").map_err(|_| ApiError::new(400, "Use a start time like 2026-12-24T10:30."))
}

fn date_of(start: &str) -> NaiveDate {
    NaiveDate::parse_from_str(&start[..10], "%Y-%m-%d").unwrap()
}

pub fn weekday_index(d: NaiveDate) -> usize {
    d.weekday().num_days_from_monday() as usize
}

// seeding ----------------------------------------------------------------------

pub fn seed_workspace(seed: &Value, business_name: Option<&str>) -> Workspace {
    let mut s = seed.clone();
    let (n, t) = (now(), today());
    if let Some(name) = business_name {
        s["business"]["name"] = json!(name);
    }
    let prices: Vec<(i64, i64)> = s["services"].as_array().unwrap().iter().map(|v| (v["id"].as_i64().unwrap(), v["price"].as_i64().unwrap())).collect();
    for c in s["clients"].as_array_mut().unwrap() {
        let days = c["created_days_ago"].as_i64().unwrap();
        c["created"] = json!((t - Duration::days(days)).to_string());
    }
    for b in s["bookings"].as_array_mut().unwrap() {
        let day = t + Duration::days(b["day"].as_i64().unwrap());
        b["start"] = json!(format!("{}T{}", day, b["time"].as_str().unwrap()));
        let svc = b["service_id"].as_i64().unwrap();
        b["price"] = json!(prices.iter().find(|(id, _)| *id == svc).unwrap().1);
    }
    for conv in s["conversations"].as_array_mut().unwrap() {
        for m in conv["messages"].as_array_mut().unwrap() {
            m["at"] = json!(fmt_dt(n - Duration::minutes(m["minutes_ago"].as_i64().unwrap())));
        }
    }
    for a in s["activity"].as_array_mut().unwrap() {
        a["at"] = json!(fmt_dt(n - Duration::minutes(a["minutes_ago"].as_i64().unwrap())));
    }
    for c in s["campaigns"].as_array_mut().unwrap() {
        c["sent_at"] = json!((t - Duration::days(c["days_ago"].as_i64().unwrap())).to_string());
    }
    for p in s["posts"].as_array_mut().unwrap() {
        p["date"] = json!((t - Duration::days(p["days_ago"].as_i64().unwrap())).to_string());
    }
    s["usage"] = json!({ "month": t.format("%Y-%m").to_string(), "ai": 0 });
    s["next_id"] = json!(1000);
    serde_json::from_value(s).expect("seed matches the workspace shape")
}

pub fn next_id(ws: &mut Workspace) -> i64 {
    ws.next_id += 1;
    ws.next_id
}

pub fn log(ws: &mut Workspace, text: String) {
    ws.activity.insert(0, Activity { at: fmt_dt(now()), text });
    ws.activity.truncate(50);
}

pub fn first_name(name: &str) -> String {
    name.split_whitespace().next().unwrap_or(name).to_string()
}

pub fn not_found(what: &str) -> ApiError {
    ApiError::new(404, format!("That {what} doesn't exist."))
}

// clients ----------------------------------------------------------------------

pub fn client_summary(ws: &Workspace, c: &Client) -> ClientSummary {
    let done: Vec<&Booking> = ws.bookings.iter().filter(|b| b.client_id == c.id && b.status == "done").collect();
    let t = today().to_string();
    let next = ws
        .bookings
        .iter()
        .filter(|b| b.client_id == c.id && b.status == "booked" && b.start[..10] >= *t)
        .map(|b| b.start.clone())
        .min();
    ClientSummary {
        client: c.clone(),
        visits: done.len() as i64,
        last_visit: done.iter().map(|b| b.start[..10].to_string()).max(),
        total_spend: done.iter().map(|b| b.price).sum(),
        next_booking: next,
    }
}

pub fn client_limit_check(ws: &Workspace, plan: &str) -> ApiResult<()> {
    let p = plan_info(plan);
    match p.clients {
        Some(limit) if ws.clients.len() as i64 >= limit => {
            Err(ApiError::new(403, format!("Your {} plan includes {} clients. Upgrade to add more.", p.name, limit)))
        }
        _ => Ok(()),
    }
}

pub fn client_name(ws: &Workspace, id: i64) -> String {
    ws.clients.iter().find(|c| c.id == id).map(|c| c.name.clone()).unwrap_or_else(|| "Deleted client".into())
}

// bookings ---------------------------------------------------------------------

fn service_duration(ws: &Workspace, service_id: i64) -> i64 {
    ws.services.iter().find(|s| s.id == service_id).map(|s| s.duration).unwrap_or(30)
}

pub fn enrich(ws: &Workspace, b: &Booking) -> BookingOut {
    BookingOut {
        id: b.id,
        client_id: b.client_id,
        client_name: client_name(ws, b.client_id),
        staff_id: b.staff_id,
        staff_name: ws.staff.iter().find(|s| s.id == b.staff_id).map(|s| s.name.clone()).unwrap_or_default(),
        service_id: b.service_id,
        service_name: ws.services.iter().find(|s| s.id == b.service_id).map(|s| s.name.clone()).unwrap_or_default(),
        start: b.start.clone(),
        duration: service_duration(ws, b.service_id),
        price: b.price,
        status: b.status.clone(),
    }
}

pub fn clashes(ws: &Workspace, staff_id: i64, start: NaiveDateTime, duration: i64, ignore: Option<i64>) -> bool {
    let end = start + Duration::minutes(duration);
    ws.bookings.iter().any(|b| {
        if Some(b.id) == ignore || b.staff_id != staff_id || b.status == "cancelled" {
            return false;
        }
        let Ok(bs) = parse_dt(&b.start) else { return false };
        let be = bs + Duration::minutes(service_duration(ws, b.service_id));
        start < be && bs < end
    })
}

pub fn staff_first(ws: &Workspace, staff_id: i64) -> String {
    ws.staff.iter().find(|s| s.id == staff_id).map(|s| first_name(&s.name)).unwrap_or_else(|| "That team member".into())
}

pub fn next_free_slot(ws: &Workspace, staff_id: i64) -> String {
    let n = now();
    let rounded = n + Duration::minutes(((60 - n.minute() as i64) % 15 + 15) % 15);
    for offset in 0..14 {
        let day = n.date() + Duration::days(offset);
        let hours = &ws.business.hours[weekday_index(day)];
        let (Ok(open), Ok(close)) = (NaiveTime::parse_from_str(&hours.open, "%H:%M"), NaiveTime::parse_from_str(&hours.close, "%H:%M")) else {
            continue;
        };
        let (open_t, close_t) = (day.and_time(open), day.and_time(close));
        let mut t = if offset == 0 { open_t.max(rounded) } else { open_t };
        while t + Duration::minutes(30) <= close_t {
            if !clashes(ws, staff_id, t, 30, None) {
                let label = match offset {
                    0 => "today".to_string(),
                    1 => "tomorrow".to_string(),
                    _ => WEEKDAYS[weekday_index(day)].to_string(),
                };
                return format!("{label} at {}", t.format("%H:%M"));
            }
            t += Duration::minutes(15);
        }
    }
    "later this week".into()
}

pub fn quietest_day(ws: &Workspace) -> (NaiveDate, i64) {
    let t = today();
    let mut best: Option<(NaiveDate, i64)> = None;
    for offset in 1..8 {
        let day = t + Duration::days(offset);
        let k = ws.bookings.iter().filter(|b| b.status != "cancelled" && date_of(&b.start) == day).count() as i64;
        if best.is_none_or(|(_, bk)| k < bk) {
            best = Some((day, k));
        }
    }
    best.unwrap()
}

pub fn weekday_name(d: NaiveDate) -> &'static str {
    WEEKDAYS[weekday_index(d)]
}

// dashboard --------------------------------------------------------------------

pub fn plural(n: i64, word: &str) -> String {
    if n == 1 { format!("{n} {word}") } else { format!("{n} {word}s") }
}

pub fn overdue_clients(ws: &Workspace) -> Vec<Value> {
    let t = today();
    let mut out: Vec<(i64, Value)> = Vec::new();
    for c in &ws.clients {
        let s = client_summary(ws, c);
        if let (Some(last), None) = (&s.last_visit, &s.next_booking) {
            let days = (t - date_of(last)).num_days();
            if days > 42 {
                out.push((days, json!({ "id": c.id, "name": c.name, "days_since": days, "last_visit": last, "phone": c.phone })));
            }
        }
    }
    out.sort_by(|a, b| b.0.cmp(&a.0));
    out.into_iter().map(|(_, v)| v).collect()
}

pub fn audience_count(ws: &Workspace, audience: &str) -> ApiResult<i64> {
    let t = today();
    Ok(match audience {
        "all" => ws.clients.len() as i64,
        "overdue" => overdue_clients(ws).len() as i64,
        "vip" => ws.clients.iter().filter(|c| c.tags.iter().any(|x| x == "VIP")).count() as i64,
        "new" => ws.clients.iter().filter(|c| (t - date_of(&c.created)).num_days() <= 30).count() as i64,
        _ => return Err(ApiError::new(400, "Choose an audience: all, overdue, vip or new.")),
    })
}

pub fn sorted_conversations(ws: &Workspace) -> Vec<&Conversation> {
    let mut v: Vec<&Conversation> = ws.conversations.iter().collect();
    let key = |c: &Conversation| c.messages.last().map(|m| m.at.clone()).unwrap_or_default();
    v.sort_by(|a, b| key(b).cmp(&key(a)));
    v
}

pub fn dashboard(ws: &Workspace) -> Value {
    let t = today();
    let done: Vec<&Booking> = ws.bookings.iter().filter(|b| b.status == "done").collect();
    let series: Vec<Value> = (0..14)
        .rev()
        .map(|offset| {
            let day = t - Duration::days(offset);
            json!({ "date": day.to_string(), "amount": done.iter().filter(|b| date_of(&b.start) == day).map(|b| b.price).sum::<i64>() })
        })
        .collect();
    let mut todays: Vec<BookingOut> = ws.bookings.iter().filter(|b| b.status != "cancelled" && date_of(&b.start) == t).map(|b| enrich(ws, b)).collect();
    todays.sort_by(|a, b| a.start.cmp(&b.start));

    let (mut recent, mut rebooked) = (0i64, 0i64);
    for c in &ws.clients {
        let s = client_summary(ws, c);
        if let Some(last) = &s.last_visit {
            if (t - date_of(last)).num_days() <= 60 {
                recent += 1;
                if s.next_booking.is_some() {
                    rebooked += 1;
                }
            }
        }
    }
    let overdue = overdue_clients(ws);

    let mut suggestions = Vec::new();
    let unread: Vec<&Conversation> = sorted_conversations(ws).into_iter().filter(|c| c.unread).collect();
    if !unread.is_empty() {
        let names: Vec<String> = unread.iter().take(2).map(|c| first_name(&client_name(ws, c.client_id))).collect();
        let verb = if names.len() == 1 { "is" } else { "are" };
        suggestions.push(json!({
            "id": "inbox",
            "title": format!("Reply to {}", plural(unread.len() as i64, "message")),
            "body": format!("{} {verb} waiting. VALCANTO has replies ready.", names.join(" and ")),
            "action": "inbox",
        }));
    }
    if !overdue.is_empty() {
        suggestions.push(json!({
            "id": "winback",
            "title": format!("Win back {}", plural(overdue.len() as i64, "client")),
            "body": "They're past their usual visit. Send them a \"We miss you\" offer?",
            "action": "campaign:winback",
        }));
    }
    let (qday, k) = quietest_day(ws);
    suggestions.push(json!({
        "id": "quiet",
        "title": format!("Fill {}'s empty chairs", weekday_name(qday)),
        "body": if k > 0 {
            format!("Only {} so far. A quiet-day offer usually fills 4 to 6 slots.", plural(k, "booking"))
        } else {
            "Nothing booked yet. A quiet-day offer usually fills 4 to 6 slots.".to_string()
        },
        "action": "campaign:quiet_day",
    }));
    let week: Vec<String> = (0..7).map(|i| (t + Duration::days(i)).format("%m-%d").to_string()).collect();
    let bdays = ws.clients.iter().filter(|c| week.contains(&c.birthday)).count() as i64;
    if bdays > 0 {
        suggestions.push(json!({
            "id": "birthdays",
            "title": format!("{} this week", plural(bdays, "birthday")),
            "body": "Turn on Birthday treat to send 20% off automatically.",
            "action": "automations",
        }));
    }

    let month = t.format("%Y-%m").to_string();
    json!({
        "stats": {
            "revenue_week": done.iter().filter(|b| { let d = (t - date_of(&b.start)).num_days(); (0..=6).contains(&d) }).map(|b| b.price).sum::<i64>(),
            "bookings_today": todays.len(),
            "rebook_rate": if recent > 0 { rebooked * 100 / recent } else { 0 },
            "new_clients_month": ws.clients.iter().filter(|c| c.created[..7] == month).count(),
        },
        "revenue_series": series,
        "today": todays,
        "overdue": overdue.iter().take(6).collect::<Vec<_>>(),
        "overdue_count": overdue.len(),
        "suggestions": suggestions,
        "activity": ws.activity.iter().take(8).collect::<Vec<_>>(),
    })
}

// usage ------------------------------------------------------------------------

pub fn use_ai(ws: &mut Workspace, plan: &str) -> ApiResult<()> {
    let month = today().format("%Y-%m").to_string();
    if ws.usage.month != month {
        ws.usage = Usage { month, ai: 0 };
    }
    let p = plan_info(plan);
    if let Some(limit) = p.ai {
        if ws.usage.ai >= limit {
            return Err(ApiError::new(403, format!("You've used all {} AI drafts on the {} plan this month. Upgrade for more.", limit, p.name)));
        }
    }
    ws.usage.ai += 1;
    Ok(())
}

// csv --------------------------------------------------------------------------

fn csv_field(s: &str) -> String {
    if s.contains([',', '"', '\n', '\r']) { format!("\"{}\"", s.replace('"', "\"\"")) } else { s.to_string() }
}

pub fn to_csv(header: &[&str], rows: Vec<Vec<String>>) -> String {
    let mut out = header.iter().map(|h| csv_field(h)).collect::<Vec<_>>().join(",") + "\r\n";
    for row in rows {
        out += &(row.iter().map(|f| csv_field(f)).collect::<Vec<_>>().join(",") + "\r\n");
    }
    out
}
