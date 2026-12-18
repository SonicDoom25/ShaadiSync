"""Dashboard analytics and seating report generation computed from live repository data."""

from __future__ import annotations

import csv
import io
from collections import defaultdict
from typing import Any, Dict, List, Optional

from ..repositories import BaseRepository
from ..schemas.seating import ChecklistItem, DashboardResponse


def compute_dashboard(repo: BaseRepository, wedding_id: str) -> DashboardResponse:
    wedding = repo.get_wedding(wedding_id)
    assert wedding is not None

    guests = repo.list_guests(wedding_id)
    tables = repo.list_tables(wedding_id)
    constraints = repo.list_constraints(wedding_id)
    activities = repo.list_activities(wedding_id, limit=15)

    confirmed = [g for g in guests if g["rsvp_status"] == "confirmed"]
    pending = [g for g in guests if g["rsvp_status"] == "pending"]
    declined = [g for g in guests if g["rsvp_status"] == "declined"]

    elderly = [g for g in guests if g["age_category"] == "senior"]
    wheelchair = [g for g in confirmed if g["wheelchair_required"]]
    warm_req = [g for g in confirmed if g["warm_seating_required"]]
    conflicts = [c for c in constraints if c["rule_type"] == "keep_apart"]

    total_cap = sum(int(t["capacity"]) for t in tables)
    accessible_tables = [t for t in tables if t["is_accessible"]]
    accessible_wc_cap = sum(
        min(int(t["capacity"]), int(t["wheelchair_capacity"])) for t in accessible_tables
    )
    warm_tables = [t for t in tables if t["zone"] == "warm"]
    warm_cap = sum(int(t["capacity"]) for t in warm_tables)

    # Check published plan, or fallback to latest proposed plan for assignment count preview
    plan: Optional[Dict[str, Any]] = None
    if wedding.get("current_plan_id"):
        plan = repo.get_seating_plan(wedding_id, wedding["current_plan_id"])
    if not plan:
        plans = repo.list_seating_plans(wedding_id)
        if plans:
            plan = repo.get_seating_plan(wedding_id, plans[0]["plan_id"])

    assigned_ids = set()
    constraint_summary: Dict[str, Any] = {
        "has_plan": False,
        "publication_status": None,
        "mandatory_violations": 0,
        "families_kept_together": 0,
        "families_total": 0,
        "warm_preferred_satisfied": 0,
        "warm_preferred_total": 0,
        "wheelchair_satisfied": 0,
        "wheelchair_total": len(wheelchair),
    }

    if plan:
        confirmed_ids = {g["guest_id"] for g in confirmed}
        assigned_ids = {
            a["guest_id"]
            for a in plan.get("assignments", [])
            if a["guest_id"] in confirmed_ids
        }
        stats = plan.get("statistics", {})
        constraint_summary = {
            "has_plan": True,
            "plan_id": plan["plan_id"],
            "plan_version": plan["plan_version"],
            "publication_status": plan["publication_status"],
            "solver_status": plan["solver_status"],
            "mandatory_violations": stats.get("mandatory_violations", 0),
            "families_kept_together": stats.get("families_kept_together", 0),
            "families_total": stats.get("families_total", 0),
            "warm_preferred_satisfied": stats.get("warm_preferred_satisfied", 0),
            "warm_preferred_total": stats.get("warm_preferred_total", 0),
            "wheelchair_satisfied": stats.get("wheelchair_satisfied", 0),
            "wheelchair_total": stats.get("wheelchair_total", len(wheelchair)),
            "is_stale": plan["input_data_version"] != wedding["data_version"],
        }

    assigned_count = len(assigned_ids)
    unassigned_confirmed = max(0, len(confirmed) - assigned_count)
    available_seats = max(0, total_cap - assigned_count)

    checklist = [
        ChecklistItem(
            key="guests_added",
            label="Import or add wedding guest list",
            completed=len(guests) > 0,
            detail=f"{len(guests)} guests added ({len(confirmed)} confirmed)",
        ),
        ChecklistItem(
            key="venue_configured",
            label="Configure venue tables & accessibility",
            completed=len(tables) > 0 and total_cap >= len(confirmed),
            detail=f"{len(tables)} tables ({total_cap} seats, {accessible_wc_cap} wheelchair spots)",
        ),
        ChecklistItem(
            key="constraints_reviewed",
            label="Configure seating conflicts & preferences",
            completed=len(constraints) > 0 or len(guests) > 0,
            detail=f"{len(conflicts)} conflict rules active",
        ),
        ChecklistItem(
            key="seating_generated",
            label="Run smart seating optimization",
            completed=plan is not None and unassigned_confirmed == 0,
            detail=(
                f"Plan v{plan['plan_version']} ({plan['solver_status']})"
                if plan
                else "Not generated yet"
            ),
        ),
        ChecklistItem(
            key="plan_published",
            label="Publish final seating plan",
            completed=bool(wedding.get("current_plan_id"))
            and not constraint_summary.get("is_stale", False),
            detail=(
                "Published and up to date"
                if wedding.get("current_plan_id")
                and not constraint_summary.get("is_stale", False)
                else "Pending publication or data changed since last solve"
            ),
        ),
    ]

    return DashboardResponse(
        wedding_id=wedding_id,
        total_invited_guests=len(guests),
        confirmed_rsvps=len(confirmed),
        pending_rsvps=len(pending),
        declined_rsvps=len(declined),
        assigned_guests=assigned_count,
        unassigned_confirmed_guests=unassigned_confirmed,
        total_tables=len(tables),
        total_seating_capacity=total_cap,
        available_seats=available_seats,
        elderly_guests=len(elderly),
        wheelchair_requirements=len(wheelchair),
        warm_seating_required=len(warm_req),
        active_conflicts=len(conflicts),
        accessible_tables_count=len(accessible_tables),
        accessible_wheelchair_capacity=accessible_wc_cap,
        warm_tables_count=len(warm_tables),
        warm_seating_capacity=warm_cap,
        constraint_summary=constraint_summary,
        recent_activity=activities,
        readiness_checklist=checklist,
    )


