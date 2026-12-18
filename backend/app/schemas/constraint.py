"""Pydantic schemas for seating constraints and preference rules."""

from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field


RuleTypeLiteral = Literal[
    "keep_apart",
    "keep_together",
    "prefer_near_stage",
    "prefer_zone",
]


class ConstraintCreate(BaseModel):
    rule_id: Optional[str] = Field(default=None, max_length=64)
    rule_type: RuleTypeLiteral
    guest_ids: List[str] = Field(default_factory=list, max_length=100)
    family_id: Optional[str] = Field(default=None, max_length=64)
    target_zone: Optional[str] = Field(default=None, max_length=40)
    priority: int = Field(default=80, ge=0, le=100)
    is_mandatory: bool = True
    description: str = Field(default="", max_length=300)


class ConstraintUpdate(BaseModel):
    rule_type: Optional[RuleTypeLiteral] = None
    guest_ids: Optional[List[str]] = Field(default=None, max_length=100)
    family_id: Optional[str] = Field(default=None, max_length=64)
    target_zone: Optional[str] = Field(default=None, max_length=40)
    priority: Optional[int] = Field(default=None, ge=0, le=100)
    is_mandatory: Optional[bool] = None
    description: Optional[str] = Field(default=None, max_length=300)


class ConstraintResponse(BaseModel):
    wedding_id: str
    rule_id: str
    rule_type: RuleTypeLiteral
    guest_ids: List[str] = Field(default_factory=list)
    family_id: Optional[str] = None
    target_zone: Optional[str] = None
    priority: int
    is_mandatory: bool
    description: str = ""
