"""Dedicated Guest Experience APIs (/api/v1/guest/...) with strict privacy & role isolation.

Guests verify using their name + invitation code, receive a role='guest' JWT,
and can only view their own invitation, update their permitted RSVP before the
deadline, view their own table assignment (and permitted family members), and
browse a sanitized public venue floor plan.
"""

from __future__ import annotations

import re
import uuid
from datetime import date
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status

from ..config import Settings, get_settings
from ..repositories import BaseRepository, get_repository
from ..schemas.guest_portal import (
    GuestFamilyMemberSummary,
    GuestPortalProfile,
    GuestPortalRSVPRequest,
    GuestPortalSeatingResponse,
    GuestTokenResponse,
    GuestVerifyRequest,
    PublicVenueTable,
)
from ..services.auth_service import get_current_guest, issue_guest_token

router = APIRouter(prefix="/api/v1/guest", tags=["Guest Portal"])


def _normalize_phone(phone: str) -> str:
    return re.sub(r"\D", "", phone or "")


def _phones_match(stored: str | None, provided: str) -> bool:
    s = _normalize_phone(stored or "")
    p = _normalize_phone(provided)
    if not s or len(p) < 6:
        return False
    if s == p:
        return True
    if len(s) >= 10 and len(p) >= 10:
        return s[-10:] == p[-10:]
    return False


def _find_guest_and_wedding(
    repo: BaseRepository,
    wedding_id: str,
    guest_name: Optional[str] = None,
    phone_number: Optional[str] = None,
    invitation_code: Optional[str] = None,
) -> tuple[dict, dict]:
    wedding = repo.get_wedding(wedding_id)
    if not wedding:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Wedding invitation not found.",
        )
    portal_cfg = wedding.get("guest_portal_settings") or {}
    if portal_cfg.get("enabled") is False:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The guest portal is currently disabled by the wedding planner.",
        )

    guests = repo.list_guests(wedding_id)
    name_norm = (guest_name or "").strip().lower()

    if phone_number and phone_number.strip():
        phone_matches = [g for g in guests if _phones_match(g.get("phone_number"), phone_number)]
        if phone_matches:
            if name_norm:
                for g in phone_matches:
                    g_name = g["full_name"].strip().lower()
                    if name_norm in g_name or g_name in name_norm:
                        return wedding, g
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Guest name does not match this phone number.",
                )
            return wedding, phone_matches[0]
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No guest found with this phone number.",
        )

    if invitation_code and invitation_code.strip():
        code_norm = invitation_code.strip().upper()
        for g in guests:
            g_code = (g.get("invitation_code") or f"SH-{g['guest_id']}").strip().upper()
            if g_code == code_norm:
                g_name = g["full_name"].strip().lower()
                if not name_norm or name_norm in g_name or g_name in name_norm:
                    return wedding, g
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Guest name does not match this invitation code.",
                )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid invitation code or guest name.",
        )

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Please enter your phone number.",
    )


def _build_guest_profile(
    repo: BaseRepository,
    wedding: dict,
    guest: dict,
) -> GuestPortalProfile:
    wedding_id = wedding["wedding_id"]
    portal_cfg = wedding.get("guest_portal_settings") or {}
    allow_family = bool(portal_cfg.get("allow_family_view", True))

    tables_by_id = {t["table_id"]: t for t in repo.list_tables(wedding_id)}
    assign_by_guest: Dict[str, str] = {}
    if wedding.get("current_plan_id"):
        plan = repo.get_seating_plan(wedding_id, wedding["current_plan_id"])
        if plan:
            assign_by_guest = {a["guest_id"]: a["table_id"] for a in plan.get("assignments", [])}

    family_members: List[GuestFamilyMemberSummary] = []
    if allow_family:
        all_guests = repo.list_guests(wedding_id)
        for m in all_guests:
            if m["family_id"] == guest["family_id"]:
                tid = assign_by_guest.get(m["guest_id"])
                tname = tables_by_id[tid]["table_name"] if tid and tid in tables_by_id else None
                family_members.append(
                    GuestFamilyMemberSummary(
                        guest_id=m["guest_id"],
                        full_name=m["full_name"],
                        rsvp_status=m["rsvp_status"],
                        assigned_table_id=tid,
                        assigned_table_name=tname,
                    )
                )

    return GuestPortalProfile(
        wedding_id=wedding_id,
        wedding_name=wedding["wedding_name"],
        bride_name=wedding["bride_name"],
        groom_name=wedding["groom_name"],
        event_date=wedding["event_date"],
        venue_name=wedding["venue_name"],
        welcome_message=portal_cfg.get(
            "welcome_message",
            f"We joyfully invite you to celebrate the wedding of {wedding['bride_name']} & {wedding['groom_name']}.",
        ),
        rsvp_deadline=portal_cfg.get("rsvp_deadline", wedding["event_date"]),
        guest_id=guest["guest_id"],
        full_name=guest["full_name"],
        family_name=guest["family_name"],
        rsvp_status=guest["rsvp_status"],
        party_limit=max(1, len(family_members) if allow_family and family_members else int(guest.get("party_limit") or 1)),
        allow_family_view=allow_family,
        family_members=family_members,
    )


