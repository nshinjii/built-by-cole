//! HTTP routes. Each handler loads the account's workspace, changes it and saves it.
use std::sync::Arc;

use axum::extract::{FromRequestParts, Path, Query, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header, request::Parts};
use axum::response::{IntoResponse, Response};
use axum::{Json, Router, routing::get, routing::post, routing::put};
use serde_json::{Value, json};

use crate::ai::{self, AiConfig};
use crate::auth;
use crate::logic::{self, ApiError, ApiResult};
use crate::model::*;
use crate::store::Store;

const COOKIE: &str = "valcanto_session";

pub struct AppState {
    pub store: Store,
    pub seed: Value,
    pub ai: AiConfig,
}

type St = State<Arc<AppState>>;

pub fn api() -> Router<Arc<AppState>> {
    Router::new()
        .route("/api/auth/signup", post(signup))
        .route("/api/auth/signin", post(signin))
        .route("/api/auth/demo", post(demo))
        .route("/api/auth/signout", post(signout))
        .route("/api/me", get(me))
        .route("/api/dashboard", get(dashboard))
        .route("/api/clients", get(list_clients).post(create_client))
        .route("/api/clients/{id}", get(get_client).put(update_client).delete(delete_client))
        .route("/api/bookings", get(list_bookings).post(create_booking))
        .route("/api/bookings/{id}", put(update_booking).delete(delete_booking))
        .route("/api/conversations", get(list_conversations))
        .route("/api/conversations/{id}", get(get_conversation))
        .route("/api/conversations/{id}/messages", post(send_message))
        .route("/api/ai/reply", post(ai_reply))
        .route("/api/automations", get(list_automations))
        .route("/api/automations/{id}", put(update_automation))
        .route("/api/campaigns", get(list_campaigns).post(create_campaign))
        .route("/api/campaigns/{id}/send", post(send_campaign))
        .route("/api/ai/campaign", post(ai_campaign))
        .route("/api/ai/content", post(ai_content))
        .route("/api/posts", get(list_posts).post(create_post))
        .route("/api/posts/{id}", axum::routing::delete(delete_post))
        .route("/api/profile", get(get_profile).put(update_profile))
        .route("/api/plan", get(get_plan).put(set_plan))
        .route("/api/export/clients.csv", get(export_clients))
        .route("/api/export/bookings.csv", get(export_bookings))
}

// session ----------------------------------------------------------------------

fn session_token(headers: &HeaderMap) -> Option<String> {
    let cookies = headers.get(header::COOKIE)?.to_str().ok()?;
    cookies.split(';').find_map(|part| part.trim().strip_prefix(&format!("{COOKIE}=")).map(str::to_string))
}

pub struct Ctx {
    state: Arc<AppState>,
    user: User,
    ws: Workspace,
}

impl Ctx {
    fn save(&self) {
        self.state.store.save(self.user.id, &self.ws);
    }
}

impl FromRequestParts<Arc<AppState>> for Ctx {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &Arc<AppState>) -> Result<Self, Self::Rejection> {
        let user = session_token(&parts.headers)
            .and_then(|t| state.store.user_for_session(&t))
            .ok_or_else(|| ApiError::new(401, "Sign in to continue."))?;
        let ws = state.store.load(user.id);
        Ok(Ctx { state: state.clone(), user, ws })
    }
}

fn public_user(u: &User) -> Value {
    json!({ "name": u.name, "email": u.email, "plan": u.plan })
}

fn with_session(state: &AppState, user: &User, status: StatusCode) -> Response {
    let token = auth::new_token();
    state.store.add_session(&token, user.id);
    let cookie = format!("{COOKIE}={token}; HttpOnly; Max-Age=2592000; Path=/; SameSite=lax");
    let mut res = (status, Json(json!({ "user": public_user(user) }))).into_response();
    res.headers_mut().insert(header::SET_COOKIE, HeaderValue::from_str(&cookie).unwrap());
    res
}

