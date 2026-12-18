"""Demo wedding loader creating a 400-guest, 42-table Indian winter wedding with real solver plan."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Dict

from ..repositories import BaseRepository
from ..solver import SolverInput, SolverPreferences, solve_seating
from ..utils.demo_generator import (
    generate_demo_constraints,
    generate_demo_guests,
    generate_demo_tables,
    to_solver_objects,
)
from ..utils.venue_templates import default_architectural_decor


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_default_tables_for_wedding(table_count: int, seats_per_table: int) -> list[dict[str, Any]]:
    """Generate a clean grid layout for newly created custom weddings."""
    if table_count == 42 and seats_per_table == 10:
        return generate_demo_tables()

    tables: list[dict[str, Any]] = []
    cols = min(7, max(3, int(table_count ** 0.5) + 1))
    start_x, step_x = 160.0, 145.0
    start_y, step_y = 190.0, 95.0
    for idx in range(table_count):
        r = idx // cols
        c = idx % cols
        if r == 0:
            zone = "warm"
        elif idx >= table_count - max(1, table_count // 5):
            zone = "cold"
        else:
            zone = "regular"
        is_acc = (idx % 4 == 1)
        tables.append({
            "table_id": f"T{idx + 1:02d}",
            "table_name": f"Table {idx + 1}",
            "capacity": seats_per_table,
            "wheelchair_capacity": 2 if is_acc else 0,
            "zone": zone,
            "is_accessible": is_acc,
            "position_x": start_x + c * step_x,
            "position_y": start_y + r * step_y,
            "is_vip": idx < 3,
        })
    return tables


def load_demo_wedding(repo: BaseRepository, owner_id: str) -> Dict[str, Any]:
    """Create a fresh 400-guest demonstration wedding with an initial real solver plan."""
    wedding_id = f"wed-demo-{uuid.uuid4().hex[:8]}"
    now = _now_iso()

    wedding = repo.create_wedding({
        "wedding_id": wedding_id,
        "owner_id": owner_id,
        "wedding_name": "Aarav & Meera — Royal Winter Reception",
        "bride_name": "Meera Sharma",
        "groom_name": "Aarav Malhotra",
        "event_date": "2026-12-20",
        "venue_name": "The Imperial Durbar Hall, New Delhi",
        "expected_guests": 400,
        "notes": "Winter evening reception. Keep senior elders away from entrance draughts and ensure step-free wheelchair aisles.",
        "created_at": now,
        "updated_at": now,
        "data_version": 1,
        "is_demo": True,
        "preferences": {
            "family_grouping_weight": 85,
            "warm_seating_weight": 80,
            "minimize_changes_weight": 90,
            "prefer_warm_for_seniors": True,
            "solver_time_limit_seconds": 30.0,
        },
        "venue_decor": default_architectural_decor("classic_rounds"),
        "guest_portal_settings": {
            "enabled": True,
            "allow_family_view": True,
            "rsvp_deadline": "2026-12-19",
            "welcome_message": "With joyful hearts, the Sharma & Malhotra families invite you to celebrate the winter reception of Meera & Aarav.",
        },
    })

    tables = generate_demo_tables()
    guests = generate_demo_guests()
    constraints = generate_demo_constraints(guests)

    repo.replace_venue_tables(wedding_id, tables)
    repo.bulk_upsert_guests(wedding_id, guests, replace_existing=True)
    for rule in constraints:
        repo.create_constraint(wedding_id, rule)

    # Re-read current version after inserts
    wedding = repo.get_wedding(wedding_id)  # type: ignore[assignment]
    assert wedding is not None

    # Solve initial v1 seating plan using the real OR-Tools solver
    s_guests, s_tables, s_rules = to_solver_objects(guests, tables, constraints)
    result = solve_seating(
        SolverInput(
            guests=s_guests,
            tables=s_tables,
            rules=s_rules,
            preferences=SolverPreferences(
                family_grouping_weight=85,
                warm_seating_weight=80,
                minimize_changes_weight=90,
                time_limit_seconds=15.0,
            ),
        )
    )

    if result.is_valid:
        plan_id = f"plan-v1-{uuid.uuid4().hex[:6]}"
        assignment_rows = [
            {"guest_id": gid, "table_id": tid, "is_locked": False}
            for gid, tid in result.assignments.items()
        ]
        stats = {
            "total_guests_considered": result.metrics.total_guests_considered,
            "assigned_guests": result.metrics.assigned_guests,
            "unassigned_guests": result.metrics.unassigned_guests,
            "total_capacity": result.metrics.total_capacity,
            "available_seats": result.metrics.available_seats,
            "families_total": result.metrics.families_total,
            "families_kept_together": result.metrics.families_kept_together,
            "families_split": result.metrics.families_split,
            "warm_required_satisfied": result.metrics.warm_required_satisfied,
            "warm_required_total": result.metrics.warm_required_total,
            "warm_preferred_satisfied": result.metrics.warm_preferred_satisfied,
            "warm_preferred_total": result.metrics.warm_preferred_total,
            "wheelchair_satisfied": result.metrics.wheelchair_satisfied,
            "wheelchair_total": result.metrics.wheelchair_total,
            "conflicts_violated": result.metrics.conflicts_violated,
            "mandatory_violations": result.metrics.mandatory_violations,
            "guests_moved": 0,
            "tables_affected": 0,
        }
        repo.create_seating_plan(
            wedding_id,
            {
                "plan_id": plan_id,
                "plan_version": 1,
                "input_data_version": wedding["data_version"],
                "solver_status": result.status.value,
                "optimization_score": result.objective_value,
                "created_at": now,
                "computation_time": result.computation_time_seconds,
                "statistics": stats,
                "diagnostics": result.diagnostics,
                "publication_status": "proposed",
            },
            assignment_rows,
        )
        repo.publish_seating_plan(wedding_id, plan_id, require_matching_version=True)

    repo.add_activity(
        wedding_id,
        {
            "activity_id": f"act-{uuid.uuid4().hex[:10]}",
            "activity_type": "demo_loaded",
            "description": (
                f"Loaded demo wedding with 400 guests across 45 families, 42 tables (420 seats), "
                f"and initial CP-SAT Plan v1 ({result.status.value} in {result.computation_time_seconds:.2f}s)."
            ),
        },
    )

    return repo.get_wedding(wedding_id)  # type: ignore[return-value]
