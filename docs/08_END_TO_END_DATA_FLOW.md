# Part 9 — Complete End-to-End Data Flow

This document connects every layer of **ShaadiSync** into one continuous story: a wedding planner loads/imports **400 guests**, designs the **venue layout**, sets **rules**, runs the **CP-SAT solver**, handles a **last-minute family confirmation**, and lets that family **look up their table on the guest portal**.

---

## End-to-End Architecture Flow

```mermaid
sequenceDiagram
    actor Planner
    actor Guest
    participant UI as React Frontend (/planner & /guest)
    participant API as FastAPI REST Layer
    participant Svc as Backend Services
    participant Solver as OR-Tools CP-SAT + Validator
    participant DB as SQLite (local) / DynamoDB (AWS)

    Note over Planner,DB: Stage 1: Import 400 Guests & Venue Setup
    Planner->>UI: Uploads 400-guest CSV / applies venue template
    UI->>UI: Papa Parse validates CSV -> sends JSON arrays
    UI->>API: POST /guests/bulk & PUT /venue (Planner JWT)
    API->>DB: Upserts guests + 42 tables, increments data_version

    Note over Planner,DB: Stage 2: Constraints & Initial Seating Generation
    Planner->>UI: Adds keep_apart rule & clicks Generate Seating
    UI->>API: POST /constraints & POST /seating/generate
    API->>DB: Creates optimization_job (pending), returns 202 Accepted
    Svc->>DB: Reads wedding, 400 guests, 42 tables, rules (data_version=V1)
    Svc->>Solver: Runs run_preflight_checks() + solve_seating()
    Solver-->>Svc: Returns valid assignments (OPTIMAL/FEASIBLE)
    Svc->>DB: Saves Plan V1 (publication_status="draft") & completes job
    Planner->>UI: Reviews Canvas & clicks Publish
    UI->>API: POST /seating/plans/{p1}/publish -> sets current_plan_id=p1

    Note over Planner,DB: Stage 3: Last-Minute Family RSVP & Reoptimization
    Guest->>UI: Opens /guest -> verifies invite code -> Confirms RSVP
    UI->>API: POST /guest/me/rsvp (Guest JWT)
    API->>DB: Updates guest.rsvp_status="confirmed", bumps data_version=V2
    Planner->>UI: Sees New RSVP alert -> clicks Auto-Reoptimize
    UI->>API: POST /seating/reoptimize
    Svc->>Solver: Passes previous_assignments from p1 + high move penalty w_move
    Solver-->>Svc: Seats new family with minimum disruption -> saves Plan V2 (draft)
    Planner->>UI: Reviews moved guests delta -> clicks Accept & Publish
    UI->>API: POST /seating/plans/{p2}/publish (V1 archived, V2 published)

    Note over Planner,DB: Stage 4: Guest Seat Lookup
    Guest->>UI: Clicks "Find My Seat" on /guest
    UI->>API: GET /api/v1/guest/me/seating
    API->>DB: Reads current_plan_id (p2) & sanitized venue tables
    API-->>UI: Highlights Guest's Table on Read-Only Venue Map
```

---

## Stage-by-Stage Execution Walkthrough

### Stage 1 — Importing 400 Guests & Configuring the Venue
1. **User:** Opens `/planner`, clicks **Import CSV** in `GuestCardsSection.tsx`, selects a 400-guest CSV file, then chooses the **Classic Round Tables** template in `VenueDesignerSection.tsx` and saves the floor plan.
2. **Frontend:** Papa Parse parses all 400 CSV rows in browser memory, renders a validation preview, and calls `api.bulkImportGuests()` and `api.saveVenue()`.
3. **API & Backend:** `routes/guests.py` validates up to 2,000 `GuestCreate` models via Pydantic; `routes/venue.py` validates 42 `TableCreate` geometries and zones (`warm`, `regular`, `cold`, `is_accessible`, `wheelchair_capacity`).
4. **Database:** `SQLiteRepository` / `DynamoDBRepository` writes 400 `guests` rows and 42 `venue_tables` rows under `wedding_id`, bumping `weddings.data_version`.
5. **User Sees:** Compact guest cards grouped by family with wheelchair/warm/RSVP badges, plus 42 styled banquet tables rendered inside the architectural SVG canvas.

### Stage 2 — Adding Constraints & Generating the Initial Plan
1. **User:** Opens the **Rules** modal (`RulesModal.tsx`), adds a mandatory `keep_apart` pair (`Rajesh Uncle` vs `Suresh Uncle`), sets priority sliders (`80 / 75 / 85`), and clicks **Generate Seating** in `SeatingCanvasSection.tsx`.
2. **Frontend:** Calls `POST /constraints`, `PATCH /weddings/{id}` (saving `preferences_json`), and `POST /seating/generate`, receiving `202 Accepted { job_id }` and polling `GET /jobs/{job_id}` every ~600ms.
3. **Backend & Solver:** `execute_optimization_job()` builds a snapshot (`build_solver_input()` -> `input_data_version`), confirms capacity/accessibility in `run_preflight_checks()`, constructs ~16,800 boolean variables in `solve_seating()` (`engine.py`), seeds greedy family hints, and runs 4 CP-SAT search workers for up to 30 seconds.
4. **Validation & Save:** `validate_assignments()` independently checks every hard constraint. Finding zero errors, the backend writes `plan_version = 1` (`draft`) and 360+ `seating_assignments` rows, then marks the job `"completed"`.
5. **User Sees:** The canvas populates with circular/rectangular tables showing guest pills around each perimeter (`8/10`). Clicking **Publish Plan** calls `POST .../publish`, verifying `input_data_version == wedding.data_version` and updating `weddings.current_plan_id`.

### Stage 3 — Handling a Last-Minute Family RSVP
1. **Guest / Planner Update:** Either a pending family (`F45`, 4 guests) confirms on the `/guest` portal (`POST /api/v1/guest/me/rsvp`), or the planner updates their RSVP card in `RsvpUpdatesSection.tsx`.
2. **Database:** Updates those 4 guest rows to `rsvp_status = "confirmed"`, logs `activity_logs` entries, and increments `weddings.data_version`. Notice the existing published `Plan V1` stays **untouched and valid** for already-seated guests.
3. **Minimum-Disruption Reoptimization:** Planner sees the highlighted **New RSVPs** strip and clicks **Auto-Reoptimize** (`POST /seating/reoptimize`). `build_solver_input()` passes `Plan V1`'s assignments into `previous_assignments`. CP-SAT sets `w_move = minimize_changes_weight * 28` so existing guests stay put unless a swap is strictly needed to seat all 4 newcomers together or satisfy mandatory rules.
4. **Review & Publish:** `Plan V2` saves as a `draft` with exact diff metrics (`guests_moved`, `tables_affected`). Planner inspects the yellow/green highlights in the UI and clicks **Accept & Publish**, archiving `Plan V1` and making `Plan V2` live.

### Stage 4 — Guest Finds Their Seat Without Seeing Admin Data
1. **User:** Guest opens `/guest`, verifies `full_name` + `invitation_code`, and taps **Find My Seat**.
2. **Backend:** `routes/guest_portal.py` reads `weddings.current_plan_id` (`Plan V2`), extracts only that guest's `table_id` (plus optionally their immediate `family_id` members if `show_family_assignments` is enabled), strips all private `notes` and `constraints`, and returns sanitized table positions.
3. **User Sees:** An invitation card displaying *"You are seated at Table 14 (Warm Zone)"* alongside a calm read-only floor plan highlighting Table 14.