@router.get("/invitation-preview")
def get_invitation_preview(
    wedding_id: str | None = Query(default=None),
    repo: BaseRepository = Depends(get_repository),
) -> Dict[str, Any]:
    """Return ONLY non-sensitive public invitation header info (couple, date, venue) for landing card."""
    wedding = repo.get_wedding(wedding_id) if wedding_id else None
    if not wedding:
        # Check if demo planner has a showcase wedding loaded
        demo_weddings = repo.list_weddings_by_owner("user-demo-planner")
        if demo_weddings:
            wedding = demo_weddings[0]
    if not wedding:
        return {
            "found": False,
            "wedding_id": None,
            "wedding_name": "ShaadiSync Winter Celebration",
            "bride_name": "Meera",
            "groom_name": "Aarav",
            "event_date": "2026-12-20",
            "venue_name": "The Imperial Durbar Hall",
            "welcome_message": "Enter your wedding ID, name, and phone number to RSVP or find your seat.",
        }
    portal_cfg = wedding.get("guest_portal_settings") or {}
    return {
        "found": True,
        "wedding_id": wedding["wedding_id"],
        "wedding_name": wedding["wedding_name"],
        "bride_name": wedding["bride_name"],
        "groom_name": wedding["groom_name"],
        "event_date": wedding["event_date"],
        "venue_name": wedding["venue_name"],
        "welcome_message": portal_cfg.get(
            "welcome_message",
            f"With love, join us in celebrating {wedding['bride_name']} & {wedding['groom_name']}.",
        ),
        "is_demo": bool(wedding.get("is_demo", False)),
        # In demo mode only, provide one sample hint for easy hackathon testing
        "demo_sample_hint": (
            {
                "guest_name": "Kamla Sharma (Dadi)",
                "phone_number": "9800000001",
                "invitation_code": "SH-G001",
            }
            if wedding.get("is_demo")
            else None
        ),
    }


@router.post("/verify", response_model=GuestTokenResponse)
def verify_guest_invitation(
    payload: GuestVerifyRequest,
    repo: BaseRepository = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> GuestTokenResponse:
    wedding, guest = _find_guest_and_wedding(
        repo,
        wedding_id=payload.wedding_id,
        guest_name=payload.guest_name,
        phone_number=payload.phone_number,
        invitation_code=payload.invitation_code,
    )
    token = issue_guest_token(wedding["wedding_id"], guest, settings)
    profile = _build_guest_profile(repo, wedding, guest)
    return GuestTokenResponse(access_token=token, profile=profile)


@router.get("/me", response_model=GuestPortalProfile)
def get_guest_profile(
    principal: Dict[str, str] = Depends(get_current_guest),
    repo: BaseRepository = Depends(get_repository),
) -> GuestPortalProfile:
    wedding = repo.get_wedding(principal["wedding_id"])
    guest = repo.get_guest(principal["wedding_id"], principal["guest_id"])
    if not wedding or not guest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found.")
    return _build_guest_profile(repo, wedding, guest)


@router.post("/me/rsvp", response_model=GuestPortalProfile)
def update_guest_rsvp(
    payload: GuestPortalRSVPRequest,
    principal: Dict[str, str] = Depends(get_current_guest),
    repo: BaseRepository = Depends(get_repository),
) -> GuestPortalProfile:
    wedding_id = principal["wedding_id"]
    wedding = repo.get_wedding(wedding_id)
    guest = repo.get_guest(wedding_id, principal["guest_id"])
    if not wedding or not guest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found.")

    portal_cfg = wedding.get("guest_portal_settings") or {}
    deadline_str = portal_cfg.get("rsvp_deadline")
    if deadline_str:
        try:
            if date.today() > date.fromisoformat(str(deadline_str)[:10]):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"The RSVP deadline ({deadline_str}) has passed. Please contact the wedding planner.",
                )
        except ValueError:
            pass

    all_guests = repo.list_guests(wedding_id)
    family_ids = {m["guest_id"] for m in all_guests if m["family_id"] == guest["family_id"]}

    if payload.attending_guest_ids is not None:
        # Strict validation: guests can ONLY update members of their own invited family allocation
        requested = set(payload.attending_guest_ids)
        if not requested.issubset(family_ids):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot update RSVP for guests outside your invitation allocation.",
            )
        for fid_gid in family_ids:
            new_status = "confirmed" if fid_gid in requested else "declined"
            repo.update_guest(wedding_id, fid_gid, {"rsvp_status": new_status})
    else:
        repo.update_guest(wedding_id, guest["guest_id"], {"rsvp_status": payload.rsvp_status})

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "guest_self_rsvp",
            "description": f"Guest RSVP update from {guest['full_name']} ({guest['family_name']}): {payload.rsvp_status}.",
        },
    )

    refreshed_wedding = repo.get_wedding(wedding_id)  # type: ignore[assignment]
    refreshed_guest = repo.get_guest(wedding_id, guest["guest_id"])  # type: ignore[assignment]
    return _build_guest_profile(repo, refreshed_wedding, refreshed_guest)


