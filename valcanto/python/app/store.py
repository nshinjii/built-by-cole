"""SQLite storage. Every account owns one workspace, kept as a JSON document."""
import json
import sqlite3
import threading
from pathlib import Path

SCHEMA = """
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
);
"""


class Store:
    def __init__(self, path: Path):
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        # One connection shared across uvicorn's worker threads, so every read and
        # write goes through the lock. Unlocked reads raced and dropped sessions.
        self.lock = threading.RLock()

    def create_user(self, name: str, email: str, password: str, workspace: dict) -> dict | None:
        with self.lock:
            try:
                cur = self.db.execute(
                    "INSERT INTO users (name, email, password) VALUES (?, ?, ?)", (name, email, password))
            except sqlite3.IntegrityError:
                return None
            uid = cur.lastrowid
            self.db.execute("INSERT INTO workspaces VALUES (?, ?)", (uid, json.dumps(workspace)))
            self.db.commit()
            return self._user(uid)

    def user_by_email(self, email: str) -> dict | None:
        with self.lock:
            row = self.db.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
            return dict(row) if row else None

    def _user(self, uid: int) -> dict | None:
        with self.lock:
            row = self.db.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
            return dict(row) if row else None

    def set_plan(self, uid: int, plan: str) -> None:
        with self.lock:
            self.db.execute("UPDATE users SET plan = ? WHERE id = ?", (plan, uid))
            self.db.commit()

    def add_session(self, token: str, uid: int) -> None:
        with self.lock:
            self.db.execute("INSERT INTO sessions VALUES (?, ?)", (token, uid))
            self.db.commit()

    def drop_session(self, token: str) -> None:
        with self.lock:
            self.db.execute("DELETE FROM sessions WHERE token = ?", (token,))
            self.db.commit()

    def user_for_session(self, token: str) -> dict | None:
        with self.lock:
            row = self.db.execute(
                "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token = ?",
                (token,)).fetchone()
            return dict(row) if row else None

    def load(self, uid: int) -> dict:
        with self.lock:
            row = self.db.execute("SELECT data FROM workspaces WHERE user_id = ?", (uid,)).fetchone()
            return json.loads(row["data"])

    def save(self, uid: int, ws: dict) -> None:
        with self.lock:
            self.db.execute("UPDATE workspaces SET data = ? WHERE user_id = ?", (json.dumps(ws), uid))
            self.db.commit()
