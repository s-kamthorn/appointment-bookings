from typing import List

from fastapi import HTTPException, status

from app.core.config import get_today
from app.repositories.booking_repo import (
    Booking,
    InMemoryBookingRepository,
    SlotConflictError,
)
from app.repositories.user_repo import User
from app.schemas.booking import BookingCreate, BookingUpdate, parse_time_slot


class BookingService:
    def __init__(self, booking_repo: InMemoryBookingRepository) -> None:
        self._booking_repo = booking_repo

    def _assert_can_access(self, booking: Booking, current_user: User) -> None:
        if booking.user_id != current_user.id and not current_user.is_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this booking",
            )

    def _get_or_404(self, booking_id: int) -> Booking:
        booking = self._booking_repo.get_by_id(booking_id)
        if booking is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Booking not found",
            )
        return booking

    def list_bookings(self, current_user: User) -> List[Booking]:
        if current_user.is_admin:
            return self._booking_repo.list_all()
        return self._booking_repo.list_by_user(current_user.id)

    def list_all_bookings_admin(self) -> List[Booking]:
        return self._booking_repo.list_all()

    def get_booking(self, booking_id: int, current_user: User) -> Booking:
        booking = self._get_or_404(booking_id)
        self._assert_can_access(booking, current_user)
        return booking

    def create_booking(self, payload: BookingCreate, current_user: User) -> Booking:
        target_date = payload.booking_date or get_today()
        canonical_slot, start_min, end_min = parse_time_slot(payload.time_slot)
        try:
            return self._booking_repo.create(
                user_id=current_user.id,
                username=current_user.username,
                booking_date=target_date,
                time_slot=canonical_slot,
                start_min=start_min,
                end_min=end_min,
            )
        except SlotConflictError as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=str(exc),
            ) from exc

    def update_booking(
        self, booking_id: int, payload: BookingUpdate, current_user: User
    ) -> Booking:
        existing = self._get_or_404(booking_id)
        self._assert_can_access(existing, current_user)

        if existing.booking_date < get_today():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Historical appointments are read-only and cannot be modified",
            )

        target_date = (
            payload.booking_date
            if payload.booking_date is not None
            else existing.booking_date
        )
        canonical_slot, start_min, end_min = parse_time_slot(payload.time_slot)

        try:
            updated = self._booking_repo.update(
                booking_id=booking_id,
                booking_date=target_date,
                time_slot=canonical_slot,
                start_min=start_min,
                end_min=end_min,
            )
        except SlotConflictError as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=str(exc),
            ) from exc

        if updated is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Booking not found",
            )
        return updated

    def delete_booking(self, booking_id: int, current_user: User) -> None:
        existing = self._get_or_404(booking_id)
        self._assert_can_access(existing, current_user)

        if existing.booking_date < get_today():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Historical appointments are read-only and cannot be cancelled",
            )

        deleted = self._booking_repo.delete(booking_id)
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Booking not found",
            )
