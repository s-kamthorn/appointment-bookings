from datetime import timedelta
from typing import Dict

from fastapi.testclient import TestClient

from app.core.config import get_today
from app.repositories.booking_repo import booking_repo


def test_unauthenticated_booking_requests_return_401(client: TestClient) -> None:
    assert client.get("/api/bookings").status_code == 401
    assert client.post("/api/bookings", json={"time_slot": "10:00-11:00"}).status_code == 401
    assert client.get("/api/admin/bookings").status_code == 401
    assert client.get("/api/bookings/1").status_code == 401
    assert client.put("/api/bookings/1", json={"time_slot": "11:00-12:00"}).status_code == 401
    assert client.delete("/api/bookings/1").status_code == 401


def test_non_admin_full_own_booking_lifecycle(
    client: TestClient,
    alice_headers: Dict[str, str],
    bob_headers: Dict[str, str],
) -> None:
    create_res = client.post(
        "/api/bookings",
        headers=alice_headers,
        json={"time_slot": "10am-10:30am"},
    )
    assert create_res.status_code == 201
    created = create_res.json()
    booking_id = created["id"]
    assert created["username"] == "alice"
    assert created["booking_date"] == get_today().isoformat()
    assert created["time_slot"] == "10:00-10:30"

    get_res = client.get(f"/api/bookings/{booking_id}", headers=alice_headers)
    assert get_res.status_code == 200
    assert get_res.json()["id"] == booking_id

    # Expanding own slot should not conflict with itself.
    expand_res = client.put(
        f"/api/bookings/{booking_id}",
        headers=alice_headers,
        json={"time_slot": "10:00-11:00"},
    )
    assert expand_res.status_code == 200
    assert expand_res.json()["time_slot"] == "10:00-11:00"

    tomorrow = (get_today() + timedelta(days=1)).isoformat()
    move_res = client.put(
        f"/api/bookings/{booking_id}",
        headers=alice_headers,
        json={"booking_date": tomorrow, "time_slot": "14:15-15:00"},
    )
    assert move_res.status_code == 200
    assert move_res.json()["booking_date"] == tomorrow
    assert move_res.json()["time_slot"] == "14:15-15:00"

    del_res = client.delete(f"/api/bookings/{booking_id}", headers=alice_headers)
    assert del_res.status_code == 204

    # Released slot is immediately bookable by another user.
    rebook_res = client.post(
        "/api/bookings",
        headers=bob_headers,
        json={"booking_date": tomorrow, "time_slot": "14:15-15:00"},
    )
    assert rebook_res.status_code == 201


def test_admin_views_all_bookings_and_non_admin_sees_only_own(
    client: TestClient,
    admin_headers: Dict[str, str],
    alice_headers: Dict[str, str],
    bob_headers: Dict[str, str],
) -> None:
    client.post("/api/bookings", headers=alice_headers, json={"time_slot": "09:00-10:00"})
    client.post("/api/bookings", headers=bob_headers, json={"time_slot": "11:00-12:00"})

    alice_list = client.get("/api/bookings", headers=alice_headers)
    assert alice_list.status_code == 200
    assert [b["username"] for b in alice_list.json()] == ["alice"]

    admin_list = client.get("/api/bookings", headers=admin_headers)
    assert admin_list.status_code == 200
    assert {b["username"] for b in admin_list.json()} == {"alice", "bob"}

    admin_only = client.get("/api/admin/bookings", headers=admin_headers)
    assert admin_only.status_code == 200
    assert len(admin_only.json()) == 2

    forbidden_admin_route = client.get("/api/admin/bookings", headers=alice_headers)
    assert forbidden_admin_route.status_code == 403


