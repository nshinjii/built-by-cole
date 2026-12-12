//! SQLite storage. Every account owns one workspace, kept as a JSON document.
use std::path::Path;
use std::sync::Mutex;

use rusqlite::{Connection, OptionalExtension, params};

use crate::model::{User, Workspace};

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free'
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS workspaces (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  data TEXT NOT NULL
);";

pub struct Store {
    db: Mutex<Connection>,
}

fn row_user(r: &rusqlite::Row) -> rusqlite::Result<User> {
    Ok(User { id: r.get("id")?, name: r.get("name")?, email: r.get("email")?, password: r.get("password")?, plan: r.get("plan")? })
}

impl Store {
    pub fn open(path: &Path) -> Store {
        let db = Connection::open(path).expect("open database");
        db.execute_batch(SCHEMA).expect("create tables");
        Store { db: Mutex::new(db) }
    }

    /// Returns None when the email is taken.
    pub fn create_user(&self, name: &str, email: &str, password: &str, ws: &Workspace) -> Option<User> {
        let db = self.db.lock().unwrap();
        db.execute("INSERT INTO users (name, email, password) VALUES (?1, ?2, ?3)", params![name, email, password]).ok()?;
        let id = db.last_insert_rowid();
        db.execute("INSERT INTO workspaces VALUES (?1, ?2)", params![id, serde_json::to_string(ws).unwrap()]).unwrap();
        db.query_row("SELECT * FROM users WHERE id = ?1", [id], row_user).ok()
    }

    pub fn user_by_email(&self, email: &str) -> Option<User> {
        let db = self.db.lock().unwrap();
        db.query_row("SELECT * FROM users WHERE email = ?1", [email], row_user).optional().unwrap()
    }

    pub fn user_for_session(&self, token: &str) -> Option<User> {
        let db = self.db.lock().unwrap();
        db.query_row(
            "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token = ?1",
            [token],
            row_user,
        )
        .optional()
        .unwrap()
    }

    pub fn set_plan(&self, user_id: i64, plan: &str) {
        let db = self.db.lock().unwrap();
        db.execute("UPDATE users SET plan = ?1 WHERE id = ?2", params![plan, user_id]).unwrap();
    }

    pub fn add_session(&self, token: &str, user_id: i64) {
        let db = self.db.lock().unwrap();
        db.execute("INSERT INTO sessions VALUES (?1, ?2)", params![token, user_id]).unwrap();
    }

    pub fn drop_session(&self, token: &str) {
        let db = self.db.lock().unwrap();
        db.execute("DELETE FROM sessions WHERE token = ?1", [token]).unwrap();
    }

    pub fn load(&self, user_id: i64) -> Workspace {
        let db = self.db.lock().unwrap();
        let data: String = db.query_row("SELECT data FROM workspaces WHERE user_id = ?1", [user_id], |r| r.get(0)).unwrap();
        serde_json::from_str(&data).expect("workspace json")
    }

    pub fn save(&self, user_id: i64, ws: &Workspace) {
        let db = self.db.lock().unwrap();
        db.execute("UPDATE workspaces SET data = ?1 WHERE user_id = ?2", params![serde_json::to_string(ws).unwrap(), user_id]).unwrap();
    }
}
