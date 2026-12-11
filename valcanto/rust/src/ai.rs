//! The VALCANTO writing engine. It fills templates from ../shared/ai.json using the
//! business profile and the client's history, following ../shared/README.md.
use std::collections::HashMap;

use serde::Deserialize;
use serde_json::{Value, json};

use crate::logic::{self, ApiError, ApiResult, WEEKDAYS};
use crate::model::{Conversation, Workspace};

#[derive(Deserialize)]
pub struct Intent {
    id: String,
    keywords: Vec<String>,
}

#[derive(Deserialize)]
pub struct ReplyCfg {
    intents: Vec<Intent>,
    templates: HashMap<String, HashMap<String, Vec<String>>>,
}

#[derive(Deserialize)]
pub struct Goal {
    name: String,
    templates: Vec<String>,
}

#[derive(Deserialize)]
pub struct CampaignCfg {
    pub goals: HashMap<String, Goal>,
    offers: HashMap<String, String>,
}

#[derive(Deserialize)]
pub struct Platform {
    templates: Vec<String>,
    tag: String,
}

#[derive(Deserialize)]
pub struct ContentCfg {
    pub platforms: HashMap<String, Platform>,
    base_tags: Vec<String>,
    ideas: Vec<String>,
}

#[derive(Deserialize)]
pub struct AiConfig {
    reply: ReplyCfg,
    pub campaign: CampaignCfg,
    pub content: ContentCfg,
}

fn fill(template: &str, values: &[(&str, String)]) -> String {
    let mut out = template.to_string();
    for (key, value) in values {
        out = out.replace(&format!("{{{key}}}"), value);
    }
    // "Northside Barber Co." at the end of a sentence would otherwise end in "..".
    out.replace("..", ".")
}

fn normalise(text: &str) -> String {
    text.to_lowercase().replace('&', "and")
}

fn pick(options: &[String], variant: i64) -> &str {
    &options[variant.rem_euclid(options.len() as i64) as usize]
}

pub fn city(ws: &Workspace) -> String {
    let last_part = ws.business.address.rsplit(',').next().unwrap_or("").trim();
    last_part.split_whitespace().next().unwrap_or("").to_string()
}

pub fn reply(cfg: &AiConfig, ws: &Workspace, conversation: &Conversation, variant: i64) -> String {
    let client = ws.clients.iter().find(|c| c.id == conversation.client_id);
    let text = conversation
        .messages
        .iter()
        .rev()
        .find(|m| m.from == "client")
        .or(conversation.messages.last())
        .map(|m| m.body.to_lowercase())
        .unwrap_or_default();

    let intent = cfg
        .reply
        .intents
        .iter()
        .find(|it| it.keywords.iter().any(|k| text.contains(k.as_str())))
        .map(|it| it.id.as_str())
        .unwrap_or("default");
    let by_tone = &cfg.reply.templates[intent];
    let options = by_tone.get(&ws.business.tone).unwrap_or(&by_tone["friendly"]);

    let staff_id = match client {
        Some(c) if ws.staff.iter().any(|s| s.id == c.preferred_staff) => c.preferred_staff,
        _ => ws.staff[0].id,
    };

    let norm = normalise(&text);
    let mut matched: Vec<_> = ws.services.iter().filter(|s| norm.contains(&normalise(&s.name))).collect();
    if matched.is_empty() {
        matched = ws.services.iter().take(3).collect();
    }
    let price_list = matched.iter().map(|s| format!("{} is £{}", s.name, s.price)).collect::<Vec<_>>().join(", ");

    let hours_text = match WEEKDAYS.iter().position(|d| text.contains(&d.to_lowercase())) {
        Some(i) => {
            let h = &ws.business.hours[i];
            format!("on {} from {} to {}", WEEKDAYS[i], h.open, h.close)
        }
        None => {
            let h = &ws.business.hours[logic::weekday_index(logic::today())];
            format!("today from {} to {}", h.open, h.close)
        }
    };

    let template = pick(options, variant);
    let mut values = vec![
        ("first_name", client.map(|c| logic::first_name(&c.name)).unwrap_or_else(|| "there".into())),
        ("business", ws.business.name.clone()),
        ("staff", logic::staff_first(ws, staff_id)),
        ("booking_link", ws.business.booking_link.clone()),
        ("phone", ws.business.phone.clone()),
        ("price_list", price_list),
        ("hours", hours_text),
    ];
    if template.contains("{next_slot}") {
        values.push(("next_slot", logic::next_free_slot(ws, staff_id)));
    }
    fill(template, &values)
}

pub fn campaign(cfg: &AiConfig, ws: &Workspace, goal: &str, audience: &str, variant: i64) -> ApiResult<Value> {
    let Some(g) = cfg.campaign.goals.get(goal) else {
        return Err(ApiError::new(400, "Choose a goal: winback, quiet_day, new_service or holiday."));
    };
    let count = logic::audience_count(ws, audience)?;
    let (day, _) = logic::quietest_day(ws);
    let values = [
        ("business", ws.business.name.clone()),
        ("booking_link", ws.business.booking_link.clone()),
        ("offer", cfg.campaign.offers[goal].clone()),
        ("day", logic::weekday_name(day).to_string()),
    ];
    Ok(json!({
        "name": fill(&g.name, &values),
        "message": fill(pick(&g.templates, variant), &values),
        "audience_count": count,
    }))
}

pub fn content(cfg: &AiConfig, ws: &Workspace, platform: &str, topic: &str, variant: i64) -> ApiResult<Value> {
    let Some(p) = cfg.content.platforms.get(platform) else {
        return Err(ApiError::new(400, "Choose a platform: instagram, tiktok, facebook or google."));
    };
    let topic = topic.trim();
    let len = topic.chars().count();
    if !(1..=120).contains(&len) {
        return Err(ApiError::new(400, "Tell VALCANTO what the post is about (up to 120 characters)."));
    }
    let town = city(ws);
    let values = [
        ("topic", topic.to_string()),
        ("business", ws.business.name.clone()),
        ("city", town.clone()),
        ("phone", ws.business.phone.clone()),
        ("booking_link", ws.business.booking_link.clone()),
    ];
    let filled = fill(pick(&p.templates, variant), &values);
    let mut chars = filled.chars();
    let caption = match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
        None => String::new(),
    };

    let mut tags = cfg.content.base_tags.clone();
    let slug: String = topic.to_lowercase().chars().filter(|c| c.is_ascii_lowercase() || c.is_ascii_digit()).take(24).collect();
    if !slug.is_empty() {
        tags.push(format!("#{slug}"));
    }
    tags.push(format!("#{}barber", town.to_lowercase()));
    tags.push(p.tag.clone());

    let all = &cfg.content.ideas;
    let start = (variant * 3).rem_euclid(all.len() as i64) as usize;
    let ideas: Vec<&String> = (0..3).map(|i| &all[(start + i) % all.len()]).collect();
    Ok(json!({ "caption": caption, "hashtags": tags, "ideas": ideas }))
}
