# Part 3 — Detailed Feature Implementation

Every major feature is documented below from **User Perspective**, **Technical Implementation** (verified file paths, function names, and line numbers), **End-to-End Flow**, and **Status & Limitations**.

---

## Feature 1 — Wedding Creation and Management

### A. User Perspective
- **Problem solved**: Organizers need an isolated workspace for each wedding with its couple names, event date, venue, and default table setup.
- **Location & interaction**: `/weddings/new` (`CreateWeddingPage.tsx`) or the **Demo 400** button in `PlannerStudioPage.tsx` header. User enters Wedding Name, Bride's Name, Groom's Name, Date, Venue Name, Expected Guests, Tables, and Seats/Table.

### B. Technical Implementation
- **Frontend**: `frontend/src/pages/CreateWeddingPage.tsx` collects form state and calls `api.createWedding(form)` (`frontend/src/services/api.ts:102`). Demo loading calls `api.loadDemoWedding()` (`api.ts:116`). `AppProvider` (`frontend/src/hooks/useAuthWedding.tsx`) refreshes `weddings` and persists the active `wedding_id` in `localStorage` (`shaadisync_active_wedding`).
- **Backend**:
  - `POST /api/v1/weddings` → [`create_wedding`](../backend/app/routes/weddings.py#L48) generates `wed-<10 hex>`, stores the `weddings` row via `repo.create_wedding(...)`, generates default tables via [`create_default_tables_for_wedding`](../backend/app/services/demo_service.py#L22), saves them via `repo.replace_venue_tables(...)`, and records an `activity_logs` entry.
  - `POST /api/v1/weddings/demo` → [`create_demo_wedding`](../backend/app/routes/weddings.py#L84) calls [`load_demo_wedding`](../backend/app/services/demo_service.py#L54), which seeds 42 tables, 400 guests, 22 constraints, runs `solve_seating()` with a 15s limit, and publishes Plan v1.
  - `PATCH /api/v1/weddings/{wedding_id}` → [`update_wedding`](../backend/app/routes/weddings.py#L109) updates wedding metadata or `preferences` (bumping `data_version` if preferences changed).

### C. Flow
```mermaid
flowchart LR
  U[User submits Create Wedding form] --> FE[CreateWeddingPage calls api.createWedding]
  FE --> API[POST /api/v1/weddings]
  API --> AUTH[get_current_user verifies planner JWT]
  AUTH --> DB1[repo.create_wedding inserts weddings row]
  DB1 --> TPL[create_default_tables_for_wedding builds grid]
  TPL --> DB2[repo.replace_venue_tables inserts tables]
  DB2 --> FE2[AppProvider sets activeWedding & navigates to /planner]
```

### D. Status & Limitations
- **Status**: Fully functional and tested (`test_api.py`). Persists in SQLite across restarts.
- **Limitations**: There is no `DELETE /api/v1/weddings/{wedding_id}` endpoint or delete UI, and `SettingsPage.tsx` (editing wedding name/date/time limit) is not routed in `App.tsx`.

---

## Feature 2 — Dashboard & Wedding Overview

### A. User Perspective
- **Problem solved**: Planners need immediate confirmation of how many guests are confirmed, seated, still available, or pending.
- **Location**: Section A (`#overview`) inside `PlannerStudioPage.tsx` (`OverviewSection.tsx`).

### B. Technical Implementation
- **Frontend**: `PlannerStudioPage.tsx:66` fetches `api.getDashboard(activeWedding.wedding_id)` (`GET /api/v1/weddings/{id}/dashboard`). [`OverviewSection.tsx`](../frontend/src/components/planner/OverviewSection.tsx#L28) displays `confirmed_rsvps`, `assigned_guests`, `available_seats`, `pending_rsvps`, and the top 2 items from `recent_activity`.
- **Backend**: [`compute_dashboard`](../backend/app/services/dashboard_service.py#L14) queries `guests`, `venue_tables`, `constraints`, `activity_logs`, and the active/latest `seating_plans` item. **Zero statistics are hardcoded**—every count (`confirmed_rsvps`, `assigned_guests`, `available_seats`, `wheelchair_requirements`, `readiness_checklist`) is computed dynamically from repository rows (`dashboard_service.py:23-155`).

### C. Flow
```mermaid
flowchart LR
  P[PlannerStudioPage loads] --> API[GET /api/v1/weddings/id/dashboard]
  API --> OWN[verify_wedding_ownership]
  OWN --> SVC[compute_dashboard queries guests, tables, constraints, plans, logs]
  SVC --> JSON[Returns DashboardResponse]
  JSON --> UI[OverviewSection renders 4 KPI badges & recent logs]
```

### D. Status & Limitations
- **Status**: Fully functional, real data, tested (`test_demo_wedding_loader_and_dashboard`).
- **Limitations**: The Recharts occupancy donut, RSVP bar chart, and 5-step readiness checklist calculated by `compute_dashboard` are only displayed in legacy orphaned `DashboardPage.tsx`, not in `OverviewSection.tsx`.

---

## Feature 3 — Guest Management

### A. User Perspective
- **Problem solved**: Manage 400+ guests via searchable, filterable visual cards instead of a dense spreadsheet.
- **Location**: Section B (`#guests`) in `PlannerStudioPage.tsx` ([`GuestCardsSection.tsx`](../frontend/src/components/planner/GuestCardsSection.tsx)).

### B. Technical Implementation
- **Frontend**: `GuestCardsSection.tsx` fetches guests via parent `PlannerStudioPage.tsx`, filters client-side (`useMemo` at `GuestCardsSection.tsx:78`) by search query, `familyFilter`, and `rsvpFilter`, paginates 18 per page, and supports card/list toggle, expandable details, add/edit modal (`handleSaveGuest:114`), delete (`handleDelete:135`), and multi-select bulk RSVP (`handleBulkRsvp:141`).
- **Backend**: [`routes/guests.py`](../backend/app/routes/guests.py) handles `GET`, `POST`, `PATCH /{guest_id}`, `PATCH /bulk`, and `DELETE /{guest_id}`. [`_enrich_guests`](../backend/app/routes/guests.py#L25) joins the active/latest plan's `seating_assignments` and `venue_tables` to populate `assigned_table_id` and `assigned_table_name`. Every mutation calls `_bump_version(wedding_id)` in `sqlite_repo.py` and logs an activity.

### C. Flow
```mermaid
flowchart LR
  U[User submits Add/Edit Guest] --> FE[GuestCardsSection.handleSaveGuest]
  FE --> API[POST or PATCH /api/v1/weddings/id/guests]
  API --> VAL[Pydantic GuestCreate/GuestUpdate validates fields]
  VAL --> DB[SQLiteRepository inserts/updates guest & bumps data_version]
  DB --> LOG[add_activity logs change]
  LOG --> UI[onRefresh reloads guests & dashboard]
```

### D. Status & Limitations
- **Status**: Fully functional and tested. Data persists in SQLite.
- **Limitations**: Bulk family reassignment (`family_id`/`family_name` in `PATCH /guests/bulk`) is supported in the backend (`guests.py:163`) and legacy `GuestsPage.tsx`, but omitted from active `GuestCardsSection.tsx`. Deleting a guest removes the `guests` row and bumps `data_version`, but leaves old `seating_assignments` rows in historical plans untouched (handled gracefully by skipping unknown IDs in UI, and blocked on `restore` by `validate_assignments`).

---

## Feature 4 — Bulk CSV Import

### A. User Perspective
- **Problem solved**: Quickly upload 400+ guests from Excel/Google Sheets with clear pre-save error reporting.
- **Location**: **CSV** button in `GuestCardsSection.tsx` (or **Import Guests** in `OverviewSection.tsx`).

### B. Technical Implementation
- **Frontend**: `GuestCardsSection.tsx:151` uses `Papa.parse(file, { header: true, skipEmptyLines: true })` to parse rows, checks for missing `guest_id`, duplicate `guest_id`, missing `full_name`, missing `family_id`/`family_name`, and invalid enums, and displays a preview modal (`csvModalOpen`) before sending `api.bulkImportGuests(weddingId, csvRows, replaceExisting)`.
- **Backend**: [`bulk_import_guests`](../backend/app/routes/guests.py#L129) checks for duplicate `guest_id`s across the payload (HTTP `400` if duplicated), then calls `repo.bulk_upsert_guests(...)` (`sqlite_repo.py:424`) using `ON CONFLICT(wedding_id, guest_id) DO UPDATE` and bumps `data_version`.

### C. Flow
```mermaid
flowchart LR
  U[Select .csv file] --> PAPA[Papa.parse extracts rows]
  PAPA --> VAL1[Client validates IDs, names, families, enums]
  VAL1 --> PREV[Show preview modal + error list]
  PREV --> API[POST /api/v1/weddings/id/guests/bulk]
  API --> DB[bulk_upsert_guests upserts rows & bumps data_version]
  DB --> UI[Refresh guest cards]
```

### D. Status & Limitations
- **Status**: Backend bulk endpoint tested (`test_api.py:118`); CSV parsing UI compiles cleanly.
- **Limitations**: The "Download Sample CSV" button exists in legacy `GuestsPage.tsx:221`, not in active `GuestCardsSection.tsx` (users can still use `demo-data/guests.csv` as a template). Invalid enum values in CSV rows on `GuestCardsSection.tsx:174-176` fall back silently to defaults (`bride`/`adult`/`confirmed`) instead of blocking import like `GuestsPage.tsx` did.

---

## Feature 5 — Family Grouping

### A. User Perspective
- **Problem solved**: Keep relatives seated at the same table (or minimal tables for large joint families) and allow dragging an entire family onto a table in Seating Canvas.
- **Location**: Family fields on guests (`family_id`, `family_name`), **Families** filter in `GuestCardsSection.tsx`, **Families** draggable tab in `SeatingCanvasSection.tsx`, and **Family Groupings** tab in `FinalPlanSection.tsx`.

### B. Technical Implementation
- **Database**: `guests.family_id` and `guests.family_name` group relatives without a separate `families` table.
- **Solver**: In [`solve_seating`](../backend/app/solver/engine.py#L335), when `w_family > 0`, the solver builds boolean variables `y_fam[(fam_id, t_i)]` linked via `model.AddMaxEquality(y_ft, [x[(g_i, t_i)] ...])`, adds lower bound `sum(y_vars) >= ceil(len(members) / max_table_cap)`, and minimizes `w_family * sum(y_vars)`. Large families (> table capacity) can therefore split across the minimum number of tables rather than failing.
- **Canvas**: `SeatingCanvasSection.tsx:130` groups confirmed guests by `family_id` so planners can drag all `fam.members.map(m => m.guest_id)` together onto a table.

### C. Flow
```mermaid
flowchart LR
  G[Guests share family_id] --> S1[Solver groups included guests by family_id]
  S1 --> Y[Creates y_fam_f_t = max x_g_t]
  Y --> OBJ[Minimizes w_family * sum y_fam]
  OBJ --> OUT[Seats family at 1 table or min tables if size > cap]
```

### D. Status & Limitations
- **Status**: Fully functional and verified in `test_solver.py`.
- **Limitations**: Mandatory `keep_together` rules are supported by `engine.py:291` and `POST /constraints`, but the active `RulesModal.tsx` only creates `keep_apart` rules.

---

## Feature 6 — Special Guest Requirements (Senior, Wheelchair, Warm Seating)

### A. User Perspective
- **Problem solved**: Protect elderly guests from winter draughts and guarantee wheelchair users get step-free accessible seating.
- **Location**: Guest add/edit modal (`GuestCardsSection.tsx`), icons on guest cards/tray, and Section E (`AccessibilitySection.tsx`).

### B. Technical Implementation
- **Data Fields**: `age_category` (`senior`/`adult`/`child`), `wheelchair_required` (bool), `warm_seating_required` (bool), `warm_seating_preferred` (bool), `preferred_zone` (string).
- **Hard vs. Soft Enforcement** (`backend/app/solver/validator.py:28` & `engine.py:400`):
  - `wheelchair_required=True` → hard-restricted to tables where `is_accessible=True` and `effective_wheelchair_capacity > 0`; total wheelchair guests at table `t` ≤ `effective_wheelchair_capacity`.
  - `warm_seating_required=True` → hard-restricted to tables where `zone == "warm"`.
  - `warm_seating_preferred=True` or `age_category == "senior"` (with `prefer_warm_for_seniors=True`) → penalized in the objective if seated outside `warm` (`w_warm_explicit` or `w_warm_senior`, plus `w_cold_senior_extra` if placed in `cold`).

### C. Flow
```mermaid
flowchart LR
  T[Guest Traits] --> H1{wheelchair_required?}
  H1 -- Yes --> E1[Only accessible tables eligible + cap check]
  T --> H2{warm_seating_required?}
  H2 -- Yes --> E2[Only warm tables eligible]
  T --> S1{senior or warm_preferred?}
  S1 -- Yes --> P1[Soft penalty outside warm / extra in cold]
```

### D. Status & Limitations
- **Status**: Fully functional and tested (`test_solver.py`).
- **Limitations**: `companion_of_guest_id` and `companion_capacity` exist in schemas/DB/UI (`VenueDesignerSection.tsx:266`) but are **not enforced** by `engine.py` or `validator.py`.

---

## Feature 7 — Venue Configuration & Layout Templates

### A. User Perspective
- **Problem solved**: Rapidly lay out a 42-table banquet hall using 6 visual templates inspired by wedding seating guides, then customize table shapes, positions, zones, and accessibility.
- **Location**: Section C (`#venue`) in [`VenueDesignerSection.tsx`](../frontend/src/components/planner/VenueDesignerSection.tsx).

### B. Technical Implementation
- **Frontend**: `VenueTemplateThumbnails.tsx` renders 6 mini-SVG thumbnails (`classic_rounds`, `offset_wave`, `serpentine`, `double_imperial`, `horseshoe`, `mixed_rect_round`). Clicking one calls `api.applyVenueTemplate(...)`. Editing tables tracks a local `history`/`redoStack` (up to 15 steps) and persists via `api.saveVenue(weddingId, tables, decor)`.
- **Backend**:
  - [`generate_template_layout`](../backend/app/utils/venue_templates.py#L45) computes coordinates, shapes (`round`/`rect`), rotations, dimensions, and architectural decor (`default_architectural_decor`), ensuring at least 14 warm tables and 10 accessible tables so 400-guest demos remain feasible.
  - [`save_venue_layout`](../backend/app/routes/venue.py#L126) replaces `venue_tables` and updates `weddings.venue_decor`.

### C. Flow
```mermaid
flowchart LR
  U[Select template or edit tables] --> FE[VenueDesignerSection updates state]
  FE --> API[POST /venue/apply-template or PUT /venue]
  API --> GEN[generate_template_layout / replace_venue_tables]
  GEN --> DB[Updates venue_tables & venue_decor; bumps data_version]
```

### D. Status & Limitations
- **Status**: Fully functional; `apply-template` tested in `test_api.py`.
- **Limitations**: Garden nodes, fountains, and central medallion positions are generated in `venue_decor` and rendered on the SVG, but there is no UI button to drag or add individual fountains/gardens. `min_aisle_width_cm` is checked in the frontend (`>= 120 cm` warning) and stored in `venue_decor`, not checked by the solver.

---

## Feature 8 — Interactive Floor Plan

### A. User Perspective
- **Problem solved**: Gives planners (and guests in read-only mode) a visual top-down architectural floor plan instead of raw table IDs.
- **Location**: [`ArchitecturalFloorPlan.tsx`](../frontend/src/components/ArchitecturalFloorPlan.tsx), shared across Venue Designer, Seating Canvas, Final Plan, and Guest Website.

### B. Technical Implementation
- Renders an `1180x820` SVG containing the Mandap & Sweetheart stage, Grand Entrance, central floral medallion, lotus water features, garden nodes, lighting dots, accessible aisle dashed lines, thermal zone overlays, and round/rectangular tables with perimeter seat dots.
- Supports button zoom (`0.65x–2.0x`), two-finger touch pinch-to-zoom (`handleTouchMove:56`), SVG background panning, table drag-and-drop (`editableTables`), and drop-target highlighting (`hoveredDropTableId`).
- In `mode="guest_readonly"`, seat dots and other guests' names are suppressed and only `guestAssignedTableId` is highlighted.

### C. Flow
```mermaid
flowchart LR
  Props[tables, decor, occupantsByTable, mode] --> SVG[ArchitecturalFloorPlan renders SVG]
  SVG --> Click[Tap table -> onSelectTable -> Bottom sheet / Inspector]
  SVG --> Pinch[Two-finger touch -> updates zoom state]
```

### D. Status & Limitations
- **Status**: Implemented and compiles cleanly; visual/touch gestures have not been verified in automated browser tests.

---

## Feature 9 — Rules and Preferences

### A. User Perspective
- **Problem solved**: Prevent conflicting guests from sharing a table and tune whether the solver prioritizes keeping families together, keeping elders warm, or minimizing seating changes.
- **Location**: **Rules** button in `OverviewSection.tsx` → [`RulesModal.tsx`](../frontend/src/components/planner/RulesModal.tsx).

### B. Technical Implementation
- **Frontend**: `RulesModal.tsx` saves the 3 sliders (`family_grouping_weight`, `warm_seating_weight`, `minimize_changes_weight`) via `api.updateWedding(wedding_id, { preferences })` and creates/deletes `keep_apart` rules via `api.createConstraint` / `api.deleteConstraint`.
- **Backend**: [`routes/constraints.py`](../backend/app/routes/constraints.py) validates that `keep_apart` has ≥ 2 distinct guests (`constraints.py:39`), persists rules in `constraints`, and bumps `data_version`. In `engine.py:325-332`, slider values directly scale integer objective weights (`w_family = slider * 12`, `w_warm_senior = slider * 5`, `w_move = slider * 28` on reopt).

### C. Flow
```mermaid
flowchart LR
  U[Adjust sliders or add conflict] --> FE[RulesModal]
  FE --> API1[PATCH /weddings/id or POST /constraints]
  API1 --> DB[Updates preferences_json or constraints table + bumps data_version]
```

### D. Status & Limitations
- **Status**: Backend + solver slider sensitivity fully tested (`test_slider_weights_affect_objective`).
- **Limitations**: Active `RulesModal.tsx` omits UI for `keep_together`, `prefer_near_stage`, optional vs. mandatory rule toggle, `prefer_warm_for_seniors` checkbox, and the optional Bedrock NLP parser (all exist in backend and legacy `RulesPage.tsx`).

---

## Feature 10 — Automatic Seating Generation

### A. User Perspective
- **Problem solved**: Automatically seats up to 400 guests across 42 tables in seconds without violating any mandatory rule.
- **Location**: **Auto-Seat All** button in `SeatingCanvasSection.tsx`.

### B. Technical Implementation
- **Async Job Pattern**: `POST /api/v1/weddings/{id}/seating/generate` (`routes/optimization.py:38`) calls [`start_optimization_job`](../backend/app/services/optimization_service.py#L342), creates an `optimization_jobs` row (`status="pending"`), submits [`execute_optimization_job`](../backend/app/services/optimization_service.py#L192) to a 2-thread `ThreadPoolExecutor` (or starts AWS Step Functions if `STEP_FUNCTION_ARN` is set), and returns `HTTP 202 Accepted`.
- **Polling & Persistence**: Frontend polls `GET /jobs/{job_id}` every 450 ms (`api.ts:273`). Once `solve_seating()` returns a verified `OPTIMAL` or `FEASIBLE` solution, the backend saves a `proposed` `seating_plans` version + `seating_assignments` rows and marks the job `completed`. If infeasible or timed out, the job is marked `failed` with diagnostics and the existing published plan is untouched.

### C. Flow
```mermaid
sequenceDiagram
  User->>SeatingCanvas: Click Auto-Seat All
  SeatingCanvas->>API: POST /seating/generate
  API->>DB: Create job (pending)
  API-->>SeatingCanvas: 202 Accepted (job_id)
  Note over API,Solver: Background thread runs CP-SAT
  SeatingCanvas->>API: Poll GET /jobs/job_id
  Solver->>DB: Save proposed SeatingPlan + mark job completed
  SeatingCanvas->>API: Refresh current seating & display diff strip
```

### D. Status & Limitations
- **Status**: Fully functional and tested on 10, 50, 100, and 400 guests.
- **Limitations**: Local `ThreadPoolExecutor` runs in-process (if uvicorn restarts mid-solve, an in-flight job remains `running` until retried).

---

## Feature 11 — Conflict Detection

### A. User Perspective
- **Problem solved**: Ensures conflicting pairs never sit together—either during auto-solving or manual drag-and-drop.
- **Location**: `RulesModal.tsx` (defining pairs), `SeatingCanvasSection.tsx` (drag rejection), and `engine.py`/`validator.py`.

### B. Technical Implementation
- **Solver**: `engine.py:314-319` adds `x[(a, t_i)] + x[(b, t_i)] <= 1` for every shared eligible table `t_i`.
- **Pre-flight**: `validator.py:146-156` detects if two conflicting guests are both locked to the same table before running CP-SAT.
- **Post-solve & Manual**: `validator.py:252-266` and `validate_manual_plan_update` (`optimization_service.py:390`) check every `keep_apart` pair and return human-readable error strings naming both guests.

### C. Status & Limitations
- **Status**: Fully functional and tested (`test_infeasible_conflict_clique`, `test_guest_portal_isolation_and_templates_and_validate_move`).

---

## Feature 12 — Last-Minute RSVP Management

### A. User Perspective
- **Problem solved**: Accommodate late family confirmations or guest cancellations without manually rebuilding the seating chart, while also receiving self-service guest RSVPs from `/guest`.
- **Location**: Section F (`#rsvp` — `RsvpSection.tsx`), Guest Tray `New`/`Cancelled` tabs (`SeatingCanvasSection.tsx`), and `/guest/rsvp` (`GuestWebsitePage.tsx`).

### B. Technical Implementation
- Confirming or cancelling guests updates `guests.rsvp_status` via `PATCH /guests/{id}`, `PATCH /guests/bulk`, or `POST /api/v1/guest/me/rsvp`, incrementing `wedding.data_version` and writing an `activity_logs` entry.
- `SeatingCanvasSection.tsx:107-120` dynamically derives `newlyConfirmedGuests` (confirmed now, absent from `publishedPlan`) and `recentlyCancelled` (declined now, present in `publishedPlan`).

### C. Status & Limitations
- **Status**: Fully functional and tested.

---

## Feature 13 — Seating Reoptimization

### A. User Perspective
- **Problem solved**: Seat newly confirmed guests and release cancelled seats while moving as few existing guests as possible, showing a before/after diff before publishing.
- **Location**: **Reoptimize (Min Δ)** button in `SeatingCanvasSection.tsx` and **Confirm \<Family\> / Reoptimize Plan** in `RsvpSection.tsx`.

### B. Technical Implementation
- `POST /api/v1/weddings/{id}/seating/reoptimize` sets `is_reoptimization=True` (`optimization.py:61`).
- [`build_solver_input`](../backend/app/services/optimization_service.py#L99) loads `base_plan` (currently published plan), passes all existing assignments in `previous_assignments` and locked seats in `locked_assignments`.
- [`solve_seating`](../backend/app/solver/engine.py#L453) hints `model.AddHint(var, 1)` for every previous assignment and adds penalty `w_move * (1 - var)` where `w_move = minimize_changes_weight * 28` (`engine.py:329`).
- `_metrics_to_dict` computes `guests_moved`, `tables_affected`, `moved_guest_ids`, `newly_assigned_guest_ids`, and `removed_guest_ids` for the UI diff strip.

### C. Status & Limitations
- **Status**: Fully functional and tested (`test_last_minute_rsvp_minimizes_disruption` and `test_guest_cancellation_frees_seat`).

---

## Feature 14 — Manual Seating Adjustments

### A. User Perspective
- **Problem solved**: Planners want tactile drag-and-drop control (or tap-to-assign on mobile) to fine-tune individual or family placements and lock VIP seats.
- **Location**: `SeatingCanvasSection.tsx`.

### B. Technical Implementation
- Dropping a guest/family chip (via HTML5 `onDrop` or touch `onTouchEnd` + `document.elementsFromPoint`) calls `executeValidatedMove` (`SeatingCanvasSection.tsx:167`):
  1. Calls `POST /api/v1/weddings/{id}/seating/validate-move` (`optimization.py:234`) to verify locks, table capacity, wheelchair capacity, warm seating, and conflicts.
  2. If `valid === false`, displays a toast error and aborts without changing UI state.
  3. If `valid === true`, saves the previous state to `undoStack`, calls `PATCH /api/v1/weddings/{id}/seating/assignments`, and refreshes.
- Note: `PATCH /seating/assignments` re-validates on the backend (`optimization.py:310`) so invalid edits can never bypass validation via direct API calls.

### C. Status & Limitations
- **Status**: Backend validation and persistence tested (`test_api.py`). Touch/mouse drag UX implemented in React; untested in automated browser automation.

---

## Feature 15 — Seating Reports and Exports

### A. User Perspective
- **Problem solved**: Print table charts, look up guests, check family splits, and download a spreadsheet for the venue reception desk.
- **Location**: Section G (`#final-plan` — `FinalPlanSection.tsx`).

### B. Technical Implementation
- **Print**: `window.print()` with `@media print` CSS (`index.css:54-62`) hiding `.no-print` header/controls.
- **CSV Export**: `api.downloadReportsCsv(weddingId)` calls `GET /api/v1/weddings/{id}/reports/csv` → [`export_reports_csv`](../backend/app/services/dashboard_service.py#L313), which omits private conflict rules and private guest notes (`dashboard_service.py:283`).
- **Publish**: `POST /api/v1/weddings/{id}/seating/plans/{plan_id}/publish` enforces `plan.input_data_version == wedding.data_version` (raising `409 Conflict` if stale).

### C. Status & Limitations
- **Status**: CSV export, publish, and stale-plan rejection tested (`test_api.py`).
- **Limitations**: `GET /api/v1/weddings/{id}/reports` (which returns `unsatisfied_preferences` and `plan_history`) is only called by legacy orphaned `ReportsPage.tsx`, not active `FinalPlanSection.tsx`.

---

## Feature 16 — Authentication, Ownership Isolation & Guest Portal

### A. User Perspective
- **Planners** sign in or register on `/login` (or click **Explore Demo**) and only see their own weddings.
- **Guests** verify on `/guest` using Wedding ID + Name + Invitation Code (`SH-GXXX`) and can never access planner data.

### B. Technical Implementation
- [`auth_service.py`](../backend/app/services/auth_service.py):
  - Planner local passwords are salted PBKDF2-HMAC-SHA256 (`100,000` iterations, `hash_password:21`).
  - Planner tokens (`issue_demo_token:39`) carry `"role": "planner"` and `"iss": "shaadisync-local"`.
  - Guest tokens (`issue_guest_token:55`) carry `"role": "guest"`, `"wedding_id"`, `"family_id"`, and `"iss": "shaadisync-guest"`.
  - [`get_current_user`](../backend/app/services/auth_service.py#L184) explicitly rejects `"role": "guest"` tokens with HTTP `403`, and [`verify_wedding_ownership`](../backend/app/services/auth_service.py#L229) enforces `wedding["owner_id"] == user.user_id`.
  - Production Cognito RS256 JWKS verification is implemented in `_decode_cognito_token` (`auth_service.py:78`) when `AUTH_MODE=cognito`.

### C. Status & Limitations
- **Status**: Local planner auth, cross-planner isolation (`403`), and guest-vs-planner token isolation (`403`) tested in `test_api.py`.
- **Limitations**: Frontend has no Cognito login integration yet; Cognito JWKS verification has not been tested against a live User Pool; API Gateway `template.yaml` lacks an unauthenticated route override for `/api/v1/guest/*`.
