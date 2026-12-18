"""Seating optimization orchestration service (local async + AWS Step Functions)."""

from __future__ import annotations

import json
import logging
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import boto3

from ..config import Settings
from ..repositories import BaseRepository
from ..solver import (
    AgeCategory,
    RSVPStatus,
    RuleType,
    SolverGuest,
    SolverInput,
    SolverOutcomeStatus,
    SolverPreferences,
    SolverRule,
    SolverTable,
    TableZone,
    solve_seating,
    validate_assignments,
)

logger = logging.getLogger("shaadisync.optimization")

_EXECUTOR = ThreadPoolExecutor(max_workers=2, thread_name_prefix="shaadi-solver")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def build_solver_input(
    wedding: Dict[str, Any],
    guests: List[Dict[str, Any]],
    tables: List[Dict[str, Any]],
    constraints: List[Dict[str, Any]],
    base_plan: Optional[Dict[str, Any]] = None,
    overrides: Optional[Dict[str, Any]] = None,
    is_reoptimization: bool = False,
    preserve_locks: bool = True,
    default_time_limit: float = 30.0,
    num_workers: int = 4,
) -> SolverInput:
    overrides = overrides or {}
    w_prefs = wedding.get("preferences", {})

    s_guests = [
        SolverGuest(
            guest_id=g["guest_id"],
            full_name=g["full_name"],
            family_id=g["family_id"],
            family_name=g["family_name"],
            age_category=AgeCategory(g["age_category"]),
            rsvp_status=RSVPStatus(g["rsvp_status"]),
            wheelchair_required=bool(g["wheelchair_required"]),
            warm_seating_required=bool(g["warm_seating_required"]),
            warm_seating_preferred=bool(g.get("warm_seating_preferred", False)),
            preferred_zone=g.get("preferred_zone"),
        )
        for g in guests
    ]

    s_tables = [
        SolverTable(
            table_id=t["table_id"],
            table_name=t["table_name"],
            capacity=int(t["capacity"]),
            wheelchair_capacity=int(t["wheelchair_capacity"]),
            zone=TableZone(t["zone"]),
            is_accessible=bool(t["is_accessible"]),
            position_x=float(t["position_x"]),
            position_y=float(t["position_y"]),
            is_vip=bool(t.get("is_vip", False)),
        )
        for t in tables
    ]

    s_rules = [
        SolverRule(
            rule_id=r["rule_id"],
            rule_type=RuleType(r["rule_type"]),
            guest_ids=list(r.get("guest_ids", [])),
            family_id=r.get("family_id"),
            target_zone=r.get("target_zone"),
            priority=int(r.get("priority", 80)),
            is_mandatory=bool(r.get("is_mandatory", True)),
        )
        for r in constraints
    ]

    previous_assignments: Dict[str, str] = {}
    locked_assignments: Dict[str, str] = {}
    if base_plan:
        for a in base_plan.get("assignments", []):
            previous_assignments[a["guest_id"]] = a["table_id"]
            if preserve_locks and a.get("is_locked"):
                locked_assignments[a["guest_id"]] = a["table_id"]

    prefs = SolverPreferences(
        family_grouping_weight=int(
            overrides.get("family_grouping_weight")
            if overrides.get("family_grouping_weight") is not None
            else w_prefs.get("family_grouping_weight", 80)
        ),
        warm_seating_weight=int(
            overrides.get("warm_seating_weight")
            if overrides.get("warm_seating_weight") is not None
            else w_prefs.get("warm_seating_weight", 75)
        ),
        minimize_changes_weight=int(
            overrides.get("minimize_changes_weight")
            if overrides.get("minimize_changes_weight") is not None
            else w_prefs.get("minimize_changes_weight", 85)
        ),
        prefer_warm_for_seniors=bool(w_prefs.get("prefer_warm_for_seniors", True)),
        time_limit_seconds=float(
            overrides.get("time_limit_seconds")
            if overrides.get("time_limit_seconds") is not None
            else w_prefs.get("solver_time_limit_seconds", default_time_limit)
        ),
        num_workers=num_workers,
        include_pending_guests=bool(overrides.get("include_pending_guests", False)),
        is_reoptimization=is_reoptimization,
    )

    return SolverInput(
        guests=s_guests,
        tables=s_tables,
        rules=s_rules,
        locked_assignments=locked_assignments,
        previous_assignments=previous_assignments,
        preferences=prefs,
    )


