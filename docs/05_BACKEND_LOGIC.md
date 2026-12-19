# Part 6 — Backend Logic and Business Rules

A database only stores raw records (rows of guests, tables, and rules). **Business logic** is the Python code sitting between the API routes and the database that validates inputs, enforces wedding ownership, prepares snapshots, runs optimization workflows, computes metrics, and prevents stale or unsafe changes.

In ShaadiSync, this logic is cleanly separated into [`backend/app/schemas/`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/schemas/guest.py) (validation), [`backend/app/services/`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/optimization_service.py) (business workflows), and [`backend/app/solver/`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/engine.py) (pure math optimization).

---

## 6.1 Input Validation

Before any route or service modifies data, FastAPI automatically parses incoming JSON against **Pydantic v2** schemas. Invalid requests immediately return `HTTP 422 Unprocessable Entity` with structured field-level error messages.

| Domain | Validation Enforced by Backend | Implementation Location |
| --- | --- | --- |
| **Guest Information** | `full_name` (1–150 chars), `family_id` (1–64 chars), `family_name` (1–120 chars), `wedding_side` (`bride`/`groom`/`both`), `age_category` (`child`/`adult`/`senior`), `rsvp_status` (`confirmed`/`pending`/`declined`), `party_limit` (`1`–`20`), `notes` (`<= 500` chars). | [`schemas/guest.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/schemas/guest.py#L10-L48) |
| **Bulk CSV Upload** | Batch size limited to `1..2000` guests (`GuestBulkCreate`). Route normalizes `guest_id` and rejects duplicate `guest_id` on single-guest `POST /guests` (`409 Conflict`). | [`schemas/guest.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/schemas/guest.py#L50-L53) & [`routes/guests.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/routes/guests.py) |
| **Table Capacity & Geometry** | `table_name` (1–80 chars), `capacity` (`1..30`), `wheelchair_capacity` (`0..10`), `companion_capacity` (`0..10`), `zone` (`warm`/`regular`/`cold`), `shape` (`round`/`rect`), `position_x`/`y` (`0..2000`), `rotation` (`-360..360`), `width` (`36..300`), `height` (`30..300`), batch `1..200` tables on `PUT /venue`. | [`schemas/venue.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/schemas/venue.py#L10-L76) |
| **Seating Rules** | `rule_type` (`keep_apart`, `keep_together`, `prefer_near_stage`, `prefer_zone`), `priority` (`0..100`), `is_mandatory` boolean, `guest_ids` list & optional `family_id`/`target_zone`. | [`routes/constraints.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/routes/constraints.py) & `schemas/seating.py` |
| **Accessibility Consistency** | Effective wheelchair capacity computes `min(table.capacity, max(0, table.wheelchair_capacity))` when `table.is_accessible` is `True`, and `0` otherwise. | [`SolverTable.effective_wheelchair_capacity`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/models.py#L74-L78) |
| **Manual Seat Edits & Drag-and-Drop** | Both `/seating/validate-move` and `PATCH /seating/assignments` validate candidate plans through `validate_assignments()` — checking capacity, wheelchair access & slots, mandatory warm seating, mandatory keep-apart & keep-together rules, and locked assignments. Invalid edits return `400 Bad Request`. | [`validate_manual_plan_update()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/optimization_service.py#L390-L421) |
| **Guest Portal Party Limit** | When a guest submits `/api/v1/guest/me/rsvp`, `accompanying_count` cannot exceed `(guest.party_limit - 1)`. | [`routes/guest_portal.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/routes/guest_portal.py) |

---

## 6.2 Major Business Logic Functions

### 1. Ownership Verification & Auth Guard
- **Function & Location:** [`verify_wedding_ownership()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/auth_service.py) and `get_current_user()` in `backend/app/services/auth_service.py`
- **Purpose:** Ensures only planner tokens (`role == "planner"`, never `"guest"` tokens) can call `/api/v1/weddings/*`, and that a planner can only read or mutate weddings whose `owner_id == user.user_id`.
- **Error Handling:** Raises `401 Unauthorized` (invalid/expired JWT), `403 Forbidden` (guest token or wrong `owner_id`), or `404 Not Found` (unknown `wedding_id`).

### 2. Optimization Input Builder (`build_solver_input`)
- **Function & Location:** [`build_solver_input()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/optimization_service.py#L40-L120)
- **Purpose:** Translates database dictionaries (wedding settings, guests, tables, constraints, current published assignments) into framework-agnostic `SolverInput` objects.
- **Processing Steps:**
  1. Fetches `wedding`, `guests`, `tables`, `constraints` from `BaseRepository`.
  2. Reads `wedding["preferences"]` (sliders `family_grouping_weight`, `warm_seating_weight`, `minimize_changes_weight`, time limit, etc.) and applies any per-job `options` overrides.
  3. If `wedding["current_plan_id"]` exists, loads its assignments into `previous_assignments` and populates `locked_assignments` for any guest with `is_locked == True`.
  4. Returns `(solver_input, data_version_snapshot)`.
- **Depended On By:** `execute_optimization_job()`, `validate_manual_plan_update()`, and AWS Step Functions Lambdas (`lambdas/workflow_handlers.py`).

### 3. Preflight Feasibility Checker (`run_preflight_checks`)
- **Function & Location:** [`run_preflight_checks()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/validator.py#L39-L182)
- **Purpose:** Fast mathematical sanity check *before* launching CP-SAT, catching guaranteed impossibilities immediately with plain-English diagnostics (never guessing).
- **Checks Performed:** At least 1 table exists; `len(included) <= total_capacity`; `wheelchair_guests <= total_wheelchair_capacity`; `warm_required_guests <= total_warm_capacity`; intersection `both_wc_warm <= warm_accessible_wc_capacity`; every guest has `>= 1` eligible table; locked assignments point to valid eligible tables without exceeding table or wheelchair capacity or contradicting mandatory `keep_apart`/`keep_together` rules.
- **Output:** List of exact error strings. If non-empty, `solve_seating()` returns `SolverOutcomeStatus.PRECHECK_FAILED`.

### 4. Async Optimization Orchestrator (`start_optimization_job` & `execute_optimization_job`)
- **Function & Location:** [`start_optimization_job()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/optimization_service.py#L342-L389) and [`execute_optimization_job()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/optimization_service.py#L192-L340)
- **Purpose:** Decouples HTTP response time from CP-SAT execution time (up to 30s).
- **Processing Steps:** Creates an `optimization_jobs` row (`status="pending"`) and either starts AWS Step Functions (`settings.step_function_arn`) or submits `execute_optimization_job` to `_EXECUTOR` (`ThreadPoolExecutor(max_workers=2)`). When finished, `execute_optimization_job` sets status to `"running"`, calls `solve_seating()`, runs `validate_assignments()` independently, stores a `draft` row in `seating_plans` + `seating_assignments` (if valid), and updates the job to `"completed"` or `"failed"`.
- **Important Safeguard:** Never overwrites `weddings.current_plan_id`; failed solves preserve the existing published plan.

### 5. Manual Assignment Validator & Saver (`validate_manual_plan_update`)
- **Function & Location:** [`validate_manual_plan_update()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/optimization_service.py#L390-L421)
- **Purpose:** Enforces all mandatory constraints when the planner drags a guest in the Seating Canvas (both preview checks via `/validate-move` and persisting via `PATCH /seating/assignments`).

### 6. Live Analytics & Export (`compute_dashboard`, `build_seating_reports`, `export_reports_csv`)
- **Function & Location:** [`backend/app/services/dashboard_service.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/dashboard_service.py)
- **Purpose:** Dynamically computes all wedding metrics (`confirmed`, `pending`, `declined`, `assigned`, `unassigned`, `available_seats`, `elderly`, `wheelchair`, `conflicts`, `constraint_satisfaction`, readiness checklist) directly from live DB state — zero hardcoded dashboard counters.

### 7. Synthetic 400-Guest Demo Generator (`load_demo_wedding_into_repo`)
- **Function & Location:** [`backend/app/utils/demo_generator.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/utils/demo_generator.py)
- **Purpose:** Deterministically seeds 42 tables (420 seats, 6 accessible tables / 20 wheelchair seats, warm zones), 400 Indian guests across 45 families (60 seniors, 15 wheelchair users, pending family `F45` of 4 for last-minute RSVP tests), and 20 keep-apart conflict rules.

### 8. Optional Natural Language Rule Parser (`parse_natural_language_rules`)
- **Function & Location:** [`backend/app/services/bedrock_service.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/bedrock_service.py)
- **Purpose:** Disabled by default (`BEDROCK_ENABLED=false`). When enabled, sends the current guest names and planner prompt to Amazon Bedrock (`anthropic.claude-3-5-haiku-20241022-v1:0`) and returns structured rule drafts (never writes to DB automatically and never assigns seats).

---

## 6.3 Example Backend Execution Trace

Let's trace what happens when the planner drags **Rohan Mehra** (`G012`) onto **Table 4** (`T04`) in the Seating Canvas and confirms the move (`PATCH /api/v1/weddings/wed-1/seating/assignments`):

1. **Incoming Request:** Frontend calls `api.updateAssignments(weddingId, { assignments: [{ guest_id: "G012", table_id: "T04", is_locked: false }], publish_immediately: true })`.
2. **Auth & Input Validation:** FastAPI validates the JSON body with `ManualAssignmentsPatchRequest`, verifies the planner JWT via `get_current_user()`, and checks `verify_wedding_ownership()`.
3. **Baseline Reconstruction:** `routes/optimization.py` loads the current plan's existing assignments (`base_map`), merges the updated `{ "G012": "T04" }`, and calls `validate_manual_plan_update()`.
4. **Validation Logic:** `validate_manual_plan_update()` calls `build_solver_input()` to fetch all confirmed guests, `T04`'s capacity and accessibility flags, and all mandatory `constraints`. Then [`validate_assignments()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/validator.py#L185-L358) runs independently:
   - Suppose **Suresh Uncle** (`G088`) is already at `T04` and has a mandatory `keep_apart` rule with `G012`.
   - `validate_assignments()` appends: `"Keep-apart violation: Rohan Mehra and Suresh Uncle are both seated at Table 4."`
   - Route returns `HTTP 400 Bad Request` with that exact message. **Zero database rows are written**, and the frontend rolls back the drag preview and shows an error toast.
5. **Valid Alternative (`T05`):** Planner drops `G012` onto `T05`, which has spare seats, no conflicts, and matches all requirements.
6. **Database Updates:** `validate_assignments()` returns `errors = []` and recomputed `metrics`. The route calls `repo.save_seating_plan()` (writing a new `plan_version` with `solver_status="MANUAL"`) and `repo.publish_seating_plan()` (archiving the old plan and setting `weddings.current_plan_id` to the new plan ID) plus `repo.log_activity()`.
7. **Response & UI Refresh:** Backend returns `200 OK` with the new `SeatingPlanResponse`. Frontend updates its `currentPlan`, updates table occupancy badges (`8/10 -> 9/10`), and logs a subtle toast confirmation.
