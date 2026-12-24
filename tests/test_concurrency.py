from concurrent.futures import ThreadPoolExecutor
from typing import Dict

from fastapi.testclient import TestClient


def test_concurrent_overlapping_bookings_allow_only_single_winner(
    client: TestClient,
    alice_headers: Dict[str, str],
    bob_headers: Dict[str, str],
) -> None:
    requests_plan = [
        (alice_headers, "10:00-11:00"),
        (bob_headers, "10:00-11:00"),
        (alice_headers, "10:15-11:15"),
        (bob_headers, "10:30-11:00"),
        (alice_headers, "09:45-10:45"),
        (bob_headers, "10am-11am"),
        (alice_headers, "10:00-10:45"),
        (bob_headers, "10:15-10:45"),
        (alice_headers, "10:30-11:30"),
        (bob_headers, "10:30-10:45"),
    ]

    def attempt_booking(item: tuple) -> int:
        headers, slot = item
        res = client.post("/api/bookings", headers=headers, json={"time_slot": slot})
        return res.status_code

    with ThreadPoolExecutor(max_workers=10) as executor:
        status_codes = list(executor.map(attempt_booking, requests_plan))

    assert status_codes.count(201) == 1
    assert status_codes.count(409) == 9
