"""ShaadiSync CP-SAT optimization engine package."""

from .engine import solve_seating
from .models import (
    AgeCategory,
    RSVPStatus,
    RuleType,
    SolverGuest,
    SolverInput,
    SolverMetrics,
    SolverOutcomeStatus,
    SolverPreferences,
    SolverResult,
    SolverRule,
    SolverTable,
    TableZone,
)
from .validator import run_preflight_checks, select_included_guests, validate_assignments

__all__ = [
    "AgeCategory",
    "RSVPStatus",
    "RuleType",
    "SolverGuest",
    "SolverInput",
    "SolverMetrics",
    "SolverOutcomeStatus",
    "SolverPreferences",
    "SolverResult",
    "SolverRule",
    "SolverTable",
    "TableZone",
    "run_preflight_checks",
    "select_included_guests",
    "solve_seating",
    "validate_assignments",
]
