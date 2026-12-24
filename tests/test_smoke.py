from fastapi.testclient import TestClient

from app.core.config import get_today
from app.repositories.booking_repo import booking_repo


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_root_redirects_to_login_page(client: TestClient) -> None:
    response = client.get("/", follow_redirects=False)
    assert response.status_code == 302
    assert response.headers["location"] == "/login.html"


def test_static_pages_and_assets_served(client: TestClient) -> None:
    login_res = client.get("/login.html")
    assert login_res.status_code == 200
    assert "Appointment Schedule" in login_res.text

    booking_res = client.get("/booking.html")
    assert booking_res.status_code == 200
    assert "Select Date" in booking_res.text

    css_res = client.get("/static/styles.css")
    assert css_res.status_code == 200
    assert "--primary:" in css_res.text

    js_res = client.get("/static/app.js")
    assert js_res.status_code == 200
    assert "/api/bookings" in js_res.text


def test_openapi_and_swagger_docs_available(client: TestClient) -> None:
    docs_res = client.get("/docs")
    assert docs_res.status_code == 200

    schema_res = client.get("/openapi.json")
    assert schema_res.status_code == 200
    paths = schema_res.json()["paths"]
    assert "/api/auth/login" in paths
    assert "/api/bookings" in paths
    assert "/api/admin/bookings" in paths


def test_seed_demo_data_populates_historical_and_upcoming() -> None:
    booking_repo.seed_demo_data()
    seeded = booking_repo.list_all()
    today = get_today()

    assert len(seeded) == 4
    assert any(b.booking_date < today for b in seeded)
    assert any(b.booking_date == today for b in seeded)
    assert any(b.booking_date > today for b in seeded)
