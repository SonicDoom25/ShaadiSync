"""Authentication and wedding ownership authorization services."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Any, Dict, Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..config import Settings, get_settings
from ..repositories import BaseRepository, get_repository
from ..schemas.auth import UserProfile

bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, hex_dk = stored_hash.split("$", 1)
    except ValueError:
        return False
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
    return hmac.compare_digest(dk.hex(), hex_dk)


def issue_demo_token(user: Dict[str, Any], settings: Settings) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user["user_id"],
        "role": "planner",
        "email": user["email"],
        "name": user["full_name"],
        "org": user.get("organization", ""),
        "is_demo": bool(user.get("is_demo", False)),
        "iss": "shaadisync-local",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=24)).timestamp()),
    }
    return jwt.encode(payload, settings.demo_jwt_secret, algorithm="HS256")


def issue_guest_token(
    wedding_id: str,
    guest: Dict[str, Any],
    settings: Settings,
) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": guest["guest_id"],
        "role": "guest",
        "wedding_id": wedding_id,
        "family_id": guest["family_id"],
        "name": guest["full_name"],
        "iss": "shaadisync-guest",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=48)).timestamp()),
    }
    return jwt.encode(payload, settings.demo_jwt_secret, algorithm="HS256")


@lru_cache(maxsize=4)
def _get_jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(jwks_url)


def _decode_cognito_token(token: str, settings: Settings) -> UserProfile:
    if not settings.cognito_user_pool_id:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Cognito user pool is not configured.",
        )
    issuer = f"https://cognito-idp.{settings.aws_region}.amazonaws.com/{settings.cognito_user_pool_id}"
    jwks_url = f"{issuer}/.well-known/jwks.json"
    jwk_client = _get_jwks_client(jwks_url)
    try:
        signing_key = jwk_client.get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            issuer=issuer,
            options={"verify_aud": False},
        )
        token_use = claims.get("token_use")
        if token_use == "id" and settings.cognito_app_client_id:
            if claims.get("aud") != settings.cognito_app_client_id:
                raise jwt.InvalidTokenError("Invalid Cognito audience")
        elif token_use == "access" and settings.cognito_app_client_id:
            if claims.get("client_id") != settings.cognito_app_client_id:
                raise jwt.InvalidTokenError("Invalid Cognito client_id")
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Cognito authentication token.",
        ) from exc

    return UserProfile(
        user_id=claims["sub"],
        email=claims.get("email", claims.get("username", "")),
        full_name=claims.get("name", claims.get("email", "Wedding Planner")),
        organization=claims.get("custom:organization", ""),
        is_demo=False,
    )


def decode_token(token: str, settings: Settings) -> UserProfile:
    if settings.auth_mode.lower() == "cognito":
        return _decode_cognito_token(token, settings)

    try:
        claims = jwt.decode(
            token,
            settings.demo_jwt_secret,
            algorithms=["HS256"],
            issuer="shaadisync-local",
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token. Please sign in again.",
        ) from exc

    if claims.get("role") == "guest":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Guest invitation tokens cannot access planner endpoints.",
        )

    return UserProfile(
        user_id=claims["sub"],
        email=claims.get("email", ""),
        full_name=claims.get("name", "Planner"),
        organization=claims.get("org", ""),
        is_demo=bool(claims.get("is_demo", False)),
    )


def ensure_demo_user(repo: BaseRepository) -> Dict[str, Any]:
    demo_email = "demo@shaadisync.in"
    existing = repo.get_user_by_email(demo_email)
    if existing:
        return existing
    return repo.create_user({
        "user_id": "user-demo-planner",
        "email": demo_email,
        "full_name": "Ananya Roy (Demo Planner)",
        "organization": "ShaadiSync Winter Showcase",
        "password_hash": hash_password("shaadi2026demo"),
        "is_demo": True,
    })


def register_local_user(
    repo: BaseRepository,
    full_name: str,
    email: str,
    password: str,
    organization: str = "",
) -> Dict[str, Any]:
    user_id = f"user-{uuid.uuid4().hex[:12]}"
    return repo.create_user({
        "user_id": user_id,
        "email": email.lower(),
        "full_name": full_name,
        "organization": organization,
        "password_hash": hash_password(password),
        "is_demo": False,
    })


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> UserProfile:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    # Explicitly reject guest-scoped tokens before planner decode
    try:
        unverified = jwt.decode(
            credentials.credentials,
            options={"verify_signature": False},
        )
        if unverified.get("role") == "guest":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Guest tokens cannot access wedding planner endpoints.",
            )
    except jwt.PyJWTError:
        pass
    return decode_token(credentials.credentials, settings)


def get_current_guest(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> Dict[str, str]:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Guest invitation verification required.",
        )
    try:
        claims = jwt.decode(
            credentials.credentials,
            settings.demo_jwt_secret,
            algorithms=["HS256"],
            issuer="shaadisync-guest",
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired guest invitation session.",
        ) from exc
    if claims.get("role") != "guest":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid guest role.",
        )
    return {
        "wedding_id": claims["wedding_id"],
        "guest_id": claims["sub"],
        "family_id": claims["family_id"],
    }


def verify_wedding_ownership(
    wedding_id: str,
    user: UserProfile,
    repo: BaseRepository,
) -> Dict[str, Any]:
    wedding = repo.get_wedding(wedding_id)
    if not wedding:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Wedding '{wedding_id}' not found.",
        )
    if wedding["owner_id"] != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this wedding.",
        )
    return wedding
