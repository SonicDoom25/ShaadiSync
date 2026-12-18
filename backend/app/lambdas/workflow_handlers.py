"""AWS Step Functions Lambda handlers for the ShaadiSync optimization workflow.

Each stage passes compact record identifiers (wedding_id, job_id, plan_id) rather
than large guest arrays, and retrieves versioned snapshots directly from DynamoDB.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict

from ..config import get_settings
from ..repositories import get_repository
from ..services.optimization_service import (
    _metrics_to_dict,
    build_solver_input,
)
from ..solver import SolverOutcomeStatus, run_preflight_checks, solve_seating, validate_assignments

logger = logging.getLogger("shaadisync.stepfunctions")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def validate_and_preflight_handler(event: Dict[str, Any], _context: Any = None) -> Dict[str, Any]:
    """Step 1-4: Initialize job, retrieve versioned wedding snapshot, validate, and pre-check."""
    wedding_id = event["wedding_id"]
    job_id = event["job_id"]
    options = event.get("options", {})
    is_reoptimization = bool(event.get("is_reoptimization", False))

    repo = get_repository()
    repo.update_job(wedding_id, job_id, {"status": "running"})

    wedding = repo.get_wedding(wedding_id)
    if not wedding:
        return {**event, "preflight_ok": False, "error_message": f"Wedding '{wedding_id}' not found."}

    guests = repo.list_guests(wedding_id)
    tables = repo.list_tables(wedding_id)
    constraints = repo.list_constraints(wedding_id)

    base_plan = None
    base_plan_id = options.get("base_plan_id") or wedding.get("current_plan_id")
    if base_plan_id:
        base_plan = repo.get_seating_plan(wedding_id, base_plan_id)

    solver_input = build_solver_input(
        wedding=wedding,
        guests=guests,
        tables=tables,
        constraints=constraints,
        base_plan=base_plan,
        overrides=options,
        is_reoptimization=is_reoptimization,
        preserve_locks=bool(options.get("preserve_locks", True)),
    )
    errors = run_preflight_checks(solver_input)
    if errors:
        return {
            **event,
            "preflight_ok": False,
            "input_data_version": int(wedding["data_version"]),
            "solver_status": "PRECHECK_FAILED",
            "diagnostics": errors,
            "error_message": errors[0],
        }

    return {
        **event,
        "preflight_ok": True,
        "input_data_version": int(wedding["data_version"]),
    }


def solver_handler(event: Dict[str, Any], _context: Any = None) -> Dict[str, Any]:
    """Step 5-8: Run OR-Tools CP-SAT, verify assignments independently, and store proposed plan."""
    wedding_id = event["wedding_id"]
    job_id = event["job_id"]
    options = event.get("options", {})
    is_reoptimization = bool(event.get("is_reoptimization", False))
    expected_version = int(event["input_data_version"])

    settings = get_settings()
    repo = get_repository()

    # Idempotency check: if job already completed with a plan_id, return it cleanly
    existing_job = repo.get_job(wedding_id, job_id)
    if existing_job and existing_job.get("status") == "completed" and existing_job.get("plan_id"):
        return {
            **event,
            "solve_ok": True,
            "plan_id": existing_job["plan_id"],
            "solver_status": existing_job.get("solver_status", "OPTIMAL"),
        }

    wedding = repo.get_wedding(wedding_id)
    if not wedding:
        return {**event, "solve_ok": False, "error_message": "Wedding not found."}

    guests = repo.list_guests(wedding_id)
    tables = repo.list_tables(wedding_id)
    constraints = repo.list_constraints(wedding_id)

    base_plan = None
    base_plan_id = options.get("base_plan_id") or wedding.get("current_plan_id")
    if base_plan_id:
        base_plan = repo.get_seating_plan(wedding_id, base_plan_id)

    solver_input = build_solver_input(
        wedding=wedding,
        guests=guests,
        tables=tables,
        constraints=constraints,
        base_plan=base_plan,
        overrides=options,
        is_reoptimization=is_reoptimization,
        preserve_locks=bool(options.get("preserve_locks", True)),
        default_time_limit=settings.solver_time_limit_seconds,
        num_workers=settings.solver_num_workers,
    )

    result = solve_seating(solver_input)
    if not result.is_valid or result.status not in (
        SolverOutcomeStatus.OPTIMAL,
        SolverOutcomeStatus.FEASIBLE,
    ):
        return {
            **event,
            "solve_ok": False,
            "solver_status": result.status.value,
            "diagnostics": result.diagnostics,
            "error_message": result.diagnostics[0] if result.diagnostics else "Solver failed.",
        }

    # Independent verification step
    val_errors, _ = validate_assignments(solver_input, result.assignments)
    if val_errors:
        return {
            **event,
            "solve_ok": False,
            "solver_status": "INVALID",
            "diagnostics": val_errors,
            "error_message": val_errors[0],
        }

    existing_plans = repo.list_seating_plans(wedding_id)
    next_version = max((int(p["plan_version"]) for p in existing_plans), default=0) + 1
    plan_id = f"plan-v{next_version}-{job_id[-6:]}"

    locked_ids = set(solver_input.locked_assignments.keys())
    assignment_rows = [
        {"guest_id": gid, "table_id": tid, "is_locked": gid in locked_ids}
        for gid, tid in result.assignments.items()
    ]
    stats = _metrics_to_dict(
        result.metrics, solver_input.previous_assignments, result.assignments, tables
    )

    repo.create_seating_plan(
        wedding_id,
        {
            "plan_id": plan_id,
            "plan_version": next_version,
            "input_data_version": expected_version,
            "solver_status": result.status.value,
            "optimization_score": result.objective_value,
            "created_at": _now_iso(),
            "computation_time": result.computation_time_seconds,
            "statistics": stats,
            "diagnostics": result.diagnostics,
            "publication_status": "proposed",
        },
        assignment_rows,
    )

    return {
        **event,
        "solve_ok": True,
        "plan_id": plan_id,
        "solver_status": result.status.value,
        "diagnostics": result.diagnostics,
    }


def finalize_job_handler(event: Dict[str, Any], _context: Any = None) -> Dict[str, Any]:
    """Step 9-10: Persist completion or failure status on the OptimizationJob item."""
    wedding_id = event["wedding_id"]
    job_id = event["job_id"]
    repo = get_repository()

    if event.get("solve_ok"):
        repo.update_job(
            wedding_id,
            job_id,
            {
                "status": "completed",
                "solver_status": event.get("solver_status"),
                "plan_id": event.get("plan_id"),
                "diagnostics": event.get("diagnostics", []),
                "completed_at": _now_iso(),
            },
        )
        return {"status": "completed", "plan_id": event.get("plan_id")}

    repo.update_job(
        wedding_id,
        job_id,
        {
            "status": "failed",
            "solver_status": event.get("solver_status", "FAILED"),
            "error_message": event.get("error_message", "Optimization failed."),
            "diagnostics": event.get("diagnostics", []),
            "completed_at": _now_iso(),
        },
    )
    return {"status": "failed", "error_message": event.get("error_message")}
