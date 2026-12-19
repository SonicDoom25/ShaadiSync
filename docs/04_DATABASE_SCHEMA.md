# Part 5 — Database Schema and Data Management

This document explains how **ShaadiSync** stores, links, versions, and protects data in both local development (**SQLite**) and AWS production (**Amazon DynamoDB**), based strictly on the actual repository code in [`backend/app/repositories/`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/__init__.py).

---

## 5.1 Database Technology

ShaadiSync uses the **Repository Pattern** ([`BaseRepository`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/base.py)) so the API routes, optimization service, and solver never write raw SQL or DynamoDB queries directly. The active database backend is selected at startup by [`get_repository()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/__init__.py#L13-L21) using `DATABASE_BACKEND`:

| Aspect | Local Development (`SQLiteRepository`) | AWS Production (`DynamoDBRepository`) | Browser Storage (`localStorage`) |
| --- | --- | --- | --- |
| **Type** | Relational SQL database (file-backed) | Managed NoSQL key-value / wide-column | Client-side key-value cache |
| **Implementation** | [`SQLiteRepository`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/sqlite_repo.py) using Python's built-in `sqlite3` | [`DynamoDBRepository`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/dynamodb_repo.py) using `boto3` | Browser APIs in [`useAuthWedding.tsx`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/hooks/useAuthWedding.tsx) & [`GuestWebsitePage.tsx`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/pages/GuestWebsitePage.tsx) |
| **Location** | `./shaadisync.db` (`SQLITE_DB_PATH` in [`config.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/config.py#L20)) | AWS Table `ShaadiSyncTable` in `ap-south-1` (`DYNAMODB_TABLE_NAME`) | End-user's browser |
| **Connection** | Per-operation `sqlite3.connect()` with `PRAGMA journal_mode=WAL`, `PRAGMA foreign_keys=ON`, `timeout=30.0` | `boto3.resource("dynamodb").Table(table_name)` | Direct JS `window.localStorage` |
| **Survives restart?** | **Yes** — written to disk (`shaadisync.db`) | **Yes** — durable AWS cloud storage | **Yes** — only stores auth session tokens (`shaadisync_token`, `shaadisync_user`, `shaadisync_wedding_id`, `shaadisync_guest_token`), **not** wedding/guest records |
| **Suitability** | Ideal for local hackathon dev & automated tests without AWS credentials | Ideal for serverless AWS Lambda (zero connection pooling overhead, pay-per-request billing) | Appropriate for JWT session tokens only; domain data is **not** mocked in `localStorage` |

> **Why this matters for beginners:** Notice that ShaadiSync **does not** use `localStorage` or hardcoded JS arrays as its main database. Every guest edit, RSVP update, venue layout change, and seating plan lives in the Python backend's SQLite file locally (and DynamoDB on AWS), so refreshing the browser keeps all data intact.

---

## 5.2 Complete Database Schema

In [`SQLiteRepository._init_db()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/sqlite_repo.py#L46-L202), ShaadiSync creates **9 relational tables** (plus additive migrations in `_ensure_columns()`). In DynamoDB, all 9 logical entities share **1 single table** using composite keys.

### 1. `users`
Represents registered wedding planners and demo planner accounts. Used by login/registration and wedding ownership checks.

| Field name | Data type | Required / Optional | Key / Constraint | Default | Purpose | Example value |
| --- | --- | --- | --- | --- | --- | --- |
| `user_id` | `TEXT` | Required | `PRIMARY KEY` | Generated UUID prefix (`usr-...`) | Unique planner identifier | `"usr-demo-planner"` |
| `email` | `TEXT` | Required | `UNIQUE NOT NULL` | — | Login identifier | `"demo@shaadisync.in"` |
| `full_name` | `TEXT` | Required | `NOT NULL` | — | Planner's display name in header | `"Ananya Kapoor"` |
| `organization` | `TEXT` | Optional | Nullable | `NULL` | Event company name | `"Marigold & Co."` |
| `password_hash` | `TEXT` | Required | `NOT NULL` | `""` | PBKDF2-HMAC-SHA256 `salt$digest` | `"8a2b...$f91c..."` |
| `is_demo` | `INTEGER` | Required | `NOT NULL` | `0` | Flags synthetic demo account (`0`/`1`) | `1` |
| `created_at` | `TEXT` | Required | `NOT NULL` | UTC ISO-8601 | Account creation timestamp | `"2026-12-18T10:00:00+00:00"` |

*(Note: Individual wedding guests do **not** have rows in `users`; they authenticate via `invitation_code` in `guests`.)*

---

### 2. `weddings`
Root entity representing one wedding event. Stores couple metadata, optimistic locking version (`data_version`), active published plan ID, and JSON settings bags.

| Field name | Data type | Required / Optional | Key / Constraint | Default | Purpose | Example value |
| --- | --- | --- | --- | --- | --- | --- |
| `wedding_id` | `TEXT` | Required | `PRIMARY KEY` | Generated (`wed-...`) | Unique wedding scope key | `"wed-demo-royal"` |
| `owner_id` | `TEXT` | Required | `NOT NULL`, `FK -> users(user_id) ON DELETE CASCADE` | — | Owner checked on every planner API call | `"usr-demo-planner"` |
| `wedding_name` | `TEXT` | Required | `NOT NULL` | — | Display title | `"Sharma–Kapoor Winter Wedding"` |
| `bride_name` | `TEXT` | Required | `NOT NULL` | — | Bride's name (shown on planner & guest portal) | `"Meera Sharma"` |
| `groom_name` | `TEXT` | Required | `NOT NULL` | — | Groom's name | `"Rohan Kapoor"` |
| `event_date` | `TEXT` | Required | `NOT NULL` | — | Event date string (`YYYY-MM-DD`) | `"2026-12-20"` |
| `venue_name` | `TEXT` | Required | `NOT NULL` | — | Physical venue display name | `"Umaid Heritage Ballroom"` |
| `expected_guests` | `INTEGER` | Required | `NOT NULL` | `400` | Target headcount from wedding setup | `400` |
| `notes` | `TEXT` | Optional | — | `""` | Planner notes | `"Winter garden + heaters"` |
| `created_at` | `TEXT` | Required | `NOT NULL` | UTC ISO-8601 | Creation timestamp | `"2026-12-18T10:00:00+00:00"` |
| `updated_at` | `TEXT` | Required | `NOT NULL` | UTC ISO-8601 | Last modification timestamp | `"2026-12-18T10:35:00+00:00"` |
| `data_version` | `INTEGER` | Required | `NOT NULL` | `1` | Monotonic version bumped on every guest/table/rule edit | `14` |
| `current_plan_id` | `TEXT` | Optional | Nullable | `NULL` | ID of the currently published `seating_plans` row | `"plan-a1b2c3d4"` |
| `is_demo` | `INTEGER` | Required | `NOT NULL` | `0` | Flags seeded demo wedding (`0`/`1`) | `1` |
| `preferences_json` | `TEXT` | Required | `NOT NULL` | `"{}"` | JSON dict holding solver slider weights & thresholds | `{"family_grouping_weight":80,"warm_seating_weight":75,...}` |
| `venue_decor_json` | `TEXT` | Required | `NOT NULL` | `"{}"` | JSON storing floor-plan stage, entrances, decor elements, `min_aisle_width_cm`, template ID | `{"template_id":"classic_round","min_aisle_width_cm":120,...}` |
| `guest_portal_json` | `TEXT` | Required | `NOT NULL` | `"{}"` | JSON storing guest invite welcome message, RSVP deadline, dress code, `show_family_assignments` | `{"show_family_assignments":true,"welcome_message":"..."}` |

---

### 3. `guests`
Represents invited individuals. Notice there is **no separate `families` table** — family grouping is normalized logically through `family_id` and `family_name` columns on each guest row. RSVP records are also stored directly on the guest (`rsvp_status`, `party_limit`).

| Field name | Data type | Required / Optional | Key / Constraint | Default | Purpose | Example value |
| --- | --- | --- | --- | --- | --- | --- |
| `wedding_id` | `TEXT` | Required | Composite `PK (wedding_id, guest_id)`, `FK -> weddings ON DELETE CASCADE` | — | Scopes guest to one wedding | `"wed-demo-royal"` |
| `guest_id` | `TEXT` | Required | Composite `PK` | Assigned or `G-...` | Unique ID within the wedding (used in CSV & solver) | `"G001"` |
| `full_name` | `TEXT` | Required | `NOT NULL` | — | Guest's name | `"Dadi Kamla Sharma"` |
| `family_id` | `TEXT` | Required | `NOT NULL` | `"FAM-IND"` | Identifier shared by relatives for family grouping | `"F01"` |
| `family_name` | `TEXT` | Required | `NOT NULL` | `"Individual"` | Display family surname/label | `"Sharma Family"` |
| `wedding_side` | `TEXT` | Required | `NOT NULL` | `"bride"` | `"bride"`, `"groom"`, or `"both"` | `"bride"` |
| `age_category` | `TEXT` | Required | `NOT NULL` | `"adult"` | `"child"`, `"adult"`, or `"senior"` | `"senior"` |
| `rsvp_status` | `TEXT` | Required | `NOT NULL` | `"pending"` | `"confirmed"`, `"pending"`, or `"declined"` | `"confirmed"` |
| `wheelchair_required` | `INTEGER` | Required | `NOT NULL` | `0` | Hard constraint: must sit at accessible table (`0`/`1`) | `0` |
| `warm_seating_required` | `INTEGER` | Required | `NOT NULL` | `0` | Hard constraint: must sit in `warm` zone (`0`/`1`) | `1` |
| `warm_seating_preferred` | `INTEGER` | Required | `NOT NULL` | `0` | Soft constraint: penalty if not in `warm` zone (`0`/`1`) | `1` |
| `preferred_zone` | `TEXT` | Optional | Nullable | `NULL` | Optional zone (`"warm"`, `"regular"`, `"near_stage"`, `"vip"`, etc.) | `"warm"` |
| `notes` | `TEXT` | Optional | `NOT NULL` | `""` | Private planner notes (stripped from `/guest/*` APIs) | `"Needs heater proximity"` |
| `invitation_code` | `TEXT` | Optional | `NOT NULL` | Auto-generated 6+ chars (e.g., `SS001...`) | Passwordless code for guest portal `/guest` verification | `"SHARMA1"` |
| `party_limit` | `INTEGER` | Required | `NOT NULL` | `1` | Max headcount metadata field for invitation allocation | `4` |
| `companion_of_guest_id` | `TEXT` | Optional | Nullable | `NULL` | Links a companion guest to a wheelchair user in DB/UI *(note: not read by solver)* | `"G002"` |

---

### 4. `venue_tables`
Represents banquet tables on the floor plan canvas, including their coordinates, physical geometry, thermal zone, and accessibility attributes.

| Field name | Data type | Required / Optional | Key / Constraint | Default | Purpose | Example value |
| --- | --- | --- | --- | --- | --- | --- |
| `wedding_id` | `TEXT` | Required | Composite `PK (wedding_id, table_id)`, `FK -> weddings ON DELETE CASCADE` | — | Wedding scope | `"wed-demo-royal"` |
| `table_id` | `TEXT` | Required | Composite `PK` | Assigned or `T...` | Unique table key within wedding | `"T01"` |
| `table_name` | `TEXT` | Required | `NOT NULL` | — | Label rendered on canvas & guest seat cards | `"Table 1 — Royal Warm"` |
| `capacity` | `INTEGER` | Required | `NOT NULL` | `10` | Total seats available at table | `10` |
| `wheelchair_capacity` | `INTEGER` | Required | `NOT NULL` | `0` | Max wheelchair users if `is_accessible=1` | `2` |
| `companion_capacity` | `INTEGER` | Required | `NOT NULL` | `2` | Companion seat allowance shown in UI *(note: not enforced by solver)* | `2` |
| `zone` | `TEXT` | Required | `NOT NULL` | `"regular"` | `"warm"`, `"regular"`, or `"cold"` | `"warm"` |
| `is_accessible` | `INTEGER` | Required | `NOT NULL` | `0` | Planner-confirmed wheelchair suitability (`0`/`1`) | `1` |
| `position_x` | `REAL` | Required | `NOT NULL` | `120.0` | Horizontal SVG canvas coordinate (`0`–`1000` design space) | `180.0` |
| `position_y` | `REAL` | Required | `NOT NULL` | `120.0` | Vertical SVG canvas coordinate (`< 280` = near stage by default) | `210.0` |
| `shape` | `TEXT` | Required | `NOT NULL` | `"round"` | Visual shape (`"round"`, `"rect"`, `"serpentine"`) | `"round"` |
| `rotation` | `REAL` | Required | `NOT NULL` | `0.0` | Visual rotation angle in degrees | `0.0` |
| `width` | `REAL` | Required | `NOT NULL` | `72.0` | Visual width in canvas pixels | `72.0` |
| `height` | `REAL` | Required | `NOT NULL` | `72.0` | Visual height in canvas pixels | `72.0` |
| `is_vip` | `INTEGER` | Required | `NOT NULL` | `0` | Flags VIP tables (`0`/`1`) | `1` |

---

### 5. `constraints`
Stores seating rules (mandatory hard rules and optional preferences) referencing guests, families, or target zones.

| Field name | Data type | Required / Optional | Key / Constraint | Default | Purpose | Example value |
| --- | --- | --- | --- | --- | --- | --- |
| `wedding_id` | `TEXT` | Required | Composite `PK (wedding_id, rule_id)`, `FK -> weddings ON DELETE CASCADE` | — | Wedding scope | `"wed-demo-royal"` |
| `rule_id` | `TEXT` | Required | Composite `PK` | `R-...` | Unique rule identifier | `"R-01"` |
| `rule_type` | `TEXT` | Required | `NOT NULL` | — | `"keep_apart"`, `"keep_together"`, `"prefer_near_stage"`, `"prefer_zone"` | `"keep_apart"` |
| `guest_ids_json` | `TEXT` | Required | `NOT NULL` | `"[]"` | JSON array of participating `guest_id`s | `["G003","G006"]` |
| `family_id` | `TEXT` | Optional | Nullable | `NULL` | Family target for family-level stage/zone rules | `"F01"` |
| `target_zone` | `TEXT` | Optional | Nullable | `NULL` | Target zone when `rule_type == "prefer_zone"` | `"warm"` |
| `priority` | `INTEGER` | Required | `NOT NULL` | `80` | Weight (`0`–`100`) used when rule is optional | `90` |
| `is_mandatory` | `INTEGER` | Required | `NOT NULL` | `1` | `1` = hard CP-SAT constraint, `0` = objective penalty | `1` |
| `description` | `TEXT` | Optional | `NOT NULL` | `""` | Human-readable rule label | `"Keep Rajesh & Suresh separate"` |

---

### 6. `seating_plans`
Stores metadata, solver status, execution metrics, diagnostics, and publication state (`draft` vs `published` vs `archived`) for every generated or manually edited plan version.

| Field name | Data type | Required / Optional | Key / Constraint | Default | Purpose | Example value |
| --- | --- | --- | --- | --- | --- | --- |
| `wedding_id` | `TEXT` | Required | Composite `PK (wedding_id, plan_id)`, `FK -> weddings ON DELETE CASCADE` | — | Wedding scope | `"wed-demo-royal"` |
| `plan_id` | `TEXT` | Required | Composite `PK` | `plan-...` | Unique plan version ID | `"plan-9f8e7d6c"` |
| `plan_version` | `INTEGER` | Required | `NOT NULL` | Incremental `1, 2, ...` | Sequential version number | `2` |
| `input_data_version` | `INTEGER` | Required | `NOT NULL` | Wedding's `data_version` | Snapshot version verified during `publish` | `14` |
| `solver_status` | `TEXT` | Required | `NOT NULL` | — | `"OPTIMAL"`, `"FEASIBLE"`, `"INFEASIBLE"`, `"UNKNOWN"`, `"MODEL_INVALID"`, `"PRECHECK_FAILED"`, `"MANUAL"` | `"FEASIBLE"` |
| `optimization_score` | `REAL` | Optional | Nullable | `NULL` | Raw CP-SAT integer objective value | `1420.0` |
| `created_at` | `TEXT` | Required | `NOT NULL` | UTC ISO-8601 | When plan was generated | `"2026-12-18T11:02:14+00:00"` |
| `computation_time` | `REAL` | Required | `NOT NULL` | `0.0` | Total solver + build duration in seconds | `14.72` |
| `statistics_json` | `TEXT` | Required | `NOT NULL` | `"{}"` | JSON metrics (`assigned_guests`, `families_split`, `guests_moved`, etc.) | `{"assigned_guests":360,"guests_moved":2}` |
| `diagnostics_json` | `TEXT` | Required | `NOT NULL` | `"[]"` | JSON array of infeasibility/timeout diagnostics | `[]` |
| `publication_status` | `TEXT` | Required | `NOT NULL` | `"draft"` | `"draft"`, `"published"`, or `"archived"` | `"published"` |

---

### 7. `seating_assignments`
Stores individual `guest_id -> table_id` mappings belonging to one `seating_plans` version. Separating this from `seating_plans` avoids unbounded growth inside a single DynamoDB item.

| Field name | Data type | Required / Optional | Key / Constraint | Default | Purpose | Example value |
| --- | --- | --- | --- | --- | --- | --- |
| `wedding_id` | `TEXT` | Required | Composite `PK (wedding_id, plan_id, guest_id)`, `FK -> seating_plans ON DELETE CASCADE` | — | Wedding scope | `"wed-demo-royal"` |
| `plan_id` | `TEXT` | Required | Composite `PK`, `FK` | — | Plan version owning this seat | `"plan-9f8e7d6c"` |
| `guest_id` | `TEXT` | Required | Composite `PK` | — | Assigned guest *(no FK to `guests`)* | `"G001"` |
| `table_id` | `TEXT` | Required | `NOT NULL` | — | Assigned table *(no FK to `venue_tables`)* | `"T01"` |
| `is_locked` | `INTEGER` | Required | `NOT NULL` | `0` | `1` = solver must keep this guest at `table_id` | `1` |

---

### 8. `optimization_jobs`
Tracks asynchronous solver execution (background `ThreadPoolExecutor` locally, AWS Step Functions in production) so `POST .../generate` and `/reoptimize` can return `202 Accepted` immediately.

| Field name | Data type | Required / Optional | Key / Constraint | Default | Purpose | Example value |
| --- | --- | --- | --- | --- | --- | --- |
| `wedding_id` | `TEXT` | Required | Composite `PK (wedding_id, job_id)`, `FK -> weddings ON DELETE CASCADE` | — | Wedding scope | `"wed-demo-royal"` |
| `job_id` | `TEXT` | Required | Composite `PK` | `job-...` | Polled via `GET .../jobs/{job_id}` | `"job-3344aabb"` |
| `status` | `TEXT` | Required | `NOT NULL` | `"pending"` | `"pending"`, `"running"`, `"completed"`, `"failed"` | `"completed"` |
| `solver_status` | `TEXT` | Optional | Nullable | `NULL` | Mirror of `SolverOutcomeStatus` once done | `"FEASIBLE"` |
| `plan_id` | `TEXT` | Optional | Nullable | `NULL` | Resulting `seating_plans.plan_id` (if valid) | `"plan-9f8e7d6c"` |
| `execution_arn` | `TEXT` | Optional | Nullable | `NULL` | Step Functions ARN in AWS mode | `"arn:aws:states:..."` |
| `error_message` | `TEXT` | Optional | Nullable | `NULL` | Failure summary if precheck/solver failed | `NULL` |
| `diagnostics_json` | `TEXT` | Required | `NOT NULL` | `"[]"` | Human-readable failure or timeout hints | `[]` |
| `created_at` | `TEXT` | Required | `NOT NULL` | UTC ISO-8601 | Job submission time | `"2026-12-18T11:02:00+00:00"` |
| `completed_at` | `TEXT` | Optional | Nullable | `NULL` | Job completion time | `"2026-12-18T11:02:15+00:00"` |

---

### 9. `activity_logs`
Audit trail displayed in the planner overview and dashboard activity feed.

| Field name | Data type | Required / Optional | Key / Constraint | Default | Purpose | Example value |
| --- | --- | --- | --- | --- | --- | --- |
| `wedding_id` | `TEXT` | Required | Composite `PK (wedding_id, activity_id)`, `FK -> weddings ON DELETE CASCADE` | — | Wedding scope | `"wed-demo-royal"` |
| `activity_id` | `TEXT` | Required | Composite `PK` | `act-...` | Unique log entry ID | `"act-77889900"` |
| `activity_type` | `TEXT` | Required | `NOT NULL` | — | Event category (e.g., `guest_added`, `guest_rsvp`, `plan_published`) | `"guest_rsvp"` |
| `description` | `TEXT` | Required | `NOT NULL` | — | Short human-readable summary | `"Guest portal RSVP: Dadi Kamla Sharma -> confirmed"` |
| `timestamp` | `TEXT` | Required | `NOT NULL` | UTC ISO-8601 | Chronological sort field | `"2026-12-18T11:01:00+00:00"` |

---

### How DynamoDB Stores All 9 Entities in One Table
[`DynamoDBRepository`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/dynamodb_repo.py) uses a **Single-Table Design** (`ShaadiSyncTable` defined in [`infrastructure/template.yaml`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/infrastructure/template.yaml#L49-L72)):

- **Main Table Keys:** `PK` (Partition Key), `SK` (Sort Key)
- **Global Secondary Index (`GSI1`):** `GSI1PK`, `GSI1SK` (used to list all weddings owned by one planner via `OWNER#<owner_id>`, and look up users by email via `USER#<email>`)

| Logical Entity | DynamoDB `PK` | DynamoDB `SK` | `GSI1PK` / `GSI1SK` |
| --- | --- | --- | --- |
| `users` | `USER#<email>` | `PROFILE` | `USERID#<user_id>` / `PROFILE` |
| `weddings` | `WEDDING#<wedding_id>` | `METADATA` | `OWNER#<owner_id>` / `WEDDING#<wedding_id>` |
| `guests` | `WEDDING#<wedding_id>` | `GUEST#<guest_id>` | — |
| `venue_tables` | `WEDDING#<wedding_id>` | `TABLE#<table_id>` | — |
| `constraints` | `WEDDING#<wedding_id>` | `RULE#<rule_id>` | — |
| `seating_plans` | `WEDDING#<wedding_id>` | `PLAN#<plan_id>` | — |
| `seating_assignments` | `WEDDING#<wedding_id>` | `ASSIGN#<plan_id>#<guest_id>` | — |
| `optimization_jobs` | `WEDDING#<wedding_id>` | `JOB#<job_id>` | — |
| `activity_logs` | `WEDDING#<wedding_id>` | `ACTIVITY#<timestamp>#<activity_id>` | — |

---

## 5.3 Database Relationships

```mermaid
erDiagram
    USERS ||--o{ WEDDINGS : "owns (owner_id)"
    WEDDINGS ||--o{ GUESTS : "contains (wedding_id)"
    WEDDINGS ||--o{ VENUE_TABLES : "has layout (wedding_id)"
    WEDDINGS ||--o{ CONSTRAINTS : "defines rules (wedding_id)"
    WEDDINGS ||--o{ SEATING_PLANS : "versions (wedding_id)"
    WEDDINGS ||--o{ OPTIMIZATION_JOBS : "runs (wedding_id)"
    WEDDINGS ||--o{ ACTIVITY_LOGS : "records (wedding_id)"
    SEATING_PLANS ||--o{ SEATING_ASSIGNMENTS : "contains (wedding_id, plan_id)"
    GUESTS |o--o{ SEATING_ASSIGNMENTS : "assigned via guest_id (app-enforced)"
    VENUE_TABLES |o--o{ SEATING_ASSIGNMENTS : "receives table_id (app-enforced)"
    GUESTS ||--o{ GUESTS : "family_id / companion_of_guest_id (logical)"
```

**Database-Enforced vs. Application-Enforced Relationships:**
- **SQLite enforces** cascading deletes from `users -> weddings` and from `weddings -> guests / venue_tables / constraints / seating_plans / optimization_jobs / activity_logs`, plus `seating_plans -> seating_assignments`.
- **Application code enforces** (SQLite does *not* have FKs for):
  - `seating_assignments.guest_id -> guests.guest_id` and `seating_assignments.table_id -> venue_tables.table_id`.
  - `constraints.guest_ids_json` and `constraints.family_id`.
  - `weddings.current_plan_id -> seating_plans.plan_id`.
  - **DynamoDB enforces zero foreign keys** — every link (`PK`/`SK` queries and `GSI1` lookups) is managed in Python inside `DynamoDBRepository`.

---

## 5.4 Example Database Records

Consider a small 6-guest winter wedding (`W-101`) with 2 families and 3 tables:

1. **`weddings` row**:
   ```json
   {
     "wedding_id": "W-101", "owner_id": "usr-demo-planner",
     "wedding_name": "Sharma-Verma Reception", "bride_name": "Ananya", "groom_name": "Kabir",
     "event_date": "2026-12-20", "venue_name": "Crystal Lawn Hall",
     "data_version": 5, "current_plan_id": "plan-001",
     "preferences_json": "{\"family_grouping_weight\":80,\"warm_seating_weight\":75,\"minimize_changes_weight\":85}"
   }
   ```
2. **`venue_tables` rows (3 tables)**:
   - `T01` (`"Warm Accessible 1"`): `capacity=4, zone="warm", is_accessible=1, wheelchair_capacity=2, position_y=180`
   - `T02` (`"Central Main 2"`): `capacity=4, zone="regular", is_accessible=0, wheelchair_capacity=0, position_y=320`
   - `T03` (`"Garden Door 3"`): `capacity=4, zone="cold", is_accessible=0, wheelchair_capacity=0, position_y=540`
3. **`guests` rows (6 guests across Families `F01` Sharma & `F02` Verma)**:
   - `G01`: `"Dadi Kamla"`, `family_id="F01"`, `age_category="senior"`, `rsvp_status="confirmed"`, `warm_seating_required=1`
   - `G02`: `"Nana Mohan"`, `family_id="F01"`, `age_category="senior"`, `rsvp_status="confirmed"`, `wheelchair_required=1`, `warm_seating_required=1`
   - `G03`: `"Rajesh Uncle"`, `family_id="F01"`, `age_category="adult"`, `rsvp_status="confirmed"`
   - `G04`: `"Priya"`, `family_id="F02"`, `age_category="adult"`, `rsvp_status="confirmed"`
   - `G05`: `"Vikram"`, `family_id="F02"`, `age_category="adult"`, `rsvp_status="confirmed"`
   - `G06`: `"Suresh Uncle"`, `family_id="F02"`, `age_category="adult"`, `rsvp_status="confirmed"`
4. **`constraints` row (1 conflict rule)**:
   - `R-01`: `rule_type="keep_apart"`, `guest_ids_json='["G03","G06"]'`, `is_mandatory=1`
5. **`seating_plans` + `seating_assignments` rows**:
   - `plan-001` (`input_data_version=5`, `solver_status="OPTIMAL"`, `publication_status="published"`):
   - Assignments: `G01->T01`, `G02->T01`, `G03->T01` (keeps `F01` together at warm+accessible `T01`), and `G04->T02`, `G05->T02`, `G06->T02` (keeps `F02` at `T02`, away from `G03` and avoiding cold `T03`).

**How the backend retrieves this to run the solver:** [`build_solver_input()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/optimization_service.py#L40-L120) reads the wedding, its `guests`, `venue_tables`, `constraints`, and existing `seating_assignments` (if `current_plan_id` exists), converting SQLite integers back to Python booleans inside immutable `SolverGuest`, `SolverTable`, and `SolverRule` dataclasses.

---

## 5.5 How the Schema Supports the Problem Statement

| Problem Requirement | Relevant Entity | Relevant Fields | Backend Logic | Satisfaction Status |
| --- | --- | --- | --- | --- |
| Assign guests to tables | `seating_assignments`, `seating_plans` | `plan_id`, `guest_id`, `table_id` | CP-SAT binary `x[g, t]` sums to 1 per guest; persisted per plan version | **Fully supported** |
| Prevent overcrowding | `venue_tables` | `capacity` | `sum(x[g, t]) <= table.capacity` in solver & [`validate_assignments()`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/validator.py#L223) | **Fully supported** |
| Keep grandparents away from cold | `guests`, `venue_tables` | `age_category`, `warm_seating_required`, `warm_seating_preferred`, `zone` | Hard restriction (`zone == "warm"`) if `warm_seating_required`; weighted penalty otherwise, plus extra penalty for `senior` in `"cold"` | **Fully supported** |
| Wheelchair-accessible seating | `guests`, `venue_tables` | `wheelchair_required`, `is_accessible`, `wheelchair_capacity` | Hard check on `is_accessible` + `sum <= effective_wheelchair_capacity` (`companion_capacity` is UI/DB-only) | **Supported** *(companion capacity not in solver)* |
| Keep conflicting guests apart | `constraints` | `rule_type="keep_apart"`, `guest_ids_json`, `is_mandatory` | `x[g1, t] + x[g2, t] <= 1` for every table `t` | **Fully supported** |
| Keep families together | `guests` | `family_id`, `family_name` | Auxiliary `fam_used[f, t]` variables penalizing extra tables occupied per family | **Fully supported** |
| Manage pending & confirmed RSVPs | `guests` | `rsvp_status` (`confirmed`, `pending`, `declined`) | Only `confirmed` guests enter solver by default (`include_pending_guests` optional flag) | **Fully supported** |
| Accommodate last-minute guests | `guests`, `weddings`, `optimization_jobs` | `rsvp_status`, `data_version` | Changing RSVP updates `guests` and triggers `/seating/reoptimize` (`is_reoptimization=True`) | **Fully supported** |
| Minimize changes to existing seats | `seating_assignments`, `weddings` | `previous_assignments` from `current_plan_id`, `is_locked`, `preferences_json.minimize_changes_weight` | Locks pin `x[g, prev_t] == 1`; soft penalty (`w_move = slider * 28`) penalizes moving un-locked guests | **Fully supported** |
| Preserve previous seating plans | `seating_plans`, `seating_assignments` | `plan_id`, `plan_version`, `publication_status` | Prior published plans become `archived` rather than overwritten; `POST .../restore` restores any version | **Fully supported** |

---

## 5.6 Database Operations Throughout the Application

*(CRUD = Create, Read, Update, Delete)*

| User Action | Backend Function | Database Entity | Operation | Fields Affected | Result |
| --- | --- | --- | --- | --- | --- |
| Create a wedding | `create_wedding` (`routes/weddings.py`) | `weddings`, `activity_logs` | **Create** | All wedding fields (`data_version=1`) + activity row | New wedding saved and returned |
| Add a guest | `add_guest` (`routes/guests.py`) | `guests`, `weddings`, `activity_logs` | **Create + Update** | Insert guest row; increment `weddings.data_version` | Guest persisted; older draft plans marked stale |
| Import guests (CSV) | `bulk_upsert_guests` (`routes/guests.py`) | `guests`, `weddings`, `activity_logs` | **Create / Update** | `INSERT ... ON CONFLICT(wedding_id, guest_id) DO UPDATE` + `data_version += 1` | Batch upserted atomically in SQLite |
| Edit a guest | `patch_guest` (`routes/guests.py`) | `guests`, `weddings` | **Update** | Changed guest columns + `data_version += 1` | Guest requirements/RSVP updated |
| Delete a guest | `delete_guest` (`routes/guests.py`) | `guests`, `weddings` | **Delete + Update** | Delete guest row + `data_version += 1` | Guest removed; next solve excludes them |
| Create a table | `add_table` (`routes/venue.py`) | `venue_tables`, `weddings` | **Create + Update** | Insert table row + `data_version += 1` | New table available on floor plan & solver |
| Update table capacity | `patch_table` (`routes/venue.py`) | `venue_tables`, `weddings` | **Update** | `capacity` (and/or `zone`, coords) + `data_version += 1` | Capacity updated for solver & manual validation |
| Add a conflict rule | `create_constraint` (`routes/constraints.py`) | `constraints`, `weddings` | **Create + Update** | Insert `keep_apart` row + `data_version += 1` | Solver enforces separation next run |
| Generate seating | `start_optimization_job` -> `execute_optimization_job` | `optimization_jobs`, `seating_plans`, `seating_assignments` | **Read + Create + Update** | Create job (`PENDING -> RUNNING -> COMPLETED`); save `draft` plan + assignments | Valid draft plan ready for review |
| Save manual seating edit | `patch_manual_assignments` (`routes/optimization.py`) | `seating_plans`, `seating_assignments`, `weddings` | **Create + Update** | Creates new `plan_version` (`MANUAL`, `draft` or auto-published if requested) | Validated move saved without corrupting prior plan |
| Confirm an RSVP (Guest) | `submit_guest_rsvp` (`routes/guest_portal.py`) | `guests`, `weddings`, `activity_logs` | **Update + Create** | `guests.rsvp_status`, `data_version += 1`, activity log | Guest marked confirmed; shows in New RSVP tray |
| Cancel an RSVP | `patch_guest` or `submit_guest_rsvp` | `guests`, `weddings`, `activity_logs` | **Update + Create** | `guests.rsvp_status = "declined"`, `data_version += 1` | Seat preserved in historical published plan until reoptimized |
| Reoptimize seating | `start_optimization_job(..., is_reoptimization=True)` | `seating_plans`, `seating_assignments`, `optimization_jobs` | **Read + Create + Update** | Reads `current_plan_id` assignments as baseline; saves new `draft` plan with `guests_moved` diff | Minimal-disruption draft created |
| Retrieve seating plan | `get_current_seating` (`routes/optimization.py`) | `weddings`, `seating_plans`, `seating_assignments` | **Read** | Joins/fetches plan metadata and assignment rows | Returns assignments & satisfaction stats |

---

## 5.7 Database Lifecycle Example (One Guest End-to-End)

Let's follow **Dadi Kamla Sharma** (`guest_id = "G401"`) through 10 concrete steps:

1. **Guest added**: Planner submits "Add Guest" (`POST /api/v1/weddings/wed-1/guests`).
   - `guests` row created: `{guest_id: "G401", full_name: "Dadi Kamla", family_id: "F01", rsvp_status: "pending", wheelchair_required: 0, warm_seating_required: 0, invitation_code: "SHARMA401"}`. `weddings.data_version` becomes `2`.
2. **Associated with family**: She shares `family_id = "F01"` and `family_name = "Sharma"` with `G001–G004`. (No separate `families` table needs an update.)
3. **Accessibility / warm requirements saved**: Planner edits her card (`PATCH .../guests/G401` with `{wheelchair_required: true, warm_seating_required: true, age_category: "senior"}`).
   - Row updates: `wheelchair_required = 1, warm_seating_required = 1, age_category = "senior"`. `data_version` becomes `3`.
4. **RSVP confirmed**: On `/guest`, she verifies code `SHARMA401` and confirms (`POST /api/v1/guest/me/rsvp`).
   - Row updates: `rsvp_status = "confirmed"`. `activity_logs` records `"Guest portal RSVP: Dadi Kamla -> confirmed"`. `data_version` becomes `4`.
5. **Solver retrieves record**: Planner clicks **Generate** (`POST .../seating/generate`). `build_solver_input()` queries `guests` where `wedding_id = 'wed-1'`, includes `G401` because `rsvp_status == "confirmed"`, and sees `wheelchair_required=True, warm_seating_required=True`.
6. **Solver assigns a table**: Among all tables, only tables where `is_accessible=1`, `wheelchair_capacity >= 1`, and `zone == "warm"` (say `T01`) get binary CP-SAT variables `x["G401", "T01"]`. Solver assigns `G401 -> T01`.
7. **Assignment stored & published**:
   - `seating_plans`: `{plan_id: "plan-v1", plan_version: 1, input_data_version: 4, publication_status: "published"}`.
   - `seating_assignments`: `{wedding_id: "wed-1", plan_id: "plan-v1", guest_id: "G401", table_id: "T01", is_locked: 0}`.
   - `weddings.current_plan_id` becomes `"plan-v1"`.
8. **Requirements change later**: Suppose `G401` no longer needs a wheelchair, OR a new conflict rule `keep_apart("G401", "G099")` is added (`POST .../constraints`), bumping `weddings.data_version` to `5`.
9. **System reoptimizes**: Planner clicks **Auto-Reoptimize** (`POST .../seating/reoptimize`). `build_solver_input()` passes `previous_assignments["G401"] = "T01"` so moving her costs `w_move` penalty points unless required by the new constraint.
10. **Updated assignment stored**:
    - New `seating_plans` row `{plan_id: "plan-v2", plan_version: 2, input_data_version: 5, publication_status: "draft"}` is created alongside `plan-v1` (preserving history). Once planner clicks **Publish**, `plan-v1` becomes `archived`, `plan-v2` becomes `published`, and `weddings.current_plan_id = "plan-v2"`.

---

## 5.8 Database Integrity and Limitations

| Integrity Area | Current Behavior & Safeguard | Known Limitation / Risk |
| --- | --- | --- |
| **Duplicate records** | SQLite PK `(wedding_id, guest_id)` prevents duplicate IDs; single-guest `POST /guests` raises `409 ConflictError`; `bulk_upsert_guests` updates existing IDs intentionally. | CSV import allows overwriting an existing `guest_id` silently via upsert if the CSV reuses an ID. |
| **Missing fields & invalid values** | Pydantic models (`GuestCreate`, `TableCreate`, `RuleCreate`) enforce types, ranges (`capacity >= 1`), and enums (`child`/`adult`/`senior`, `confirmed`/`pending`/`declined`). | Active frontend `GuestCardsSection.tsx` normalizes bad CSV RSVP/age strings to defaults (`pending`/`adult`) before sending to the backend. |
| **Deleting guests with assignments** | `delete_guest` removes the guest row and bumps `weddings.data_version`. Frontend UI skips guest IDs missing from the guest dictionary. | Historical `seating_assignments` rows in old plans keep the orphaned `guest_id` string (no `FOREIGN KEY` to `guests`); calling `POST .../restore` on an old plan containing a deleted guest will fail `validate_assignments`. |
| **Deleting occupied tables** | `delete_table` deletes the `venue_tables` row and bumps `data_version`, preventing stale draft publication without re-solving. | Old `seating_assignments` rows still reference the deleted `table_id`, so restoring a pre-deletion plan fails validation until reassigned. |
| **Concurrent updates & stale plans** | Every mutation increments `weddings.data_version`. [`SQLiteRepository.publish_seating_plan`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/sqlite_repo.py#L887-L922) checks `input_data_version == wedding.data_version` inside the write transaction and raises `StalePlanError` (`409`) if data changed. DynamoDB uses `ConditionExpression="data_version = :expected"`. | Two planners editing the same guest simultaneously use last-write-wins (`PATCH`) without per-guest ETag locking. |
| **Transactions** | `SQLiteRepository` executes multi-statement changes inside `with self._connect() as conn:`. | `DynamoDBRepository` uses `batch_writer()` for multi-item plan assignment writes (not an atomic DynamoDB `TransactWriteItems` across 400 items, since DynamoDB transactions cap at 100 items). |
| **User data isolation** | Every wedding route verifies `wedding["owner_id"] == user.user_id`; guest portal routes filter strictly by JWT `guest_id` + `wedding_id`. | If a user runs local `AUTH_MODE=demo` with a shared `wed-demo-royal` account, all demo users share the same demo owner ID (`usr-demo-planner`). |
