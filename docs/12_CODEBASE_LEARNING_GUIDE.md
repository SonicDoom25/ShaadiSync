# Part 13 — Beginner's Guide to Understanding the Codebase

If you are joining this codebase for the first time, **do not try to read every file alphabetically**. Follow this 7-stage study path—each file builds cleanly on the previous one.

---

## Stage 1: Understanding the Frontend (UI & Navigation)
1. **[`frontend/src/App.tsx`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/App.tsx)** — *Start here.* See the entire route table (`/`, `/login`, `/guest`, `/weddings/new`, `/planner`), auth wrappers (`AuthWeddingProvider`), and how legacy v1 pages sit unrouted in `pages/`.
2. **[`frontend/src/hooks/useAuthWedding.tsx`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/hooks/useAuthWedding.tsx)** — Understand how the active wedding ID and JWT token are stored in React Context + `localStorage` and shared across components.
3. **[`frontend/src/pages/PlannerStudioPage.tsx`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/pages/PlannerStudioPage.tsx)** — Main planner shell: loads wedding, guests, venue, constraints, and seating plan, renders the sticky section-scroll strip (`Wedding Overview` -> `Guest Management` -> `Venue Designer` -> `Seating Canvas` -> `Special Seating` -> `RSVP Updates` -> `Final Plan`), and wires `RulesModal`.
4. **[`frontend/src/components/planner/SeatingCanvasSection.tsx`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/components/planner/SeatingCanvasSection.tsx)** & **[`GuestWebsitePage.tsx`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/pages/GuestWebsitePage.tsx)** — Study how drag-and-drop canvas interactions validate moves against the backend, and how the separate guest invitation UI isolates guest permissions.

## Stage 2: Understanding the Data Models
5. **[`frontend/src/types/index.ts`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/types/index.ts)** — TypeScript interfaces mirroring backend responses (`Guest`, `VenueTable`, `SeatingConstraint`, `SeatingPlan`, `SolverMetrics`).
6. **[`backend/app/schemas/`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/schemas/guest.py)** (`guest.py`, `venue.py`, `wedding.py`, `seating.py`, `guest_portal.py`) — Pydantic models defining exact API validation rules (string lengths, number bounds, literals).
7. **[`backend/app/solver/models.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/models.py)** — Pure Python dataclasses (`SolverGuest`, `SolverTable`, `SolverRule`, `SolverInput`, `SolverResult`) completely decoupled from FastAPI and databases.

## Stage 3: Understanding the Database
8. **[`backend/app/repositories/base.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/base.py)** & **[`__init__.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/__init__.py)** — Abstract repository contract + `DATABASE_BACKEND` switcher (`sqlite` vs `dynamodb`) and custom exceptions (`StalePlanError`, `ConflictError`).
9. **[`backend/app/repositories/sqlite_repo.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/sqlite_repo.py)** — Read lines 46–220 (all 9 table DDLs + `_bump_version`) and lines 880–930 (`publish_seating_plan` staleness check).
10. **[`backend/app/repositories/dynamodb_repo.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/dynamodb_repo.py)** — Learn how single-table keys (`PK`, `SK`, `GSI1`) store all 9 entities together.

## Stage 4: Understanding the APIs
11. **[`frontend/src/services/api.ts`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/services/api.ts)** — Every frontend HTTP call (`plannerApi` and `guestPortalApi`).
12. **[`backend/app/main.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/main.py)** & **[`backend/app/routes/`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/routes/optimization.py)** — Inspect `routes/optimization.py` and `routes/guest_portal.py` first to see how `202 Accepted` async jobs, manual validation, and privacy-stripped guest lookups work.

## Stage 5: Understanding Backend Services
13. **[`backend/app/services/auth_service.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/auth_service.py)** — PBKDF2 password hashing, dual JWT types (`planner` vs `guest`), Cognito JWKS decoding, and `verify_wedding_ownership()`.
14. **[`backend/app/services/optimization_service.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/optimization_service.py)** — `build_solver_input()`, `execute_optimization_job()`, `start_optimization_job()`, and `validate_manual_plan_update()`.
15. **[`backend/app/services/dashboard_service.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/dashboard_service.py)** & **[`utils/demo_generator.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/utils/demo_generator.py)** — Dynamic dashboard calculations, CSV export, and 400-guest synthetic dataset generator.

## Stage 6: Understanding the Optimization Algorithm
16. **[`backend/app/solver/validator.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/validator.py)** — Read `is_table_eligible_for_guest()`, `run_preflight_checks()`, and `validate_assignments()` before reading the solver itself!
17. **[`backend/app/solver/engine.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/solver/engine.py)** — Read `_build_greedy_warm_hints()` (L44–193) and `solve_seating()` (L196–576) alongside **[`backend/tests/test_solver.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/tests/test_solver.py)** to see every constraint verified in action.

## Stage 7: Understanding AWS Integration
18. **[`infrastructure/template.yaml`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/infrastructure/template.yaml)**, **[`infrastructure/step-functions/seating_workflow.asl.json`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/infrastructure/step-functions/seating_workflow.asl.json)**, **[`backend/app/lambdas/workflow_handlers.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/lambdas/workflow_handlers.py)**, and **[`backend/Dockerfile`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/Dockerfile)**.

---

## Beginner's Technical Glossary

- **CP-SAT (Constraint Programming — Satisfiability):** Google OR-Tools' exact optimization solver that finds guaranteed valid `0`/`1` variable assignments satisfying mathematical rules while minimizing cost.
- **Decision Variable (`x[g, t]`):** A binary Yes (`1`) or No (`0`) switch representing *"Does guest `g` sit at table `t`?"*
- **Objective Function:** The weighted formula CP-SAT tries to minimize (family splits + missed warm preferences + existing guests moved).
- **Preflight Check vs. `INFEASIBLE` vs. `UNKNOWN`:** *Preflight* catches obvious math shortfalls before running the solver (`100` seats needed, `90` available). `INFEASIBLE` means the solver mathematically proved constraints conflict. `UNKNOWN` means the solver hit the time limit before proving or finding a solution.
- **Warm-Start Hint (`AddHint`):** Giving the solver a fast, reasonable starting guess (`_build_greedy_warm_hints`) so it reaches good solutions much faster at 400-guest scale.
- **Repository Pattern:** Hiding database queries behind a standard Python class (`BaseRepository`) so swapping SQLite for DynamoDB does not touch API or solver code.
- **Optimistic Locking (`data_version`):** A counter bumped on every guest/table edit so stale draft plans generated *before* an edit cannot overwrite newer wedding data (`409 StalePlanError`).
- **Single-Table DynamoDB Design:** Storing multiple entity types (guests, tables, plans) inside one NoSQL table using structured Partition Keys (`PK`) and Sort Keys (`SK`).
- **JWT (JSON Web Token):** Digitally signed string sent in `Authorization: Bearer <token>` identifying whether the caller is a planner or a guest portal attendee.
- **Mangum:** Adapter library letting FastAPI run inside AWS Lambda behind API Gateway without running Uvicorn.
- **Step Functions:** AWS workflow coordinator chaining multiple Lambdas with automatic retries, choices, and failure catching (`ASL` JSON file).
- **SPA (Single Page Application):** React app compiled by Vite into static HTML/JS/CSS (`dist/`) where React Router handles URLs in the browser.
