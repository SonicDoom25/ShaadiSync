# ShaadiSync — Complete Documentation Index

Welcome to the complete walkthrough and technical reference for **ShaadiSync — Smart Wedding Seating Solver**. All documents in this series were authored strictly from inspection of the actual codebase and verified test runs on `2026-12-18`.

---

## Documentation Modules

| # | Document | Covers | Best For |
| --- | --- | --- | --- |
| 1 | [00_PROJECT_OVERVIEW.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/00_PROJECT_OVERVIEW.md) | Part 1: Problem statement, implementation status matrix, actual tech stack vs. proposal | Everyone starting out |
| 2 | [01_USER_MANUAL.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/01_USER_MANUAL.md) | Part 2: Starting locally, page-by-page walkthrough (Planner Studio & Guest Website), full 15-step example journey | Demo presenters & wedding planners |
| 3 | [02_FEATURE_IMPLEMENTATION.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/02_FEATURE_IMPLEMENTATION.md) | Part 3: Deep-dive on all 16+ features (User view, file/line code map, Mermaid flows, real gaps) | Full-stack developers |
| 4 | [03_SYSTEM_ARCHITECTURE.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/03_SYSTEM_ARCHITECTURE.md) | Part 4: High-level & layered frontend/backend architecture, project tree, file dependency directory | Maintainers & architects |
| 5 | [04_DATABASE_SCHEMA.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/04_DATABASE_SCHEMA.md) | Part 5: SQLite 9-table DDL & DynamoDB single-table PK/SK/GSI1 schema, ER diagram, example records, guest lifecycle | Database learners |
| 6 | [05_BACKEND_LOGIC.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/05_BACKEND_LOGIC.md) | Part 6: Pydantic input validation, major backend services, complete validated move execution trace | Backend developers |
| 7 | [06_OPTIMIZATION_ALGORITHM.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/06_OPTIMIZATION_ALGORITHM.md) | Part 7: OR-Tools CP-SAT formulation, hard constraints, slider weights, reoptimization diff, 400-guest timings | Algorithm & demo prep |
| 8 | [07_API_DOCUMENTATION.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/07_API_DOCUMENTATION.md) | Part 8: Complete REST endpoint inventory (Planner + Guest APIs), sample payloads, sequence diagrams, costs | Frontend/API developers |
| 9 | [08_END_TO_END_DATA_FLOW.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/08_END_TO_END_DATA_FLOW.md) | Part 9: Complete connected walkthrough (400 guests -> venue -> solve -> last-minute RSVP -> guest lookup) | Connecting all layers |
| 10 | [09_AWS_INTEGRATION.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/09_AWS_INTEGRATION.md) | Part 10: Local vs. AWS architecture, SAM/Lambda/Step Functions/DynamoDB/Cognito status, deployment blockers | Cloud & DevOps deployment |
| 11 | [10_TESTING_AND_IMPLEMENTATION_GAPS.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/10_TESTING_AND_IMPLEMENTATION_GAPS.md) | Part 11: Actual `pytest` (`17/17`) & Vite build checks, orphaned v1 files, honest gap audit & priority list | QA & pre-submission |
| 12 | [11_HACKATHON_PRESENTATION.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/11_HACKATHON_PRESENTATION.md) | Part 12: 1-minute nontechnical pitch, technical summary, 22 judge Q&As grounded in actual code | Hackathon pitch |
| 13 | [12_CODEBASE_LEARNING_GUIDE.md](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/12_CODEBASE_LEARNING_GUIDE.md) | Part 13: 7-stage file reading order + beginner glossary | Onboarding teammates |

### Existing Repository Documentation (Preserved)
- [`ARCHITECTURE.md`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/ARCHITECTURE.md)
- [`DEPLOYMENT.md`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/DEPLOYMENT.md)
- [`TROUBLESHOOTING.md`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/TROUBLESHOOTING.md)
- [`YOUTUBE_DEMO_SCRIPT.md`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/docs/YOUTUBE_DEMO_SCRIPT.md)

---

## Snapshot of Verified Test Results & Top Key Findings

- **Backend Automated Tests (`pytest`):** **17 / 17 PASSED** (`tests/test_api.py`: 5/5, `tests/test_solver.py`: 12/12, total `137.70s`; 400-guest demo solve `14.72s`, 400-confirmed solve `29.79s`). *(Note: `test_api.py` requires running outside restricted Windows sandbox due to Python 3.13 `socketpair()`.)*
- **Frontend Production Build (`npm.cmd run build`):** **PASSED** (`tsc && vite build`, `2046` modules transformed in `33.04s`). Zero automated Playwright/Vitest UI tests exist.
- **Core Capabilities Confirmed Real:** Real OR-Tools CP-SAT engine (not mocked or LLM-generated), local SQLite persistence across 9 tables, optimistic `data_version` stale-plan protection, live drag-and-drop move validation via backend, and role-isolated `/guest` portal.
- **Top Findings / Gaps to Know Before Demo or AWS Deploy:**
  1. Legacy v1 pages (`DashboardPage`, `GuestsPage`, `RulesPage`, `ReportsPage`, `SettingsPage`, etc.) still sit unrouted on disk; active `PlannerStudioPage` covers core flows cleanly but omits UI controls for `keep_together` rules, `Settings`, and the `Reports` unsatisfied-preferences view.
  2. Before deploying [`infrastructure/template.yaml`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/infrastructure/template.yaml) to AWS, `/api/v1/guest/*` must be exempted from `DefaultAuthorizer: CognitoJwtAuthorizer` so wedding guests can verify invitation codes without 401 errors, and Cognito login must be wired into `AuthPage.tsx`.
  3. `DynamoDBRepository`, `lambdas/workflow_handlers.py`, and `backend/Dockerfile` are implemented cleanly in code but have **not** yet been tested against DynamoDB/Docker/AWS.