def _metrics_to_dict(metrics: Any, prev_assignments: Dict[str, str], new_assignments: Dict[str, str], tables: List[Dict[str, Any]]) -> Dict[str, Any]:
    tables_by_id = {t["table_id"]: t for t in tables}
    moved_guest_ids = [
        gid
        for gid, new_tid in new_assignments.items()
        if gid in prev_assignments and prev_assignments[gid] != new_tid
    ]
    newly_assigned_ids = [
        gid for gid in new_assignments if gid not in prev_assignments
    ]
    removed_ids = [
        gid for gid in prev_assignments if gid not in new_assignments
    ]

    # Compute zone & accessibility summary
    table_counts: Dict[str, int] = {}
    for tid in new_assignments.values():
        table_counts[tid] = table_counts.get(tid, 0) + 1

    return {
        "total_guests_considered": metrics.total_guests_considered,
        "assigned_guests": metrics.assigned_guests,
        "unassigned_guests": metrics.unassigned_guests,
        "total_capacity": metrics.total_capacity,
        "available_seats": metrics.available_seats,
        "families_total": metrics.families_total,
        "families_kept_together": metrics.families_kept_together,
        "families_split": metrics.families_split,
        "family_extra_tables": metrics.family_extra_tables,
        "warm_required_satisfied": metrics.warm_required_satisfied,
        "warm_required_total": metrics.warm_required_total,
        "warm_preferred_satisfied": metrics.warm_preferred_satisfied,
        "warm_preferred_total": metrics.warm_preferred_total,
        "wheelchair_satisfied": metrics.wheelchair_satisfied,
        "wheelchair_total": metrics.wheelchair_total,
        "conflicts_violated": metrics.conflicts_violated,
        "locked_violated": metrics.locked_violated,
        "guests_moved": metrics.guests_moved,
        "tables_affected": metrics.tables_affected,
        "mandatory_violations": metrics.mandatory_violations,
        "moved_guest_ids": moved_guest_ids,
        "newly_assigned_guest_ids": newly_assigned_ids,
        "removed_guest_ids": removed_ids,
        "tables_used": len([tid for tid, cnt in table_counts.items() if cnt > 0]),
        "total_tables": len(tables_by_id),
    }


