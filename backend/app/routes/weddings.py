"""Wedding CRUD and one-click demo wedding routes."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, status

from ..repositories import BaseRepository, get_repository
from ..schemas.auth import UserProfile
from ..schemas.wedding import (
    WeddingCreate,
    WeddingPreferencesSchema,
    WeddingResponse,
    WeddingUpdate,
)
from ..services.auth_service import get_current_user, verify_wedding_ownership
from ..services.demo_service import create_default_tables_for_wedding, load_demo_wedding

router = APIRouter(prefix="/api/v1/weddings", tags=["Weddings"])


def _to_response(w: dict) -> WeddingResponse:
    return WeddingResponse(
        wedding_id=w["wedding_id"],
        owner_id=w["owner_id"],
        wedding_name=w["wedding_name"],
        bride_name=w["bride_name"],
        groom_name=w["groom_name"],
        event_date=w["event_date"],
        venue_name=w["venue_name"],
        expected_guests=int(w["expected_guests"]),
        notes=w.get("notes", ""),
        created_at=w["created_at"],
        updated_at=w["updated_at"],
        data_version=int(w["data_version"]),
        current_plan_id=w.get("current_plan_id"),
        is_demo=bool(w.get("is_demo", False)),
        preferences=WeddingPreferencesSchema(**(w.get("preferences") or {})),
        venue_decor=w.get("venue_decor") or {},
        guest_portal_settings=w.get("guest_portal_settings") or {},
    )


@router.post("", response_model=WeddingResponse, status_code=status.HTTP_201_CREATED)
def create_wedding(
    payload: WeddingCreate,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> WeddingResponse:
    wedding_id = f"wed-{uuid.uuid4().hex[:10]}"
    now = datetime.now(timezone.utc).isoformat()
    wedding = repo.create_wedding({
        "wedding_id": wedding_id,
        "owner_id": user.user_id,
        "wedding_name": payload.wedding_name,
        "bride_name": payload.bride_name,
        "groom_name": payload.groom_name,
        "event_date": payload.event_date,
        "venue_name": payload.venue_name,
        "expected_guests": payload.expected_guests,
        "notes": payload.notes,
        "created_at": now,
        "updated_at": now,
        "data_version": 1,
        "is_demo": False,
        "preferences": WeddingPreferencesSchema().model_dump(),
        "venue_decor": {},
        "guest_portal_settings": {
            "enabled": True,
            "allow_family_view": True,
            "rsvp_deadline": payload.event_date,
            "welcome_message": f"With love, we invite you to celebrate {payload.wedding_name}.",
        },
    })

    tables = create_default_tables_for_wedding(payload.table_count, payload.seats_per_table)
    repo.replace_venue_tables(wedding_id, tables)
    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "wedding_created",
            "description": f"Created wedding '{payload.wedding_name}' with {payload.table_count} tables ({payload.table_count * payload.seats_per_table} seats).",
        },
    )
    return _to_response(repo.get_wedding(wedding_id))  # type: ignore[arg-type]


@router.post("/demo", response_model=WeddingResponse, status_code=status.HTTP_201_CREATED)
def create_demo_wedding(
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> WeddingResponse:
    wedding = load_demo_wedding(repo, owner_id=user.user_id)
    return _to_response(wedding)


@router.get("", response_model=List[WeddingResponse])
def list_weddings(
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> List[WeddingResponse]:
    weddings = repo.list_weddings_by_owner(user.user_id)
    return [_to_response(w) for w in weddings]


@router.get("/{wedding_id}", response_model=WeddingResponse)
def get_wedding(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> WeddingResponse:
    wedding = verify_wedding_ownership(wedding_id, user, repo)
    return _to_response(wedding)


@router.patch("/{wedding_id}", response_model=WeddingResponse)
def update_wedding(
    wedding_id: str,
    payload: WeddingUpdate,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> WeddingResponse:
    verify_wedding_ownership(wedding_id, user, repo)
    updates = payload.model_dump(exclude_unset=True)
    bump = "preferences" in updates and updates["preferences"] is not None
    updated = repo.update_wedding(wedding_id, updates, bump_version=bump)
    if bump:
        repo.add_activity(
            wedding_id,
            {
                "activity_id": f"act-{uuid.uuid4().hex[:10]}",
                "activity_type": "preferences_updated",
                "description": "Updated optimization priority weights and solver settings.",
            },
        )
    return _to_response(updated)
