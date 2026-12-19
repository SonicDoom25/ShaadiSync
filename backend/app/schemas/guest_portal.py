"""Pydantic schemas for the separate Guest Invitation & Seat Lookup portal."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class GuestVerifyRequest(BaseModel):
    wedding_id: str = Field(min_length=2, max_length=64)
    guest_name: Optional[str] = Field(default=None, max_length=150)
    phone_number: Optional[str] = Field(default=None, max_length=32)
    invitation_code: Optional[str] = Field(default=None, max_length=32)


class GuestFamilyMemberSummary(BaseModel):
    guest_id: str
    full_name: str
    rsvp_status: Literal["confirmed", "pending", "declined"]
    assigned_table_id: Optional[str] = None
    assigned_table_name: Optional[str] = None


class GuestPortalProfile(BaseModel):
    wedding_id: str
    wedding_name: str
    bride_name: str
    groom_name: str
    event_date: str
    venue_name: str
    welcome_message: str
    rsvp_deadline: str
    guest_id: str
    full_name: str
    family_name: str
    rsvp_status: Literal["confirmed", "pending", "declined"]
    party_limit: int
    allow_family_view: bool
    family_members: List[GuestFamilyMemberSummary] = Field(default_factory=list)


class GuestTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    profile: GuestPortalProfile


class GuestPortalRSVPRequest(BaseModel):
    rsvp_status: Literal["confirmed", "declined"]
    attending_guest_ids: Optional[List[str]] = None


class PublicVenueTable(BaseModel):
    table_id: str
    table_name: str
    zone: str
    shape: str = "round"
    rotation: float = 0.0
    width: float = 88.0
    height: float = 48.0
    position_x: float
    position_y: float
    is_accessible: bool = False
    is_vip: bool = False


class GuestPortalSeatingResponse(BaseModel):
    wedding_id: str
    wedding_name: str
    bride_name: str
    groom_name: str
    event_date: str
    venue_name: str
    guest_id: str
    full_name: str
    rsvp_status: str
    assigned_table_id: Optional[str] = None
    assigned_table_name: Optional[str] = None
    assigned_zone: Optional[str] = None
    plan_published: bool
    family_assignments: List[GuestFamilyMemberSummary] = Field(default_factory=list)
    tables: List[PublicVenueTable] = Field(default_factory=list)
    venue_decor: Dict[str, Any] = Field(default_factory=dict)
