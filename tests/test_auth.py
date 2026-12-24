from datetime import timedelta
from typing import Dict

from fastapi.testclient import TestClient

from app.core.security import create_access_token


def test_login_admin_success(client: TestClient) -> None:
    res = client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "Admin@123"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"] == {"id": 1, "username": "admin", "is_admin": True}
    assert "hashed_password" not in body["user"]


def test_login_regular_user_success(client: TestClient) -> None:
    res = client.post(
        "/api/auth/login",
        json={"username": "alice", "password": "Alice@123"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["user"] == {"id": 2, "username": "alice", "is_admin": False}


def test_login_invalid_credentials_returns_401(client: TestClient) -> None:
    bad_pw = client.post(
        "/api/auth/login",
        json={"username": "alice", "password": "WrongPassword"},
    )
    assert bad_pw.status_code == 401
    assert bad_pw.headers.get("www-authenticate") == "Bearer"

    missing_user = client.post(
        "/api/auth/login",
        json={"username": "ghost", "password": "AnyPassword"},
    )
    assert missing_user.status_code == 401


def test_me_returns_profile_without_password(
    client: TestClient, alice_headers: Dict[str, str]
) -> None:
    res = client.get("/api/auth/me", headers=alice_headers)
    assert res.status_code == 200
    body = res.json()
    assert body == {"id": 2, "username": "alice", "is_admin": False}
    assert "hashed_password" not in body
    assert "password" not in body


def test_me_rejects_missing_malformed_and_expired_tokens(client: TestClient) -> None:
    assert client.get("/api/auth/me").status_code == 401

    malformed = client.get(
        "/api/auth/me",
        headers={"Authorization": "Bearer not-a-valid-jwt"},
    )
    assert malformed.status_code == 401

    expired_token = create_access_token(
        user_id=2,
        username="alice",
        is_admin=False,
        expires_delta=timedelta(seconds=-10),
    )
    expired = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired.status_code == 401
