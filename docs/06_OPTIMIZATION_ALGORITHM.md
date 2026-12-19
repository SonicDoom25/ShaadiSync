# Part 7 — Seating Optimization Algorithm

The core technical engine of **ShaadiSync** is a deterministic **constraint optimization solver** located in [`backend/app/solver/`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/engine.py). Unlike LLM prompts or random shuffling, it proves constraints mathematically and finds measurable, repeatable solutions.

---

## 7.1 Algorithm Identification

ShaadiSync uses **Google OR-Tools CP-SAT** (**Constraint Programming — Satisfiability**), specifically `ortools.sat.python.cp_model.CpModel` and `CpSolver` ([`engine.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/engine.py#L196-L576)).

- **Not random, not heuristic-only, not an LLM:** Every mandatory rule is compiled into strict boolean linear inequalities before search starts.
- **Warm-start greedy hints:** To help CP-SAT scale smoothly to **400 guests across 42 tables**, [`_build_greedy_warm_hints()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/engine.py#L44-L193) builds an initial family-ordered greedy assignment (`AddHint`) before CP-SAT explores improvements.
- **Advantages:** Guarantees hard constraints are never violated; separates *proven infeasibility* (`INFEASIBLE`) from *time limit reached* (`UNKNOWN`); naturally supports multi-criteria tradeoffs (family grouping vs. warm seating vs. minimizing disruption).
- **Limitations:** NP-hard integer problems can hit the 30-second budget on tightly packed 100–400 guest instances, returning `FEASIBLE` (valid & optimized so far within 5% relative gap or time limit) rather than proving `OPTIMAL`.

---

## 7.2 Algorithm Inputs

The solver takes a pure dataclass [`SolverInput`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/models.py#L106-L114), built by [`build_solver_input()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/optimization_service.py#L40-L120) from SQLite or DynamoDB:

```json
{
  "guests": [
    {"guest_id": "G1", "full_name": "Dadi Kamla", "family_id": "F1", "age_category": "senior", "rsvp_status": "confirmed", "wheelchair_required": false, "warm_seating_required": true},
    {"guest_id": "G2", "full_name": "Nana Mohan", "family_id": "F1", "age_category": "senior", "rsvp_status": "confirmed", "wheelchair_required": true, "warm_seating_required": false}
  ],
  "tables": [
    {"table_id": "T1", "table_name": "Table 1", "capacity": 4, "zone": "warm", "is_accessible": true, "wheelchair_capacity": 1, "position_y": 180.0},
    {"table_id": "T2", "table_name": "Table 2", "capacity": 4, "zone": "regular", "is_accessible": false, "wheelchair_capacity": 0, "position_y": 320.0}
  ],
  "rules": [
    {"rule_id": "R1", "rule_type": "keep_apart", "guest_ids": ["G3", "G6"], "is_mandatory": true}
  ],
  "locked_assignments": {"G1": "T1"},
  "previous_assignments": {"G1": "T1", "G3": "T2"},
  "preferences": {"family_grouping_weight": 80, "warm_seating_weight": 75, "minimize_changes_weight": 85, "time_limit_seconds": 30.0}
}
```

---

## 7.3 Mandatory Constraints

All 8 hard rules are enforced by **pre-filtering decision variables** `x[(g_i, t_i)]` and adding strict CP-SAT equations in [`solve_seating()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/engine.py#L244-L320):

| # | Constraint | Representation & Solver Logic | Behavior When Unsatisfiable |
| --- | --- | --- | --- |
| 1 | **RSVP Eligibility** | `select_included_guests()` (`validator.py` L20) keeps `confirmed` guests (plus `pending` only if `include_pending_guests=True`; `declined` never seated). | N/A (`0` guests -> instant `OPTIMAL`) |
| 2 | **Wheelchair Accessibility** | Variables `x[(g_i, t_i)]` are **not created** if `guest.wheelchair_required and not table.is_accessible` (`is_table_eligible_for_guest()`). | Caught in `run_preflight_checks()` or `INFEASIBLE` |
| 3 | **Mandatory Warm Seating** | Variables `x[(g_i, t_i)]` are **not created** if `guest.warm_seating_required and table.zone != WARM`. | Caught in `run_preflight_checks()` (`Insufficient warm seating capacity`) |
| 4 | **Locked Assignments** | If `guest_id in locked_assignments`, variables are created **only** for `table_id == locked_tid` (`engine.py` L245–248). | Caught in `run_preflight_checks()` if lock breaks eligibility/capacity |
| 5 | **One Table Per Guest** | `model.AddExactlyOne(x[(g_i, t_i)] for t_i in t_indices)` (`engine.py` L260). | `INFEASIBLE` |
| 6 | **Maximum Table Capacity** | `model.Add(sum(x[(g_i, t_i)] for g_i in g_indices) <= table.capacity)` (`engine.py` L267). | Preflight `Insufficient total seating capacity` |
| 7 | **Wheelchair Capacity** | `model.Add(sum(x[(g_i, t_i)] for g_i in wc_indices) <= table.effective_wheelchair_capacity)` (`engine.py` L271–274). | Preflight `Insufficient accessible seating capacity` |
| 8 | **Mandatory Conflicts (`keep_apart`)** | `model.Add(x[(a, t_i)] + x[(b, t_i)] <= 1)` for every shared eligible table (`engine.py` L314–319). *(Mandatory `keep_together` also enforces `x[(anchor, t)] == x[(other, t)]`, L291–312.)* | Solver proves `INFEASIBLE` (e.g., 3 mutually conflicting guests with 2 tables) |

**Exact code snippet** ([`engine.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/engine.py#L258-L275)):
```python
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
```

> **Gap to note:** While the database and venue designer track `table.companion_capacity` and `guest.companion_of_guest_id`, neither `engine.py` nor `validator.py` currently reads companion fields. Companion seating can be approximated using a `keep_together` rule.

---

## 7.4 Optional Preferences (Linear Penalty Objective)

Preferences do **not** block a valid plan; instead, each violation adds an integer cost driven directly by the UI sliders (`0`–`100`) in [`engine.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/engine.py#L325-L456):

| Preference | How It Is Modeled | Weight Formula |
| --- | --- | --- |
| **Keep Families Together** | Boolean indicator `y_ft` (`model.AddMaxEquality(y_ft, members_at_t)`) equals `1` if family `f` uses table `t`. Minimizes `sum(y_vars)` so large families split cleanly only when needed. | `w_family = family_grouping_weight * 12` |
| **Warm Seating Preferences & Seniors** | Assigns per-guest-table penalty if `warm_seating_preferred` sits outside `warm`, or if a `senior` (`prefer_warm_for_seniors=True`) sits outside `warm` (plus extra penalty in `cold` draught zones). | `w_warm_explicit = warm_seating_weight * 8`; `w_warm_senior = warm_seating_weight * 5`; `w_cold_senior_extra = warm_seating_weight * 3` |
| **Preferred Zones / Near Stage** | Penalizes tables failing `_matches_zone_preference()` (`"near_stage"` checks `table.position_y <= 280.0`, `"vip"` checks `is_vip`, or matches `zone`). | `w_zone = prefer_zone_weight` (default `40`), plus optional `prefer_near_stage`/`prefer_zone` rules scaled by `rule.priority` |
| **Optional Keep Together (Friends)** | Same `AddMaxEquality` table-count penalty across `rule.guest_ids`. | `w_grp = max(1, (rule.priority * max(20, family_grouping_weight)) // 10)` |
| **Soft Keep Apart** | Auxiliary boolean `both >= x[a,t] + x[b,t] - 1`. | `w_sc = rule.priority * 10` |
| **Minimize Existing Guest Moves** | Adds penalty `w_move` for every eligible table `t_i != prev_tid` when `guest` was seated in `previous_assignments`. | `w_move = minimize_changes_weight * (28 if is_reoptimization else 8)` |

---

## 7.5 Step-by-Step Walkthrough (10-Guest, 3-Table Example)

Suppose we have **10 confirmed guests** across 3 families and **3 tables** (capacity 4 each = 12 total seats):

1. **Tables:** `T1` (`warm`, accessible, `wc_cap=1`, `cap=4`), `T2` (`regular`, `cap=4`), `T3` (`cold`, `cap=4`).
2. **Guests:**
   - Family `F1` (4 guests): `G1` (Senior, `warm_required`), `G2` (Wheelchair), `G3` (`adult`), `G4` (`adult`).
   - Family `F2` (4 guests): `G5`, `G6`, `G7`, `G8` (`adults`).
   - Family `F3` (2 guests): `G9` (Senior, `warm_preferred`), `G10` (`adult`).
3. **Rule:** `keep_apart(G3, G8)` mandatory.
4. **Eligible Tables per Guest:**
   - `G1` -> `{T1}` only (mandatory warm).
   - `G2` -> `{T1}` only (only accessible table).
   - `G3..G10` -> `{T1, T2, T3}`.
5. **Candidate Evaluation:**
   - Putting all of `F1` (`G1, G2, G3, G4`) at `T1` uses 4/4 seats (`T1` full, `wc=1 <= 1`, `warm` satisfied, `F1` uses only **1 table**).
   - `F2` (`G5..G8`) cannot fit at `T1` (full), so placing all 4 at `T2` keeps `F2` intact on 1 table (`T2` full) and keeps `G8` away from `G3` at `T1`.
   - `F3` (`G9, G10`) takes `T3`. Even though `G9` prefers warm, `T1` has no remaining capacity, so the solver pays the soft penalty `w_warm_senior` rather than failing.
6. **Validation & Persistence:** `validate_assignments()` confirms 0 constraint violations, saves the plan as `draft`, and displays `assigned_guests = 10/10`, `families_kept_together = 3/3`.

---

## 7.6 Mathematical Formulation

In plain terms, **for every allowed guest–table pair, the solver flips a binary Yes/No switch (`1` or `0`)** so every person gets 1 chair, no table overflows, and total weighted unhappiness is as small as possible.

Let $G$ be included guests, $T$ be tables, and $E(g) \subseteq T$ be tables satisfying guest $g$'s accessibility, mandatory warmth, and lock rules.

- **Decision Variables:**
  $$x_{g,t} \in \{0, 1\} \quad \forall g \in G,\; t \in E(g)$$
  $$y_{f,t} \in \{0, 1\} \quad (\text{1 if family } f \text{ uses table } t)$$
- **Hard Constraints:**
  $$\sum_{t \in E(g)} x_{g,t} = 1 \quad \forall g \in G \qquad \text{(unique assignment)}$$
  $$\sum_{g:\, t \in E(g)} x_{g,t} \le C_t \quad \forall t \in T \qquad \text{(table capacity)}$$
  $$\sum_{\substack{g:\, w_g=1 \\ t \in E(g)}} x_{g,t} \le W_t \quad \forall t \in T \qquad \text{(wheelchair capacity)}$$
  $$x_{a,t} + x_{b,t} \le 1 \quad \forall (a,b) \in \text{Conflicts},\; t \in E(a) \cap E(b)$$
  $$y_{f,t} = \max_{g \in F_f,\, t \in E(g)} x_{g,t} \qquad \text{(implemented via } \texttt{AddMaxEquality}\text{)}$$
- **Objective Function:**
  $$\min \left( w_{\text{fam}} \sum_{f,t} y_{f,t} \;+\; \sum_{g,t} p_{g,t}\, x_{g,t} \;+\; w_{\text{move}} \sum_{\substack{g \in \text{prev} \\ t \neq \text{prev}(g)}} x_{g,t} \;+\; \text{rule penalties} \right)$$
- **Solver Configuration** ([`engine.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/engine.py#L494-L499)):
  - `max_time_in_seconds = max(0.5, time_limit_seconds - build_elapsed - 0.5)` (default `30.0s` budget)
  - `num_search_workers = 4` parallel CP-SAT workers
  - `relative_gap_limit = 0.05` (stops early if proven within 5% of lower bound)

---

## 7.7 Last-Minute RSVP Reoptimization

When a new family confirms (e.g., pending Family `F45` of 4 guests confirms in [`test_last_minute_rsvp_minimizes_disruption`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/tests/test_solver.py)), ShaadiSync **does genuine minimum-disruption optimization** rather than blindly reshuffling everyone:

1. **Snapshot Existing Assignments:** `build_solver_input()` pulls `previous_assignments` from `weddings.current_plan_id`.
2. **Identify Locks & Moves:** Guests with `is_locked = True` are fixed strictly (`x[g, prev] = 1`). All other previously seated guests remain movable if absolutely necessary, **but** any assignment to `t != prev(g)` adds `w_move = minimize_changes_weight * 28` (default `85 * 28 = 2,380` per moved guest—more than `2x` a family-split penalty of `960`).
3. **Seat New Arrivals:** Newly confirmed guests are not in `previous_assignments`, so placing them at open seats adds `0` move penalty.
4. **Before-and-After Diff:** [`validate_assignments()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/validator.py) counts exact `guests_moved` and `tables_affected` against `previous_assignments` so the planner can inspect the delta before clicking **Accept & Publish**.

---

## 7.8 Impossible Seating Arrangements & Error Handling

When no valid plan exists, ShaadiSync **never returns a broken assignment** and **never overwrites the last published plan**:

| Failure Scenario | How Detected | Status Returned | UI Behavior |
| --- | --- | --- | --- |
| Guests > Total Capacity | `run_preflight_checks()` (instant, `<1ms`) | `PRECHECK_FAILED` | Displays exact seat shortfall banner; old plan preserved |
| Wheelchair users > Accessible wheelchair cap | `run_preflight_checks()` | `PRECHECK_FAILED` | Lists wheelchair shortfall without guessing |
| Mandatory warm guests > Warm table cap | `run_preflight_checks()` | `PRECHECK_FAILED` | Lists warm capacity shortfall |
| Contradictory locks (e.g. locked pair with `keep_apart`) | `run_preflight_checks()` | `PRECHECK_FAILED` | Identifies conflicting lock |
| Unresolvable graph constraints (e.g. 3-way conflict across 2 tables) | CP-SAT search proves impossible | `INFEASIBLE` | Displays exact `INFEASIBLE` diagnostic; previous plan preserved |
| Time budget exhausted before finding valid plan | CP-SAT reaches `max_time_in_seconds` | `UNKNOWN` | Clearly distinguishes timeout from proven infeasibility (`engine.py` L522–526) |

---

## 7.9 Algorithm Performance (Measured Results)

The backend `pytest` suite (`backend/tests/test_solver.py`) was executed on `2026-12-18` with **12/12 solver tests passing**. Observed test durations (including model construction, solve, and independent validation):

| Test Case (`tests/test_solver.py`) | Scale / Scenario | Observed Result | Measured Call Duration |
| --- | --- | --- | --- |
| `test_solver_scales_10_50_100[10-2]` | 10 guests, 2 tables | `PASSED` | `0.02s` |
| `test_solver_scales_10_50_100[50-6]` | 50 guests, 6 tables | `PASSED` | `0.23s` |
| `test_solver_scales_10_50_100[100-12]` | 100 guests, 12 tables | `PASSED` | `29.91s` (hits ~30s budget seeking tighter gap; returns valid `FEASIBLE`) |
| `test_solver_400_guests_demo_dataset` | Demo dataset (~360 confirmed / 400 total, 42 tables) | `PASSED` | `14.72s` |
| `test_solver_all_400_confirmed_feasible` | All 400 confirmed across 42 tables (420 seats) | `PASSED` | `29.79s` |
| `test_last_minute_rsvp_minimizes_disruption` | Initial 400-guest solve + pending family `F45` reoptimization | `PASSED` | `39.26s` (combined 2 solves) |

- **Guarantees:** Any returned `OPTIMAL` or `FEASIBLE` result is **guaranteed valid** (further double-checked by `validate_assignments()`). Optimality within the 5% gap is proven for small cases and approximated within the 30-second budget at 100–400 guests.
- **Scalability note:** Model size grows proportionally to `|G| × |T|` (`~400 × 42 = 16,800` boolean variables), which fits comfortably within an AWS Lambda container with `2048 MB` RAM and `120s` timeout.
