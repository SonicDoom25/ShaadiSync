"""Guest management routes (CRUD, bulk CSV import, bulk updates)."""

from __future__ import annotations

import uuid
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status

from ..repositories import BaseRepository, ConflictError, NotFoundError, get_repository
from ..schemas.auth import UserProfile
from ..schemas.guest import (
    GuestBulkAction,
    GuestBulkCreate,
    GuestCreate,
    GuestResponse,
    GuestUpdate,
)
from ..services.auth_service import get_current_user, verify_wedding_ownership

router = APIRouter(prefix="/api/v1/weddings/{wedding_id}/guests", tags=["Guests"])


def _enrich_guests(
    repo: BaseRepository,
    wedding: dict,
    guests: List[dict],
) -> List[GuestResponse]:
    wedding_id = wedding["wedding_id"]
    tables_by_id = {t["table_id"]: t for t in repo.list_tables(wedding_id)}

    plan = None
    if wedding.get("current_plan_id"):
        plan = repo.get_seating_plan(wedding_id, wedding["current_plan_id"])
    else:
        plans = repo.list_seating_plans(wedding_id)
        if plans:
            plan = repo.get_seating_plan(wedding_id, plans[0]["plan_id"])

    assign_map: Dict[str, dict] = {}
    if plan:
        assign_map = {a["guest_id"]: a for a in plan.get("assignments", [])}

    results: List[GuestResponse] = []
    for g in guests:
        a = assign_map.get(g["guest_id"])
        tid = a["table_id"] if a else None
        tname = tables_by_id[tid]["table_name"] if tid and tid in tables_by_id else None
        results.append(
            GuestResponse(
                wedding_id=wedding_id,
                guest_id=g["guest_id"],
                full_name=g["full_name"],
                family_id=g["family_id"],
                family_name=g["family_name"],
                wedding_side=g["wedding_side"],
                age_category=g["age_category"],
                rsvp_status=g["rsvp_status"],
                wheelchair_required=bool(g["wheelchair_required"]),
                warm_seating_required=bool(g["warm_seating_required"]),
                warm_seating_preferred=bool(g.get("warm_seating_preferred", False)),
                preferred_zone=g.get("preferred_zone"),
                notes=g.get("notes", ""),
                assigned_table_id=tid,
                assigned_table_name=tname,
                is_locked=bool(a.get("is_locked", False)) if a else False,
                phone_number=g.get("phone_number"),
                invitation_code=g.get("invitation_code") or f"SH-{g['guest_id']}",
                party_limit=int(g.get("party_limit") or 1),
                companion_of_guest_id=g.get("companion_of_guest_id"),
            )
        )
    return results


@router.get("", response_model=List[GuestResponse])
def list_guests(
    wedding_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> List[GuestResponse]:
    wedding = verify_wedding_ownership(wedding_id, user, repo)
    guests = repo.list_guests(wedding_id)
    return _enrich_guests(repo, wedding, guests)


@router.post("", response_model=GuestResponse, status_code=status.HTTP_201_CREATED)
def create_guest(
    wedding_id: str,
    payload: GuestCreate,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> GuestResponse:
    wedding = verify_wedding_ownership(wedding_id, user, repo)
    data = payload.model_dump()
    if not data.get("guest_id"):
        data["guest_id"] = f"G-{uuid.uuid4().hex[:8].upper()}"
    try:
        created = repo.create_guest(wedding_id, data)
    except ConflictError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "guest_added",
            "description": f"Added guest {created['full_name']} ({created['family_name']}, {created['rsvp_status']}).",
        },
    )
    return _enrich_guests(repo, wedding, [created])[0]


@router.post("/bulk", response_model=List[GuestResponse], status_code=status.HTTP_201_CREATED)
def bulk_import_guests(
    wedding_id: str,
    payload: GuestBulkCreate,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> List[GuestResponse]:
    wedding = verify_wedding_ownership(wedding_id, user, repo)
    seen_ids = set()
    normalized = []
    for idx, g in enumerate(payload.guests):
        d = g.model_dump()
        gid = (d.get("guest_id") or f"G-{uuid.uuid4().hex[:8].upper()}").strip()
        if gid in seen_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Duplicate guest_id '{gid}' found in bulk payload at row {idx + 1}.",
            )
        seen_ids.add(gid)
        d["guest_id"] = gid
        normalized.append(d)

    saved = repo.bulk_upsert_guests(
        wedding_id, normalized, replace_existing=payload.replace_existing
    )
    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "guests_imported",
            "description": f"Imported {len(normalized)} guests ({'replaced existing list' if payload.replace_existing else 'merged'}).",
        },
    )
    return _enrich_guests(repo, wedding, saved)


@router.patch("/bulk")
def bulk_update_guests(
    wedding_id: str,
    payload: GuestBulkAction,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> dict:
    verify_wedding_ownership(wedding_id, user, repo)
    updates = payload.model_dump(exclude={"guest_ids"}, exclude_none=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No update fields supplied for bulk guest action.",
        )
    count = repo.bulk_update_guests(wedding_id, payload.guest_ids, updates)
    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "guests_bulk_updated",
            "description": f"Bulk updated {count} guests ({', '.join(f'{k}={v}' for k, v in updates.items())}).",
        },
    )
    return {"updated": count}


@router.patch("/{guest_id}", response_model=GuestResponse)
def update_guest(
    wedding_id: str,
    guest_id: str,
    payload: GuestUpdate,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> GuestResponse:
    wedding = verify_wedding_ownership(wedding_id, user, repo)
    updates = payload.model_dump(exclude_unset=True)
    try:
        updated = repo.update_guest(wedding_id, guest_id, updates)
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "guest_updated",
            "description": f"Updated guest {updated['full_name']} ({guest_id}).",
        },
    )
    return _enrich_guests(repo, wedding, [updated])[0]


@router.delete("/{guest_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_guest(
    wedding_id: str,
    guest_id: str,
    user: UserProfile = Depends(get_current_user),
    repo: BaseRepository = Depends(get_repository),
) -> None:
    verify_wedding_ownership(wedding_id, user, repo)
    try:
        guest = repo.get_guest(wedding_id, guest_id)
        repo.delete_guest(wedding_id, guest_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "guest_deleted",
            "description": f"Removed guest {guest['full_name'] if guest else guest_id}.",
        },
    )
