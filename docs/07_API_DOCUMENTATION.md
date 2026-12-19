# Part 8 — API Documentation

All communication between the **ShaadiSync React frontend** (both Planner Studio and Guest Website) and the **Python backend** happens over **REST APIs** served by FastAPI (`backend/app/main.py`).

---

## 8.1 APIs Explained in Simple Language

An **API (Application Programming Interface)** is a structured waiter/messenger between two programs:

| Communication Type | Used in ShaadiSync? | How It Works |
| --- | --- | --- |
| **Frontend-to-Backend REST APIs** | **Yes (Core)** | Browser (`fetch()` in [`frontend/src/services/api.ts`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/services/api.ts)) sends JSON over HTTP/HTTPS to FastAPI routes (`/api/v1/...`), authenticating via `Authorization: Bearer <JWT>`. |
| **Backend-to-Database Operations** | **Yes (Core)** | FastAPI handlers call [`BaseRepository`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/base.py) methods (`sqlite3` locally, `boto3` DynamoDB in AWS). |
| **AWS Service APIs** | **Conditional** | Activated only when env vars are configured: `boto3` calls AWS Step Functions (`STEP_FUNCTION_ARN`), DynamoDB (`DATABASE_BACKEND=dynamodb`), Cognito JWKS (`AUTH_MODE=cognito`), and Bedrock (`BEDROCK_ENABLED=true`). |
| **External Third-Party Paid APIs** | **No** | Core planning, CSV import, venue canvas, and OR-Tools seating optimization require **zero external API keys**. |

---

## 8.2 Complete API Inventory

Base path: `/api/v1` (plus root `/health`). Auto-generated interactive Swagger docs are served at `/docs` locally.

### Health & Authentication (`main.py`, `routes/auth.py`)

| Method | Endpoint | Purpose | Backend Handler | Auth Required |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | Returns service health, `database_backend`, `auth_mode`, `bedrock_enabled` | `health_check` (`main.py` L48) | No |
| `POST` | `/api/v1/auth/register` | Create local demo-mode planner account and issue JWT | `register` (`auth.py` L21) | No |
| `POST` | `/api/v1/auth/login` | Verify email + PBKDF2 password and issue planner JWT | `login` (`auth.py` L57) | No |
| `POST` | `/api/v1/auth/demo` | One-click login as demo planner (`usr-demo-planner`) | `demo_login` (`auth.py` L88) | No |
| `GET` | `/api/v1/auth/me` | Return current planner profile | `me` (`auth.py` L113) | Planner JWT |

### Weddings (`routes/weddings.py`) — DB Entity: `weddings`, `activity_logs`

| Method | Endpoint | Purpose | Backend Handler | Auth Required |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/weddings` | Create wedding + optionally generate default tables (`42` x `10`) | `create_wedding` (`weddings.py` L47) | Planner JWT |
| `POST` | `/api/v1/weddings/demo` | Seed/reset 400-guest, 42-table, 45-family demo wedding | `create_demo_wedding` (`weddings.py` L92) | Planner JWT |
| `GET` | `/api/v1/weddings` | List weddings owned by authenticated planner | `list_weddings` (`weddings.py` L101) | Planner JWT |
| `GET` | `/api/v1/weddings/{wedding_id}` | Retrieve wedding metadata, `preferences`, `venue_decor`, `guest_portal` | `get_wedding` (`weddings.py` L110) | Planner JWT + Owner |
| `PATCH` | `/api/v1/weddings/{wedding_id}` | Update wedding info, preference sliders, decor, or portal config | `update_wedding` (`weddings.py` L120) | Planner JWT + Owner |

### Guests (`routes/guests.py`) — DB Entity: `guests`, `weddings`, `activity_logs`

| Method | Endpoint | Purpose | Backend Handler | Auth Required |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/weddings/{wedding_id}/guests` | List all guests with current assigned table & lock flags | `list_guests` (`guests.py` L75) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/guests` | Add one guest (returns `409` if `guest_id` exists) | `create_guest` (`guests.py` L86) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/guests/bulk` | Bulk upsert up to 2,000 guests from CSV import | `bulk_create_guests` (`guests.py` L113) | Planner JWT + Owner |
| `PATCH` | `/api/v1/weddings/{wedding_id}/guests/bulk` | Bulk update RSVP status or family assignment for selected IDs | `bulk_update_guests` (`guests.py` L149) | Planner JWT + Owner |
| `PATCH` | `/api/v1/weddings/{wedding_id}/guests/{guest_id}` | Update single guest details, RSVP, accessibility, warmth, notes | `update_guest` (`guests.py` L175) | Planner JWT + Owner |
| `DELETE` | `/api/v1/weddings/{wedding_id}/guests/{guest_id}` | Delete guest (`204 No Content`) & increment `data_version` | `delete_guest` (`guests.py` L201) | Planner JWT + Owner |

