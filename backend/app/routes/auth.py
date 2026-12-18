"""Authentication routes (local demo mode + current user profile)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from ..config import Settings, get_settings
from ..repositories import BaseRepository, ConflictError, get_repository
from ..schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserProfile
from ..services.auth_service import (
    ensure_demo_user,
    get_current_user,
    issue_demo_token,
    register_local_user,
    verify_password,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    repo: BaseRepository = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    if settings.auth_mode.lower() == "cognito":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Self-registration is managed by Amazon Cognito in production mode.",
        )
    try:
        user = register_local_user(
            repo,
            full_name=payload.full_name,
            email=payload.email,
            password=payload.password,
            organization=payload.organization,
        )
    except ConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc

    token = issue_demo_token(user, settings)
    return TokenResponse(
        access_token=token,
        auth_mode=settings.auth_mode,
        user=UserProfile(
            user_id=user["user_id"],
            email=user["email"],
            full_name=user["full_name"],
            organization=user.get("organization", ""),
            is_demo=False,
        ),
    )


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    repo: BaseRepository = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    if settings.auth_mode.lower() == "cognito":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Login is handled by Amazon Cognito in production mode.",
        )
    user = repo.get_user_by_email(payload.email)
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    token = issue_demo_token(user, settings)
    return TokenResponse(
        access_token=token,
        auth_mode=settings.auth_mode,
        user=UserProfile(
            user_id=user["user_id"],
            email=user["email"],
            full_name=user["full_name"],
            organization=user.get("organization", ""),
            is_demo=bool(user.get("is_demo", False)),
        ),
    )


@router.post("/demo", response_model=TokenResponse)
def demo_login(
    repo: BaseRepository = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    if settings.auth_mode.lower() == "cognito":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo authentication bypass is disabled in production Cognito mode.",
        )
    user = ensure_demo_user(repo)
    token = issue_demo_token(user, settings)
    return TokenResponse(
        access_token=token,
        auth_mode=settings.auth_mode,
        user=UserProfile(
            user_id=user["user_id"],
            email=user["email"],
            full_name=user["full_name"],
            organization=user.get("organization", ""),
            is_demo=True,
        ),
    )


@router.get("/me", response_model=UserProfile)
def me(user: UserProfile = Depends(get_current_user)) -> UserProfile:
    return user
