import os
import uuid

import httpx
import pytest

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:8001")


def new_client() -> httpx.Client:
    return httpx.Client(base_url=BASE_URL, timeout=10)


def signup(c: httpx.Client, **extra) -> dict:
    email = f"t-{uuid.uuid4().hex[:10]}@example.com"
    body = {"name": "Test Owner", "email": email, "password": "correct horse", "business": "Fade Lab"}
    body.update(extra)
    r = c.post("/api/auth/signup", json=body)
    assert r.status_code == 201, r.text
    return {"email": email, **r.json()}


@pytest.fixture
def anon():
    with new_client() as c:
        yield c


@pytest.fixture
def api():
    with new_client() as c:
        signup(c)
        yield c
