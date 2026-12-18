"""Pydantic schemas for optimization jobs, seating plans, dashboard, reports, and AI assistant."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class OptimizeRequest(BaseModel):
    include_pending_guests: bool = False
    family_grouping_weight: Optional[int] = Field(default=None, ge=0, le=100)
    warm_seating_weight: Optional[int] = Field(default=None, ge=0, le=100)
    minimize_changes_weight: Optional[int] = Field(default=None, ge=0, le=100)
    time_limit_seconds: Optional[float] = Field(default=None, ge=1.0, le=120.0)


class ReoptimizeRequest(OptimizeRequest):
    base_plan_id: Optional[str] = None
    preserve_locks: bool = True


class AssignmentOverrideItem(BaseModel):
    guest_id: str
    table_id: str
    is_locked: bool = True


class AssignmentOverrideRequest(BaseModel):
    plan_id: Optional[str] = None
    updates: List[AssignmentOverrideItem] = Field(min_length=1, max_length=100)


class ValidateMoveRequest(BaseModel):
    plan_id: Optional[str] = None
    updates: List[AssignmentOverrideItem] = Field(min_length=1, max_length=100)


class ValidateMoveResponse(BaseModel):
    valid: bool
    errors: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)


class SeatingAssignmentSchema(BaseModel):
    guest_id: str
    table_id: str
    is_locked: bool = False


class SeatingPlanSummary(BaseModel):
    wedding_id: str
    plan_id: str
    plan_version: int
    input_data_version: int
    solver_status: str
    optimization_score: Optional[float] = None
    created_at: str
    computation_time: float
    statistics: Dict[str, Any] = Field(default_factory=dict)
    diagnostics: List[str] = Field(default_factory=list)
    publication_status: Literal["proposed", "published", "archived"]


class SeatingPlanDetail(SeatingPlanSummary):
    assignments: List[SeatingAssignmentSchema] = Field(default_factory=list)


class CurrentSeatingResponse(BaseModel):
    wedding_id: str
    data_version: int
    published_plan: Optional[SeatingPlanDetail] = None
    proposed_plan: Optional[SeatingPlanDetail] = None


class OptimizationJobResponse(BaseModel):
    wedding_id: str
    job_id: str
    status: Literal["pending", "running", "completed", "failed"]
    solver_status: Optional[str] = None
    plan_id: Optional[str] = None
    execution_arn: Optional[str] = None
    error_message: Optional[str] = None
    diagnostics: List[str] = Field(default_factory=list)
    created_at: str
    completed_at: Optional[str] = None


class ActivityLogItem(BaseModel):
    wedding_id: str
    activity_id: str
    activity_type: str
    description: str
    timestamp: str


class ChecklistItem(BaseModel):
    key: str
    label: str
    completed: bool
    detail: str


class DashboardResponse(BaseModel):
    wedding_id: str
    total_invited_guests: int
    confirmed_rsvps: int
    pending_rsvps: int
    declined_rsvps: int
    assigned_guests: int
    unassigned_confirmed_guests: int
    total_tables: int
    total_seating_capacity: int
    available_seats: int
    elderly_guests: int
    wheelchair_requirements: int
    warm_seating_required: int
    active_conflicts: int
    accessible_tables_count: int
    accessible_wheelchair_capacity: int
    warm_tables_count: int
    warm_seating_capacity: int
    constraint_summary: Dict[str, Any] = Field(default_factory=dict)
    recent_activity: List[ActivityLogItem] = Field(default_factory=list)
    readiness_checklist: List[ChecklistItem] = Field(default_factory=list)


class NLPRuleParseRequest(BaseModel):
    instruction: str = Field(min_length=5, max_length=1000)


class NLPRuleProposal(BaseModel):
    rule_type: Literal["keep_apart", "keep_together", "prefer_near_stage", "prefer_zone"]
    guest_ids: List[str] = Field(default_factory=list)
    guest_names: List[str] = Field(default_factory=list)
    family_id: Optional[str] = None
    family_name: Optional[str] = None
    target_zone: Optional[str] = None
    is_mandatory: bool = False
    priority: int = 80
    description: str
    confidence_note: str = ""
