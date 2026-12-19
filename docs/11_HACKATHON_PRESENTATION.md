# Part 12 — Hackathon Presentation & Judge Q&A Guide

Use this guide when pitching **ShaadiSync — Smart Wedding Seating Solver** to hackathon judges and answering deep technical questions accurately.

---

## 12.1 One-Minute Nontechnical Pitch

> *"Imagine seating 400 guests at a winter Indian wedding. Dadi and Nana need warm tables away from chilly doors, 15 wheelchair users need accessible tables, 20 pairs of feuding relatives must never sit together, and 45 extended families want to stick together. Doing this on spreadsheets takes days—and the moment a family of four confirms at the last minute, the whole chart breaks.*
>
> *Meet **ShaadiSync**. We built two connected web experiences: an invitation-style **Guest Website** where guests confirm RSVPs and find their seats on an interactive venue map without seeing anyone else's private info, and a visual **Planner Studio** powered by **Google OR-Tools CP-SAT**, a mathematical constraint solver. Instead of guessing or asking ChatGPT to assign tables, ShaadiSync proves every safety and accessibility rule mathematically, lets planners drag and drop guests with live backend validation, and handles last-minute RSVPs in seconds while moving as few already-seated guests as possible."*

---

## 12.2 Technical Architecture Summary (For Slides / Demo Talk Track)

- **Dual-Experience Frontend:** React 18 + TypeScript + Vite + Tailwind CSS + Framer Motion + SVG Interactive Canvas + Papa Parse (400-guest CSV import). Mobile-first scrolling sections for planners (`/planner`) and minimal privacy-isolated invitation portal for guests (`/guest`).
- **REST API & Validation:** Python FastAPI + Pydantic v2 schemas (`HTTP 422` validation), JWT authentication (local PBKDF2 + demo JWT locally; Cognito RS256 JWKS verifier ready for AWS), and strict `owner_id` isolation.
- **Database Abstraction:** Clean `BaseRepository` interface backed by **SQLite** locally (`./shaadisync.db`, 9 normalized tables with cascading deletes and `data_version` concurrency checks) and a **single-table DynamoDB** design (`PK`/`SK`/`GSI1`) for AWS.
- **Deterministic Optimization Engine:** Pure Python **Google OR-Tools CP-SAT** (`backend/app/solver/`) with fast deterministic preflight feasibility checks (`run_preflight_checks`), binary assignment variables `x[g, t]`, greedy warm-start hints (`_build_greedy_warm_hints`), `AddMaxEquality` family-table counters, and an independent post-solve auditor (`validate_assignments`).
- **Last-Minute Reoptimization:** Passes `previous_assignments` from `current_plan_id`, locks pinned guests (`x[g, prev] = 1`), and applies `w_move = minimize_changes_weight * 28` per moved guest so only minimal, necessary adjustments occur while preserving prior plans in version history.
- **AWS Serverless Blueprint:** Ready-to-deploy SAM template (`infrastructure/template.yaml`), `backend/Dockerfile` containerizing OR-Tools on Python 3.12 Lambda + Mangum, Step Functions state machine (`ValidateAndPreflight -> RunCPSATSolver -> FinalizeJob`), Amplify build config, and CloudWatch logging.

---

## 12.3 22 Likely Judge Questions & Honest Code-Backed Answers

**1. Why did you choose an optimization algorithm instead of an LLM like GPT or Claude?**  
An LLM cannot reliably count capacities or enforce hard constraints across 400 guests × 42 tables—it hallucinates overflowed tables or puts feuding uncles together. Our OR-Tools CP-SAT solver (`engine.py`) compiles hard constraints mathematically, guarantees zero constraint violations on any `OPTIMAL`/`FEASIBLE` output, and saves AI (optional Bedrock `/constraints/parse-nlp`) strictly for drafting human-reviewed rule suggestions.

**2. How does your algorithm actually assign seats?**  
For every eligible `(guest, table)` pair—pre-filtered by accessibility, mandatory warmth, and locks—it creates a binary boolean variable `x[g, t]` (`engine.py` L244–254). Hard constraints force `sum_t x[g, t] == 1` per guest and `sum_g x[g, t] <= capacity`, while the objective minimizes weighted family splits (`AddMaxEquality`), unsatisfied warmth/zone preferences, and moved guests.

