"""Pydantic schemas for authentication and user profiles."""

from __future__ import annotations

from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=4, max_length=128)


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    organization: str = Field(default="", max_length=120)


class UserProfile(BaseModel):
    user_id: str
    email: str
    full_name: str
    organization: str = ""
    is_demo: bool = False


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    auth_mode: str
    user: UserProfile
