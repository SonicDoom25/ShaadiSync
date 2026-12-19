# Part 1 — Project Overview

## 1.1 What Has Been Built?

### What ShaadiSync Is
**ShaadiSync — Smart Wedding Seating Solver** (*"Every guest. The right seat. A beautiful celebration."*) is a full-stack web application designed to automate and visualize banquet seating for large Indian weddings—specifically tuned for a **400-guest, 42-table winter reception**.

In its current state in this workspace, ShaadiSync consists of **two distinct web experiences** backed by a single **FastAPI** server, a **SQLite** database (with an alternate **Amazon DynamoDB** adapter), and a **Google OR-Tools CP-SAT** mathematical constraint solver:

1. **Wedding Planner Studio (`/planner`)**: A pastel, mobile-first, section-based workspace where a planner manages guests, designs a 2D venue floor plan (using 6 selectable architectural templates), defines keep-apart conflict rules, runs the automatic seating solver, drags and drops guests between tables with live constraint checks, handles last-minute RSVPs, and publishes a final seating plan.
2. **Guest Invitation Website (`/guest`)**: A separate, simplified digital wedding invitation where an invited guest verifies their identity using their name and invitation code, updates their family's RSVP status within their allotted party size, and views their assigned table on a privacy-safe, read-only floor plan.

### What Real-World Problem It Solves
Organizing seating for an Indian winter wedding involves dozens of competing real-world constraints:
- **Thermal comfort for elders**: Grandparents and senior relatives must sit in heated (`warm`) zones away from cold entrance draughts (`cold` zones).
- **Wheelchair accessibility**: Guests using wheelchairs must only be assigned to tables explicitly marked wheelchair-accessible, without exceeding each table's wheelchair spot limit.
- **Social conflicts**: Certain guests cannot be seated at the same table (`keep_apart` rules).
- **Family unity**: Extended families want to sit together at one table (or as few tables as possible when a family is larger than a 10-seat table).
- **Last-minute RSVP changes**: Families frequently confirm or cancel attendance shortly before the event. Adding a late family of 4 should not force 350 already-seated guests to switch tables.

### Intended Users
- **Wedding planners & event management agencies** managing 400+ guests across multi-zone banquet halls.
- **Host families** coordinating bride-side and groom-side seating rules.
- **Invited wedding guests** using `/guest` on their mobile phones to RSVP and look up `"You're seated at Table X"`.

### What Makes It Different From a Conventional Manual Seating Planner
A spreadsheet or static diagram cannot check 20+ conflict rules, 15 wheelchair seats, 28 mandatory warm seats, and 45 families simultaneously—nor can it recover gracefully when a family of 4 confirms late. ShaadiSync replaces trial-and-error with:
- **Deterministic mathematical optimization** (`backend/app/solver/engine.py`) that guarantees zero mandatory rule violations whenever a valid solution exists.
- **Pre-flight diagnostics** (`backend/app/solver/validator.py`) that detect mathematically impossible setups (such as needing 15 wheelchair seats when only 10 exist) before running the solver.
- **Real-time drag-and-drop move validation** (`POST /api/v1/weddings/{wedding_id}/seating/validate-move`) so manual adjustments cannot accidentally break capacity, accessibility, warmth, or conflict rules.
- **Minimum-disruption reoptimization** that locks in or heavily weights existing table assignments so late RSVP changes affect as few seated guests as possible.