def execute_optimization_job(
    repo: BaseRepository,
    wedding_id: str,
    job_id: str,
    options: Dict[str, Any],
    is_reoptimization: bool,
    settings: Settings,
) -> None:
    """Run the CP-SAT solver synchronously (called in background thread or Lambda)."""
    try:
        repo.update_job(wedding_id, job_id, {"status": "running"})

        wedding = repo.get_wedding(wedding_id)
        if not wedding:
            repo.update_job(
                wedding_id,
                job_id,
                {
                    "status": "failed",
                    "error_message": f"Wedding '{wedding_id}' not found.",
                    "completed_at": _now_iso(),
                },
            )
            return

        input_data_version = int(wedding["data_version"])
        guests = repo.list_guests(wedding_id)
        tables = repo.list_tables(wedding_id)
        constraints = repo.list_constraints(wedding_id)

        base_plan: Optional[Dict[str, Any]] = None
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
            repo.update_job(
                wedding_id,
                job_id,
                {
                    "status": "failed",
                    "solver_status": result.status.value,
                    "error_message": result.diagnostics[0]
                    if result.diagnostics
                    else "Optimization did not find a valid seating arrangement.",
                    "diagnostics": result.diagnostics,
                    "completed_at": _now_iso(),
                },
            )
            repo.add_activity(
                wedding_id,
                {
                    "activity_id": f"act-{uuid.uuid4().hex[:10]}",
                    "activity_type": "optimization_failed",
                    "description": f"Seating optimization failed ({result.status.value}): {result.diagnostics[0] if result.diagnostics else ''}",
                },
            )
            return

        existing_plans = repo.list_seating_plans(wedding_id)
        next_version = max((int(p["plan_version"]) for p in existing_plans), default=0) + 1
        plan_id = f"plan-v{next_version}-{uuid.uuid4().hex[:6]}"

        locked_ids = set(solver_input.locked_assignments.keys())
        assignment_rows = [
            {
                "guest_id": gid,
                "table_id": tid,
                "is_locked": gid in locked_ids,
            }
            for gid, tid in result.assignments.items()
        ]

        stats = _metrics_to_dict(
            result.metrics,
            solver_input.previous_assignments,
            result.assignments,
            tables,
        )

        plan_record = repo.create_seating_plan(
            wedding_id,
            {
                "plan_id": plan_id,
                "plan_version": next_version,
                "input_data_version": input_data_version,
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

        repo.update_job(
            wedding_id,
            job_id,
            {
                "status": "completed",
                "solver_status": result.status.value,
                "plan_id": plan_record["plan_id"],
                "diagnostics": result.diagnostics,
                "completed_at": _now_iso(),
            },
        )
        repo.add_activity(
            wedding_id,
            {
                "activity_id": f"act-{uuid.uuid4().hex[:10]}",
                "activity_type": "seating_reoptimized" if is_reoptimization else "seating_generated",
                "description": (
                    f"Generated proposed Plan v{next_version} ({result.status.value}) in "
                    f"{result.computation_time_seconds:.2f}s for {stats['assigned_guests']} guests."
                ),
            },
        )
    except Exception as exc:
        logger.exception("Optimization job %s failed unexpectedly", job_id)
        repo.update_job(
            wedding_id,
            job_id,
            {
                "status": "failed",
                "error_message": f"Internal solver error: {exc}",
                "completed_at": _now_iso(),
            },
        )


def start_optimization_job(
    repo: BaseRepository,
    wedding_id: str,
    options: Dict[str, Any],
    is_reoptimization: bool,
    settings: Settings,
) -> Dict[str, Any]:
    """Create optimization job record and trigger Step Functions (AWS) or background thread (local)."""
    job_id = f"job-{uuid.uuid4().hex[:12]}"
    execution_arn: Optional[str] = None

    job = repo.create_job(
        wedding_id,
        {
            "job_id": job_id,
            "status": "pending",
            "created_at": _now_iso(),
        },
    )

    if settings.step_function_arn:
        sfn = boto3.client("stepfunctions", region_name=settings.aws_region)
        resp = sfn.start_execution(
            stateMachineArn=settings.step_function_arn,
            name=job_id,
            input=json.dumps({
                "wedding_id": wedding_id,
                "job_id": job_id,
                "options": options,
                "is_reoptimization": is_reoptimization,
            }),
        )
        execution_arn = resp.get("executionArn")
        job = repo.update_job(wedding_id, job_id, {"execution_arn": execution_arn})
    else:
        _EXECUTOR.submit(
            execute_optimization_job,
            repo,
            wedding_id,
            job_id,
            options,
            is_reoptimization,
            settings,
        )

    return job


def validate_manual_plan_update(
    wedding: Dict[str, Any],
    guests: List[Dict[str, Any]],
    tables: List[Dict[str, Any]],
    constraints: List[Dict[str, Any]],
    plan: Dict[str, Any],
    updates: List[Dict[str, Any]],
) -> List[str]:
    """Validate proposed manual reassignments against all mandatory rules before saving."""
    assignments_map = {a["guest_id"]: a["table_id"] for a in plan.get("assignments", [])}
    locked_map = {
        a["guest_id"]: a["table_id"]
        for a in plan.get("assignments", [])
        if a.get("is_locked")
    }
    for u in updates:
        assignments_map[u["guest_id"]] = u["table_id"]
        if u.get("is_locked", True):
            locked_map[u["guest_id"]] = u["table_id"]
        elif u["guest_id"] in locked_map:
            del locked_map[u["guest_id"]]

    solver_input = build_solver_input(
        wedding=wedding,
        guests=guests,
        tables=tables,
        constraints=constraints,
        base_plan=None,
    )
    solver_input.locked_assignments = locked_map
    errors, _ = validate_assignments(solver_input, assignments_map)
    return errors
