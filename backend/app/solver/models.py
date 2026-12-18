"""Pure data models for the ShaadiSync CP-SAT seating optimization engine.

Kept strictly independent of FastAPI, SQLite, and DynamoDB so the solver
can be tested standalone and packaged cleanly into an AWS Lambda container.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Dict, List, Optional


class AgeCategory(str, Enum):
    CHILD = "child"
    ADULT = "adult"
    SENIOR = "senior"


class RSVPStatus(str, Enum):
    CONFIRMED = "confirmed"
    PENDING = "pending"
    DECLINED = "declined"


class TableZone(str, Enum):
    WARM = "warm"
    REGULAR = "regular"
    COLD = "cold"


class RuleType(str, Enum):
    KEEP_APART = "keep_apart"
    KEEP_TOGETHER = "keep_together"
    PREFER_NEAR_STAGE = "prefer_near_stage"
    PREFER_ZONE = "prefer_zone"


class SolverOutcomeStatus(str, Enum):
    OPTIMAL = "OPTIMAL"
    FEASIBLE = "FEASIBLE"
    INFEASIBLE = "INFEASIBLE"
    UNKNOWN = "UNKNOWN"
    MODEL_INVALID = "MODEL_INVALID"
    PRECHECK_FAILED = "PRECHECK_FAILED"


@dataclass(frozen=True)
class SolverGuest:
    guest_id: str
    full_name: str
    family_id: str
    family_name: str
    age_category: AgeCategory = AgeCategory.ADULT
    rsvp_status: RSVPStatus = RSVPStatus.CONFIRMED
    wheelchair_required: bool = False
    warm_seating_required: bool = False
    warm_seating_preferred: bool = False
    preferred_zone: Optional[str] = None


@dataclass(frozen=True)
class SolverTable:
    table_id: str
    table_name: str
    capacity: int
    wheelchair_capacity: int = 0
    zone: TableZone = TableZone.REGULAR
    is_accessible: bool = False
    position_x: float = 0.0
    position_y: float = 0.0
    is_vip: bool = False

    @property
    def effective_wheelchair_capacity(self) -> int:
        if not self.is_accessible:
            return 0
        return min(self.capacity, max(0, self.wheelchair_capacity))


@dataclass(frozen=True)
class SolverRule:
    rule_id: str
    rule_type: RuleType
    guest_ids: List[str] = field(default_factory=list)
    family_id: Optional[str] = None
    target_zone: Optional[str] = None
    priority: int = 50  # 0-100
    is_mandatory: bool = False


@dataclass(frozen=True)
class SolverPreferences:
    family_grouping_weight: int = 80       # 0-100 slider
    warm_seating_weight: int = 75          # 0-100 slider
    minimize_changes_weight: int = 85      # 0-100 slider
    prefer_warm_for_seniors: bool = True
    prefer_zone_weight: int = 40
    near_stage_y_threshold: float = 280.0
    time_limit_seconds: float = 30.0
    num_workers: int = 4
    include_pending_guests: bool = False
    is_reoptimization: bool = False


@dataclass
class SolverInput:
    guests: List[SolverGuest]
    tables: List[SolverTable]
    rules: List[SolverRule] = field(default_factory=list)
    locked_assignments: Dict[str, str] = field(default_factory=dict)
    previous_assignments: Dict[str, str] = field(default_factory=dict)
    preferences: SolverPreferences = field(default_factory=SolverPreferences)


@dataclass
class SolverMetrics:
    total_guests_considered: int = 0
    assigned_guests: int = 0
    unassigned_guests: int = 0
    total_capacity: int = 0
    available_seats: int = 0
    families_total: int = 0
    families_kept_together: int = 0
    families_split: int = 0
    family_extra_tables: int = 0
    warm_required_satisfied: int = 0
    warm_required_total: int = 0
    warm_preferred_satisfied: int = 0
    warm_preferred_total: int = 0
    wheelchair_satisfied: int = 0
    wheelchair_total: int = 0
    conflicts_violated: int = 0
    locked_violated: int = 0
    guests_moved: int = 0
    tables_affected: int = 0
    mandatory_violations: int = 0


@dataclass
class SolverResult:
    status: SolverOutcomeStatus
    assignments: Dict[str, str] = field(default_factory=dict)  # guest_id -> table_id
    objective_value: Optional[float] = None
    computation_time_seconds: float = 0.0
    diagnostics: List[str] = field(default_factory=list)
    metrics: SolverMetrics = field(default_factory=SolverMetrics)
    validation_errors: List[str] = field(default_factory=list)
    is_valid: bool = False
