"""Venue tables and floor plan configuration routes."""

from __future__ import annotations

import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status

from ..repositories import BaseRepository, ConflictError, NotFoundError, get_repository
from ..schemas.auth import UserProfile
from ..schemas.venue import (
    TableCreate,
    TableResponse,
    TableUpdate,
    VenuePutRequest,
    VenueTemplateApplyRequest,
)
from ..services.auth_service import get_current_user, verify_wedding_ownership
from ..utils.demo_generator import generate_demo_tables
from ..utils.venue_templates import default_architectural_decor, generate_template_layout

router = APIRouter(prefix="/api/v1/weddings/{wedding_id}", tags=["Venue"])


@router.get("/tables", response_model=List[TableResponse])
def list_tables(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> List[TableResponse]:
    verify_wedding_ownership(wedding_id, user, repo)
    return [TableResponse(**t) for t in repo.list_tables(wedding_id)]


@router.post("/tables", response_model=TableResponse, status_code=status.HTTP_201_CREATED)
def create_table(
    wedding_id: str,
    payload: TableCreate,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> TableResponse:
    verify_wedding_ownership(wedding_id, user, repo)
    data = payload.model_dump()
    if not data.get("table_id"):
        data["table_id"] = f"T-{uuid.uuid4().hex[:6].upper()}"
    if not data["is_accessible"]:
        data["wheelchair_capacity"] = 0
    try:
        created = repo.create_table(wedding_id, data)
    except ConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "table_added",
            "description": f"Added table {created['table_name']} (cap {created['capacity']}, zone {created['zone']}).",
        },
    )
    return TableResponse(**created)


@router.patch("/tables/{table_id}", response_model=TableResponse)
def update_table(
    wedding_id: str,
    table_id: str,
    payload: TableUpdate,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> TableResponse:
    verify_wedding_ownership(wedding_id, user, repo)
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("is_accessible") is False:
        updates["wheelchair_capacity"] = 0
    try:
        updated = repo.update_table(wedding_id, table_id, updates)
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "table_updated",
            "description": f"Updated venue table {updated['table_name']}.",
        },
    )
    return TableResponse(**updated)


@router.delete("/tables/{table_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_table(
    wedding_id: str,
    table_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> None:
    verify_wedding_ownership(wedding_id, user, repo)
    try:
        repo.delete_table(wedding_id, table_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "table_deleted",
            "description": f"Removed table {table_id} from venue layout.",
        },
    )


@router.get("/venue")
def get_venue_layout(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> dict:
    wedding = verify_wedding_ownership(wedding_id, user, repo)
    tables = [TableResponse(**t).model_dump() for t in repo.list_tables(wedding_id)]
    return {
        "wedding_id": wedding_id,
        "tables": tables,
        "decor": wedding.get("venue_decor") or default_architectural_decor("classic_rounds"),
    }


@router.put("/venue", response_model=List[TableResponse])
def save_venue_layout(
    wedding_id: str,
    payload: VenuePutRequest,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> List[TableResponse]:
    verify_wedding_ownership(wedding_id, user, repo)
    seen = set()
    tables_data = []
    for t in payload.tables:
        d = t.model_dump()
        tid = (d.get("table_id") or f"T-{uuid.uuid4().hex[:6].upper()}").strip()
        if tid in seen:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Duplicate table_id '{tid}' in venue layout.",
            )
        seen.add(tid)
        d["table_id"] = tid
        if not d["is_accessible"]:
            d["wheelchair_capacity"] = 0
        tables_data.append(d)

    saved = repo.replace_venue_tables(wedding_id, tables_data)
    if payload.decor is not None:
        repo.update_wedding(wedding_id, {"venue_decor": payload.decor}, bump_version=False)
    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "venue_saved",
            "description": f"Saved venue layout with {len(saved)} tables.",
        },
    )
    return [TableResponse(**t) for t in saved]


@router.post("/venue/apply-template")
def apply_venue_template(
    wedding_id: str,
    payload: VenueTemplateApplyRequest,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> dict:
    verify_wedding_ownership(wedding_id, user, repo)
    tables_data, decor = generate_template_layout(
        payload.template_id,
        table_count=payload.table_count,
        seats_per_table=payload.seats_per_table,
    )
    saved = repo.replace_venue_tables(wedding_id, tables_data)
    repo.update_wedding(wedding_id, {"venue_decor": decor}, bump_version=False)
    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "venue_template_applied",
            "description": f"Applied '{payload.template_id}' layout template ({len(saved)} tables).",
        },
    )
    return {
        "template_id": payload.template_id,
        "tables": [TableResponse(**t).model_dump() for t in saved],
        "decor": decor,
    }


@router.post("/venue/reset", response_model=List[TableResponse])
def reset_venue_layout(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> List[TableResponse]:
    verify_wedding_ownership(wedding_id, user, repo)
    default_tables = generate_demo_tables()
    saved = repo.replace_venue_tables(wedding_id, default_tables)
    repo.update_wedding(
        wedding_id,
        {"venue_decor": default_architectural_decor("classic_rounds")},
        bump_version=False,
    )
    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "venue_reset",
            "description": "Reset venue layout to default 42-table winter hall configuration (420 seats).",
        },
    )
    return [TableResponse(**t) for t in saved]
