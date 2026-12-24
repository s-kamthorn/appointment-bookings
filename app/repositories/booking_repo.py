import threading
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional

from app.core.config import get_today
from app.schemas.booking import intervals_overlap


class SlotConflictError(Exception):
    """Raised when a requested time slot overlaps an existing booking on the same date."""


@dataclass(frozen=True)
class Booking:
    id: int
    user_id: int
    username: str
    booking_date: date
    time_slot: str
    start_min: int
    end_min: int
    created_at: datetime


class InMemoryBookingRepository:
    def __init__(self) -> None:
        self._bookings: Dict[int, Booking] = {}
        self._next_id: int = 1
        # Guards check-and-write operations against double-booking race conditions across worker threads.
        self._lock = threading.Lock()

    def _sorted(self, items: List[Booking]) -> List[Booking]:
        return sorted(items, key=lambda b: (b.booking_date, b.start_min, b.id))

    def list_all(self) -> List[Booking]:
        with self._lock:
            return self._sorted(list(self._bookings.values()))

    def list_by_user(self, user_id: int) -> List[Booking]:
        with self._lock:
            return self._sorted(
                [b for b in self._bookings.values() if b.user_id == user_id]
            )

    def get_by_id(self, booking_id: int) -> Optional[Booking]:
        with self._lock:
            return self._bookings.get(booking_id)

    def create(
        self,
        user_id: int,
        username: str,
        booking_date: date,
        time_slot: str,
        start_min: int,
        end_min: int,
        created_at: Optional[datetime] = None,
    ) -> Booking:
        with self._lock:
            for existing in self._bookings.values():
                if existing.booking_date == booking_date and intervals_overlap(
                    existing.start_min, existing.end_min, start_min, end_min
                ):
                    raise SlotConflictError(
                        f"Time slot '{time_slot}' on {booking_date.isoformat()} overlaps an existing booking"
                    )

            booking = Booking(
                id=self._next_id,
                user_id=user_id,
                username=username,
                booking_date=booking_date,
                time_slot=time_slot,
                start_min=start_min,
                end_min=end_min,
                created_at=created_at or datetime.now(timezone.utc),
            )
            self._bookings[booking.id] = booking
            self._next_id += 1
            return booking

    def update(
        self,
        booking_id: int,
        booking_date: date,
        time_slot: str,
        start_min: int,
        end_min: int,
    ) -> Optional[Booking]:
        with self._lock:
            existing = self._bookings.get(booking_id)
            if existing is None:
                return None

            for other in self._bookings.values():
                if (
                    other.id != booking_id
                    and other.booking_date == booking_date
                    and intervals_overlap(
                        other.start_min, other.end_min, start_min, end_min
                    )
                ):
                    raise SlotConflictError(
                        f"Time slot '{time_slot}' on {booking_date.isoformat()} overlaps an existing booking"
                    )

            updated = Booking(
                id=existing.id,
                user_id=existing.user_id,
                username=existing.username,
                booking_date=booking_date,
                time_slot=time_slot,
                start_min=start_min,
                end_min=end_min,
                created_at=existing.created_at,
            )
            self._bookings[booking_id] = updated
            return updated

    def delete(self, booking_id: int) -> bool:
        with self._lock:
            return self._bookings.pop(booking_id, None) is not None

    def clear(self) -> None:
        with self._lock:
            self._bookings.clear()
            self._next_id = 1

    def seed_demo_data(self) -> None:
        today = get_today()
        demo_entries = [
            (2, "alice", today - timedelta(days=1), "11:00-11:45", 660, 705),
            (2, "alice", today, "10:00-11:00", 600, 660),
            (3, "bob", today, "14:00-15:00", 840, 900),
            (2, "alice", today + timedelta(days=1), "10:30-11:15", 630, 675),
        ]
        for user_id, username, b_date, slot, start_min, end_min in demo_entries:
            self.create(
                user_id=user_id,
                username=username,
                booking_date=b_date,
                time_slot=slot,
                start_min=start_min,
                end_min=end_min,
            )


booking_repo = InMemoryBookingRepository()
booking_repo.seed_demo_data()
