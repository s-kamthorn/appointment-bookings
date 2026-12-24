from fastapi import APIRouter, Depends

from app.core.dependencies import get_auth_service, get_current_user
from app.repositories.user_repo import User
from app.schemas.auth import LoginRequest, TokenResponse, UserResponse
from app.services.auth_service import AuthService

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


# Intentional sync def: bcrypt hashing is CPU-bound blocking work, so FastAPI offloads it to the threadpool.
@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    auth_service: AuthService = Depends(get_auth_service),
) -> TokenResponse:
    return auth_service.authenticate_and_issue_token(
        username=payload.username,
        password=payload.password,
    )


@router.get("/me", response_model=UserResponse)
def read_current_user(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse(
        id=current_user.id,
        username=current_user.username,
        is_admin=current_user.is_admin,
    )
