# Part 11 — Testing, Bugs, and Implementation Gaps

This document reports **actual observed test results** alongside an honest audit of what works cleanly today, what was left behind during the frontend redesign, and what remains unverified before hackathon submission or AWS deployment.

---

## 11.1 Automated Test Execution Results

All non-destructive checks were executed against the unmodified workspace on **2026-12-18**:

### Backend Suite (`pytest`)
- **Command:** `cd backend; .\.venv\Scripts\python.exe -u -m pytest tests/test_api.py tests/test_solver.py -v --durations=0` *(executed outside sandbox; see note below)*
- **Result:** **17 passed, 1 Starlette deprecation warning in 137.70s (`0:02:17`)** — zero skipped or failed assertions.
  - `tests/test_api.py`: **5 / 5 passed** (`test_health_check`, `test_auth_and_wedding_ownership_isolation`, `test_full_user_journey_and_stale_plan_rejection`, `test_guest_portal_isolation_and_templates_and_validate_move`, `test_demo_wedding_loader_and_dashboard`).
  - `tests/test_solver.py`: **12 / 12 passed** (scales `10-2`, `50-6`, `100-12`, 400-guest demo, all 400 confirmed, last-minute RSVP minimal disruption, guest cancellation, locked assignments, capacity/wheelchair prechecks, clique infeasibility, slider weight impact).

> **Windows Environment Note:** Running `test_api.py` (ASGI/asyncio) inside restricted Windows sandbox hangs at Python 3.13 `socket.socketpair()`. Running `pytest` outside the sandbox passes cleanly; `test_solver.py` runs in both modes.

### Frontend Production Build (`TypeScript + Vite`)
- **Command:** `cd frontend; npm.cmd run build` (`tsc && vite build`)
- **Result:** **Succeeded (exit code 0)** in `33.04s` (`2046 modules transformed`, outputting `dist/assets/index-CEmIFIhg.js` `493.54 kB`). Zero TypeScript compile errors.
- **Automated Frontend Tests:** **None.** There are no Vitest, Jest, or Playwright browser tests in `frontend/`.

---

## 11.2 Feature Coverage & Risk Matrix

| Feature / Requirement | Automated Test Available? | Test Status | Observed Limitations | Risk Level |
| --- | --- | --- | --- | --- |
| **OR-Tools CP-SAT Core Solver (10–400 guests)** | Yes (`tests/test_solver.py`) | **PASSED (12/12)** | 100 & 400 all-confirmed hits ~30s budget returning valid `FEASIBLE` (not always proven `OPTIMAL`) | Low |
| **Last-Minute RSVP Minimal Disruption** | Yes (`test_solver.py`, `test_api.py`) | **PASSED** | `Guests +4` confirms smoothly; UI uses `Auto-Reoptimize` flow | Low |
| **Auth, Ownership Isolation & Stale Plan Publish** | Yes (`tests/test_api.py`) | **PASSED** | `AUTH_MODE=demo` only; `AUTH_MODE=cognito` has no frontend login flow | Medium |
| **Guest Portal Isolation & Template/Move APIs** | Yes (`tests/test_api.py`) | **PASSED** | Works locally; AWS API Gateway authorizer blocks `/guest/*` until configured | High (for AWS) |
| **Dashboard & Reports Aggregation** | Yes (`test_demo_wedding_loader_and_dashboard`) | **PASSED** | Dynamic calculations; redesigned UI surfaces 4 summary numbers, hiding `ReportsPage` | Low |
| **Frontend Build / TypeScript Types** | Yes (`tsc && vite build`) | **PASSED** | No automated Playwright/UI click tests run | Medium |
| **Wheelchair & Companion Capacity** | Partial (`wheelchair` tested; `companion` NOT) | **PASSED (wheelchair only)** | `companion_capacity` and `companion_of_guest_id` stored in DB/UI but ignored by solver | Medium |
| **Venue Designer (6 Templates, Drag, Undo/Redo)** | Backend template API only | **Partially tested** | Floor plan SVG drag, zoom, aisle warning (`>=120 cm`) untested automatically | Low |
| **DynamoDB Repository & Step Functions Lambdas** | **No** | **NOT TESTED** | Never executed against Moto, DynamoDB Local, or live AWS | **High** |
| **Docker Lambda Container (`backend/Dockerfile`)** | **No** | **NOT TESTED** | Docker not installed locally | **High** (for AWS) |

---

## 11.3 Implementation Gaps, Orphaned Files & Discrepancies

Honest code inspection uncovered the following real gaps between the original specification / v1 implementation and the redesigned v2 UI active in [`frontend/src/App.tsx`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/App.tsx):

