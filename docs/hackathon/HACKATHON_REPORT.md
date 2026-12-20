# ShaadiSync: Intelligent Wedding Seating Optimization on AWS

- **Team:** GlacialCoders (`Vedant Belsare`, `Pragati Srivastava`, `Roma Dedhia`, `Indira Dillikar`)
- **Hackathon:** WINTER HACKS *(Event started December 17, 2026, 8:00 AM IST)*
- **Live Application:** [https://shaadisync.amplify.app](https://shaadisync.amplify.app)
- **GitHub Repository:** [https://github.com/SonicDoom25/ShaadiSync](https://github.com/SonicDoom25/ShaadiSync)
- **Cloud Region:** AWS `ap-south-1` (Mumbai) • CloudFormation Stack: `shaadisync-prod`

---

## 1. Problem Statement

Seating 400 guests at an Indian winter wedding is a tightly coupled, real-world constraint problem. Planners must simultaneously balance:

- **Thermal comfort for elders:** Senior guests needing warm tables away from entrance draughts.
- **Wheelchair accessibility:** Strictly limited accessible tables and wheelchair seating capacities.
- **Family cohesion:** Keeping extended families seated together without overflowing fixed-capacity tables.
- **Interpersonal conflicts:** Mandatory keep-apart pairs who must never share a table.
- **Limited table capacities:** Hard caps across 42 hall tables (420 seats total).
- **Last-minute RSVP churn:** Accommodating newly confirmed families without reshuffling hundreds of already-seated guests.

Manual spreadsheets break down quickly under competing rules: resolving one conflict or adding one family creates cascading overflows, accidental accessibility violations, and hours of rework.

---

## 2. Proposed Solution

**ShaadiSync** is a serverless, constraint-based wedding seating platform split into two privacy-isolated web experiences:

- **Wedding Planner Studio (`/planner`):** Dashboard KPIs and readiness checklist, wedding creation, guest and table CRUD with CSV import (Papa Parse), 6 architectural hall layout templates, interactive SVG floor plan with touch/mouse drag-and-drop and backend move validation, hard/soft seating rule management, accessibility view, automated seating generation, minimum-disruption RSVP reoptimization, plan versioning with stale-plan protection, and CSV/report export.
- **Guest Invitation Portal (`/` and `/guest`):** Phone-number-based invitation lookup (plus optional invitation code), self-service family RSVP updates within invited party limits, and personalized table/family seating visibility—with **zero** exposure of other guests' private notes or conflict rules.

A one-click **400-guest synthetic winter wedding showcase** (*Aarav & Meera — Royal Winter Reception*, `wed-demo-b996d0a6`) lets judges immediately test both portals with zero real personal data.

---

## 3. Technical Implementation

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Framer Motion, Recharts, Lucide icons, Papa Parse, and custom interactive SVG floor plans.
- **Backend API:** Python 3.12 + FastAPI + Pydantic v2, packaged with **Mangum** for AWS Lambda behind API Gateway HTTP API v2.
- **Optimization Engine (`backend/app/solver/`):** Built on **Google OR-Tools CP-SAT**:
  1. **Eligibility Pruning:** Creates binary variables `x[g, t]` only for tables satisfying guest `g`'s mandatory wheelchair, thermal-zone, and lock rules.
  2. **Deterministic Pre-Flight Checks:** Catches proven shortfalls (e.g., total seats < confirmed guests or wheelchair spots < wheelchair demand) in milliseconds before solving.
  3. **Hard Constraints:** Exactly one table per confirmed guest; table capacity and wheelchair capacity limits; mandatory `keep_apart` (`x[u, t] + x[v, t] <= 1`); mandatory `keep_together`; and pinned manual locks.
  4. **Weighted Soft Objective:** Planner sliders directly control weights for minimizing family splitting (`AddMaxEquality` auxiliary variables `y[f, t]`), senior/explicit warm-zone preferences (with extra penalty for cold draught zones), and move penalties (`w_move = minimize_changes_weight * 28` during reoptimization) paired with greedy/previous warm-start hints (`AddHint`).
  5. **Independent Verification:** `validate_assignments()` re-audits every mandatory constraint before any plan is saved.
- **Auth & Persistence:** **Option A — FastAPI-managed HS256 JWTs** (no Cognito): separate issuers/roles (`planner` vs. `guest`), PBKDF2-SHA256 password hashing, wedding `owner_id` isolation, and a single-table **Amazon DynamoDB** repository (`PK`/`SK`/`GSI1`) with optimistic `data_version` concurrency checks (`409 Conflict` prevents publishing stale plans). Local development uses SQLite behind the same `BaseRepository` interface.

*Architecture diagram:* See `docs/hackathon/shaadisync_architecture.svg` (embedded in `ShaadiSync_Hackathon_Report.pdf`).

---

## 4. AWS Integration and Deployment

AWS powers the entire running application in **`ap-south-1` (Mumbai)** via serverless, pay-per-use infrastructure defined in `infrastructure/template.yaml` and deployed with **AWS SAM / CloudFormation**:

- **AWS Amplify Gen 3 Hosting:** Serves the React/Vite SPA over HTTPS at `https://shaadisync.amplify.app` with `spa_fallback: "/index.html"` for client-side routing. Deployed directly via `aws amplifygen3 deploy -e production` (with `VITE_API_BASE_URL` pointing to API Gateway) because the teammate-owned GitHub repo blocked direct GitHub App installation from a collaborator account.
- **Amazon API Gateway (HTTP API v2):** Exposes `/health` and `/api/v1/{proxy+}` on stage `prod`, enforcing exact CORS restricted to `https://shaadisync.amplify.app`.
- **AWS Lambda (4 Python 3.12 Container Functions):** `ShaadiSyncApiFunction` (`2048 MB`, `60s`, strips `/prod` base path via Mangum) plus workflow functions `ValidatePreflightFunction` (`1024 MB`, `30s`), `SolverFunction` (`2048 MB`, `120s`, running OR-Tools CP-SAT), and `FinalizeJobFunction` (`1024 MB`, `30s`).
- **AWS Step Functions (STANDARD):** Orchestrates `ValidateAndPreflight → RunCPSATSolver → FinalizeJob` asynchronously so 400-guest optimization never hits API Gateway's 30-second timeout.
- **Amazon DynamoDB:** Single-table `shaadisync-prod-ShaadiSyncTable` (`PAY_PER_REQUEST`, `GSI1`, PITR enabled) storing users, weddings, guests, tables, rules, versioned plans, assignments, jobs, and activity logs.
- **Amazon ECR, S3, IAM, CloudWatch & X-Ray:** 4 private ECR repositories (`~279 MB` compressed each) hosting the Lambda container image; SAM-managed S3 deployment bucket; 5 least-privilege execution roles (including CloudWatch Logs delivery IAM for Step Functions); 14-day Step Functions log retention; X-Ray active tracing.
- **Cost Safety:** Monthly AWS Budgets (`$5` warning at 80%/100%, `$10` alert at 100%) on the Free Plan (`$100` credits). Estimated low-traffic cost: **`~$0.06–$0.11/month`** before credits (`$0.00` net).

**End-to-End Request Lifecycle:** Planner clicks **Generate Seating** → Amplify SPA sends `POST /seating/generate` with Bearer JWT → API Gateway forwards to `ShaadiSyncApiFunction` → FastAPI writes a `JOB#` item in DynamoDB, starts `ShaadiSyncOptimizationStateMachine`, and returns **`HTTP 202 Accepted`** with `job_id` → Step Functions runs `ValidateAndPreflight` → `SolverFunction` (OR-Tools CP-SAT) → saves `PLAN#` + `ASSIGN#` rows → `FinalizeJob` marks the job `completed` → Frontend polls `GET /jobs/{job_id}` and displays the verified plan.

*Services NOT used:* Amazon Cognito and Amazon Bedrock are **not** deployed or invoked (`BEDROCK_ENABLED=false`, Option A FastAPI JWT active).

---

## 5. Original Contributions During the Hackathon

All 4 Git commits occurred between **December 18–20, 2026**, strictly after WINTER HACKS began on **December 17, 2026, 8:00 AM IST** (`ac163c0` initial bulk commit; `0a0ae36` UI/guest phone login; `369c25a` Option A SAM template; `3d2cb19` AWS deployment hardening).

| Area | Original Team Work (`GlacialCoders`) | External Library / Service Credited |
| :--- | :--- | :--- |
| **Constraint Formulation** | Custom binary CP-SAT seating model, eligibility pruning, warm/accessibility rules, `AddMaxEquality` family penalty, reopt warm-start + move penalty, preflight & post-solve auditor | Google OR-Tools CP-SAT (`Apache-2.0`) |
| **Backend & Security** | Option A dual-role HS256 JWT auth (`planner` vs. `guest`), wedding `owner_id` isolation, `BaseRepository` abstraction, single-table DynamoDB schema, optimistic `data_version` checks | FastAPI, Pydantic, PyJWT, Mangum, boto3 |
| **Dual Web Portals** | Mobile-first Planner Studio, 6 architectural layout templates, interactive SVG canvas with live backend move validation, phone-based privacy-isolated Guest Portal | React, Vite, Tailwind CSS, Lucide, Papa Parse, Recharts, Framer Motion |
| **AWS Deployment** | Python 3.12 + OR-Tools Lambda container, Step Functions ASL workflow, `/prod` base-path stripping fix, SFN log delivery IAM, Amplify Gen 3 config, API Gateway CORS fix, budget alerts | AWS SAM, CloudFormation, Amplify Gen 3, Lambda, Step Functions, DynamoDB, ECR |
| **Synthetic Dataset** | Deterministic 400-guest, 42-table, 22-rule generator (`seed=2026`) with zero real PII | None (100% team-generated) |

---

## 6. Testing and Results

Testing combined **local automated unit/integration tests**, **live AWS backend smoke & workflow tests**, and **live frontend delivery/CORS checks** (using synthetic data only):

| Verification Check | Scope | Result | Notes |
| :--- | :--- | :---: | :--- |
| Local `pytest` suite (`test_solver.py` + `test_api.py`) | Local / SQLite | **17 / 17 PASS** | 10/50/100/400 guests, clique infeasibility, locks, sliders, stale-plan `409`, guest isolation |
| Frontend build (`tsc && vite build`) | Local + Amplify | **PASS** | Zero TypeScript/build errors; Amplify built in `12s`, deployed in `1.5s` |
| Live AWS backend smoke suite | Deployed AWS | **14 / 14 PASS** | `GET /health` (`18.55s` first cold start; `0.13s–0.26s` warm), `401` unauth, register/login/`/me`, `403` planner & guest isolation |
| 400-guest demo wedding loader (`POST /weddings/demo`) | Deployed AWS | **PASS (`16.22s`)** | Created `400` guests, `42` tables (`420` seats), `22` rules, and `plan-v1` within 30s HTTP API limit |
| Async Step Functions `generate` (`plan-v2-df0c8f`) | Deployed AWS | **PASS (`38.13s`)** | First cold start of all 3 workflow Lambdas + 20s solve; **`FEASIBLE`**, `360/360` seated |
| Async Step Functions `reoptimize` (`plan-v3-746dd4`) | Deployed AWS | **PASS (`20.80s`)** | Warm run after confirming Family F45 (+4 guests); **`FEASIBLE`**, `364/364` seated, **`guests_moved=0`**, `tables_affected=1` |
| Constraint audit in DynamoDB (`plan-v1`/`v2`/`v3`) | Deployed AWS | **PASS** | `0` conflict violations, `0` mandatory violations, `15/15` wheelchair, `27/27` warm-required satisfied |
| Amplify SPA routes & CORS check | Deployed HTTPS | **PASS** | `/`, `/login`, `/planner`, `/guest/find-seat` → HTTP `200`; JS bundle uses AWS API (zero `localhost`); untrusted origin → `400` |
| CloudWatch Logs scan (5 log groups) | Deployed AWS | **PASS** | Zero `ERROR`, `Traceback`, `Exception`, or timeout entries |
| Public guest portal preview & lookup | Deployed AWS | **PASS** | Showcase `wed-demo-b996d0a6` seeded; phone `9800000001` → **Table 9** (`warm`, `10` family members) |

**Clarification of Key Metrics:**
- **`364` assigned guests (of `400` invited):** Live DynamoDB holds `364` confirmed + `20` pending + `16` declined = `400`. The solver seats eligible confirmed guests only → **`364/364` (100%) assigned**, `0` unassigned confirmed, `56` spare seats.
- **`20` active conflicts:** Counts **configured mandatory `keep_apart` rules** (`20`, plus `2` optional `prefer_near_stage` rules = `22` total)—**not** violations. Actual violations across all 3 plans = **`0`**.
- **Solver status:** Returned **`FEASIBLE`** (valid solution satisfying every hard rule within the time budget), **not** proven globally `OPTIMAL`.

**Honest Limitations:** First cold start after idle takes ~`18s`; `POST /weddings/demo` runs synchronously inside API Gateway's 30s limit; companion quotas are stored in data/UI but not enforced in the solver; automated visual browser checks covered `/` and `/login` screenshots, while logged-in mobile responsiveness still merits a quick manual spot-check; demo video is not yet recorded.

---

## 7. AI-Assisted Development Disclosure

The team used **two** AI tools during WINTER HACKS (no other AI coding tools were used):

- **Google Antigravity:** AI-assisted coding, repository inspection, debugging, container/SAM configuration, AWS deployment troubleshooting, report formatting, and compliance auditing.
- **ChatGPT:** Technical planning, architecture guidance, troubleshooting support, prompt refinement, and documentation assistance.

All application architecture goals, deployment approvals, AWS project configuration, budget alerts, and submission decisions were directed by the team. Key behavior was verified via automated `pytest` tests, TypeScript/Vite builds, Docker container checks, and live AWS verification runs; we do not claim every individual AI-generated line was manually line-by-line audited.

---

## 8. Third-Party Credits & Licence Compliance

All direct runtime dependencies use permissive open-source licences: **Google OR-Tools `9.15.6755`** (`Apache-2.0`), **FastAPI `0.168.1`** (`MIT`), **Pydantic `2.14.4`** (`MIT`), **PyJWT `2.15.1`** (`MIT`), **Mangum `0.22.0`** (`MIT`), **boto3 `1.45.2`** (`Apache-2.0`), **React `18.3.1`** (`MIT`), **Vite `5.4.21`** (`MIT`), **Tailwind CSS `3.4.19`** (`MIT`), **Lucide React `0.460.0`** (`ISC`), **Papa Parse `5.7.2`** (`MIT`), **Recharts `2.15.4`** (`MIT`), and **Framer Motion `15.0.3`** (`MIT`). Web fonts (`Playfair Display`, `DM Sans`, `Inter`) use **SIL OFL-1.1**. AWS Lambda base image (`public.ecr.aws/lambda/python:3.12`) infrastructure is **Apache-2.0**. Notable transitive notices: **`certifi 2026.11.20`** (`MPL-2.0`, unmodified CA bundle) and dev-only **`caniuse-lite 1.0.30001835`** (`CC-BY-4.0`, Ben Briggs).

- **Full Attribution Table:** See accompanying [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) (auditing all 228 npm and 51 Python packages).
- **Visual Reference Note (`Pending Confirmation`):** Decorative inline SVGs in `PastelMotifs.tsx`/`ShaadiMotifs.tsx` were programmatically generated with Google Antigravity using a Pinterest visual reference for style inspiration. Zero raster/Pinterest images are embedded anywhere in the app or this report, and `ShaadiLotusIcon` is omitted from the report PDF header until the original creator/licence is verified or motifs are replaced.
- **Project Licence Note (`Requires Correction`):** No root `LICENSE` file exists yet; add one after team approval.

---

## 9. Conclusion

ShaadiSync demonstrates how combining mathematical constraint optimization (**Google OR-Tools CP-SAT**) with an event-driven serverless AWS architecture solves a genuinely difficult, human-centered logistics problem—winter wedding seating for 400 guests with accessibility, warmth, conflict, and family constraints. By decoupling optimization into **AWS Step Functions** over **containerized Lambda** and **DynamoDB**, ShaadiSync handles last-minute RSVP changes reliably with zero unnecessary seat churn and low Free-Tier-friendly cost (`~$0.06–$0.11/mo` before credits). Future extensions could enforce wheelchair-companion pairing constraints in CP-SAT, add per-row ETags for multi-planner edits, and expand automated browser end-to-end tests.
