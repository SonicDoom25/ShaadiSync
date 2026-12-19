"""Pydantic schemas for guests and bulk CSV operations."""

from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field


AgeCategoryLiteral = Literal["child", "adult", "senior"]
RSVPStatusLiteral = Literal["confirmed", "pending", "declined"]
WeddingSideLiteral = Literal["bride", "groom", "both"]


class GuestCreate(BaseModel):
    guest_id: Optional[str] = Field(default=None, max_length=64)
    full_name: str = Field(min_length=1, max_length=150)
    family_id: str = Field(min_length=1, max_length=64)
    family_name: str = Field(min_length=1, max_length=120)
    wedding_side: WeddingSideLiteral = "bride"
    age_category: AgeCategoryLiteral = "adult"
    rsvp_status: RSVPStatusLiteral = "confirmed"
    wheelchair_required: bool = False
    warm_seating_required: bool = False
    warm_seating_preferred: bool = False
    preferred_zone: Optional[str] = Field(default=None, max_length=40)
    notes: str = Field(default="", max_length=500)
    phone_number: Optional[str] = Field(default=None, max_length=32)
    invitation_code: Optional[str] = Field(default=None, max_length=32)
    party_limit: int = Field(default=1, ge=1, le=20)
    companion_of_guest_id: Optional[str] = Field(default=None, max_length=64)


class GuestUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    family_id: Optional[str] = Field(default=None, min_length=1, max_length=64)
    family_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    wedding_side: Optional[WeddingSideLiteral] = None
    age_category: Optional[AgeCategoryLiteral] = None
    rsvp_status: Optional[RSVPStatusLiteral] = None
    wheelchair_required: Optional[bool] = None
    warm_seating_required: Optional[bool] = None
    warm_seating_preferred: Optional[bool] = None
    preferred_zone: Optional[str] = Field(default=None, max_length=40)
    notes: Optional[str] = Field(default=None, max_length=500)
    phone_number: Optional[str] = Field(default=None, max_length=32)
    invitation_code: Optional[str] = Field(default=None, max_length=32)
    party_limit: Optional[int] = Field(default=None, ge=1, le=20)
    companion_of_guest_id: Optional[str] = Field(default=None, max_length=64)


class GuestBulkCreate(BaseModel):
    guests: List[GuestCreate] = Field(min_length=1, max_length=2000)
    replace_existing: bool = False


class GuestBulkAction(BaseModel):
    guest_ids: List[str] = Field(min_length=1, max_length=2000)
    rsvp_status: Optional[RSVPStatusLiteral] = None
    family_id: Optional[str] = Field(default=None, max_length=64)
    family_name: Optional[str] = Field(default=None, max_length=120)


class GuestResponse(BaseModel):
    wedding_id: str
    guest_id: str
    full_name: str
    family_id: str
    family_name: str
    wedding_side: WeddingSideLiteral
    age_category: AgeCategoryLiteral
    rsvp_status: RSVPStatusLiteral
    wheelchair_required: bool
    warm_seating_required: bool
    warm_seating_preferred: bool
    preferred_zone: Optional[str] = None
    notes: str = ""
    assigned_table_id: Optional[str] = None
    assigned_table_name: Optional[str] = None
    is_locked: bool = False
    phone_number: Optional[str] = None
    invitation_code: Optional[str] = None
    party_limit: int = 1
    companion_of_guest_id: Optional[str] = None