### How It Addresses the Hardest Part of the Problem Statement
The hardest part of the problem is **simultaneous resource contention and last-minute re-allocation**: limited warm tables and limited wheelchair-accessible tables must be allocated without breaking keep-apart rules, and later updates must preserve existing seats. ShaadiSync solves this in [`solve_seating()`](../backend/app/solver/engine.py#L196) by pruning ineligible `(guest, table)` pairs up front, enforcing hard rules as linear/SAT constraints, and applying warm-start hints (`model.AddHint`) plus a high move-penalty objective term (`w_move * (1 - var)`) during reoptimization.

---

## 1.2 Current Implementation Summary

> **Note on codebase evolution:** The repository contains an initial sidebar-based multi-page UI (files such as `DashboardPage.tsx`, `RulesPage.tsx`, `SettingsPage.tsx`, `ReportsPage.tsx`) and a **redesigned two-website pastel UI** (`LandingPage.tsx`, `GuestWebsitePage.tsx`, `PlannerStudioPage.tsx`). [`frontend/src/App.tsx`](../frontend/src/App.tsx) routes exclusively to the redesigned UI. Both are noted clearly below.

| Feature | Implementation status | Technologies used | Actual functionality | Limitations |
| :--- | :--- | :--- | :--- | :--- |
| **OR-Tools CP-SAT Seating Solver** | Fully implemented & tested | Python, Google OR-Tools CP-SAT | Solves up to 400 guests / 42 tables; enforces unique seat, capacity, wheelchair access & capacity, mandatory warm zone, conflicts, locks; optimizes family grouping, warm preference, min moves | Companion capacity (`companion_capacity`) and geometric aisle width (`min_aisle_width_cm`) are not modeled in the solver |
| **Wedding Creation & Demo Loader** | Fully implemented & tested | FastAPI, Pydantic, SQLite, React | Creates weddings with custom table counts; one-click **Demo 400** seeds 400 guests, 45 families, 42 tables, 22 rules, and initial Plan v1 | No delete-wedding UI/endpoint; `SettingsPage.tsx` (wedding metadata & solver timeout editor) is orphaned in `App.tsx` |
| **Planner Studio Overview** | Fully implemented & functional | React, Tailwind CSS, FastAPI | Displays wedding details, 4 live KPIs (Confirmed, Assigned, Available, Pending), quick action buttons, recent activity | Recharts charts from legacy `DashboardPage.tsx` are not shown in the redesigned `OverviewSection.tsx` |
| **Guest Management & CSV Import** | Fully implemented & tested (API); functional (UI) | React, Papa Parse, FastAPI, SQLite | Card/list view, search, family/RSVP filters, add/edit/delete, multi-select bulk RSVP, CSV upload preview with duplicate/field validation | Sample CSV download button and bulk family reassignment exist only in orphaned `GuestsPage.tsx`, not in active `GuestCardsSection.tsx` |
| **Interactive Venue Designer & 6 Templates** | Fully implemented & tested (API); functional (UI) | React SVG, FastAPI, SQLite | 6 visual templates (`classic_rounds`, `offset_wave`, `serpentine`, `double_imperial`, `horseshoe`, `mixed_rect_round`), drag tables, round/rect shapes, rotate/resize, zones, wheelchair flags, undo/redo, save | Deleting a table does not strip stale `table_id`s from older saved plans; no UI to add/move individual gardens or fountains |
| **Drag-and-Drop Seating Canvas** | Implemented & API-validated (UI not browser-tested) | React SVG, HTML5 DnD + Touch Pointer events, FastAPI | Draggable guest & family chips, round perimeter & rect seat markers, pinch/button zoom, mobile bottom sheet, tap-to-assign modal, backend `/validate-move`, local undo, auto-seat & reoptimize diff preview | Touch drag-and-drop and responsive mobile layout were verified via TypeScript/Vite build, not automated browser/device tests |
| **Rules & Priority Sliders** | Partially exposed in active UI; fully implemented in backend | React (`RulesModal.tsx`), FastAPI, CP-SAT | `RulesModal.tsx` supports the 3 sliders (0–100) and adding/deleting mandatory `keep_apart` pairs | Active UI hides `keep_together`, `prefer_near_stage`, `prefer_warm_for_seniors`, and optional-rule toggles (all still supported by backend & orphaned `RulesPage.tsx`) |
| **Wheelchair & Warm Seating Overview** | Fully implemented & functional | React, FastAPI, CP-SAT | Shows 5 live accessibility metrics, warns if wheelchair demand exceeds capacity, inspects occupants per accessible table | Companion co-seating (`companion_of_guest_id`) is stored in guest schema but not enforced by solver |
| **Last-Minute RSVP & Reoptimization** | Fully implemented & tested | React, FastAPI, CP-SAT | Pending/Confirmed/Declined lists, one-click pending family confirmation, minimum-disruption reoptimization, before/after diff, accept/reject/restore | Reoptimize button in `RsvpSection.tsx` triggers `minimise_changes_weight: 95` directly without letting user pick custom slider overrides inline |
| **Final Seating Plan & Exports** | Fully implemented & tested (CSV/Publish) | React, FastAPI | Venue map with search highlight, family grouping summary, print CSS, CSV download, Publish Plan with stale `data_version` check | Detailed `unsatisfied_preferences` audit from `GET /reports` is only rendered in orphaned `ReportsPage.tsx`, not active `FinalPlanSection.tsx` |
| **Separate Guest Website (`/guest`)** | Fully implemented & tested (API) | React, Framer Motion, FastAPI, PyJWT | Invitation card, name + invitation code verification, family-scoped RSVP before deadline, `"You're seated at Table X"`, sanitized read-only map | AWS `template.yaml` places `/api/v1/{proxy+}` behind Cognito authorizer, which would block guest endpoints on AWS unless exempted |
| **Authentication & Ownership Isolation** | Implemented for local demo mode; partial for AWS Cognito | PyJWT, PBKDF2, FastAPI, Cognito JWKS | Local signup/login, one-click demo token, role-scoped guest tokens, `owner_id` check on every wedding route | Frontend `AuthPage.tsx` has no AWS Cognito SDK / Hosted UI integration when `AUTH_MODE=cognito` |
| **Optional Bedrock AI Rule Assistant** | Implemented in backend & orphaned UI; disabled by default | Boto3 (`bedrock-runtime`), FastAPI | Backend `POST /constraints/parse-nlp` returns `enabled: false` unless `BEDROCK_ENABLED=true` | Not reachable in active `PlannerStudioPage.tsx` UI; untested against live AWS Bedrock |
| **AWS Infrastructure & Deployment** | Configured locally; NOT deployed to AWS | AWS SAM, Step Functions ASL, Docker, Amplify YAML | `template.yaml`, `seating_workflow.asl.json`, `workflow_handlers.py`, `DynamoDBRepository`, `backend/Dockerfile`, `amplify.yml` written | Docker not installed locally; `DynamoDBRepository` and `workflow_handlers.py` have not been tested against live AWS or DynamoDB Local |

---

## 1.3 Technology Stack

| Application layer | Technology actually used | Why it is used | Where it is used in the project |
| :--- | :--- | :--- | :--- |
| **Frontend UI** | React 18, TypeScript, Vite | Component-based UI with strict type checking and fast bundling | `frontend/src/`, `frontend/package.json`, `frontend/vite.config.ts` |
| **Routing** | React Router v6 (`react-router-dom`) | Separates `/guest/*` routes from `/planner/*` routes in one SPA | `frontend/src/App.tsx` |
| **Styling & Motion** | Tailwind CSS v3, Framer Motion, Google Fonts (`Playfair Display`, `DM Sans`, `Inter`) | Pastel palette utility classes, responsive mobile-first design, subtle transitions | `frontend/tailwind.config.js`, `frontend/src/index.css`, `frontend/index.html` |
| **Icons** | Lucide React (`lucide-react`) | Clean line icons for accessibility, warmth, RSVPs, locks, and actions | Across all `frontend/src/pages/` and `frontend/src/components/` |
| **Venue Canvas & Motifs** | Custom Interactive SVG (no React Konva) | Lightweight scalable floor plan with mouse/touch drag, pinch zoom, and palace motifs | `frontend/src/components/ArchitecturalFloorPlan.tsx`, `PastelMotifs.tsx`, `VenueTemplateThumbnails.tsx` |
| **CSV Parsing** | Papa Parse (`papaparse`) | Client-side parsing and row validation of 400+ guest CSV files | `frontend/src/components/planner/GuestCardsSection.tsx` (and legacy `GuestsPage.tsx`) |
| **Charts (Legacy only)** | Recharts | Used in legacy `DashboardPage.tsx`, **not used** in active `PlannerStudioPage.tsx` | `frontend/src/pages/DashboardPage.tsx` (unrouted) |
| **Backend Web Framework** | Python 3.13, FastAPI, Uvicorn, Pydantic v2 | REST API routing, automatic OpenAPI docs (`/docs`), strict request/response validation | `backend/app/main.py`, `backend/app/routes/`, `backend/app/schemas/` |
| **Optimization Engine** | Google OR-Tools CP-SAT (`ortools>=9.11.4210`) | Mathematical Constraint Programming / Integer Linear Programming solver | `backend/app/solver/engine.py`, `models.py`, `validator.py` |
| **Local Database** | SQLite 3 (Python built-in `sqlite3`, WAL mode) | Zero-setup relational file database (`shaadisync.db`) surviving restarts locally | `backend/app/repositories/sqlite_repo.py` |
| **Cloud Database (Configured)** | Amazon DynamoDB via `boto3` | Single-table NoSQL storage for serverless AWS deployment (not yet deployed) | `backend/app/repositories/dynamodb_repo.py` |
| **Authentication** | `PyJWT[crypto]`, `hashlib.pbkdf2_hmac` | Issues/verifies HS256 JWTs locally (separate `"planner"` and `"guest"` issuers); supports Cognito RS256 JWKS verification | `backend/app/services/auth_service.py` |
| **AWS Serverless Packaging** | Mangum, AWS SAM, Step Functions ASL, Docker | Adapts FastAPI to API Gateway Lambda; orchestrates async solver workflow on AWS | `backend/app/main.py`, `backend/Dockerfile`, `infrastructure/template.yaml`, `infrastructure/step-functions/seating_workflow.asl.json` |
| **Testing** | Pytest, HTTPX (`httpx.ASGITransport`) | Automated unit/scale tests for solver and integration tests for REST APIs | `backend/tests/test_solver.py`, `backend/tests/test_api.py` |

### Differences Between Originally Proposed Stack and Actual Implementation
1. **React Konva vs. Pure SVG**: `react-konva` was listed as an optional choice in the original spec; the codebase uses **pure React SVG** (`ArchitecturalFloorPlan.tsx`) with native pointer/touch events, avoiding canvas bundle bloat.
2. **Axios vs. Native Fetch**: The frontend uses **native `fetch`** wrapped in `frontend/src/services/api.ts` instead of Axios.
3. **Charts (Recharts)**: `recharts` is installed in `package.json` and used in the orphaned `DashboardPage.tsx`, whereas the active redesigned `PlannerStudioPage.tsx` intentionally omits charts in favor of 4 concise KPI badges and interactive floor plans.
4. **`email-validator` & `httpx` Async Testing**: `email-validator` was added to `backend/requirements.txt` for Pydantic `EmailStr`, and `test_api.py` uses a custom `SyncASGITestClient` over `httpx.ASGITransport` rather than Starlette's `TestClient` (because Python 3.13's `asyncio` self-pipe `socketpair()` hangs inside the local Windows sandbox).
