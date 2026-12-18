"""Google OR-Tools CP-SAT seating optimization engine for ShaadiSync."""

from __future__ import annotations

import math
import time
from collections import defaultdict
from typing import Dict, List, Set, Tuple

from ortools.sat.python import cp_model

from .models import (
    AgeCategory,
    RuleType,
    SolverGuest,
    SolverInput,
    SolverMetrics,
    SolverOutcomeStatus,
    SolverResult,
    SolverTable,
    TableZone,
)
from .validator import (
    is_table_eligible_for_guest,
    run_preflight_checks,
    select_included_guests,
    validate_assignments,
)


def _matches_zone_preference(
    table: SolverTable,
    preferred_zone: str,
    near_stage_y_threshold: float,
) -> bool:
    pref = preferred_zone.strip().lower()
    if pref == "vip":
        return table.is_vip
    if pref in ("near_stage", "stage"):
        return table.position_y <= near_stage_y_threshold
    return table.zone.value == pref


def _build_greedy_warm_hints(
    included_guests: List[SolverGuest],
    tables: List[SolverTable],
    eligible_tables_for_guest: Dict[int, List[int]],
    mandatory_conflict_pairs: Set[Tuple[int, int]],
    locked_assignments: Dict[str, str],
) -> Dict[int, int]:
    """Generate a fast constraint-aware warm-start hint mapping guest_idx -> table_idx.

    Hints are strictly advisory for CP-SAT search acceleration; CP-SAT still
    enforces every mandatory constraint and optimizes the true objective.
    """
    table_idx_by_id = {t.table_id: i for i, t in enumerate(tables)}
    rem_cap = [t.capacity for t in tables]
    rem_wc = [t.effective_wheelchair_capacity for t in tables]
    table_guests: Dict[int, Set[int]] = defaultdict(set)
    hints: Dict[int, int] = {}

    conflict_adj: Dict[int, Set[int]] = defaultdict(set)
    for a, b in mandatory_conflict_pairs:
        conflict_adj[a].add(b)
        conflict_adj[b].add(a)

    # Place locked guests first
    for g_i, g in enumerate(included_guests):
        locked_tid = locked_assignments.get(g.guest_id)
        if locked_tid and locked_tid in table_idx_by_id:
            t_i = table_idx_by_id[locked_tid]
            hints[g_i] = t_i
            rem_cap[t_i] -= 1
            if g.wheelchair_required:
                rem_wc[t_i] -= 1
            table_guests[t_i].add(g_i)

    # Group remaining guests by family, prioritizing families with strict constraints
    families: Dict[str, List[int]] = defaultdict(list)
    for g_i, g in enumerate(included_guests):
        if g_i not in hints:
            families[g.family_id].append(g_i)

    def _fam_priority(fam_members: List[int]) -> Tuple[int, int, int]:
        has_wc = sum(1 for gi in fam_members if included_guests[gi].wheelchair_required)
        has_warm = sum(1 for gi in fam_members if included_guests[gi].warm_seating_required)
        return (-(has_wc * 10 + has_warm * 5), -len(fam_members), fam_members[0])

    for fam_members in sorted(families.values(), key=_fam_priority):
        # Try placing entire family on a single table first
        best_single_t: int | None = None
        best_score = -10**9
        for t_i, t in enumerate(tables):
            if rem_cap[t_i] < len(fam_members):
                continue
            wc_need = sum(1 for gi in fam_members if included_guests[gi].wheelchair_required)
            if rem_wc[t_i] < wc_need:
                continue
            if not all(t_i in eligible_tables_for_guest[gi] for gi in fam_members):
                continue
            if any(conflict_adj[gi] & table_guests[t_i] for gi in fam_members):
                continue
            # Also no intra-family conflict
            if any(gj in conflict_adj[gi] for gi in fam_members for gj in fam_members if gi < gj):
                continue

            warm_want = sum(
                1
                for gi in fam_members
                if included_guests[gi].warm_seating_preferred
                or included_guests[gi].age_category == AgeCategory.SENIOR
            )
            score = (
                (50 if t.zone == TableZone.WARM and warm_want > 0 else 0)
                - (20 if t.zone == TableZone.WARM and warm_want == 0 else 0)
                - (rem_cap[t_i] - len(fam_members))  # tight fit
            )
            if score > best_score:
                best_score = score
                best_single_t = t_i

        if best_single_t is not None:
            for gi in fam_members:
                hints[gi] = best_single_t
                rem_cap[best_single_t] -= 1
                if included_guests[gi].wheelchair_required:
                    rem_wc[best_single_t] -= 1
                table_guests[best_single_t].add(gi)
            continue

        # Fallback for families larger than table capacity or partially constrained:
        # greedily pack as many family members as possible onto each chosen table
        remaining_members = sorted(
            fam_members,
            key=lambda idx: len(eligible_tables_for_guest[idx]),
        )
        while remaining_members:
            # Score every table by how many remaining family members it can legally hold
            best_t: int | None = None
            best_batch: List[int] = []
            best_t_score = -10**9
            for t_i, t in enumerate(tables):
                if rem_cap[t_i] <= 0:
                    continue
                batch: List[int] = []
                wc_left = rem_wc[t_i]
                cap_left = rem_cap[t_i]
                for gi in remaining_members:
                    if cap_left <= 0:
                        break
                    g = included_guests[gi]
                    if t_i not in eligible_tables_for_guest[gi]:
                        continue
                    if g.wheelchair_required and wc_left <= 0:
                        continue
                    if conflict_adj[gi] & table_guests[t_i]:
                        continue
                    if any(other in conflict_adj[gi] for other in batch):
                        continue
                    batch.append(gi)
                    cap_left -= 1
                    if g.wheelchair_required:
                        wc_left -= 1
                if not batch:
                    continue
                warm_want = sum(
                    1
                    for gi in batch
                    if included_guests[gi].warm_seating_preferred
                    or included_guests[gi].age_category == AgeCategory.SENIOR
                )
                score = (
                    len(batch) * 100
                    + (30 if t.zone == TableZone.WARM and warm_want > 0 else 0)
                    - cap_left
                )
                if score > best_t_score:
                    best_t_score = score
                    best_t = t_i
                    best_batch = batch

            if best_t is None or not best_batch:
                break
            batch_set = set(best_batch)
            for gi in best_batch:
                hints[gi] = best_t
                rem_cap[best_t] -= 1
                if included_guests[gi].wheelchair_required:
                    rem_wc[best_t] -= 1
                table_guests[best_t].add(gi)
            remaining_members = [gi for gi in remaining_members if gi not in batch_set]

    return hints


