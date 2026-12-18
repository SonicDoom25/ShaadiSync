"""Seating constraints, conflict pairs, and optional Bedrock NLP assistant routes."""

from __future__ import annotations

import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status

from ..config import Settings, get_settings
from ..repositories import BaseRepository, ConflictError, NotFoundError, get_repository
from ..schemas.auth import UserProfile
from ..schemas.constraint import ConstraintCreate, ConstraintResponse, ConstraintUpdate
from ..schemas.seating import NLPRuleParseRequest
from ..services.auth_service import get_current_user, verify_wedding_ownership
from ..services.bedrock_service import parse_natural_language_rules

router = APIRouter(prefix="/api/v1/weddings/{wedding_id}/constraints", tags=["Constraints"])


@router.get("", response_model=List[ConstraintResponse])
def list_constraints(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> List[ConstraintResponse]:
    verify_wedding_ownership(wedding_id, user, repo)
    return [ConstraintResponse(**c) for c in repo.list_constraints(wedding_id)]


@router.post("", response_model=ConstraintResponse, status_code=status.HTTP_201_CREATED)
def create_constraint(
    wedding_id: str,
    payload: ConstraintCreate,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> ConstraintResponse:
    verify_wedding_ownership(wedding_id, user, repo)
    if payload.rule_type == "keep_apart" and len(set(payload.guest_ids)) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A keep-apart rule requires at least two distinct guests.",
        )

    data = payload.model_dump()
    if not data.get("rule_id"):
        data["rule_id"] = f"R-{uuid.uuid4().hex[:8].upper()}"

    try:
        created = repo.create_constraint(wedding_id, data)
    except ConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "rule_created",
            "description": f"Added {'mandatory' if created['is_mandatory'] else 'optional'} {created['rule_type']} rule ({created['rule_id']}).",
        },
    )
    return ConstraintResponse(**created)


@router.patch("/{rule_id}", response_model=ConstraintResponse)
def update_constraint(
    wedding_id: str,
    rule_id: str,
    payload: ConstraintUpdate,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> ConstraintResponse:
    verify_wedding_ownership(wedding_id, user, repo)
    updates = payload.model_dump(exclude_unset=True)
    try:
        updated = repo.update_constraint(wedding_id, rule_id, updates)
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return ConstraintResponse(**updated)


@router.delete("/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_constraint(
    wedding_id: str,
    rule_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> None:
    verify_wedding_ownership(wedding_id, user, repo)
    try:
        repo.delete_constraint(wedding_id, rule_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "rule_deleted",
            "description": f"Deleted seating rule {rule_id}.",
        },
    )


@router.post("/parse-nlp")
def parse_rules_with_ai(
    wedding_id: str,
    payload: NLPRuleParseRequest,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> dict:
    verify_wedding_ownership(wedding_id, user, repo)
    guests = repo.list_guests(wedding_id)
    return parse_natural_language_rules(payload.instruction, guests, settings)
