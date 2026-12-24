from typing import List

from fastapi import APIRouter, Depends, Response, status

from app.core.dependencies import (
    get_booking_service,
    get_current_user,
    require_admin,
)
from app.repositories.booking_repo import Booking
from app.repositories.user_repo import User
from app.schemas.booking import BookingCreate, BookingResponse, BookingUpdate
from app.services.booking_service import BookingService

router = APIRouter(tags=["Bookings"])


def _to_response(booking: Booking) -> BookingResponse:
    return BookingResponse(
        id=booking.id,
        user_id=booking.user_id,
        username=booking.username,
        booking_date=booking.booking_date,
        time_slot=booking.time_slot,
        start_min=booking.start_min,
        end_min=booking.end_min,
        created_at=booking.created_at,
    )


# Intentional sync def: repository uses threading.Lock and in-memory dicts (no async I/O).
@router.post(
    "/api/bookings",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_booking(
    payload: BookingCreate,
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> BookingResponse:
    booking = booking_service.create_booking(payload, current_user)
    return _to_response(booking)


@router.get("/api/bookings", response_model=List[BookingResponse])
def list_bookings(
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> List[BookingResponse]:
    return [_to_response(b) for b in booking_service.list_bookings(current_user)]


@router.get("/api/admin/bookings", response_model=List[BookingResponse])
def list_all_bookings_admin(
    _: User = Depends(require_admin),
    booking_service: BookingService = Depends(get_booking_service),
) -> List[BookingResponse]:
    return [_to_response(b) for b in booking_service.list_all_bookings_admin()]


@router.get("/api/bookings/{booking_id}", response_model=BookingResponse)
def get_booking(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> BookingResponse:
    return _to_response(booking_service.get_booking(booking_id, current_user))


@router.put("/api/bookings/{booking_id}", response_model=BookingResponse)
def update_booking(
    booking_id: int,
    payload: BookingUpdate,
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> BookingResponse:
    return _to_response(
        booking_service.update_booking(booking_id, payload, current_user)
    )


@router.delete("/api/bookings/{booking_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_booking(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    booking_service: BookingService = Depends(get_booking_service),
) -> Response:
    booking_service.delete_booking(booking_id, current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
