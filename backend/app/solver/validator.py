"""Independent pre-flight feasibility checker and post-solve plan validator."""

from __future__ import annotations

from collections import defaultdict
from typing import Dict, List, Set, Tuple

from .models import (
    AgeCategory,
    RSVPStatus,
    RuleType,
    SolverGuest,
    SolverInput,
    SolverMetrics,
    SolverTable,
    TableZone,
)


def select_included_guests(solver_input: SolverInput) -> List[SolverGuest]:
    """Return guests eligible for seating assignment."""
    allowed = {RSVPStatus.CONFIRMED}
    if solver_input.preferences.include_pending_guests:
        allowed.add(RSVPStatus.PENDING)
    return [g for g in solver_input.guests if g.rsvp_status in allowed]


def is_table_eligible_for_guest(guest: SolverGuest, table: SolverTable) -> bool:
    """Check whether a table satisfies a guest's mandatory hardware/zone traits."""
    if table.capacity <= 0:
        return False
    if guest.wheelchair_required and table.effective_wheelchair_capacity <= 0:
        return False
    if guest.warm_seating_required and table.zone != TableZone.WARM:
        return False
    return True


def run_preflight_checks(solver_input: SolverInput) -> List[str]:
    """Detect proven mathematical infeasibilities before invoking CP-SAT.

    Only emits diagnostics that are strictly proven by counting or direct
    contradictions—never speculates about unverified causes.
    """
    errors: List[str] = []
    included = select_included_guests(solver_input)
    included_by_id: Dict[str, SolverGuest] = {g.guest_id: g for g in included}
    tables_by_id: Dict[str, SolverTable] = {t.table_id: t for t in solver_input.tables}

    if not solver_input.tables:
        errors.append("No tables are configured in the venue layout.")
        return errors

    total_cap = sum(max(0, t.capacity) for t in solver_input.tables)
    if len(included) > total_cap:
        errors.append(
            f"Insufficient total seating capacity: {len(included)} guests require seats, "
            f"but venue only provides {total_cap} seats."
        )

    wheelchair_guests = [g for g in included if g.wheelchair_required]
    total_wc_cap = sum(t.effective_wheelchair_capacity for t in solver_input.tables)
    if len(wheelchair_guests) > total_wc_cap:
        errors.append(
            f"Insufficient accessible seating capacity: {len(wheelchair_guests)} wheelchair users "
            f"require accessible seats, but only {total_wc_cap} accessible wheelchair seats are configured."
        )

    warm_required_guests = [g for g in included if g.warm_seating_required]
    total_warm_cap = sum(
        max(0, t.capacity) for t in solver_input.tables if t.zone == TableZone.WARM
    )
    if len(warm_required_guests) > total_warm_cap:
        errors.append(
            f"Insufficient warm seating capacity: {len(warm_required_guests)} guests have mandatory "
            f"warm seating requirements, but warm tables only provide {total_warm_cap} seats."
        )

    both_wc_warm = [
        g for g in included if g.wheelchair_required and g.warm_seating_required
    ]
    both_wc_warm_cap = sum(
        t.effective_wheelchair_capacity
        for t in solver_input.tables
        if t.zone == TableZone.WARM
    )
    if len(both_wc_warm) > both_wc_warm_cap:
        errors.append(
            f"Insufficient warm accessible seating capacity: {len(both_wc_warm)} guests require both "
            f"wheelchair access and warm seating, but warm accessible tables only offer "
            f"{both_wc_warm_cap} wheelchair seats."
        )

    # Per-guest eligible table check
    for g in included:
        eligible = [t for t in solver_input.tables if is_table_eligible_for_guest(g, t)]
        if not eligible:
            errors.append(
                f"Guest '{g.full_name}' ({g.guest_id}) has no eligible table matching their "
                f"mandatory accessibility/warm requirements."
            )

    # Locked assignment checks
    locked_per_table: Dict[str, List[SolverGuest]] = defaultdict(list)
    for guest_id, table_id in solver_input.locked_assignments.items():
        if guest_id not in included_by_id:
            continue
        guest = included_by_id[guest_id]
        if table_id not in tables_by_id:
            errors.append(
                f"Contradictory locked assignment: guest '{guest.full_name}' is locked to unknown table '{table_id}'."
            )
            continue
        table = tables_by_id[table_id]
        if not is_table_eligible_for_guest(guest, table):
            errors.append(
                f"Contradictory locked assignment: guest '{guest.full_name}' cannot sit at locked "
                f"table '{table.table_name}' due to mandatory accessibility or warm seating constraints."
            )
        locked_per_table[table_id].append(guest)

    for table_id, locked_guests in locked_per_table.items():
        table = tables_by_id[table_id]
        if len(locked_guests) > table.capacity:
            errors.append(
                f"Contradictory locked assignments: {len(locked_guests)} guests are locked to "
                f"'{table.table_name}', exceeding its capacity of {table.capacity}."
            )
        wc_locked = sum(1 for g in locked_guests if g.wheelchair_required)
        if wc_locked > table.effective_wheelchair_capacity:
            errors.append(
                f"Contradictory locked assignments: {wc_locked} wheelchair users are locked to "
                f"'{table.table_name}', exceeding its wheelchair capacity of {table.effective_wheelchair_capacity}."
            )

    # Mandatory keep_apart conflict checks on locked assignments & self-conflicts
    conflict_pairs: Set[Tuple[str, str]] = set()
    for rule in solver_input.rules:
        if rule.rule_type == RuleType.KEEP_APART and rule.is_mandatory:
            ids = [gid for gid in rule.guest_ids if gid in included_by_id]
            for i in range(len(ids)):
                for j in range(i + 1, len(ids)):
                    a, b = sorted((ids[i], ids[j]))
                    conflict_pairs.add((a, b))

    for table_id, locked_guests in locked_per_table.items():
        table = tables_by_id[table_id]
        for i in range(len(locked_guests)):
            for j in range(i + 1, len(locked_guests)):
                a, b = sorted((locked_guests[i].guest_id, locked_guests[j].guest_id))
                if (a, b) in conflict_pairs:
                    errors.append(
                        f"Conflicting mandatory requirements: locked guests '{locked_guests[i].full_name}' "
                        f"and '{locked_guests[j].full_name}' are both locked to '{table.table_name}' "
                        f"despite a mandatory keep-apart rule."
                    )

    # Mandatory keep_together contradiction checks
    max_table_cap = max((t.capacity for t in solver_input.tables), default=0)
    for rule in solver_input.rules:
        if rule.rule_type == RuleType.KEEP_TOGETHER and rule.is_mandatory:
            group_ids = [gid for gid in rule.guest_ids if gid in included_by_id]
            if not group_ids and rule.family_id:
                group_ids = [
                    g.guest_id for g in included if g.family_id == rule.family_id
                ]
            if len(group_ids) > max_table_cap:
                errors.append(
                    f"Conflicting mandatory requirements: mandatory keep-together rule '{rule.rule_id}' "
                    f"has {len(group_ids)} guests, exceeding largest table capacity ({max_table_cap})."
                )
            for i in range(len(group_ids)):
                for j in range(i + 1, len(group_ids)):
                    a, b = sorted((group_ids[i], group_ids[j]))
                    if (a, b) in conflict_pairs:
                        errors.append(
                            f"Conflicting mandatory requirements: guests '{included_by_id[a].full_name}' "
                            f"and '{included_by_id[b].full_name}' are in both a mandatory keep-together "
                            f"rule and a mandatory keep-apart rule."
                        )

    return errors


