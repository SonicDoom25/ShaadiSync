"""Pydantic schemas for venue tables, architectural decor, and layout templates."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


TableZoneLiteral = Literal["warm", "regular", "cold"]
TableShapeLiteral = Literal["round", "rect"]
VenueTemplateId = Literal[
    "classic_rounds",
    "offset_wave",
    "serpentine",
    "double_imperial",
    "horseshoe",
    "mixed_rect_round",
]


class TableCreate(BaseModel):
    table_id: Optional[str] = Field(default=None, max_length=64)
    table_name: str = Field(min_length=1, max_length=80)
    capacity: int = Field(default=10, ge=1, le=30)
    wheelchair_capacity: int = Field(default=0, ge=0, le=10)
    companion_capacity: int = Field(default=0, ge=0, le=10)
    zone: TableZoneLiteral = "regular"
    is_accessible: bool = False
    position_x: float = Field(default=200.0, ge=0.0, le=2000.0)
    position_y: float = Field(default=200.0, ge=0.0, le=2000.0)
    shape: TableShapeLiteral = "round"
    rotation: float = Field(default=0.0, ge=-360.0, le=360.0)
    width: float = Field(default=88.0, ge=36.0, le=300.0)
    height: float = Field(default=48.0, ge=30.0, le=300.0)
    is_vip: bool = False


class TableUpdate(BaseModel):
    table_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    capacity: Optional[int] = Field(default=None, ge=1, le=30)
    wheelchair_capacity: Optional[int] = Field(default=None, ge=0, le=10)
    companion_capacity: Optional[int] = Field(default=None, ge=0, le=10)
    zone: Optional[TableZoneLiteral] = None
    is_accessible: Optional[bool] = None
    position_x: Optional[float] = Field(default=None, ge=0.0, le=2000.0)
    position_y: Optional[float] = Field(default=None, ge=0.0, le=2000.0)
    shape: Optional[TableShapeLiteral] = None
    rotation: Optional[float] = Field(default=None, ge=-360.0, le=360.0)
    width: Optional[float] = Field(default=None, ge=36.0, le=300.0)
    height: Optional[float] = Field(default=None, ge=30.0, le=300.0)
    is_vip: Optional[bool] = None


class TableResponse(BaseModel):
    wedding_id: str
    table_id: str
    table_name: str
    capacity: int
    wheelchair_capacity: int
    companion_capacity: int = 0
    zone: TableZoneLiteral
    is_accessible: bool
    position_x: float
    position_y: float
    shape: TableShapeLiteral = "round"
    rotation: float = 0.0
    width: float = 88.0
    height: float = 48.0
    is_vip: bool


class VenuePutRequest(BaseModel):
    tables: List[TableCreate] = Field(min_length=1, max_length=200)
    decor: Optional[Dict[str, Any]] = None


class VenueTemplateApplyRequest(BaseModel):
    template_id: VenueTemplateId
    table_count: int = Field(default=42, ge=6, le=120)
    seats_per_table: int = Field(default=10, ge=4, le=24)
