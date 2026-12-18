"""Seating optimization, plan versioning, publishing, restoring, and manual override routes."""

from __future__ import annotations

import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status

from ..config import Settings, get_settings
from ..repositories import BaseRepository, ConflictError, NotFoundError, StalePlanError, get_repository
from ..schemas.auth import UserProfile
from ..schemas.seating import (
    AssignmentOverrideRequest,
    CurrentSeatingResponse,
    OptimizationJobResponse,
    OptimizeRequest,
    ReoptimizeRequest,
    SeatingPlanDetail,
    SeatingPlanSummary,
    ValidateMoveRequest,
    ValidateMoveResponse,
)
from ..services.auth_service import get_current_user, verify_wedding_ownership
from ..services.optimization_service import (
    build_solver_input,
    start_optimization_job,
    validate_manual_plan_update,
)
from ..solver import validate_assignments

router = APIRouter(prefix="/api/v1/weddings/{wedding_id}", tags=["Optimization & Seating"])


@router.post(
    "/seating/generate",
    response_model=OptimizationJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def generate_seating(
    wedding_id: str,
    payload: OptimizeRequest = OptimizeRequest(),
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> OptimizationJobResponse:
    verify_wedding_ownership(wedding_id, user, repo)
    job = start_optimization_job(
        repo=repo,
        wedding_id=wedding_id,
        options=payload.model_dump(exclude_none=True),
        is_reoptimization=False,
        settings=settings,
    )
    return OptimizationJobResponse(**job)


@router.post(
    "/seating/reoptimize",
    response_model=OptimizationJobResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def reoptimize_seating(
    wedding_id: str,
    payload: ReoptimizeRequest = ReoptimizeRequest(),
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> OptimizationJobResponse:
    verify_wedding_ownership(wedding_id, user, repo)
    job = start_optimization_job(
        repo=repo,
        wedding_id=wedding_id,
        options=payload.model_dump(exclude_none=True),
        is_reoptimization=True,
        settings=settings,
    )
    return OptimizationJobResponse(**job)


@router.get("/jobs/{job_id}", response_model=OptimizationJobResponse)
def get_job_status(
    wedding_id: str,
    job_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> OptimizationJobResponse:
    verify_wedding_ownership(wedding_id, user, repo)
    job = repo.get_job(wedding_id, job_id)
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Optimization job '{job_id}' not found.",
        )
    return OptimizationJobResponse(**job)


@router.get("/seating/current", response_model=CurrentSeatingResponse)
def get_current_seating(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> CurrentSeatingResponse:
    wedding = verify_wedding_ownership(wedding_id, user, repo)
    published_plan = None
    if wedding.get("current_plan_id"):
        p = repo.get_seating_plan(wedding_id, wedding["current_plan_id"])
        if p:
            published_plan = SeatingPlanDetail(**p)

    plans = repo.list_seating_plans(wedding_id)
    proposed_plan = None
    for p in plans:
        if p["publication_status"] == "proposed":
            full = repo.get_seating_plan(wedding_id, p["plan_id"])
            if full:
                proposed_plan = SeatingPlanDetail(**full)
            break

    return CurrentSeatingResponse(
        wedding_id=wedding_id,
        data_version=int(wedding["data_version"]),
        published_plan=published_plan,
        proposed_plan=proposed_plan,
    )


@router.get("/seating/plans", response_model=List[SeatingPlanSummary])
def list_seating_plans(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> List[SeatingPlanSummary]:
    verify_wedding_ownership(wedding_id, user, repo)
    plans = repo.list_seating_plans(wedding_id)
    return [SeatingPlanSummary(**p) for p in plans]


@router.get("/seating/plans/{plan_id}", response_model=SeatingPlanDetail)
def get_seating_plan(
    wedding_id: str,
    plan_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> SeatingPlanDetail:
    verify_wedding_ownership(wedding_id, user, repo)
    plan = repo.get_seating_plan(wedding_id, plan_id)
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Seating plan '{plan_id}' not found.",
        )
    return SeatingPlanDetail(**plan)


@router.post("/seating/plans/{plan_id}/publish", response_model=SeatingPlanDetail)
def publish_seating_plan(
    wedding_id: str,
    plan_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> SeatingPlanDetail:
    verify_wedding_ownership(wedding_id, user, repo)
    try:
        published = repo.publish_seating_plan(
            wedding_id, plan_id, require_matching_version=True
        )
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except StalePlanError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ConflictError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "plan_published",
            "description": f"Published seating Plan v{published['plan_version']} as active wedding plan.",
        },
    )
    return SeatingPlanDetail(**published)


@router.post("/seating/plans/{plan_id}/restore", response_model=SeatingPlanDetail)
def restore_seating_plan(
    wedding_id: str,
    plan_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> SeatingPlanDetail:
    wedding = verify_wedding_ownership(wedding_id, user, repo)
    plan = repo.get_seating_plan(wedding_id, plan_id)
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Seating plan '{plan_id}' not found.",
        )

    # Validate historical plan against current guests/tables/constraints before restoring
    guests = repo.list_guests(wedding_id)
    tables = repo.list_tables(wedding_id)
    constraints = repo.list_constraints(wedding_id)
    solver_input = build_solver_input(wedding, guests, tables, constraints)
    assign_map = {a["guest_id"]: a["table_id"] for a in plan.get("assignments", [])}
    errors, _ = validate_assignments(solver_input, assign_map)
    if errors:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Cannot restore this historical plan because current guests, tables, or rules "
                f"conflict with it: {errors[0]}"
            ),
        )

    restored = repo.publish_seating_plan(
        wedding_id, plan_id, require_matching_version=False
    )
    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "plan_restored",
            "description": f"Restored historical seating Plan v{restored['plan_version']}.",
        },
    )
    return SeatingPlanDetail(**restored)


@router.post("/seating/validate-move", response_model=ValidateMoveResponse)
def validate_manual_move(
    wedding_id: str,
    payload: ValidateMoveRequest,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> ValidateMoveResponse:
    wedding = verify_wedding_ownership(wedding_id, user, repo)
    target_plan_id = payload.plan_id or wedding.get("current_plan_id")
    if not target_plan_id:
        plans = repo.list_seating_plans(wedding_id)
        if plans:
            target_plan_id = plans[0]["plan_id"]
    if not target_plan_id:
        return ValidateMoveResponse(
            valid=False,
            errors=["Generate a seating plan first before moving guests between tables."],
        )

    plan = repo.get_seating_plan(wedding_id, target_plan_id)
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found.")

    guests = repo.list_guests(wedding_id)
    tables = repo.list_tables(wedding_id)
    constraints = repo.list_constraints(wedding_id)
    updates = [u.model_dump() for u in payload.updates]

    # Check if any moved guest was locked in the current plan and is being moved to another table
    existing_map = {a["guest_id"]: a for a in plan.get("assignments", [])}
    warnings: List[str] = []
    lock_errors: List[str] = []
    guests_by_id = {g["guest_id"]: g for g in guests}
    for u in updates:
        prev = existing_map.get(u["guest_id"])
        if prev and prev.get("is_locked") and prev["table_id"] != u["table_id"]:
            gname = guests_by_id.get(u["guest_id"], {}).get("full_name", u["guest_id"])
            lock_errors.append(
                f"Guest '{gname}' has a locked seat at {prev['table_id']}. Unlock before moving."
            )

    if lock_errors:
        return ValidateMoveResponse(valid=False, errors=lock_errors, warnings=warnings)

    errors = validate_manual_plan_update(
        wedding, guests, tables, constraints, plan, updates
    )
    return ValidateMoveResponse(valid=len(errors) == 0, errors=errors, warnings=warnings)


@router.patch("/seating/assignments", response_model=SeatingPlanDetail)
def update_manual_assignments(
    wedding_id: str,
    payload: AssignmentOverrideRequest,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> SeatingPlanDetail:
    wedding = verify_wedding_ownership(wedding_id, user, repo)
    target_plan_id = payload.plan_id or wedding.get("current_plan_id")
    if not target_plan_id:
        plans = repo.list_seating_plans(wedding_id)
        if plans:
            target_plan_id = plans[0]["plan_id"]
    if not target_plan_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No seating plan exists yet to edit manually. Generate a plan first.",
        )

    plan = repo.get_seating_plan(wedding_id, target_plan_id)
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found.")

    guests = repo.list_guests(wedding_id)
    tables = repo.list_tables(wedding_id)
    constraints = repo.list_constraints(wedding_id)
    updates = [u.model_dump() for u in payload.updates]

    errors = validate_manual_plan_update(
        wedding, guests, tables, constraints, plan, updates
    )
    if errors:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"message": "Manual reassignment violates mandatory constraints.", "errors": errors},
        )

    updated_plan = repo.update_plan_assignments(wedding_id, target_plan_id, updates)
    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "manual_override",
            "description": f"Manually updated/locked {len(updates)} guest assignment(s) on Plan v{updated_plan['plan_version']}.",
        },
    )
    return SeatingPlanDetail(**updated_plan)
