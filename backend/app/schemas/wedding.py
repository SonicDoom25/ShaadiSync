"""Pydantic schemas for weddings and solver preference settings."""

from __future__ import annotations

from typing import Any, Dict, Optional

from pydantic import BaseModel, Field


class WeddingPreferencesSchema(BaseModel):
    family_grouping_weight: int = Field(default=80, ge=0, le=100)
    warm_seating_weight: int = Field(default=75, ge=0, le=100)
    minimize_changes_weight: int = Field(default=85, ge=0, le=100)
    prefer_warm_for_seniors: bool = True
    solver_time_limit_seconds: float = Field(default=30.0, ge=1.0, le=120.0)


class WeddingCreate(BaseModel):
    wedding_name: str = Field(min_length=2, max_length=160)
    bride_name: str = Field(min_length=1, max_length=100)
    groom_name: str = Field(min_length=1, max_length=100)
    event_date: str = Field(min_length=4, max_length=40)
    venue_name: str = Field(min_length=2, max_length=160)
    expected_guests: int = Field(default=400, ge=1, le=5000)
    table_count: int = Field(default=42, ge=1, le=200)
    seats_per_table: int = Field(default=10, ge=1, le=30)
    notes: str = Field(default="", max_length=1000)


class WeddingUpdate(BaseModel):
    wedding_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    bride_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    groom_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    event_date: Optional[str] = Field(default=None, min_length=4, max_length=40)
    venue_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    expected_guests: Optional[int] = Field(default=None, ge=1, le=5000)
    notes: Optional[str] = Field(default=None, max_length=1000)
    preferences: Optional[WeddingPreferencesSchema] = None
    venue_decor: Optional[Dict[str, Any]] = None
    guest_portal_settings: Optional[Dict[str, Any]] = None


class WeddingResponse(BaseModel):
    wedding_id: str
    owner_id: str
    wedding_name: str
    bride_name: str
    groom_name: str
    event_date: str
    venue_name: str
    expected_guests: int
    notes: str = ""
    created_at: str
    updated_at: str
    data_version: int
    current_plan_id: Optional[str] = None
    is_demo: bool = False
    preferences: WeddingPreferencesSchema = Field(default_factory=WeddingPreferencesSchema)
    venue_decor: Dict[str, Any] = Field(default_factory=dict)
    guest_portal_settings: Dict[str, Any] = Field(default_factory=dict)