def validate_assignments(
    solver_input: SolverInput,
    assignments: Dict[str, str],
) -> Tuple[List[str], SolverMetrics]:
    """Independently verify all mandatory constraints and compute rich metrics."""
    errors: List[str] = []
    included = select_included_guests(solver_input)
    included_by_id = {g.guest_id: g for g in included}
    all_guests_by_id = {g.guest_id: g for g in solver_input.guests}
    tables_by_id = {t.table_id: t for t in solver_input.tables}

    # 1. Every included guest assigned to exactly one valid table; no excluded guest assigned
    for guest in included:
        tid = assignments.get(guest.guest_id)
        if not tid:
            errors.append(f"Confirmed guest '{guest.full_name}' ({guest.guest_id}) is unassigned.")
        elif tid not in tables_by_id:
            errors.append(f"Guest '{guest.full_name}' assigned to unknown table '{tid}'.")

    for gid in assignments:
        if gid not in all_guests_by_id:
            errors.append(f"Unknown guest ID '{gid}' present in assignments.")
        elif gid not in included_by_id:
            g = all_guests_by_id[gid]
            errors.append(
                f"Excluded guest '{g.full_name}' (RSVP={g.rsvp_status.value}) must not be assigned a seat."
            )

    # 2. Table capacity, wheelchair accessibility, wheelchair capacity, warm seating
    table_occupants: Dict[str, List[SolverGuest]] = defaultdict(list)
    for gid, tid in assignments.items():
        if gid in included_by_id and tid in tables_by_id:
            table_occupants[tid].append(included_by_id[gid])

    wheelchair_satisfied = 0
    wheelchair_total = sum(1 for g in included if g.wheelchair_required)
    warm_req_satisfied = 0
    warm_req_total = sum(1 for g in included if g.warm_seating_required)

    for tid, guests_at_table in table_occupants.items():
        table = tables_by_id[tid]
        if len(guests_at_table) > table.capacity:
            errors.append(
                f"Table '{table.table_name}' exceeds capacity ({len(guests_at_table)}/{table.capacity})."
            )
        wc_here = [g for g in guests_at_table if g.wheelchair_required]
        if wc_here and not table.is_accessible:
            errors.append(
                f"Table '{table.table_name}' is not wheelchair-accessible but has {len(wc_here)} wheelchair users."
            )
        elif len(wc_here) > table.effective_wheelchair_capacity:
            errors.append(
                f"Table '{table.table_name}' exceeds wheelchair capacity ({len(wc_here)}/{table.effective_wheelchair_capacity})."
            )
        else:
            wheelchair_satisfied += len(wc_here)

        for g in guests_at_table:
            if g.warm_seating_required:
                if table.zone != TableZone.WARM:
                    errors.append(
                        f"Guest '{g.full_name}' requires warm seating but is placed at '{table.table_name}' ({table.zone.value})."
                    )
                else:
                    warm_req_satisfied += 1

    # 3. Conflicts
    conflicts_violated = 0
    for rule in solver_input.rules:
        if rule.rule_type == RuleType.KEEP_APART and rule.is_mandatory:
            ids = [gid for gid in rule.guest_ids if gid in assignments]
            for i in range(len(ids)):
                for j in range(i + 1, len(ids)):
                    if assignments[ids[i]] == assignments[ids[j]]:
                        conflicts_violated += 1
                        g1 = all_guests_by_id.get(ids[i])
                        g2 = all_guests_by_id.get(ids[j])
                        n1 = g1.full_name if g1 else ids[i]
                        n2 = g2.full_name if g2 else ids[j]
                        errors.append(
                            f"Conflict rule '{rule.rule_id}' violated: '{n1}' and '{n2}' share table '{assignments[ids[i]]}'."
                        )

    # 4. Mandatory keep_together
    for rule in solver_input.rules:
        if rule.rule_type == RuleType.KEEP_TOGETHER and rule.is_mandatory:
            group_ids = [gid for gid in rule.guest_ids if gid in included_by_id]
            if not group_ids and rule.family_id:
                group_ids = [g.guest_id for g in included if g.family_id == rule.family_id]
            assigned_tables = {assignments.get(gid) for gid in group_ids if gid in assignments}
            if len(assigned_tables) > 1:
                errors.append(
                    f"Mandatory keep-together rule '{rule.rule_id}' violated across {len(assigned_tables)} tables."
                )

    # 5. Locked assignments
    locked_violated = 0
    for gid, locked_tid in solver_input.locked_assignments.items():
        if gid in included_by_id:
            if assignments.get(gid) != locked_tid:
                locked_violated += 1
                g = included_by_id[gid]
                errors.append(
                    f"Locked assignment violated for '{g.full_name}': expected '{locked_tid}', got '{assignments.get(gid)}'."
                )

    # 6. Soft metrics
    family_tables: Dict[str, Set[str]] = defaultdict(set)
    for g in included:
        if g.guest_id in assignments:
            family_tables[g.family_id].add(assignments[g.guest_id])

    families_total = len(family_tables)
    families_kept_together = sum(1 for tids in family_tables.values() if len(tids) <= 1)
    families_split = families_total - families_kept_together
    family_extra_tables = sum(max(0, len(tids) - 1) for tids in family_tables.values())

    warm_pref_guests = [
        g
        for g in included
        if g.warm_seating_preferred
        or (
            solver_input.preferences.prefer_warm_for_seniors
            and g.age_category == AgeCategory.SENIOR
        )
    ]
    warm_pref_satisfied = sum(
        1
        for g in warm_pref_guests
        if g.guest_id in assignments
        and assignments[g.guest_id] in tables_by_id
        and tables_by_id[assignments[g.guest_id]].zone == TableZone.WARM
    )

    guests_moved = 0
    tables_affected_set: Set[str] = set()
    for gid, prev_tid in solver_input.previous_assignments.items():
        if gid in included_by_id and gid in assignments:
            new_tid = assignments[gid]
            if new_tid != prev_tid:
                guests_moved += 1
                tables_affected_set.add(prev_tid)
                tables_affected_set.add(new_tid)
    # Also count tables receiving newly confirmed guests
    for gid, new_tid in assignments.items():
        if gid in included_by_id and gid not in solver_input.previous_assignments:
            tables_affected_set.add(new_tid)

    total_cap = sum(max(0, t.capacity) for t in solver_input.tables)
    assigned_count = sum(1 for g in included if g.guest_id in assignments)

    metrics = SolverMetrics(
        total_guests_considered=len(included),
        assigned_guests=assigned_count,
        unassigned_guests=len(included) - assigned_count,
        total_capacity=total_cap,
        available_seats=max(0, total_cap - assigned_count),
        families_total=families_total,
        families_kept_together=families_kept_together,
        families_split=families_split,
        family_extra_tables=family_extra_tables,
        warm_required_satisfied=warm_req_satisfied,
        warm_required_total=warm_req_total,
        warm_preferred_satisfied=warm_pref_satisfied,
        warm_preferred_total=len(warm_pref_guests),
        wheelchair_satisfied=wheelchair_satisfied,
        wheelchair_total=wheelchair_total,
        conflicts_violated=conflicts_violated,
        locked_violated=locked_violated,
        guests_moved=guests_moved,
        tables_affected=len(tables_affected_set),
        mandatory_violations=len(errors),
    )
    return errors, metrics
