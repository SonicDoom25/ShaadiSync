"""Comprehensive tests for the ShaadiSync OR-Tools CP-SAT seating solver."""

from __future__ import annotations

import pytest

from app.solver import (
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
from app.utils.demo_generator import (
    generate_demo_constraints,
    generate_demo_guests,
    generate_demo_tables,
    to_solver_objects,
)


def _make_tables(count: int, cap: int = 10, accessible_count: int = 2, warm_count: int = 2) -> list[SolverTable]:
    tables: list[SolverTable] = []
    for i in range(count):
        zone = TableZone.WARM if i < warm_count else TableZone.REGULAR
        is_acc = i < accessible_count
        tables.append(
            SolverTable(
                table_id=f"T{i+1:02d}",
                table_name=f"Table {i+1}",
                capacity=cap,
                wheelchair_capacity=2 if is_acc else 0,
                zone=zone,
                is_accessible=is_acc,
                position_x=float((i % 5) * 140 + 100),
                position_y=float((i // 5) * 100 + 150),
                is_vip=(i == 0),
            )
        )
    return tables


def _make_guests(count: int, family_size: int = 5) -> list[SolverGuest]:
    guests: list[SolverGuest] = []
    for i in range(count):
        fam_idx = i // family_size + 1
        guests.append(
            SolverGuest(
                guest_id=f"G{i+1:03d}",
                full_name=f"Guest {i+1}",
                family_id=f"F{fam_idx:02d}",
                family_name=f"Family {fam_idx}",
                age_category=AgeCategory.SENIOR if i % 7 == 0 else AgeCategory.ADULT,
                rsvp_status=RSVPStatus.CONFIRMED,
                wheelchair_required=(i % 15 == 0),
                warm_seating_required=(i % 10 == 0),
            )
        )
    return guests


@pytest.mark.parametrize(
    "guest_count,table_count",
    [(10, 2), (50, 6), (100, 12)],
)
def test_solver_scales_10_50_100(guest_count: int, table_count: int) -> None:
    tables = _make_tables(
        table_count,
        cap=10,
        accessible_count=max(2, table_count // 2),
        warm_count=max(2, table_count // 2),
    )
    guests = _make_guests(guest_count, family_size=4)
    rules = [
        SolverRule(
            rule_id="R1",
            rule_type=RuleType.KEEP_APART,
            guest_ids=[guests[0].guest_id, guests[1].guest_id],
            is_mandatory=True,
        )
    ]
    solver_input = SolverInput(guests=guests, tables=tables, rules=rules)
    result = solve_seating(solver_input)

    assert result.status in (SolverOutcomeStatus.OPTIMAL, SolverOutcomeStatus.FEASIBLE)
    assert result.is_valid
    assert result.metrics.assigned_guests == guest_count
    assert result.assignments[guests[0].guest_id] != result.assignments[guests[1].guest_id]

    errors, _ = validate_assignments(solver_input, result.assignments)
    assert errors == []


def test_solver_400_guests_demo_dataset() -> None:
    """Scenario A/B/C: 400 synthetic guests across 45 families & 42 tables (420 seats)."""
    raw_tables = generate_demo_tables()
    raw_guests = generate_demo_guests()
    raw_rules = generate_demo_constraints(raw_guests)
    guests, tables, rules = to_solver_objects(raw_guests, raw_tables, raw_rules)

    solver_input = SolverInput(
        guests=guests,
        tables=tables,
        rules=rules,
        preferences=SolverPreferences(time_limit_seconds=15.0, num_workers=4),
    )
    result = solve_seating(solver_input)

    assert result.status in (SolverOutcomeStatus.OPTIMAL, SolverOutcomeStatus.FEASIBLE), (
        f"Unexpected status {result.status}: {result.diagnostics}"
    )
    assert result.is_valid, f"Validation errors: {result.validation_errors}"
    assert result.computation_time_seconds < 16.0
    assert result.metrics.conflicts_violated == 0
    assert result.metrics.wheelchair_satisfied == result.metrics.wheelchair_total
    assert result.metrics.warm_required_satisfied == result.metrics.warm_required_total

    # Verify declined/pending guests were NOT assigned
    excluded_ids = {
        g.guest_id
        for g in guests
        if g.rsvp_status in (RSVPStatus.DECLINED, RSVPStatus.PENDING)
    }
    assert not any(gid in result.assignments for gid in excluded_ids)

    # Independent validation check
    errors, _ = validate_assignments(solver_input, result.assignments)
    assert errors == []


def test_solver_all_400_confirmed_feasible() -> None:
    """Verify feasibility even if all 400 demo guests confirm attendance (400 <= 420 seats)."""
    raw_tables = generate_demo_tables()
    raw_guests = generate_demo_guests()
    for g in raw_guests:
        g["rsvp_status"] = RSVPStatus.CONFIRMED.value
    raw_rules = generate_demo_constraints(raw_guests)
    guests, tables, rules = to_solver_objects(raw_guests, raw_tables, raw_rules)

    result = solve_seating(
        SolverInput(
            guests=guests,
            tables=tables,
            rules=rules,
            preferences=SolverPreferences(time_limit_seconds=30.0),
        )
    )
    assert result.status in (SolverOutcomeStatus.OPTIMAL, SolverOutcomeStatus.FEASIBLE)
    assert result.is_valid
    assert result.metrics.assigned_guests == 400


def test_last_minute_rsvp_minimizes_disruption() -> None:
    """Scenario D: Pending family of 4 confirms -> reoptimize with minimal existing moves."""
    raw_tables = generate_demo_tables()
    raw_guests = generate_demo_guests()
    raw_rules = generate_demo_constraints(raw_guests)
    guests, tables, rules = to_solver_objects(raw_guests, raw_tables, raw_rules)

    initial_input = SolverInput(guests=guests, tables=tables, rules=rules)
    initial_res = solve_seating(initial_input)
    assert initial_res.is_valid

    # Confirm family F45 (4 pending guests)
    updated_guests = [
        SolverGuest(
            guest_id=g.guest_id,
            full_name=g.full_name,
            family_id=g.family_id,
            family_name=g.family_name,
            age_category=g.age_category,
            rsvp_status=(
                RSVPStatus.CONFIRMED if g.family_id == "F45" else g.rsvp_status
            ),
            wheelchair_required=g.wheelchair_required,
            warm_seating_required=g.warm_seating_required,
            warm_seating_preferred=g.warm_seating_preferred,
            preferred_zone=g.preferred_zone,
        )
        for g in guests
    ]

    reopt_input = SolverInput(
        guests=updated_guests,
        tables=tables,
        rules=rules,
        previous_assignments=initial_res.assignments,
        preferences=SolverPreferences(
            is_reoptimization=True,
            minimize_changes_weight=95,
            family_grouping_weight=80,
            time_limit_seconds=20.0,
        ),
    )
    reopt_res = solve_seating(reopt_input)
    assert reopt_res.is_valid
    assert reopt_res.metrics.assigned_guests == initial_res.metrics.assigned_guests + 4
    # Existing guests should barely move (ideally 0 or very few)
    assert reopt_res.metrics.guests_moved <= 8


def test_guest_cancellation_frees_seat() -> None:
    """Scenario F: Cancelling an existing guest removes them and frees a seat."""
    tables = _make_tables(2, cap=6, accessible_count=1, warm_count=1)
    guests = _make_guests(8, family_size=4)
    initial = solve_seating(SolverInput(guests=guests, tables=tables))
    assert initial.is_valid
    assert initial.metrics.assigned_guests == 8
    assert initial.metrics.available_seats == 4

    cancelled_id = guests[3].guest_id
    updated_guests = [
        SolverGuest(
            guest_id=g.guest_id,
            full_name=g.full_name,
            family_id=g.family_id,
            family_name=g.family_name,
            age_category=g.age_category,
            rsvp_status=RSVPStatus.DECLINED if g.guest_id == cancelled_id else g.rsvp_status,
            wheelchair_required=g.wheelchair_required,
            warm_seating_required=g.warm_seating_required,
        )
        for g in guests
    ]
    reopt = solve_seating(
        SolverInput(
            guests=updated_guests,
            tables=tables,
            previous_assignments=initial.assignments,
            preferences=SolverPreferences(is_reoptimization=True),
        )
    )
    assert reopt.is_valid
    assert cancelled_id not in reopt.assignments
    assert reopt.metrics.assigned_guests == 7
    assert reopt.metrics.available_seats == 5
    assert reopt.metrics.guests_moved == 0


def test_locked_assignments_preserved() -> None:
    tables = _make_tables(3, cap=5, accessible_count=3, warm_count=3)
    guests = _make_guests(9, family_size=3)
    locked = {guests[0].guest_id: "T03", guests[1].guest_id: "T02"}
    res = solve_seating(
        SolverInput(guests=guests, tables=tables, locked_assignments=locked)
    )
    assert res.is_valid
    assert res.assignments[guests[0].guest_id] == "T03"
    assert res.assignments[guests[1].guest_id] == "T02"


def test_insufficient_capacity_reported() -> None:
    tables = _make_tables(1, cap=4)
    guests = _make_guests(6, family_size=3)
    res = solve_seating(SolverInput(guests=guests, tables=tables))
    assert not res.is_valid
    assert res.status == SolverOutcomeStatus.PRECHECK_FAILED
    assert any("Insufficient total seating capacity" in d for d in res.diagnostics)


def test_insufficient_wheelchair_capacity_reported() -> None:
    """Scenario E: Reduce accessible seating below mandatory wheelchair demand."""
    tables = _make_tables(3, cap=6, accessible_count=1, warm_count=2)  # 2 wc seats
    guests = [
        SolverGuest(
            guest_id=f"G{i}",
            full_name=f"WC Guest {i}",
            family_id="F1",
            family_name="Sharma",
            wheelchair_required=True,
        )
        for i in range(4)  # 4 wheelchair users > 2 seats
    ]
    res = solve_seating(SolverInput(guests=guests, tables=tables))
    assert not res.is_valid
    assert res.status == SolverOutcomeStatus.PRECHECK_FAILED
    assert any("Insufficient accessible seating capacity" in d for d in res.diagnostics)


def test_infeasible_conflict_clique() -> None:
    """3 guests who all conflict with each other cannot fit in only 2 tables."""
    tables = _make_tables(2, cap=5)
    guests = [
        SolverGuest(guest_id="G1", full_name="A", family_id="F1", family_name="F1"),
        SolverGuest(guest_id="G2", full_name="B", family_id="F2", family_name="F2"),
        SolverGuest(guest_id="G3", full_name="C", family_id="F3", family_name="F3"),
    ]
    rules = [
        SolverRule(rule_id="R1", rule_type=RuleType.KEEP_APART, guest_ids=["G1", "G2"], is_mandatory=True),
        SolverRule(rule_id="R2", rule_type=RuleType.KEEP_APART, guest_ids=["G2", "G3"], is_mandatory=True),
        SolverRule(rule_id="R3", rule_type=RuleType.KEEP_APART, guest_ids=["G1", "G3"], is_mandatory=True),
    ]
    res = solve_seating(SolverInput(guests=guests, tables=tables, rules=rules))
    assert not res.is_valid
    assert res.status == SolverOutcomeStatus.INFEASIBLE
    assert res.assignments == {}


def test_slider_weights_affect_objective() -> None:
    """Verify priority sliders meaningfully alter solver choices when trade-offs exist."""
    tables = [
        SolverTable("T1", "Warm 1", capacity=3, zone=TableZone.WARM),
        SolverTable("T2", "Regular 1", capacity=3, zone=TableZone.REGULAR),
    ]
    # Family F1 has 3 members (1 prefers warm, 2 regular)
    # Family F2 has 2 members who BOTH prefer warm
    # Warm table only holds 3! Either F1 splits or F2 doesn't get warm.
    guests = [
        SolverGuest("A1", "A1", "F1", "Fam1", warm_seating_preferred=True),
        SolverGuest("A2", "A2", "F1", "Fam1", warm_seating_preferred=False),
        SolverGuest("A3", "A3", "F1", "Fam1", warm_seating_preferred=False),
        SolverGuest("B1", "B1", "F2", "Fam2", warm_seating_preferred=True),
        SolverGuest("B2", "B2", "F2", "Fam2", warm_seating_preferred=True),
    ]

    # Case 1: Family grouping = 100, Warm preference = 0 -> Keep F1 together on T2, F2 on T1
    res_family = solve_seating(
        SolverInput(
            guests=guests,
            tables=tables,
            preferences=SolverPreferences(
                family_grouping_weight=100, warm_seating_weight=0, prefer_warm_for_seniors=False
            ),
        )
    )
    assert res_family.is_valid
    assert res_family.metrics.families_split == 0

    # Case 2: Family grouping = 0, Warm preference = 100 -> Maximize warm seats (A1, B1, B2 on T1)
    res_warm = solve_seating(
        SolverInput(
            guests=guests,
            tables=tables,
            preferences=SolverPreferences(
                family_grouping_weight=0, warm_seating_weight=100, prefer_warm_for_seniors=False
            ),
        )
    )
    assert res_warm.is_valid
    assert res_warm.metrics.warm_preferred_satisfied == 3
