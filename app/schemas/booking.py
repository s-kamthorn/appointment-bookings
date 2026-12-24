import re
from datetime import date, datetime
from typing import Optional, Tuple

from pydantic import BaseModel, Field, field_validator

from app.core.config import get_today

_TIME_TOKEN_RE = re.compile(r"^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$", re.IGNORECASE)
_RANGE_SPLIT_RE = re.compile(r"\s*[-–]\s*")


def _parse_single_time(token: str, is_end: bool) -> int:
    match = _TIME_TOKEN_RE.match(token.strip())
    if not match:
        raise ValueError(f"Invalid time value: '{token}'")

    hour = int(match.group(1))
    minute_str = match.group(2)
    meridiem = match.group(3).lower() if match.group(3) else None
    minute = int(minute_str) if minute_str is not None else 0

    if minute < 0 or minute > 59:
        raise ValueError(f"Minutes must be between 00 and 59: '{token}'")

    if meridiem is not None:
        if hour < 1 or hour > 12:
            raise ValueError(f"12-hour clock requires hour between 1 and 12: '{token}'")
        if meridiem == "am":
            if hour == 12:
                if is_end and minute == 0:
                    return 1440
                hour = 0
        elif hour != 12:
            hour += 12
        return hour * 60 + minute

    if minute_str is None:
        raise ValueError(f"24-hour time must include minutes (HH:MM): '{token}'")

    if hour == 24 and minute == 0 and is_end:
        return 1440

    if hour < 0 or hour > 23:
        raise ValueError(f"24-hour clock requires hour between 00 and 23: '{token}'")

    return hour * 60 + minute


def parse_time_slot(raw: str) -> Tuple[str, int, int]:
    """Validate and normalize a time slot in 24h (10:00-11:00) or 12h (10am-11am) format.

    Enforces 15-minute alignment (:00, :15, :30, :45) and a minimum duration of 15 minutes.
    """
    cleaned = raw.strip()
    parts = _RANGE_SPLIT_RE.split(cleaned)
    if len(parts) != 2 or not parts[0] or not parts[1]:
        raise ValueError("Time slot must be a range such as '10:00-11:00' or '10am-11am'")

    start_min = _parse_single_time(parts[0], is_end=False)
    end_min = _parse_single_time(parts[1], is_end=True)

    if start_min % 15 != 0 or end_min % 15 != 0:
        raise ValueError("Start and end times must align to 15-minute increments (:00, :15, :30, :45)")

    if end_min <= start_min:
        raise ValueError("End time must be after start time")

    if end_min - start_min < 15:
        raise ValueError("Minimum booking duration is 15 minutes")

    canonical = (
        f"{start_min // 60:02d}:{start_min % 60:02d}-"
        f"{end_min // 60:02d}:{end_min % 60:02d}"
    )
    return canonical, start_min, end_min


def intervals_overlap(start_a: int, end_a: int, start_b: int, end_b: int) -> bool:
    return start_a < end_b and start_b < end_a


class BookingCreate(BaseModel):
    booking_date: Optional[date] = None
    time_slot: str = Field(..., min_length=3, max_length=64)

    @field_validator("time_slot")
    @classmethod
    def validate_time_slot(cls, value: str) -> str:
        canonical, _, _ = parse_time_slot(value)
        return canonical

    @field_validator("booking_date")
    @classmethod
    def validate_booking_date(cls, value: Optional[date]) -> Optional[date]:
        if value is not None and value < get_today():
            raise ValueError("Booking date cannot be in the past")
        return value


class BookingUpdate(BaseModel):
    booking_date: Optional[date] = None
    time_slot: str = Field(..., min_length=3, max_length=64)

    @field_validator("time_slot")
    @classmethod
    def validate_time_slot(cls, value: str) -> str:
        canonical, _, _ = parse_time_slot(value)
        return canonical

    @field_validator("booking_date")
    @classmethod
    def validate_booking_date(cls, value: Optional[date]) -> Optional[date]:
        if value is not None and value < get_today():
            raise ValueError("Booking date cannot be in the past")
        return value


class BookingResponse(BaseModel):
    id: int
    user_id: int
    username: str
    booking_date: date
    time_slot: str
    start_min: int
    end_min: int
    created_at: datetime