@router.get("/me/seating", response_model=GuestPortalSeatingResponse)
def get_guest_seating(
    principal: Dict[str, str] = Depends(get_current_guest),
    repo: BaseRepository = Depends(get_repository),
) -> GuestPortalSeatingResponse:
    wedding_id = principal["wedding_id"]
    wedding = repo.get_wedding(wedding_id)
    guest = repo.get_guest(wedding_id, principal["guest_id"])
    if not wedding or not guest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found.")

    tables = repo.list_tables(wedding_id)
    tables_by_id = {t["table_id"]: t for t in tables}

    plan = None
    if wedding.get("current_plan_id"):
        plan = repo.get_seating_plan(wedding_id, wedding["current_plan_id"])

    assign_map: Dict[str, str] = {}
    if plan:
        assign_map = {a["guest_id"]: a["table_id"] for a in plan.get("assignments", [])}

    assigned_tid = assign_map.get(guest["guest_id"])
    assigned_table = tables_by_id.get(assigned_tid) if assigned_tid else None

    portal_cfg = wedding.get("guest_portal_settings") or {}
    allow_family = bool(portal_cfg.get("allow_family_view", True))
    family_assignments: List[GuestFamilyMemberSummary] = []
    if allow_family:
        for m in repo.list_guests(wedding_id):
            if m["family_id"] == guest["family_id"]:
                tid = assign_map.get(m["guest_id"])
                tb = tables_by_id.get(tid) if tid else None
                family_assignments.append(
                    GuestFamilyMemberSummary(
                        guest_id=m["guest_id"],
                        full_name=m["full_name"],
                        rsvp_status=m["rsvp_status"],
                        assigned_table_id=tid,
                        assigned_table_name=tb["table_name"] if tb else None,
                    )
                )

    public_tables = [
        PublicVenueTable(
            table_id=t["table_id"],
            table_name=t["table_name"],
            zone=t["zone"],
            shape=t.get("shape", "round"),
            rotation=float(t.get("rotation", 0.0)),
            width=float(t.get("width", 88.0)),
            height=float(t.get("height", 48.0)),
            position_x=float(t["position_x"]),
            position_y=float(t["position_y"]),
            is_accessible=bool(t["is_accessible"]),
            is_vip=bool(t.get("is_vip", False)),
        )
        for t in tables
    ]

    return GuestPortalSeatingResponse(
        wedding_id=wedding_id,
        wedding_name=wedding["wedding_name"],
        bride_name=wedding["bride_name"],
        groom_name=wedding["groom_name"],
        event_date=wedding["event_date"],
        venue_name=wedding["venue_name"],
        guest_id=guest["guest_id"],
        full_name=guest["full_name"],
        rsvp_status=guest["rsvp_status"],
        assigned_table_id=assigned_tid,
        assigned_table_name=assigned_table["table_name"] if assigned_table else None,
        assigned_zone=assigned_table["zone"] if assigned_table else None,
        plan_published=plan is not None,
        family_assignments=family_assignments,
        tables=public_tables,
        venue_decor=wedding.get("venue_decor") or {},
    )
