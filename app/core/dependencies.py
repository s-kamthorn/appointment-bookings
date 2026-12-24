from typing import Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import decode_access_token
from app.repositories.booking_repo import InMemoryBookingRepository, booking_repo
from app.repositories.user_repo import InMemoryUserRepository, User, user_repo
from app.services.auth_service import AuthService
from app.services.booking_service import BookingService

# auto_error=False ensures missing credentials always return strict 401 (never 403).
_bearer_scheme = HTTPBearer(auto_error=False)


def get_user_repo() -> InMemoryUserRepository:
    return user_repo


def get_booking_repo() -> InMemoryBookingRepository:
    return booking_repo


def get_auth_service(
    repo: InMemoryUserRepository = Depends(get_user_repo),
) -> AuthService:
    return AuthService(repo)


def get_booking_service(
    repo: InMemoryBookingRepository = Depends(get_booking_repo),
) -> BookingService:
    return BookingService(repo)


# Intentional sync def: dependencies run in FastAPI's threadpool without blocking the ASGI event loop.
def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
    repo: InMemoryUserRepository = Depends(get_user_repo),
) -> User:
    auth_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise auth_error

    try:
        payload = decode_access_token(credentials.credentials)
        subject = payload.get("sub")
        user_id = int(subject) if subject is not None else None
    except (jwt.PyJWTError, ValueError, TypeError):
        raise auth_error

    if user_id is None:
        raise auth_error

    user = repo.get_by_id(user_id)
    if user is None:
        raise auth_error

    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required",
        )
    return current_user
