from datetime import timedelta

import jwt
import pytest

from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.schemas.booking import intervals_overlap, parse_time_slot


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("10:00-11:00", ("10:00-11:00", 600, 660)),
        ("14:15-15:00", ("14:15-15:00", 855, 900)),
        ("23:45-24:00", ("23:45-24:00", 1425, 1440)),
        ("00:00-00:15", ("00:00-00:15", 0, 15)),
        ("10am-11am", ("10:00-11:00", 600, 660)),
        (" 9:30AM - 10:15AM ", ("09:30-10:15", 570, 615)),
        ("2pm-3:30pm", ("14:00-15:30", 840, 930)),
        ("11pm-12am", ("23:00-24:00", 1380, 1440)),
    ],
)
def test_parse_time_slot_accepts_valid_24h_and_12h(raw: str, expected: tuple) -> None:
    assert parse_time_slot(raw) == expected


@pytest.mark.parametrize(
    "invalid_slot",
    [
        "",
        "invalid",
        "10:00",
        "10-11",
        "10:00-10:00",
        "11:00-10:00",
        "10:05-10:35",
        "10:00-10:20",
        "10:00-10:10",
        "0am-1am",
        "13pm-14pm",
        "25:00-26:00",
    ],
)
def test_parse_time_slot_rejects_invalid_inputs(invalid_slot: str) -> None:
    with pytest.raises(ValueError):
        parse_time_slot(invalid_slot)


def test_intervals_overlap_detects_partial_overlap_and_allows_adjacent() -> None:
    assert intervals_overlap(600, 660, 630, 690) is True
    assert intervals_overlap(600, 660, 615, 645) is True
    assert intervals_overlap(600, 660, 570, 615) is True
    assert intervals_overlap(600, 630, 630, 660) is False
    assert intervals_overlap(660, 720, 600, 660) is False


def test_password_hashing_and_verification() -> None:
    hashed = hash_password("Secret@123")
    assert hashed != "Secret@123"
    assert verify_password("Secret@123", hashed) is True
    assert verify_password("Wrong@123", hashed) is False


def test_jwt_encode_decode_and_expiration() -> None:
    token = create_access_token(user_id=2, username="alice", is_admin=False)
    payload = decode_access_token(token)
    assert payload["sub"] == "2"
    assert payload["username"] == "alice"
    assert payload["is_admin"] is False

    expired_token = create_access_token(
        user_id=2,
        username="alice",
        is_admin=False,
        expires_delta=timedelta(seconds=-5),
    )
    with pytest.raises(jwt.ExpiredSignatureError):
        decode_access_token(expired_token)