**3. Can the algorithm truly handle 400 guests reliably?**  
Yes—and we measured it directly (`pytest tests/test_solver.py`). With greedy warm-start hints (`_build_greedy_warm_hints`) and 4 parallel CP-SAT workers, the 400-guest demo dataset solves in **14.72s** and a 100%-confirmed 400-guest stress test finishes cleanly within the **30s** budget (**29.79s**, validated with zero errors by `validate_assignments()`).

**4. How do you prevent overcrowding a table?**  
Each table enforces `model.Add(sum(x[(g_i, t_i)] for g_i in g_indices) <= table.capacity)` in `engine.py` L267, AND manual drag-and-drop calls `/seating/validate-move` and `PATCH /seating/assignments`, which reject any overflow in `validate_assignments()` (`HTTP 400`).

**5. How do you guarantee wheelchair accessibility?**  
Variables `x[g, t]` are never even created if `guest.wheelchair_required` and `not table.is_accessible`. Furthermore, accessible tables enforce `sum(wc_guests) <= min(capacity, wheelchair_capacity)` (`SolverTable.effective_wheelchair_capacity`). Wait—to be transparent, while we store `companion_capacity` and `companion_of_guest_id` in the DB and UI, the solver doesn't enforce companion quotas yet.

**6. How do you keep conflicting guests apart?**  
Mandatory `keep_apart` rules add `model.Add(x[(a, t)] + x[(b, t)] <= 1)` across every shared eligible table (`engine.py` L314–319). Manual table drags check the exact same rules via `validate_assignments()`.

**7. What happens if all warm tables are full?**  
We distinguish *required* vs *preferred* warm seating (`SolverGuest.warm_seating_required` vs `warm_seating_preferred`). If **mandatory** warm guests exceed warm table capacity, `run_preflight_checks()` rejects it immediately (`PRECHECK_FAILED`) with exact seat counts rather than assigning someone unsafely. If it's a **preference** (including senior warmth default), CP-SAT places overflow guests in `regular` tables while penalizing `cold` draught tables extra (`w_warm_senior + w_cold_senior_extra`).

**8. How do you keep large families together without failing if a family exceeds table size?**  
We don't hard-lock families to one table (unless a planner explicitly marks a `keep_together` rule mandatory). Instead, `y_ft` (`AddMaxEquality`) counts how many tables a family uses, adding `w_family = family_grouping_weight * 12` per table used, with a redundant lower bound `math.ceil(len(members) / max_table_cap)` (`engine.py` L357).

**9. How do you handle last-minute RSVPs and minimize disruption?**  
When pending guests confirm (`guests.rsvp_status = "confirmed"`), clicking **Auto-Reoptimize** runs `solve_seating()` with `is_reoptimization=True`. Locked guests stay strictly fixed, while moving any previously seated guest adds `w_move = minimize_changes_weight * 28` (`2,380` at default slider `85`) to the objective—making CP-SAT strongly prefer open seats and minimal swaps, returning exact `guests_moved` metrics for approval.

**10. What happens if an arrangement is genuinely impossible (e.g., too few accessible seats)?**  
`run_preflight_checks()` catches numeric shortfalls (`<1ms`), and CP-SAT mathematically proves topological contradictions (`INFEASIBLE`), while timeouts return `UNKNOWN`. None of these statuses ever overwrite `weddings.current_plan_id`—the previous valid plan stays live and clear diagnostics explain why.

**11. Why did you use SQLite locally and DynamoDB in AWS? How are guests and tables linked?**  
Zero-friction local setup plus serverless production scalability, isolated behind `BaseRepository`. Locally `SQLiteRepository` stores 9 normalized tables (`guests` references `weddings`, `seating_assignments` pairs `(wedding_id, plan_id, guest_id) -> table_id`); in AWS, `DynamoDBRepository` packs all 9 entities into one table (`PK = WEDDING#<id>`, `SK = GUEST#...`, `TABLE#...`, `ASSIGN#<plan_id>#<guest_id>`).

