from typing import Dict, Generator

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.repositories.booking_repo import booking_repo


@pytest.fixture(autouse=True)
def reset_booking_store() -> Generator[None, None, None]:
    booking_repo.clear()
    yield
    booking_repo.clear()


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _auth_headers(client: TestClient, username: str, password: str) -> Dict[str, str]:
    response = client.post(
        "/api/auth/login",
        json={"username": username, "password": password},
    )
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def admin_headers(client: TestClient) -> Dict[str, str]:
    return _auth_headers(client, "admin", "Admin@123")


@pytest.fixture()
def alice_headers(client: TestClient) -> Dict[str, str]:
    return _auth_headers(client, "alice", "Alice@123")


@pytest.fixture()
def bob_headers(client: TestClient) -> Dict[str, str]:
    return _auth_headers(client, "bob", "Bob@123")