fn s(body: &Value, key: &str) -> String {
    match &body[key] {
        Value::String(v) => v.clone(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

fn variant(body: &Value) -> i64 {
    body["variant"].as_i64().unwrap_or(0)
}

// auth -------------------------------------------------------------------------

async fn signup(State(st): St, Json(body): Json<Value>) -> ApiResult<Response> {
    let name = s(&body, "name").trim().to_string();
    let email = s(&body, "email").trim().to_lowercase();
    let password = s(&body, "password");
    let business = s(&body, "business").trim().to_string();
    if name.is_empty() {
        return Err(ApiError::new(400, "Enter your name."));
    }
    if !auth::valid_email(&email) {
        return Err(ApiError::new(400, "Enter an email address like you@yourshop.com."));
    }
    if password.chars().count() < 8 {
        return Err(ApiError::new(400, "Use a password with at least 8 characters."));
    }
    let ws = logic::seed_workspace(&st.seed, (!business.is_empty()).then_some(business.as_str()));
    let user = st.store.create_user(&name, &email, &auth::hash_password(&password), &ws).ok_or_else(|| ApiError::new(409, "An account with that email already exists."))?;
    Ok(with_session(&st, &user, StatusCode::CREATED))
}

async fn signin(State(st): St, Json(body): Json<Value>) -> ApiResult<Response> {
    let email = s(&body, "email").trim().to_lowercase();
    match st.store.user_by_email(&email) {
        Some(user) if auth::check_password(&s(&body, "password"), &user.password) => Ok(with_session(&st, &user, StatusCode::OK)),
        _ => Err(ApiError::new(401, "That email and password don't match.")),
    }
}

async fn demo(State(st): St) -> Response {
    let email = format!("guest-{}@demo.valcanto.app", &auth::new_token()[..12]);
    let ws = logic::seed_workspace(&st.seed, None);
    let user = st.store.create_user("Guest", &email, &auth::hash_password(&auth::new_token()), &ws).expect("guest account");
    with_session(&st, &user, StatusCode::CREATED)
}

async fn signout(State(st): St, headers: HeaderMap) -> Response {
    if let Some(token) = session_token(&headers) {
        st.store.drop_session(&token);
    }
    let mut res = Json(json!({ "ok": true })).into_response();
    res.headers_mut().insert(header::SET_COOKIE, HeaderValue::from_static("valcanto_session=\"\"; Max-Age=0; Path=/; SameSite=lax"));
    res
}

async fn me(ctx: Ctx) -> Json<Value> {
    Json(json!({ "user": public_user(&ctx.user), "business": { "name": ctx.ws.business.name } }))
}

async fn dashboard(ctx: Ctx) -> Json<Value> {
    Json(logic::dashboard(&ctx.ws))
}

// clients ----------------------------------------------------------------------

fn apply_client(body: &Value, c: &mut Client) -> ApiResult<()> {
    let obj = body.as_object().cloned().unwrap_or_default();
    for (key, value) in obj {
        match key.as_str() {
            "name" => c.name = s(body, "name").trim().to_string(),
            "phone" => c.phone = s(body, "phone").trim().to_string(),
            "email" => c.email = s(body, "email").trim().to_string(),
            "notes" => c.notes = s(body, "notes").trim().to_string(),
            "birthday" => c.birthday = s(body, "birthday").trim().to_string(),
            "preferred_staff" => c.preferred_staff = value.as_i64().filter(|v| *v != 0).unwrap_or(1),
            "tags" => {
                c.tags = value
                    .as_array()
                    .map(|a| a.iter().map(|t| t.as_str().map(str::to_string).unwrap_or_else(|| t.to_string()).trim().to_string()).filter(|t| !t.is_empty()).collect())
                    .unwrap_or_default()
            }
            _ => {}
        }
    }
    if c.name.is_empty() {
        return Err(ApiError::new(400, "Give the client a name."));
    }
    Ok(())
}

#[derive(serde::Deserialize)]
struct Search {
    #[serde(default)]
    q: String,
}

async fn list_clients(ctx: Ctx, Query(search): Query<Search>) -> Json<Vec<ClientSummary>> {
    let q = search.q.trim().to_lowercase();
    let mut rows: Vec<ClientSummary> = ctx.ws.clients.iter().map(|c| logic::client_summary(&ctx.ws, c)).collect();
    if !q.is_empty() {
        rows.retain(|r| {
            let mut hay = vec![r.client.name.clone(), r.client.phone.clone(), r.client.email.clone()];
            hay.extend(r.client.tags.iter().cloned());
            hay.join(" ").to_lowercase().contains(&q)
        });
    }
    rows.sort_by(|a, b| a.client.name.cmp(&b.client.name));
    Json(rows)
}

async fn create_client(mut ctx: Ctx, Json(body): Json<Value>) -> ApiResult<(StatusCode, Json<ClientSummary>)> {
    logic::client_limit_check(&ctx.ws, &ctx.user.plan)?;
    let mut c = Client {
        id: 0,
        name: String::new(),
        phone: String::new(),
        email: String::new(),
        tags: vec![],
        notes: String::new(),
        preferred_staff: 1,
        birthday: String::new(),
        created: logic::today().to_string(),
    };
    apply_client(&body, &mut c)?;
    c.id = logic::next_id(&mut ctx.ws);
    logic::log(&mut ctx.ws, format!("New client {} added", c.name));
    ctx.ws.clients.push(c.clone());
    ctx.save();
    Ok((StatusCode::CREATED, Json(logic::client_summary(&ctx.ws, &c))))
}

async fn get_client(ctx: Ctx, Path(id): Path<i64>) -> ApiResult<Json<Value>> {
    let c = ctx.ws.clients.iter().find(|c| c.id == id).ok_or_else(|| logic::not_found("client"))?;
    let mut history: Vec<BookingOut> = ctx.ws.bookings.iter().filter(|b| b.client_id == id).map(|b| logic::enrich(&ctx.ws, b)).collect();
    history.sort_by(|a, b| b.start.cmp(&a.start));
    let convo = ctx.ws.conversations.iter().find(|cv| cv.client_id == id).map(|cv| cv.id);
    let mut out = serde_json::to_value(logic::client_summary(&ctx.ws, c)).unwrap();
    out["bookings"] = json!(history);
    out["conversation_id"] = json!(convo);
    Ok(Json(out))
}

async fn update_client(mut ctx: Ctx, Path(id): Path<i64>, Json(body): Json<Value>) -> ApiResult<Json<ClientSummary>> {
    let idx = ctx.ws.clients.iter().position(|c| c.id == id).ok_or_else(|| logic::not_found("client"))?;
    let mut c = ctx.ws.clients[idx].clone();
    apply_client(&body, &mut c)?;
    ctx.ws.clients[idx] = c.clone();
    ctx.save();
    Ok(Json(logic::client_summary(&ctx.ws, &c)))
}

async fn delete_client(mut ctx: Ctx, Path(id): Path<i64>) -> ApiResult<Json<Value>> {
    if !ctx.ws.clients.iter().any(|c| c.id == id) {
        return Err(logic::not_found("client"));
    }
    ctx.ws.clients.retain(|c| c.id != id);
    ctx.ws.bookings.retain(|b| b.client_id != id);
    ctx.ws.conversations.retain(|cv| cv.client_id != id);
    ctx.save();
    Ok(Json(json!({ "ok": true })))
}

// bookings ---------------------------------------------------------------------

#[derive(serde::Deserialize)]
struct Range {
    from: Option<String>,
    to: Option<String>,
}

async fn list_bookings(ctx: Ctx, Query(range): Query<Range>) -> Json<Vec<BookingOut>> {
    let lo = range.from.unwrap_or_default();
    let hi = range.to.unwrap_or_else(|| "9999-12-31".into());
    let mut rows: Vec<BookingOut> = ctx.ws.bookings.iter().filter(|b| b.start[..10] >= *lo && b.start[..10] <= *hi).map(|b| logic::enrich(&ctx.ws, b)).collect();
    rows.sort_by(|a, b| a.start.cmp(&b.start));
    Json(rows)
}

fn check_refs(ws: &Workspace, client: Option<i64>, staff: Option<i64>, service: Option<i64>) -> ApiResult<Service> {
    if !client.is_some_and(|id| ws.clients.iter().any(|c| c.id == id)) {
        return Err(ApiError::new(400, "Pick a client for this booking."));
    }
    if !staff.is_some_and(|id| ws.staff.iter().any(|s| s.id == id)) {
        return Err(ApiError::new(400, "Pick who's doing this booking."));
    }
    service
        .and_then(|id| ws.services.iter().find(|s| s.id == id).cloned())
        .ok_or_else(|| ApiError::new(400, "Pick a service for this booking."))
}

fn clash_error(ws: &Workspace, staff_id: i64) -> ApiError {
    ApiError::new(409, format!("{} is already booked at that time.", logic::staff_first(ws, staff_id)))
}

async fn create_booking(mut ctx: Ctx, Json(body): Json<Value>) -> ApiResult<(StatusCode, Json<BookingOut>)> {
    let (client_id, staff_id) = (body["client_id"].as_i64(), body["staff_id"].as_i64());
    let svc = check_refs(&ctx.ws, client_id, staff_id, body["service_id"].as_i64())?;
    let (client_id, staff_id) = (client_id.unwrap(), staff_id.unwrap());
    let start = logic::parse_dt(body["start"].as_str().unwrap_or(""))?;
    if logic::clashes(&ctx.ws, staff_id, start, svc.duration, None) {
        return Err(clash_error(&ctx.ws, staff_id));
    }
    let b = Booking { id: logic::next_id(&mut ctx.ws), client_id, staff_id, service_id: svc.id, start: logic::fmt_dt(start), status: "booked".into(), price: svc.price };
    ctx.ws.bookings.push(b.clone());
    let text = format!("{} booked a {} with {}", logic::client_name(&ctx.ws, client_id), svc.name.to_lowercase(), logic::staff_first(&ctx.ws, staff_id));
    logic::log(&mut ctx.ws, text);
    ctx.save();
    Ok((StatusCode::CREATED, Json(logic::enrich(&ctx.ws, &b))))
}

async fn update_booking(mut ctx: Ctx, Path(id): Path<i64>, Json(body): Json<Value>) -> ApiResult<Json<BookingOut>> {
    let idx = ctx.ws.bookings.iter().position(|b| b.id == id).ok_or_else(|| logic::not_found("booking"))?;
    let old = ctx.ws.bookings[idx].clone();
    let mut new = old.clone();
    if !body["start"].is_null() {
        new.start = logic::fmt_dt(logic::parse_dt(body["start"].as_str().unwrap_or(""))?);
    }
    if body.get("staff_id").is_some() {
        new.staff_id = body["staff_id"].as_i64().unwrap_or(-1);
    }
    if body.get("service_id").is_some() {
        new.service_id = body["service_id"].as_i64().unwrap_or(-1);
    }
    if let Some(status) = body.get("status") {
        let status = status.as_str().unwrap_or("");
        if !["booked", "done", "no_show", "cancelled"].contains(&status) {
            return Err(ApiError::new(400, "Status must be booked, done, no_show or cancelled."));
        }
        new.status = status.into();
    }
    let svc = check_refs(&ctx.ws, Some(new.client_id), Some(new.staff_id), Some(new.service_id))?;
    if new.service_id != old.service_id {
        new.price = svc.price;
    }
    let moved = new.start != old.start || new.staff_id != old.staff_id || new.service_id != old.service_id;
    if moved && new.status != "cancelled" && logic::clashes(&ctx.ws, new.staff_id, logic::parse_dt(&new.start)?, svc.duration, Some(old.id)) {
        return Err(clash_error(&ctx.ws, new.staff_id));
    }
    if new.start != old.start {
        let when = logic::parse_dt(&new.start)?;
        let text = format!("Moved {}'s booking to {} {}", logic::client_name(&ctx.ws, old.client_id), logic::weekday_name(when.date()), when.format("%H:%M"));
        logic::log(&mut ctx.ws, text);
    }
    ctx.ws.bookings[idx] = new.clone();
    ctx.save();
    Ok(Json(logic::enrich(&ctx.ws, &new)))
}

async fn delete_booking(mut ctx: Ctx, Path(id): Path<i64>) -> ApiResult<Json<Value>> {
    if !ctx.ws.bookings.iter().any(|b| b.id == id) {
        return Err(logic::not_found("booking"));
    }
    ctx.ws.bookings.retain(|b| b.id != id);
    ctx.save();
    Ok(Json(json!({ "ok": true })))
}

// inbox ------------------------------------------------------------------------

fn convo_out(ws: &Workspace, cv: &Conversation, full: bool) -> Value {
    let mut out = json!({
        "id": cv.id, "client_id": cv.client_id, "client_name": logic::client_name(ws, cv.client_id),
        "channel": cv.channel, "unread": cv.unread,
    });
    if full {
        out["messages"] = json!(cv.messages);
        out["client"] = json!(ws.clients.iter().find(|c| c.id == cv.client_id).map(|c| logic::client_summary(ws, c)));
    } else {
        out["last"] = json!(cv.messages.last());
    }
    out
}

async fn list_conversations(ctx: Ctx) -> Json<Vec<Value>> {
    Json(logic::sorted_conversations(&ctx.ws).into_iter().map(|cv| convo_out(&ctx.ws, cv, false)).collect())
}

fn convo_index(ws: &Workspace, id: Option<i64>) -> ApiResult<usize> {
    id.and_then(|id| ws.conversations.iter().position(|c| c.id == id)).ok_or_else(|| logic::not_found("conversation"))
}

async fn get_conversation(mut ctx: Ctx, Path(id): Path<i64>) -> ApiResult<Json<Value>> {
    let idx = convo_index(&ctx.ws, Some(id))?;
    if ctx.ws.conversations[idx].unread {
        ctx.ws.conversations[idx].unread = false;
        ctx.save();
    }
    Ok(Json(convo_out(&ctx.ws, &ctx.ws.conversations[idx], true)))
}

async fn send_message(mut ctx: Ctx, Path(id): Path<i64>, Json(body): Json<Value>) -> ApiResult<Json<Value>> {
    let idx = convo_index(&ctx.ws, Some(id))?;
    let text = s(&body, "body").trim().to_string();
    if text.is_empty() {
        return Err(ApiError::new(400, "Write a message before sending."));
    }
    let cv = &mut ctx.ws.conversations[idx];
    cv.messages.push(Message { from: "shop".into(), body: text, at: logic::fmt_dt(logic::now()) });
    cv.unread = false;
    ctx.save();
    Ok(Json(convo_out(&ctx.ws, &ctx.ws.conversations[idx], true)))
}

async fn ai_reply(mut ctx: Ctx, Json(body): Json<Value>) -> ApiResult<Json<Value>> {
    let idx = convo_index(&ctx.ws, body["conversation_id"].as_i64())?;
    logic::use_ai(&mut ctx.ws, &ctx.user.plan)?;
    let draft = ai::reply(&ctx.state.ai, &ctx.ws, &ctx.ws.conversations[idx], variant(&body));
    ctx.save();
    Ok(Json(json!({ "draft": draft })))
}

// automations ------------------------------------------------------------------

async fn list_automations(ctx: Ctx) -> Json<Vec<Automation>> {
    Json(ctx.ws.automations)
}

async fn update_automation(mut ctx: Ctx, Path(id): Path<i64>, Json(body): Json<Value>) -> ApiResult<Json<Automation>> {
    let idx = ctx.ws.automations.iter().position(|a| a.id == id).ok_or_else(|| logic::not_found("automation"))?;
    let enabled = body["enabled"].as_bool().unwrap_or(false);
    ctx.ws.automations[idx].enabled = enabled;
    let text = format!("{} turned {}", ctx.ws.automations[idx].name, if enabled { "on" } else { "off" });
    logic::log(&mut ctx.ws, text);
    ctx.save();
    Ok(Json(ctx.ws.automations[idx].clone()))
}

// campaigns --------------------------------------------------------------------

async fn list_campaigns(ctx: Ctx) -> Json<Vec<Campaign>> {
    let mut v = ctx.ws.campaigns;
    v.sort_by(|a, b| b.id.cmp(&a.id));
    Json(v)
}

async fn create_campaign(mut ctx: Ctx, Json(body): Json<Value>) -> ApiResult<(StatusCode, Json<Campaign>)> {
    let name = s(&body, "name").trim().to_string();
    let message = s(&body, "message").trim().to_string();
    let audience = s(&body, "audience");
    if name.is_empty() || message.is_empty() {
        return Err(ApiError::new(400, "Give the campaign a name and a message."));
    }
    logic::audience_count(&ctx.ws, &audience)?;
    let c = Campaign { id: logic::next_id(&mut ctx.ws), name, audience, message, status: "draft".into(), sent_at: None, sent_count: 0, bookings: 0 };
    ctx.ws.campaigns.push(c.clone());
    ctx.save();
    Ok((StatusCode::CREATED, Json(c)))
}

async fn send_campaign(mut ctx: Ctx, Path(id): Path<i64>) -> ApiResult<Json<Campaign>> {
    let idx = ctx.ws.campaigns.iter().position(|c| c.id == id).ok_or_else(|| logic::not_found("campaign"))?;
    if ctx.ws.campaigns[idx].status == "sent" {
        return Err(ApiError::new(400, "This campaign has already been sent."));
    }
    let count = logic::audience_count(&ctx.ws, &ctx.ws.campaigns[idx].audience)?;
    let c = &mut ctx.ws.campaigns[idx];
    c.status = "sent".into();
    c.sent_at = Some(logic::today().to_string());
    c.sent_count = count;
    let text = format!("Campaign \"{}\" sent to {}", c.name, logic::plural(count, "client"));
    let out = c.clone();
    logic::log(&mut ctx.ws, text);
    ctx.save();
    Ok(Json(out))
}

async fn ai_campaign(mut ctx: Ctx, Json(body): Json<Value>) -> ApiResult<Json<Value>> {
    let (goal, audience) = (s(&body, "goal"), s(&body, "audience"));
    if !ctx.state.ai.campaign.goals.contains_key(&goal) {
        return Err(ApiError::new(400, "Choose a goal: winback, quiet_day, new_service or holiday."));
    }
    logic::audience_count(&ctx.ws, &audience)?;
    logic::use_ai(&mut ctx.ws, &ctx.user.plan)?;
    let out = ai::campaign(&ctx.state.ai, &ctx.ws, &goal, &audience, variant(&body))?;
    ctx.save();
    Ok(Json(out))
}

// content studio ---------------------------------------------------------------

async fn ai_content(mut ctx: Ctx, Json(body): Json<Value>) -> ApiResult<Json<Value>> {
    let (platform, topic) = (s(&body, "platform"), s(&body, "topic"));
    if !ctx.state.ai.content.platforms.contains_key(&platform) {
        return Err(ApiError::new(400, "Choose a platform: instagram, tiktok, facebook or google."));
    }
    if !(1..=120).contains(&topic.trim().chars().count()) {
        return Err(ApiError::new(400, "Tell VALCANTO what the post is about (up to 120 characters)."));
    }
    logic::use_ai(&mut ctx.ws, &ctx.user.plan)?;
    let out = ai::content(&ctx.state.ai, &ctx.ws, &platform, &topic, variant(&body))?;
    ctx.save();
    Ok(Json(out))
}

async fn list_posts(ctx: Ctx) -> Json<Vec<Post>> {
    let mut v = ctx.ws.posts;
    v.sort_by(|a, b| b.id.cmp(&a.id));
    Json(v)
}

async fn create_post(mut ctx: Ctx, Json(body): Json<Value>) -> ApiResult<(StatusCode, Json<Post>)> {
    let platform = s(&body, "platform");
    let caption = s(&body, "caption").trim().to_string();
    let status = if body["status"].is_null() { "draft".to_string() } else { s(&body, "status") };
    if !ctx.state.ai.content.platforms.contains_key(&platform) || caption.is_empty() {
        return Err(ApiError::new(400, "A post needs a platform and a caption."));
    }
    if !["draft", "scheduled", "published"].contains(&status.as_str()) {
        return Err(ApiError::new(400, "Status must be draft, scheduled or published."));
    }
    let hashtags = body["hashtags"].as_array().map(|a| a.iter().map(|h| h.as_str().map(str::to_string).unwrap_or_else(|| h.to_string())).collect()).unwrap_or_default();
    let date = if body["date"].is_null() { logic::today().to_string() } else { s(&body, "date") };
    let p = Post { id: logic::next_id(&mut ctx.ws), platform, caption, hashtags, status, date };
    ctx.ws.posts.push(p.clone());
    ctx.save();
    Ok((StatusCode::CREATED, Json(p)))
}

async fn delete_post(mut ctx: Ctx, Path(id): Path<i64>) -> ApiResult<Json<Value>> {
    if !ctx.ws.posts.iter().any(|p| p.id == id) {
        return Err(logic::not_found("post"));
    }
    ctx.ws.posts.retain(|p| p.id != id);
    ctx.save();
    Ok(Json(json!({ "ok": true })))
}

// profile & plan ---------------------------------------------------------------

fn profile_out(ws: &Workspace) -> Value {
    json!({ "business": ws.business, "staff": ws.staff, "services": ws.services })
}

async fn get_profile(ctx: Ctx) -> Json<Value> {
    Json(profile_out(&ctx.ws))
}

async fn update_profile(mut ctx: Ctx, Json(body): Json<Value>) -> ApiResult<Json<Value>> {
    let bad = |msg: &str| ApiError::new(400, msg);
    if let Some(patch) = body.get("business").and_then(Value::as_object) {
        let mut merged = serde_json::to_value(&ctx.ws.business).unwrap();
        for (k, v) in patch {
            merged[k] = v.clone();
        }
        if merged["name"].as_str().is_none_or(|n| n.trim().is_empty()) {
            return Err(bad("Your business needs a name."));
        }
        if !["friendly", "professional", "laid_back"].contains(&merged["tone"].as_str().unwrap_or("")) {
            return Err(bad("Tone must be friendly, professional or laid_back."));
        }
        if merged["hours"].as_array().is_none_or(|h| h.len() != 7) {
            return Err(bad("Opening hours need all seven days."));
        }
        ctx.ws.business = serde_json::from_value(merged).map_err(|_| bad("Check the business details and try again."))?;
    }
    if let Some(staff) = body.get("staff") {
        let staff: Vec<Staff> = serde_json::from_value(staff.clone()).map_err(|_| bad("Check the team details and try again."))?;
        if staff.is_empty() {
            return Err(bad("Keep at least one team member."));
        }
        ctx.ws.staff = staff;
    }
    if let Some(services) = body.get("services") {
        let services: Vec<Service> = serde_json::from_value(services.clone()).map_err(|_| bad("Check the service details and try again."))?;
        if services.is_empty() {
            return Err(bad("Keep at least one service."));
        }
        ctx.ws.services = services;
    }
    ctx.save();
    Ok(Json(profile_out(&ctx.ws)))
}

fn plan_out(ws: &Workspace, plan: &str) -> Value {
    let p = plan_info(plan);
    let month = logic::today().format("%Y-%m").to_string();
    let used = if ws.usage.month == month { ws.usage.ai } else { 0 };
    json!({
        "plan": p.id, "plans": PLANS,
        "usage": { "clients": ws.clients.len(), "ai": used },
        "limits": { "clients": p.clients, "ai": p.ai },
    })
}

async fn get_plan(ctx: Ctx) -> Json<Value> {
    Json(plan_out(&ctx.ws, &ctx.user.plan))
}

async fn set_plan(mut ctx: Ctx, Json(body): Json<Value>) -> ApiResult<Json<Value>> {
    let id = s(&body, "plan");
    let Some(p) = PLANS.iter().find(|p| p.id == id) else {
        return Err(ApiError::new(400, "Choose a plan: free, starter, pro or business."));
    };
    ctx.state.store.set_plan(ctx.user.id, p.id);
    logic::log(&mut ctx.ws, format!("Switched to the {} plan", p.name));
    ctx.save();
    Ok(Json(plan_out(&ctx.ws, p.id)))
}

// export -----------------------------------------------------------------------

fn csv_response(name: &str, body: String) -> Response {
    (
        [
            (header::CONTENT_TYPE, "text/csv; charset=utf-8".to_string()),
            (header::CONTENT_DISPOSITION, format!("attachment; filename=\"valcanto-{name}.csv\"")),
        ],
        body,
    )
        .into_response()
}

async fn export_clients(ctx: Ctx) -> Response {
    let mut rows: Vec<ClientSummary> = ctx.ws.clients.iter().map(|c| logic::client_summary(&ctx.ws, c)).collect();
    rows.sort_by(|a, b| a.client.name.cmp(&b.client.name));
    let data = rows
        .into_iter()
        .map(|r| {
            vec![r.client.name, r.client.phone, r.client.email, r.client.tags.join("; "), r.visits.to_string(), r.last_visit.unwrap_or_default(), r.total_spend.to_string(), r.client.notes]
        })
        .collect();
    csv_response("clients", logic::to_csv(&["name", "phone", "email", "tags", "visits", "last_visit", "total_spend", "notes"], data))
}

async fn export_bookings(ctx: Ctx) -> Response {
    let mut rows: Vec<BookingOut> = ctx.ws.bookings.iter().map(|b| logic::enrich(&ctx.ws, b)).collect();
    rows.sort_by(|a, b| a.start.cmp(&b.start));
    let data = rows
        .into_iter()
        .map(|b| vec![b.start[..10].to_string(), b.start[11..].to_string(), b.client_name, b.service_name, b.staff_name, b.price.to_string(), b.status])
        .collect();
    csv_response("bookings", logic::to_csv(&["date", "time", "client", "service", "staff", "price", "status"], data))
}