### Venue & Tables (`routes/venue.py`) — DB Entity: `venue_tables`, `weddings`

| Method | Endpoint | Purpose | Backend Handler | Auth Required |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/weddings/{wedding_id}/tables` | List all tables in wedding | `list_tables` (`venue.py` L26) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/tables` | Add a round or rectangular table | `create_table` (`venue.py` L36) | Planner JWT + Owner |
| `PATCH` | `/api/v1/weddings/{wedding_id}/tables/{table_id}` | Update capacity, zone, coordinates, rotation, accessibility | `update_table` (`venue.py` L65) | Planner JWT + Owner |
| `DELETE` | `/api/v1/weddings/{wedding_id}/tables/{table_id}` | Remove table (`204 No Content`) | `delete_table` (`venue.py` L93) | Planner JWT + Owner |
| `GET` | `/api/v1/weddings/{wedding_id}/venue` | Get combined `tables` list + `decor` (stage, gardens, aisles) | `get_venue` (`venue.py` L116) | Planner JWT + Owner |
| `PUT` | `/api/v1/weddings/{wedding_id}/venue` | Save full venue layout (`1..200` tables + `decor`) atomically | `save_venue` (`venue.py` L131) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/venue/apply-template` | Apply one of 6 geometric venue templates (Rounds, Wave, Serpentine, Imperial, Horseshoe, Mixed) | `apply_template` (`venue.py` L169) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/venue/reset` | Reset layout to default 42-table grid | `reset_venue` (`venue.py` L199) | Planner JWT + Owner |

### Constraints (`routes/constraints.py`) — DB Entity: `constraints`, `weddings`

| Method | Endpoint | Purpose | Backend Handler | Auth Required |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/weddings/{wedding_id}/constraints` | List all `keep_apart`, `keep_together`, zone, and stage rules | `list_constraints` (`constraints.py` L21) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/constraints` | Create mandatory or soft rule | `create_constraint` (`constraints.py` L31) | Planner JWT + Owner |
| `PATCH` | `/api/v1/weddings/{wedding_id}/constraints/{rule_id}` | Update rule priority, mandatory flag, or guests | `update_constraint` (`constraints.py` L65) | Planner JWT + Owner |
| `DELETE` | `/api/v1/weddings/{wedding_id}/constraints/{rule_id}` | Remove rule (`204 No Content`) | `delete_constraint` (`constraints.py` L82) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/constraints/parse-nlp` | Optional Bedrock assistant converting English text to rule drafts | `parse_nlp_constraints` (`constraints.py` L105) | Planner JWT + Owner |

### Optimization & Seating (`routes/optimization.py`) — DB Entities: `optimization_jobs`, `seating_plans`, `seating_assignments`

| Method | Endpoint | Purpose | Backend Handler | Auth Required |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/weddings/{wedding_id}/seating/generate` | Queue async fresh CP-SAT solve (`202 Accepted`, returns `job_id`) | `generate_seating` (`optimization.py` L35) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/seating/reoptimize` | Queue async minimum-disruption solve (`is_reoptimization=True`, `202`) | `reoptimize_seating` (`optimization.py` L58) | Planner JWT + Owner |
| `GET` | `/api/v1/weddings/{wedding_id}/jobs/{job_id}` | Poll job status (`pending`/`running`/`completed`/`failed`) + `plan_id` | `get_job` (`optimization.py` L81) | Planner JWT + Owner |
| `GET` | `/api/v1/weddings/{wedding_id}/seating/current` | Fetch currently published plan + assignments (plus `latest_draft`) | `get_current_seating` (`optimization.py` L98) | Planner JWT + Owner |
| `GET` | `/api/v1/weddings/{wedding_id}/seating/plans` | List historical versions of seating plans | `list_plans` (`optimization.py` L128) | Planner JWT + Owner |
| `GET` | `/api/v1/weddings/{wedding_id}/seating/plans/{plan_id}` | Fetch one specific plan version and its assignments | `get_plan` (`optimization.py` L139) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/seating/plans/{plan_id}/publish` | Promote `draft` plan to `published` (verifies `input_data_version`) | `publish_plan` (`optimization.py` L156) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/seating/plans/{plan_id}/restore` | Re-validate historical plan and restore it as active | `restore_plan` (`optimization.py` L186) | Planner JWT + Owner |
| `POST` | `/api/v1/weddings/{wedding_id}/seating/validate-move` | Dry-run validation for drag-and-drop move (returns `{valid, errors}`) | `validate_move` (`optimization.py` L231) | Planner JWT + Owner |
| `PATCH` | `/api/v1/weddings/{wedding_id}/seating/assignments` | Persist validated manual assignments or lock toggles | `patch_assignments` (`optimization.py` L281) | Planner JWT + Owner |

### Dashboard & Reports (`routes/dashboard.py`) — Read-Only Aggregation

| Method | Endpoint | Purpose | Backend Handler | Auth Required |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/weddings/{wedding_id}/dashboard` | Dynamically computed counts, satisfaction %, readiness checklist | `get_dashboard` (`dashboard.py` L22) | Planner JWT + Owner |
| `GET` | `/api/v1/weddings/{wedding_id}/reports` | Table-wise breakdown, unsatisfied preferences, version history | `get_reports` (`dashboard.py` L32) | Planner JWT + Owner |
| `GET` | `/api/v1/weddings/{wedding_id}/reports/csv` | Downloadable UTF-8 CSV seating chart (`text/csv`) | `download_reports_csv` (`dashboard.py` L42) | Planner JWT + Owner |
| `GET` | `/api/v1/weddings/{wedding_id}/activity` | Recent `activity_logs` feed (`?limit=30`) | `list_activity` (`dashboard.py` L59) | Planner JWT + Owner |