def test_idor_protection_blocks_non_admin_and_allows_admin(
    client: TestClient,
    admin_headers: Dict[str, str],
    alice_headers: Dict[str, str],
    bob_headers: Dict[str, str],
) -> None:
    bob_booking = client.post(
        "/api/bookings",
        headers=bob_headers,
        json={"time_slot": "13:00-14:00"},
    ).json()
    booking_id = bob_booking["id"]

    assert client.get(f"/api/bookings/{booking_id}", headers=alice_headers).status_code == 403
    assert (
        client.put(
            f"/api/bookings/{booking_id}",
            headers=alice_headers,
            json={"time_slot": "15:00-16:00"},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/bookings/{booking_id}", headers=alice_headers).status_code == 403

    assert client.get(f"/api/bookings/{booking_id}", headers=admin_headers).status_code == 200
    admin_update = client.put(
        f"/api/bookings/{booking_id}",
        headers=admin_headers,
        json={"time_slot": "15:00-16:00"},
    )
    assert admin_update.status_code == 200
    assert admin_update.json()["time_slot"] == "15:00-16:00"
    assert client.delete(f"/api/bookings/{booking_id}", headers=admin_headers).status_code == 204


def test_missing_booking_returns_404(
    client: TestClient, alice_headers: Dict[str, str]
) -> None:
    assert client.get("/api/bookings/999", headers=alice_headers).status_code == 404
    assert (
        client.put(
            "/api/bookings/999",
            headers=alice_headers,
            json={"time_slot": "10:00-11:00"},
        ).status_code
        == 404
    )
    assert client.delete("/api/bookings/999", headers=alice_headers).status_code == 404


def test_overlap_conflict_409_and_multiday_isolation(
    client: TestClient,
    alice_headers: Dict[str, str],
    bob_headers: Dict[str, str],
) -> None:
    today = get_today().isoformat()
    tomorrow = (get_today() + timedelta(days=1)).isoformat()

    assert (
        client.post(
            "/api/bookings",
            headers=alice_headers,
            json={"booking_date": today, "time_slot": "10:00-11:00"},
        ).status_code
        == 201
    )

    # Exact duplicate via 12h format -> 409.
    assert (
        client.post(
            "/api/bookings",
            headers=bob_headers,
            json={"booking_date": today, "time_slot": "10am-11am"},
        ).status_code
        == 409
    )

    # Partial overlap on same day -> 409.
    assert (
        client.post(
            "/api/bookings",
            headers=bob_headers,
            json={"booking_date": today, "time_slot": "10:30-11:30"},
        ).status_code
        == 409
    )

    # Back-to-back adjacent slot on same day -> 201.
    assert (
        client.post(
            "/api/bookings",
            headers=bob_headers,
            json={"booking_date": today, "time_slot": "11:00-12:00"},
        ).status_code
        == 201
    )

    # Same time slot on tomorrow -> 201.
    assert (
        client.post(
            "/api/bookings",
            headers=bob_headers,
            json={"booking_date": tomorrow, "time_slot": "10:00-11:00"},
        ).status_code
        == 201
    )


def test_past_date_booking_rejected_and_historical_records_are_read_only(
    client: TestClient,
    alice_headers: Dict[str, str],
    admin_headers: Dict[str, str],
) -> None:
    yesterday = get_today() - timedelta(days=1)

    past_create = client.post(
        "/api/bookings",
        headers=alice_headers,
        json={"booking_date": yesterday.isoformat(), "time_slot": "10:00-11:00"},
    )
    assert past_create.status_code == 422

    # Seed an existing historical booking directly in the repository.
    historical = booking_repo.create(
        user_id=2,
        username="alice",
        booking_date=yesterday,
        time_slot="11:00-11:45",
        start_min=660,
        end_min=705,
    )

    # Historical records remain viewable, but cannot be modified or cancelled.
    assert client.get(f"/api/bookings/{historical.id}", headers=alice_headers).status_code == 200
    assert (
        client.put(
            f"/api/bookings/{historical.id}",
            headers=alice_headers,
            json={"booking_date": get_today().isoformat(), "time_slot": "12:00-12:30"},
        ).status_code
        == 400
    )
    assert client.delete(f"/api/bookings/{historical.id}", headers=admin_headers).status_code == 400