def solve_seating(solver_input: SolverInput) -> SolverResult:
    """Solve the wedding seating assignment problem using OR-Tools CP-SAT."""
    start_time = time.perf_counter()

    # 1. Pre-flight feasibility checks (strictly proven checks only)
    preflight_errors = run_preflight_checks(solver_input)
    if preflight_errors:
        elapsed = time.perf_counter() - start_time
        return SolverResult(
            status=SolverOutcomeStatus.PRECHECK_FAILED,
            assignments={},
            computation_time_seconds=round(elapsed, 4),
            diagnostics=preflight_errors,
            metrics=SolverMetrics(
                total_guests_considered=len(select_included_guests(solver_input)),
                total_capacity=sum(max(0, t.capacity) for t in solver_input.tables),
            ),
            is_valid=False,
        )

    included_guests = select_included_guests(solver_input)
    tables = solver_input.tables
    prefs = solver_input.preferences

    if not included_guests:
        elapsed = time.perf_counter() - start_time
        _, metrics = validate_assignments(solver_input, {})
        return SolverResult(
            status=SolverOutcomeStatus.OPTIMAL,
            assignments={},
            objective_value=0.0,
            computation_time_seconds=round(elapsed, 4),
            diagnostics=["No confirmed guests require seating."],
            metrics=metrics,
            is_valid=True,
        )

    guest_idx: Dict[str, int] = {g.guest_id: idx for idx, g in enumerate(included_guests)}
    table_idx: Dict[str, int] = {t.table_id: idx for idx, t in enumerate(tables)}
    max_table_cap = max(t.capacity for t in tables)

    model = cp_model.CpModel()

    # 2. Create binary decision variables x[g, t] only for eligible (guest, table) pairs
    x: Dict[Tuple[int, int], cp_model.IntVar] = {}
    eligible_tables_for_guest: Dict[int, List[int]] = defaultdict(list)
    eligible_guests_for_table: Dict[int, List[int]] = defaultdict(list)

    for g_i, guest in enumerate(included_guests):
        locked_tid = solver_input.locked_assignments.get(guest.guest_id)
        for t_i, table in enumerate(tables):
            if locked_tid is not None and table.table_id != locked_tid:
                continue
            if not is_table_eligible_for_guest(guest, table):
                continue
            var = model.NewBoolVar(f"x_{g_i}_{t_i}")
            x[(g_i, t_i)] = var
            eligible_tables_for_guest[g_i].append(t_i)
            eligible_guests_for_table[t_i].append(g_i)

    # 3. Mandatory Constraints
    # 3a. Unique assignment: every included guest sits at exactly one table
    for g_i in range(len(included_guests)):
        t_indices = eligible_tables_for_guest[g_i]
        model.AddExactlyOne(x[(g_i, t_i)] for t_i in t_indices)

    # 3b. Table capacity & wheelchair capacity
    for t_i, table in enumerate(tables):
        g_indices = eligible_guests_for_table[t_i]
        if not g_indices:
            continue
        model.Add(sum(x[(g_i, t_i)] for g_i in g_indices) <= table.capacity)

        wc_indices = [g_i for g_i in g_indices if included_guests[g_i].wheelchair_required]
        if wc_indices:
            model.Add(
                sum(x[(g_i, t_i)] for g_i in wc_indices)
                <= table.effective_wheelchair_capacity
            )

    # 3c. Guest conflicts (keep_apart) & mandatory keep_together
    mandatory_conflict_pairs: Set[Tuple[int, int]] = set()
    soft_conflict_pairs: List[Tuple[int, int, int]] = []

    for rule in solver_input.rules:
        if rule.rule_type == RuleType.KEEP_APART:
            ids = [guest_idx[gid] for gid in rule.guest_ids if gid in guest_idx]
            for i in range(len(ids)):
                for j in range(i + 1, len(ids)):
                    a, b = (ids[i], ids[j]) if ids[i] < ids[j] else (ids[j], ids[i])
                    if rule.is_mandatory:
                        mandatory_conflict_pairs.add((a, b))
                    else:
                        soft_conflict_pairs.append((a, b, max(1, rule.priority)))

        elif rule.rule_type == RuleType.KEEP_TOGETHER and rule.is_mandatory:
            group_g_indices = [
                guest_idx[gid] for gid in rule.guest_ids if gid in guest_idx
            ]
            if not group_g_indices and rule.family_id:
                group_g_indices = [
                    g_i
                    for g_i, g in enumerate(included_guests)
                    if g.family_id == rule.family_id
                ]
            if len(group_g_indices) >= 2:
                anchor = group_g_indices[0]
                for other in group_g_indices[1:]:
                    for t_i in range(len(tables)):
                        v1 = x.get((anchor, t_i))
                        v2 = x.get((other, t_i))
                        if v1 is not None and v2 is not None:
                            model.Add(v1 == v2)
                        elif v1 is not None:
                            model.Add(v1 == 0)
                        elif v2 is not None:
                            model.Add(v2 == 0)

    for a, b in mandatory_conflict_pairs:
        common_tables = set(eligible_tables_for_guest[a]).intersection(
            eligible_tables_for_guest[b]
        )
        for t_i in common_tables:
            model.Add(x[(a, t_i)] + x[(b, t_i)] <= 1)

    # 4. Objective Function (linear weighted penalties)
    objective_terms: List[cp_model.LinearExpr] = []

    # Integer weights driven directly by preference sliders (0..100)
    w_family = max(0, int(prefs.family_grouping_weight)) * 12
    w_warm_explicit = max(0, int(prefs.warm_seating_weight)) * 8
    w_warm_senior = max(0, int(prefs.warm_seating_weight)) * 5
    w_cold_senior_extra = max(0, int(prefs.warm_seating_weight)) * 3
    w_move = max(0, int(prefs.minimize_changes_weight)) * (
        28 if prefs.is_reoptimization else 8
    )
    w_zone = max(0, int(prefs.prefer_zone_weight))

    # 4a. Family grouping: minimize tables occupied per family
    y_fam_vars: Dict[Tuple[str, int], cp_model.IntVar] = {}
    if w_family > 0:
        families: Dict[str, List[int]] = defaultdict(list)
        for g_i, guest in enumerate(included_guests):
            families[guest.family_id].append(g_i)

        for fam_id, members in families.items():
            if len(members) < 2:
                continue
            candidate_tables: Dict[int, List[int]] = defaultdict(list)
            for g_i in members:
                for t_i in eligible_tables_for_guest[g_i]:
                    candidate_tables[t_i].append(g_i)

            y_vars: List[cp_model.IntVar] = []
            for t_i, eligible_members in candidate_tables.items():
                y_ft = model.NewBoolVar(f"y_fam_{fam_id}_{t_i}")
                model.AddMaxEquality(y_ft, [x[(g_i, t_i)] for g_i in eligible_members])
                y_vars.append(y_ft)
                y_fam_vars[(fam_id, t_i)] = y_ft

            if y_vars:
                min_needed = math.ceil(len(members) / max_table_cap)
                if len(y_vars) >= min_needed:
                    model.Add(sum(y_vars) >= min_needed)
                # Penalize each table used beyond 1 (normalized by total term weight)
                objective_terms.append(w_family * sum(y_vars))

    # 4b. Optional keep_together rules (friends / custom groups)
    for r_idx, rule in enumerate(solver_input.rules):
        if rule.rule_type == RuleType.KEEP_TOGETHER and not rule.is_mandatory:
            group_g = [guest_idx[gid] for gid in rule.guest_ids if gid in guest_idx]
            if not group_g and rule.family_id:
                group_g = [
                    g_i
                    for g_i, g in enumerate(included_guests)
                    if g.family_id == rule.family_id
                ]
            if len(group_g) < 2:
                continue
            w_grp = max(1, (rule.priority * max(20, prefs.family_grouping_weight)) // 10)
            cand_tables: Dict[int, List[int]] = defaultdict(list)
            for g_i in group_g:
                for t_i in eligible_tables_for_guest[g_i]:
                    cand_tables[t_i].append(g_i)
            grp_y: List[cp_model.IntVar] = []
            for t_i, el_m in cand_tables.items():
                yv = model.NewBoolVar(f"y_grp_{r_idx}_{t_i}")
                model.AddMaxEquality(yv, [x[(g_i, t_i)] for g_i in el_m])
                grp_y.append(yv)
            if grp_y:
                objective_terms.append(w_grp * sum(grp_y))

    # 4c. Soft keep_apart rules
    for idx_sc, (a, b, prio) in enumerate(soft_conflict_pairs):
        common_tables = set(eligible_tables_for_guest[a]).intersection(
            eligible_tables_for_guest[b]
        )
        w_sc = prio * 10
        for t_i in common_tables:
            both = model.NewBoolVar(f"sc_{idx_sc}_{t_i}")
            model.Add(x[(a, t_i)] + x[(b, t_i)] - 1 <= both)
            objective_terms.append(w_sc * both)

    # 4d. Warm seating preferences & preferred zones
    for g_i, guest in enumerate(included_guests):
        for t_i in eligible_tables_for_guest[g_i]:
            table = tables[t_i]
            penalty = 0

            if not guest.warm_seating_required:
                if guest.warm_seating_preferred and table.zone != TableZone.WARM:
                    penalty += w_warm_explicit
                elif (
                    prefs.prefer_warm_for_seniors
                    and guest.age_category == AgeCategory.SENIOR
                    and table.zone != TableZone.WARM
                ):
                    penalty += w_warm_senior
                    if table.zone == TableZone.COLD:
                        penalty += w_cold_senior_extra

            if guest.preferred_zone and w_zone > 0:
                if not _matches_zone_preference(
                    table, guest.preferred_zone, prefs.near_stage_y_threshold
                ):
                    penalty += w_zone

            if penalty > 0:
                objective_terms.append(penalty * x[(g_i, t_i)])

    # 4e. Optional near-stage / zone rules
    for rule in solver_input.rules:
        if rule.is_mandatory:
            continue
        if rule.rule_type in (RuleType.PREFER_NEAR_STAGE, RuleType.PREFER_ZONE):
            target_zone = (
                "near_stage"
                if rule.rule_type == RuleType.PREFER_NEAR_STAGE
                else (rule.target_zone or "warm")
            )
            group_g = [guest_idx[gid] for gid in rule.guest_ids if gid in guest_idx]
            if not group_g and rule.family_id:
                group_g = [
                    g_i
                    for g_i, g in enumerate(included_guests)
                    if g.family_id == rule.family_id
                ]
            w_rule = max(1, rule.priority * 3)
            for g_i in group_g:
                for t_i in eligible_tables_for_guest[g_i]:
                    if not _matches_zone_preference(
                        tables[t_i], target_zone, prefs.near_stage_y_threshold
                    ):
                        objective_terms.append(w_rule * x[(g_i, t_i)])

    # 4f. Minimize changes to existing assignments & warm-start hints
    hint_map: Dict[int, int] = {}
    if solver_input.previous_assignments:
        for g_i, guest in enumerate(included_guests):
            prev_tid = solver_input.previous_assignments.get(guest.guest_id)
            if not prev_tid or prev_tid not in table_idx:
                continue
            prev_t_i = table_idx[prev_tid]
            var = x.get((g_i, prev_t_i))
            if var is not None:
                model.AddHint(var, 1)
                hint_map[g_i] = prev_t_i
                if (
                    guest.guest_id not in solver_input.locked_assignments
                    and w_move > 0
                ):
                    objective_terms.append(w_move * (1 - var))
    else:
        greedy_hints = _build_greedy_warm_hints(
            included_guests=included_guests,
            tables=tables,
            eligible_tables_for_guest=eligible_tables_for_guest,
            mandatory_conflict_pairs=mandatory_conflict_pairs,
            locked_assignments=solver_input.locked_assignments,
        )
        for g_i, t_i in greedy_hints.items():
            var = x.get((g_i, t_i))
            if var is not None:
                model.AddHint(var, 1)
                hint_map[g_i] = t_i

    if y_fam_vars and hint_map:
        hinted_fam_tables: Set[Tuple[str, int]] = {
            (included_guests[g_i].family_id, t_i)
            for g_i, t_i in hint_map.items()
        }
        for key, y_var in y_fam_vars.items():
            model.AddHint(y_var, 1 if key in hinted_fam_tables else 0)

    if objective_terms:
        model.Minimize(sum(objective_terms))

    # 5. Configure and run CP-SAT solver
    build_elapsed = time.perf_counter() - start_time
    remaining_budget = max(0.5, float(prefs.time_limit_seconds) - build_elapsed - 0.5)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = remaining_budget
    solver.parameters.num_search_workers = max(1, int(prefs.num_workers))
    solver.parameters.relative_gap_limit = 0.05

    raw_status = solver.Solve(model)
    elapsed = time.perf_counter() - start_time

    status_map = {
        cp_model.OPTIMAL: SolverOutcomeStatus.OPTIMAL,
        cp_model.FEASIBLE: SolverOutcomeStatus.FEASIBLE,
        cp_model.INFEASIBLE: SolverOutcomeStatus.INFEASIBLE,
        cp_model.UNKNOWN: SolverOutcomeStatus.UNKNOWN,
        cp_model.MODEL_INVALID: SolverOutcomeStatus.MODEL_INVALID,
    }
    outcome_status = status_map.get(raw_status, SolverOutcomeStatus.UNKNOWN)

    if outcome_status not in (
        SolverOutcomeStatus.OPTIMAL,
        SolverOutcomeStatus.FEASIBLE,
    ):
        if outcome_status == SolverOutcomeStatus.INFEASIBLE:
            diag = [
                "The solver mathematically proved no feasible seating arrangement exists "
                "under the current mandatory constraints, capacity, and locked assignments."
            ]
        elif outcome_status == SolverOutcomeStatus.UNKNOWN:
            diag = [
                f"Solver timed out after {prefs.time_limit_seconds:.1f}s without finding a "
                "feasible solution. Try increasing the time limit or relaxing conflicting rules."
            ]
        else:
            diag = [f"Solver ended with status {outcome_status.value}."]

        return SolverResult(
            status=outcome_status,
            assignments={},
            computation_time_seconds=round(elapsed, 4),
            diagnostics=diag,
            metrics=SolverMetrics(
                total_guests_considered=len(included_guests),
                total_capacity=sum(max(0, t.capacity) for t in tables),
            ),
            is_valid=False,
        )

    # 6. Extract assignments
    assignments: Dict[str, str] = {}
    for g_i, guest in enumerate(included_guests):
        for t_i in eligible_tables_for_guest[g_i]:
            if solver.Value(x[(g_i, t_i)]) == 1:
                assignments[guest.guest_id] = tables[t_i].table_id
                break

    # 7. Independently verify every mandatory constraint
    validation_errors, metrics = validate_assignments(solver_input, assignments)
    is_valid = len(validation_errors) == 0

    diagnostics: List[str] = []
    if outcome_status == SolverOutcomeStatus.OPTIMAL:
        diagnostics.append(
            f"Proven optimal seating arrangement found in {elapsed:.2f}s."
        )
    else:
        diagnostics.append(
            f"Valid feasible seating arrangement found in {elapsed:.2f}s (time limit reached before proving global optimality)."
        )

    if validation_errors:
        diagnostics.extend(validation_errors)

    return SolverResult(
        status=outcome_status,
        assignments=assignments if is_valid else {},
        objective_value=float(solver.ObjectiveValue()) if objective_terms else 0.0,
        computation_time_seconds=round(elapsed, 4),
        diagnostics=diagnostics,
        metrics=metrics,
        validation_errors=validation_errors,
        is_valid=is_valid,
    )