### Separate Guest Portal Website (`routes/guest_portal.py`) — Stripped Privacy View

| Method | Endpoint | Purpose | Backend Handler | Auth Required |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/guest/invitation-preview` | Public couple/date/venue welcome banner (zero guest lists or rules) | `invitation_preview` (`guest_portal.py` L127) | None |
| `POST` | `/api/v1/guest/verify` | Verify `guest_name` + `invitation_code` and issue `guest` JWT | `verify_guest` (`guest_portal.py` L173) | None |
| `GET` | `/api/v1/guest/me` | View own RSVP details (`notes` & conflict rules excluded) | `get_guest_me` (`guest_portal.py` L190) | Guest JWT |
| `POST` | `/api/v1/guest/me/rsvp` | Confirm/decline RSVP & accompanying count within `party_limit` | `submit_guest_rsvp` (`guest_portal.py` L202) | Guest JWT |
| `GET` | `/api/v1/guest/me/seating` | View assigned table + public sanitized floor map | `get_guest_seating` (`guest_portal.py` L257) | Guest JWT |

---

### Example Key Contracts

**1. `POST /api/v1/weddings/{wedding_id}/seating/generate` (Request & `202 Accepted` Response)**
```json
// Request Body (optional overrides)
{ "time_limit_seconds": 30.0, "include_pending_guests": false }

// 202 Accepted Response
{
  "wedding_id": "wed-demo-royal",
  "job_id": "job-9f8e7d6c5b4a",
  "status": "pending",
  "solver_status": null,
  "plan_id": null,
  "diagnostics": [],
  "created_at": "2026-12-18T12:00:00+00:00"
}
```

**2. `POST /api/v1/weddings/{wedding_id}/seating/validate-move` (`200 OK` Response)**
```json
// Request Body
{ "guest_id": "G012", "target_table_id": "T04" }

