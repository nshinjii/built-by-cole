//! The workspace document each account owns, and the shapes the API returns.
use serde::{Deserialize, Serialize};

#[derive(Clone, Serialize, Deserialize)]
pub struct Hours {
    pub day: String,
    pub open: String,
    pub close: String,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Business {
    pub name: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub tagline: String,
    pub tone: String,
    pub phone: String,
    pub address: String,
    pub booking_link: String,
    pub hours: Vec<Hours>,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Staff {
    pub id: i64,
    pub name: String,
    pub role: String,
    pub color: String,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Service {
    pub id: i64,
    pub name: String,
    pub duration: i64,
    pub price: i64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Client {
    pub id: i64,
    pub name: String,
    pub phone: String,
    pub email: String,
    pub tags: Vec<String>,
    pub notes: String,
    pub preferred_staff: i64,
    pub birthday: String,
    pub created: String,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Booking {
    pub id: i64,
    pub client_id: i64,
    pub staff_id: i64,
    pub service_id: i64,
    pub start: String,
    pub status: String,
    pub price: i64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Message {
    pub from: String,
    pub body: String,
    pub at: String,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Conversation {
    pub id: i64,
    pub client_id: i64,
    pub channel: String,
    pub unread: bool,
    pub messages: Vec<Message>,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Automation {
    pub id: i64,
    pub name: String,
    pub description: String,
    pub trigger: String,
    pub enabled: bool,
    pub sent: i64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Campaign {
    pub id: i64,
    pub name: String,
    pub audience: String,
    pub message: String,
    pub status: String,
    pub sent_at: Option<String>,
    pub sent_count: i64,
    pub bookings: i64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Post {
    pub id: i64,
    pub platform: String,
    pub caption: String,
    pub hashtags: Vec<String>,
    pub status: String,
    pub date: String,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Activity {
    pub at: String,
    pub text: String,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Usage {
    pub month: String,
    pub ai: i64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Workspace {
    pub business: Business,
    pub staff: Vec<Staff>,
    pub services: Vec<Service>,
    pub clients: Vec<Client>,
    pub bookings: Vec<Booking>,
    pub conversations: Vec<Conversation>,
    pub automations: Vec<Automation>,
    pub campaigns: Vec<Campaign>,
    pub posts: Vec<Post>,
    pub activity: Vec<Activity>,
    pub usage: Usage,
    pub next_id: i64,
}

#[derive(Clone, Serialize)]
pub struct ClientSummary {
    #[serde(flatten)]
    pub client: Client,
    pub visits: i64,
    pub last_visit: Option<String>,
    pub total_spend: i64,
    pub next_booking: Option<String>,
}

#[derive(Clone, Serialize)]
pub struct BookingOut {
    pub id: i64,
    pub client_id: i64,
    pub client_name: String,
    pub staff_id: i64,
    pub staff_name: String,
    pub service_id: i64,
    pub service_name: String,
    pub start: String,
    pub duration: i64,
    pub price: i64,
    pub status: String,
}

#[derive(Clone, Serialize)]
pub struct Plan {
    pub id: &'static str,
    pub name: &'static str,
    pub price: i64,
    pub clients: Option<i64>,
    pub ai: Option<i64>,
}

pub const PLANS: [Plan; 4] = [
    Plan { id: "free", name: "Free", price: 0, clients: Some(50), ai: Some(25) },
    Plan { id: "starter", name: "Starter", price: 19, clients: Some(500), ai: Some(300) },
    Plan { id: "pro", name: "Pro", price: 49, clients: None, ai: Some(2000) },
    Plan { id: "business", name: "Business", price: 99, clients: None, ai: None },
];

pub fn plan_info(id: &str) -> &'static Plan {
    PLANS.iter().find(|p| p.id == id).unwrap_or(&PLANS[0])
}

#[derive(Clone)]
pub struct User {
    pub id: i64,
    pub name: String,
    pub email: String,
    pub password: String,
    pub plan: String,
}
