//! VALCANTO - Rust edition (Axum).
mod ai;
mod auth;
mod logic;
mod model;
mod routes;
mod store;

use std::path::PathBuf;
use std::sync::Arc;

use axum::Router;
use axum::http::{HeaderName, HeaderValue};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::set_header::SetResponseHeaderLayer;

#[tokio::main]
async fn main() {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
    let shared = root.join("shared");
    let web = root.join("web");
    let db = std::env::var("VALCANTO_DB").map(PathBuf::from).unwrap_or_else(|_| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("valcanto.db"));

    let state = Arc::new(routes::AppState {
        store: store::Store::open(&db),
        seed: serde_json::from_str(&std::fs::read_to_string(shared.join("seed.json")).unwrap()).unwrap(),
        ai: serde_json::from_str(&std::fs::read_to_string(shared.join("ai.json")).unwrap()).unwrap(),
    });

    let app = Router::new()
        .merge(routes::api())
        .route_service("/", ServeFile::new(web.join("index.html")))
        .route_service("/app", ServeFile::new(web.join("app.html")))
        .nest_service("/static", ServeDir::new(web.join("static")))
        .layer(SetResponseHeaderLayer::overriding(HeaderName::from_static("x-content-type-options"), HeaderValue::from_static("nosniff")))
        .layer(SetResponseHeaderLayer::overriding(HeaderName::from_static("referrer-policy"), HeaderValue::from_static("same-origin")))
        .with_state(state);

    let port = std::env::var("PORT").unwrap_or_else(|_| "8002".into());
    let listener = tokio::net::TcpListener::bind(format!("127.0.0.1:{port}")).await.unwrap();
    println!("VALCANTO (Rust) on http://localhost:{port}");
    axum::serve(listener, app).await.unwrap();
}