**12. What stops someone from publishing an outdated seating plan after the guest list changed?**  
Optimistic versioning! Every guest, table, or rule edit increments `weddings.data_version`. Every generated plan snapshots `input_data_version`. Calling `POST .../publish` executes a conditional update verifying `input_data_version == wedding.data_version`; otherwise it rejects with `409 Conflict` (`StalePlanError`).

**13. What happens if multiple planners edit the same wedding at once?**  
Publishing is protected by the `data_version` check (`SQLite` transaction check / DynamoDB `ConditionExpression`), preventing stale solves from overwriting newer edits. However, two planners `PATCH`ing the *same guest* concurrently follow last-write-wins without per-row ETags—something we'd add next with optimistic row versions.

**14. How do you ensure guests on `/guest` cannot view private conflicts or notes?**  
Guests receive a separate JWT signed with `role="guest"` (`issue_guest_token`). Planner endpoints explicitly reject `role=="guest"` with `403 Forbidden` (`get_current_user()`), and `routes/guest_portal.py` returns sanitized schemas stripping `notes`, `constraints`, and unrelated guests.

**15. Why does your backend return `202 Accepted` instead of waiting synchronously for the solver?**  
Solving 400 guests can take 15–30 seconds, which would hit browser or API Gateway timeouts (`29s`–`30s` limit). Returning `202 Accepted` with a `job_id` lets the frontend poll cleanly and transition smoothly from SQLite background threads (`ThreadPoolExecutor`) locally to **AWS Step Functions** in production.

**16. Why use a Docker container image for AWS Lambda instead of a normal `.zip` deployment?**  
Google OR-Tools contains large compiled C++ binaries. Packaging it inside AWS's official `public.ecr.aws/lambda/python:3.12` container (`backend/Dockerfile`) includes a build-time import smoke test and avoids `.zip` size caps and missing shared library errors.

**17. How do you prevent infinite drag-and-drop bugs when a planner manually tweaks seats?**  
Every drop calls `POST /seating/validate-move` before saving (`PATCH /seating/assignments`), running the exact same Python `validate_assignments()` logic used to audit the solver—so UI state can never drift into an over-capacity or conflict state.

**18. Is your floor plan accessibility verified by geometry alone?**  
No—and intentionally so. We treat planner-confirmed accessibility flags (`is_accessible`, `wheelchair_capacity`, plus UI `min_aisle_width_cm >= 120 cm` check) as explicit planner declarations rather than falsely claiming an SVG drawing proves real-world ADA/wheelchair compliance.

**19. What happens if someone changes the priority sliders? Is it cosmetic or real?**  
Real. `family_grouping_weight`, `warm_seating_weight`, and `minimize_changes_weight` multiply directly into `w_family`, `w_warm_explicit`/`w_warm_senior`, and `w_move` inside `solve_seating()` (`engine.py` L325–332), verified by `test_slider_weights_affect_objective`.

**20. Why do old sidebar pages still exist in `frontend/src/pages/`?**  
During our mobile-first UI redesign into `PlannerStudioPage` and `GuestWebsitePage`, we preserved legacy v1 pages on disk rather than deleting them mid-hackathon. That means the core features in `PlannerStudioPage` work cleanly, though a few advanced options (`keep_together` UI rules, `Settings` modal, `ReportsPage` unsatisfied list) only exist in the backend APIs and old files right now.

**21. What is the status of your AWS deployment right now?**  
The SAM infrastructure, Step Functions ASL, Dockerfile, DynamoDB repository, and Amplify YAML are implemented in the repo, while **all testing (`17/17 pytest`, Vite build) so far ran locally against SQLite**. Before production AWS launch, we must exempt `/api/v1/guest/*` from the API Gateway `CognitoJwtAuthorizer` in `template.yaml`, add Cognito UI login in `AuthPage.tsx`, and test DynamoDB/Lambda end-to-end.

**22. How is your automated test coverage organized?**  
`backend/tests/test_solver.py` covers 12 solver scenarios (10/50/100/400 guests, disruptions, locks, capacity/wheelchair prechecks, clique infeasibility, slider effects), and `backend/tests/test_api.py` covers 5 API integration tests (auth isolation, full journey, stale rejection, guest privacy isolation, demo loader)—all **17/17 passing**.
