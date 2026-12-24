from fastapi import HTTPException, status

from app.core.security import (
    DUMMY_PASSWORD_HASH,
    create_access_token,
    verify_password,
)
from app.repositories.user_repo import InMemoryUserRepository
from app.schemas.auth import TokenResponse, UserResponse


class AuthService:
    def __init__(self, user_repo: InMemoryUserRepository) -> None:
        self._user_repo = user_repo

    def authenticate_and_issue_token(
        self, username: str, password: str
    ) -> TokenResponse:
        user = self._user_repo.get_by_username(username)
        if user is None:
            # Spend equal bcrypt CPU time when username is absent to mitigate timing enumeration.
            verify_password(password, DUMMY_PASSWORD_HASH)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if not verify_password(password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password",
                headers={"WWW-Authenticate": "Bearer"},
            )

        access_token = create_access_token(
            user_id=user.id,
            username=user.username,
            is_admin=user.is_admin,
        )
        return TokenResponse(
            access_token=access_token,
            user=UserResponse(
                id=user.id,
                username=user.username,
                is_admin=user.is_admin,
            ),
        )