// Validation Rejection Response (HTTP 200 with valid: false)
{
  "valid": false,
  "errors": ["Keep-apart violation: Aarav Mehta and Kabir Khanna are both seated at Table 4."],
  "warnings": []
}
```
*(Or `HTTP 400 Bad Request` on `PATCH /seating/assignments`, or `HTTP 409 Conflict` `{"detail": "Stale plan..."}` when calling `/publish` after modifying guests.)*

---

## 8.3 API Sequence Diagrams

### Add Guest & Import CSV
```mermaid
sequenceDiagram
    actor Planner
    participant UI as GuestCardsSection
    participant API as FastAPI (routes/guests.py)
    participant DB as Repository (SQLite / DynamoDB)
    Planner->>UI: Clicks Add Guest or Uploads CSV (Papa Parse)
    UI->>UI: Maps columns & validates required fields
    UI->>API: POST /guests or POST /guests/bulk (Bearer Planner JWT)
    API->>API: Auth check + Pydantic schema validation
    API->>DB: Insert/Upsert guests + data_version += 1 + log_activity
    DB-->>API: Saved guest records
    API-->>UI: 201 Created (GuestResponse[])
    UI-->>Planner: Updates guest cards & unassigned badge
```

### Generate Seating & Last-Minute Reoptimize
```mermaid
sequenceDiagram
    actor Planner
    participant UI as SeatingCanvasSection / RsvpUpdatesSection
    participant API as FastAPI (routes/optimization.py)
    participant Svc as optimization_service
    participant Solver as OR-Tools CP-SAT
    participant DB as Repository
    Planner->>UI: Clicks Generate Seating / Auto-Reoptimize
    UI->>API: POST /seating/generate (or /reoptimize)
    API->>DB: Create job (status="pending")
    API->>Svc: Submit background worker / start Step Functions
    API-->>UI: 202 Accepted {job_id}
    loop Every ~600ms until completed/failed
        UI->>API: GET /jobs/{job_id}
        API->>DB: Read job row
        API-->>UI: {status: "running" | "completed", plan_id}
    end
    Svc->>DB: build_solver_input() (guests, tables, rules, current plan)
    Svc->>Solver: solve_seating(solver_input)
    Solver-->>Svc: SolverResult (OPTIMAL/FEASIBLE + assignments)
    Svc->>DB: Save draft SeatingPlan & SeatingAssignments, update job="completed"
    UI->>API: GET /seating/plans/{plan_id}
    API-->>UI: 200 OK (draft plan + diff metrics)
    Planner->>UI: Clicks Publish Plan
    UI->>API: POST /seating/plans/{plan_id}/publish
    API->>DB: Verify input_data_version == wedding.data_version -> set current_plan_id
    API-->>UI: 200 OK (published plan)
```

### Guest Confirming RSVP & Viewing Assigned Seat (`/guest`)
```mermaid
sequenceDiagram
    actor Guest
    participant GUI as GuestWebsitePage (/guest)
    participant API as FastAPI (routes/guest_portal.py)
    participant DB as Repository
    Guest->>GUI: Opens /guest & enters Name + Invitation Code
    GUI->>API: POST /api/v1/guest/verify
    API->>DB: Match guest name & invitation_code
    API-->>GUI: 200 OK {access_token (role="guest")}
    Guest->>GUI: Clicks "Confirm Attendance"
    GUI->>API: POST /api/v1/guest/me/rsvp (Guest JWT)
    API->>DB: Validate party_limit -> update rsvp_status -> data_version += 1 -> log activity
    API-->>GUI: 200 OK (updated profile)
    Guest->>GUI: Opens "Find My Seat"
    GUI->>API: GET /api/v1/guest/me/seating (Guest JWT)
    API->>DB: Read wedding.current_plan_id -> own table + sanitized map
    API-->>GUI: 200 OK (table number/zone/map, zero private rules/other guests)
```

---

## 8.4 External Dependencies and Costs

| Dependency | Purpose | API Key / Cost | Required for Core App? |
| --- | --- | --- | --- |
| **Google OR-Tools (`ortools`)** | Runs locally/in-container as open-source C++/Python library | **No key, Free (Apache 2.0)** | **Yes** — core solver |
| **Papa Parse (`papaparse`)** | Client-side CSV parsing in browser | **No key, Free (MIT)** | Yes (for CSV import) |
| **Amazon Bedrock (Optional)** | Natural-language constraint parsing (`/constraints/parse-nlp`) | AWS IAM credentials, pay-per-token when invoked | **No** — disabled by default (`BEDROCK_ENABLED=false`) |
| **AWS Hosting Services** | Amplify, API Gateway, Lambda, Step Functions, DynamoDB, Cognito | AWS account billing once deployed | **No** for local dev (SQLite + local demo auth work offline at zero cost) |