### 1. Legacy v1 Frontend Files Are Still on Disk (Unrouted / Orphaned)
When the app was redesigned into the mobile-first `PlannerStudioPage` + `GuestWebsitePage` experience, the older v1 sidebar pages were removed from `App.tsx` routes (any visit to `/rules`, `/settings`, `/reports`, etc. redirects to `/`) but left on disk:
- Unrouted pages: `DashboardPage.tsx`, `GuestsPage.tsx`, `VenueDesignerPage.tsx`, `RulesPage.tsx`, `SeatingPlannerPage.tsx`, `RsvpChangesPage.tsx`, `ReportsPage.tsx`, `SettingsPage.tsx`.
- Unrouted components: `AppLayout.tsx`, `FloorPlanSVG.tsx`, `ShaadiMotifs.tsx`.

### 2. Features Supported by Backend APIs That Are Missing in the Active Redesign UI
| Backend Capability | Status in Active UI (`PlannerStudioPage`) | Where It Exists Instead |
| --- | --- | --- |
| `keep_together`, `prefer_near_stage`, `prefer_zone` rule creation | **Omitted** — `RulesModal.tsx` only lets you add mandatory `keep_apart` rules and adjust 3 sliders | `RulesPage.tsx` (orphaned) & `routes/constraints.py` |
| `prefer_warm_for_seniors` toggle & rule editing | **Omitted** from `RulesModal.tsx` (always defaults to `True` in DB) | `RulesPage.tsx` (orphaned) |
| Optional Bedrock NLP rule parser UI | **Omitted** from active UI (though backend `POST /constraints/parse-nlp` works) | `RulesPage.tsx` (orphaned) |
| Wedding metadata & `solver_time_limit_seconds` settings editor | **Omitted** — no Settings section in `PlannerStudioPage` | `SettingsPage.tsx` (orphaned) |
| Full Unsatisfied Preferences & Version History report view | **Partially replaced** — `FinalPlanSection.tsx` has map, guest search, family list, print & CSV, but not unsatisfied-preference list or version-history restore list | `ReportsPage.tsx` (orphaned) & `GET /reports` |
| Sample CSV template download & Bulk Family Reassignment | **Omitted** — `GuestCardsSection.tsx` offers CSV upload & bulk RSVP (`confirmed`/`pending`/`declined`) only | `GuestsPage.tsx` (orphaned) & `PATCH /guests/bulk` |

### 3. Data & Solver Edge Cases Found in Active Code
- **Silent CSV value coercion:** In `GuestCardsSection.tsx`, invalid CSV values for `age_category` or `rsvp_status` are silently defaulted to `"adult"` / `"pending"` instead of halting import with row validation errors (only missing names trigger validation warnings).
- **Companion & aisle fields unused by solver:** `companion_capacity` (tables), `companion_of_guest_id` (guests), and `min_aisle_width_cm` (`venue_decor_json`) are stored/checked in the Venue Designer UI, **not** enforced inside `solve_seating()` or `validate_assignments()`.
- **Orphaned history IDs on delete:** Deleting a guest or table does not scrub old `seating_assignments` rows from past `seating_plans` snapshots; restoring an old plan after deleting its guest/table fails `validate_assignments`.

---

## 11.4 Prioritized Remaining Work Checklist

### Critical Before Hackathon / AWS Submission
1. **Fix Guest Portal API Gateway Authorizer (`infrastructure/template.yaml`):** Exempt `/api/v1/guest/{proxy+}` from `CognitoJwtAuthorizer` so guests can open `/guest` and verify codes cleanly in production AWS.
2. **Test AWS Deployment Path:** Build `backend/Dockerfile`, test `DynamoDBRepository` + `workflow_handlers.py` (with DynamoDB Local or Moto/AWS sandbox), and verify `AUTH_MODE=cognito` login in `AuthPage.tsx` if deploying Cognito.
3. **End-to-End Browser Verification:** Manually walk through every demo scenario (A–F) in Chrome at both desktop (`1440px`) and mobile (`390px`) widths against the running frontend + FastAPI backend.

### Important But Not Essential for Local Demo
4. **Restore Missing Controls in `RulesModal.tsx` & `FinalPlanSection.tsx`:** Expose `keep_together` rules, `Settings` modal/drawer (for time limit / wedding date edits), plan version restore selector, and sample CSV download button.
5. **Strict CSV Error Reporting:** Block malformed enum rows (`age_category`/`rsvp_status`) in `GuestCardsSection.tsx` preview instead of silently coercing them.

### Optional Improvements
6. **Enforce Companion Capacity in `engine.py`:** Reserve `companion_of_guest_id` next to wheelchair guests and check `companion_capacity`.
7. **Clean Up Orphaned v1 Files:** Delete unused v1 pages/components once needed controls (`Settings`, `keep_together`, CSV template download) are ported.
8. **Add Frontend Playwright Tests:** Automate UI drag-and-drop and `/guest` lookup flows in CI.