def build_seating_reports(repo: BaseRepository, wedding_id: str) -> Dict[str, Any]:
    wedding = repo.get_wedding(wedding_id)
    assert wedding is not None

    guests = repo.list_guests(wedding_id)
    tables = repo.list_tables(wedding_id)
    constraints = repo.list_constraints(wedding_id)
    plans = repo.list_seating_plans(wedding_id)

    active_plan: Optional[Dict[str, Any]] = None
    if wedding.get("current_plan_id"):
        active_plan = repo.get_seating_plan(wedding_id, wedding["current_plan_id"])
    elif plans:
        active_plan = repo.get_seating_plan(wedding_id, plans[0]["plan_id"])

    guests_by_id = {g["guest_id"]: g for g in guests}
    tables_by_id = {t["table_id"]: t for t in tables}

    assignment_by_guest: Dict[str, Dict[str, Any]] = {}
    table_guests: Dict[str, List[Dict[str, Any]]] = defaultdict(list)

    if active_plan:
        for a in active_plan.get("assignments", []):
            gid = a["guest_id"]
            tid = a["table_id"]
            assignment_by_guest[gid] = a
            g = guests_by_id.get(gid)
            if g:
                table_guests[tid].append({
                    "guest_id": g["guest_id"],
                    "full_name": g["full_name"],
                    "family_id": g["family_id"],
                    "family_name": g["family_name"],
                    "wedding_side": g["wedding_side"],
                    "age_category": g["age_category"],
                    "wheelchair_required": g["wheelchair_required"],
                    "warm_seating_required": g["warm_seating_required"],
                    "warm_seating_preferred": g.get("warm_seating_preferred", False),
                    "is_locked": a.get("is_locked", False),
                })

    table_wise = []
    for t in tables:
        tid = t["table_id"]
        occupants = sorted(table_guests.get(tid, []), key=lambda x: (x["family_name"], x["full_name"]))
        table_wise.append({
            "table_id": tid,
            "table_name": t["table_name"],
            "zone": t["zone"],
            "capacity": t["capacity"],
            "occupied": len(occupants),
            "available": max(0, int(t["capacity"]) - len(occupants)),
            "is_accessible": t["is_accessible"],
            "wheelchair_capacity": t["wheelchair_capacity"],
            "wheelchair_occupied": sum(1 for o in occupants if o["wheelchair_required"]),
            "is_vip": t.get("is_vip", False),
            "guests": occupants,
        })

    guest_wise = []
    for g in guests:
        a = assignment_by_guest.get(g["guest_id"])
        t = tables_by_id.get(a["table_id"]) if a else None
        guest_wise.append({
            "guest_id": g["guest_id"],
            "full_name": g["full_name"],
            "family_id": g["family_id"],
            "family_name": g["family_name"],
            "wedding_side": g["wedding_side"],
            "age_category": g["age_category"],
            "rsvp_status": g["rsvp_status"],
            "wheelchair_required": g["wheelchair_required"],
            "warm_seating_required": g["warm_seating_required"],
            "assigned_table_id": t["table_id"] if t else None,
            "assigned_table_name": t["table_name"] if t else None,
            "assigned_zone": t["zone"] if t else None,
            "is_locked": a["is_locked"] if a else False,
        })

    # Family grouping summary
    family_map: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for g in guests:
        if g["rsvp_status"] == "confirmed":
            family_map[g["family_id"]].append(g)

    family_summary = []
    for fam_id, members in sorted(family_map.items()):
        t_names = sorted({
            tables_by_id[assignment_by_guest[m["guest_id"]]["table_id"]]["table_name"]
            for m in members
            if m["guest_id"] in assignment_by_guest
            and assignment_by_guest[m["guest_id"]]["table_id"] in tables_by_id
        })
        family_summary.append({
            "family_id": fam_id,
            "family_name": members[0]["family_name"],
            "confirmed_count": len(members),
            "tables_assigned": t_names,
            "is_together": len(t_names) <= 1,
        })

    # Unsatisfied optional preferences
    unsatisfied_preferences: List[Dict[str, Any]] = []
    for g in guests:
        if g["rsvp_status"] != "confirmed" or g["guest_id"] not in assignment_by_guest:
            continue
        t = tables_by_id.get(assignment_by_guest[g["guest_id"]]["table_id"])
        if not t:
            continue
        if (g.get("warm_seating_preferred") or g["age_category"] == "senior") and not g["warm_seating_required"]:
            if t["zone"] != "warm":
                unsatisfied_preferences.append({
                    "type": "warm_preference",
                    "guest_name": g["full_name"],
                    "family_name": g["family_name"],
                    "detail": f"Preferred warm seating; placed at {t['table_name']} ({t['zone']})",
                })

    for fam in family_summary:
        if not fam["is_together"]:
            unsatisfied_preferences.append({
                "type": "family_split",
                "guest_name": fam["family_name"],
                "family_name": fam["family_name"],
                "detail": f"Family of {fam['confirmed_count']} seated across {', '.join(fam['tables_assigned'])}",
            })

    # Note: deliberately omit private conflict rules & private guest notes from summary report
    # per Section 15/20 ("Do not publicly expose private guest information or conflict rules").
    return {
        "wedding": {
            "wedding_id": wedding["wedding_id"],
            "wedding_name": wedding["wedding_name"],
            "bride_name": wedding["bride_name"],
            "groom_name": wedding["groom_name"],
            "event_date": wedding["event_date"],
            "venue_name": wedding["venue_name"],
        },
        "active_plan": active_plan,
        "summary": {
            "total_guests": len(guests),
            "confirmed_guests": sum(1 for g in guests if g["rsvp_status"] == "confirmed"),
            "assigned_guests": len(assignment_by_guest),
            "total_tables": len(tables),
            "total_capacity": sum(int(t["capacity"]) for t in tables),
            "wheelchair_users": sum(1 for g in guests if g["rsvp_status"] == "confirmed" and g["wheelchair_required"]),
            "warm_required_guests": sum(1 for g in guests if g["rsvp_status"] == "confirmed" and g["warm_seating_required"]),
            "families_together": sum(1 for f in family_summary if f["is_together"]),
            "families_total": len(family_summary),
            "active_rules_count": len(constraints),
        },
        "table_wise": table_wise,
        "guest_wise": guest_wise,
        "family_summary": family_summary,
        "unsatisfied_preferences": unsatisfied_preferences,
        "plan_history": plans,
    }


def export_reports_csv(repo: BaseRepository, wedding_id: str) -> str:
    report = build_seating_reports(repo, wedding_id)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Guest ID", "Full Name", "Family", "Side", "Age Category",
        "RSVP Status", "Wheelchair", "Warm Required", "Assigned Table", "Zone", "Locked",
    ])
    for row in report["guest_wise"]:
        writer.writerow([
            row["guest_id"],
            row["full_name"],
            row["family_name"],
            row["wedding_side"],
            row["age_category"],
            row["rsvp_status"],
            "Yes" if row["wheelchair_required"] else "No",
            "Yes" if row["warm_seating_required"] else "No",
            row["assigned_table_name"] or "Unassigned",
            row["assigned_zone"] or "-",
            "Yes" if row["is_locked"] else "No",
        ])
    return buf.getvalue()
