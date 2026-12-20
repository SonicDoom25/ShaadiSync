# ShaadiSync — Smart Wedding Seating Solver

**Every guest. The right seat. A beautiful celebration.**

## Built for Winterhack

ShaadiSync was built for **Winterhack** (by **Team GlacialCoders**) in response to the **Shaadi Seating Solver** challenge: *seat 400 guests at a winter wedding—keep grandparents away from the draught, leave space for wheelchairs, separate feuding uncles, and adapt when a family RSVPs at the last minute.*

- **Why we chose it:** Indian winter weddings turn seating into a relatable, high-stakes constraint puzzle. Warm tables and wheelchair-accessible spots are scarce; manual spreadsheets break under competing rules, and a single late RSVP can trigger cascading reshuffles.
- **How we built it:** Built on the challenge's core serverless AWS stack—**AWS Amplify** (React + TypeScript + Tailwind SPA), **AWS Lambda** (FastAPI + containerized Python **Google OR-Tools CP-SAT**), and **AWS Step Functions** (async `ValidateAndPreflight → RunCPSATSolver → FinalizeJob` pipeline)—backed by **Amazon DynamoDB** (with SQLite for local dev).
- **Our innovative additions:**
  - **Deterministic CP-SAT solver & minimum-disruption reoptimization:** Enforces hard accessibility, warmth, and keep-apart rules mathematically, adds planner priority sliders and pre-flight infeasibility diagnostics, and uses warm-start hints + move penalties so late RSVPs move as few seated guests as possible.
  - **Two privacy-isolated portals:** A visual **Planner Studio** (6 architectural venue templates, touch/mouse drag-and-drop SVG floor plan with live backend rule checks, before/after RSVP diffs, and stale-plan protection) paired with a **Guest Portal** where families RSVP and view `"You're seated at Table X"` without seeing private notes or conflicts.
  - **Instant 400-guest demo showcase:** A synthetic winter wedding dataset (*Aarav & Meera — Royal Winter Reception*) so anyone can test all scenarios in one click.

---

## Live Deployment (AWS)

ShaadiSync is live and publicly accessible on AWS (`ap-south-1`, Mumbai):

- **Live Website (Guest Portal & Planner Studio):** [https://shaadisync.amplify.app](https://shaadisync.amplify.app)
- **Planner Studio Login:** [https://shaadisync.amplify.app/login](https://shaadisync.amplify.app/login) *(click **Explore Demo** for instant access to the 400-guest synthetic winter wedding)*
- **Guest Portal Demo Login:** Open [https://shaadisync.amplify.app](https://shaadisync.amplify.app) and click **Use Sample Pass** (or enter phone `9800000001` for *Kamla Sharma (Dadi)*, synthetic showcase `wed-demo-b996d0a6`)
- **Backend API Endpoint:** `https://twre4g4a9a.execute-api.ap-south-1.amazonaws.com/prod` ([Health Check](https://twre4g4a9a.execute-api.ap-south-1.amazonaws.com/prod/health))

> *Note:* The live site uses synthetic demonstration data only (no real guest personal information). First request after an idle period may take ~18 seconds due to Lambda container cold start; subsequent requests are fast (`0.13s–0.26s`).

---

ShaadiSync is a mobile-first, two-website Indian wedding seating platform powered by **Google OR-Tools CP-SAT**:
1. **Guest Invitation Website (`/guest`)**: Digital wedding invitation, self-service RSVP within party limits, and personalized **Find My Seat** map (`"You're seated at Table X"`) with zero exposure of other guests' private data.
2. **Wedding Planner Studio (`/planner`)**: Section-based studio with a pastel blush & sage aesthetic, 6 selectable architectural venue layout templates, touch & mouse drag-and-drop seating canvas, accessibility management, and minimum-disruption last-minute RSVP reallocation.

---

## How ShaadiSync Solves the Hardest Part of the Problem

Seat planning for a 400-guest winter Indian wedding is a coupled resource-allocation problem:
- Heated tables near the stage (`Warm Zone`) and wheelchair-accessible tables are scarce resources.
- Mandatory rules (wheelchair capacity, mandatory warm seating, keep-apart conflicts, and locked seats) can interact and even make a configuration mathematically infeasible.
- Last-minute confirmations (e.g., an entire family of 4 confirming after the plan is published) must be accommodated without reshuffling all 400 guests.

Instead of random heuristics or asking an LLM to assign seats, ShaadiSync models the problem as a **Constraint Programming / Integer Linear Program (`backend/app/solver/`)** solved via **Google OR-Tools CP-SAT**:
1. **Eligibility Pruning**: Binary variables `x[g, t]` are only created for table `t` if it meets guest `g`'s mandatory accessibility and thermal zone rules (and pinned lock, if any).
2. **Hard Constraints**: Exactly-one seat per confirmed guest, table & wheelchair capacities, and `x[u, t] + x[v, t] <= 1` for conflicting pairs.
3. **Weighted Objective Driven by Planner Sliders**: Auxiliary family-table indicators `y[f, t]` (`AddMaxEquality`) minimize family splitting; soft penalties guide senior warm preferences; and reoptimization adds strong warm-start hints (`AddHint`) plus move penalties `w_move * (1 - x[g, prev_t])` to minimize existing guests moved.
4. **Pre-Flight & Post-Solve Verification**: Pre-flight checks pinpoint proven capacity/lock contradictions before running CP-SAT, and `validate_assignments()` independently verifies every solution before saving.

---

## Project Structure

```text
shaadisync/
├── frontend/                  # React + Vite + TypeScript + Tailwind CSS + SVG Floor Plan
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app + lazy Mangum Lambda handler
│   │   ├── config.py          # Environment settings
│   │   ├── routes/            # REST API v1 endpoints
│   │   ├── schemas/           # Pydantic v2 request/response schemas
│   │   ├── repositories/      # SQLite (local) & DynamoDB (AWS) repositories
│   │   ├── services/          # Auth, Optimization runner, Dashboard/Reports, Demo, Bedrock
│   │   ├── solver/            # Pure OR-Tools CP-SAT engine & independent validator
│   │   ├── lambdas/           # Step Functions workflow Lambda handlers
│   │   └── utils/             # Deterministic 400-guest synthetic dataset generator
│   ├── tests/                 # Solver scale tests & FastAPI integration tests
│   ├── requirements.txt
│   └── Dockerfile             # Lambda-compatible Python 3.12 + OR-Tools image
├── infrastructure/
│   ├── template.yaml          # AWS SAM template (DynamoDB, API GW, Lambda, Step Functions; Option A JWT)
│   └── step-functions/        # ASL workflow definition
├── demo-data/                 # Exported synthetic CSV/JSON (400 guests, 42 tables, 22 rules)
├── scripts/                   # Helper scripts (export_demo_data.py)
├── docs/                      # Architecture, Deployment, Troubleshooting, YouTube Demo Script
├── amplify.yml                # AWS Amplify frontend build specification
├── .env.example
└── README.md
```

---

## Prerequisites

- **Python 3.11+** (tested on Python 3.13.4)
- **Node.js 20+** and **npm 10+** (tested on Node v22.9.0 / npm 10.8.3)
- *(For AWS Deployment only)*: AWS CLI v2, AWS SAM CLI, and Docker

---

## Quick Start (Local Development — Zero AWS Credentials Needed)

### 1. Backend Setup & Run

```powershell
cd shaadisync\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Optional: copy root .env.example to .env if customizing defaults
# Start FastAPI server on http://127.0.0.1:8000
uvicorn app.main:app --reload --port 8000
```

FastAPI Swagger UI is available at `http://127.0.0.1:8000/docs`.

### 2. Frontend Setup & Run

> **Windows PowerShell Note:** If `npm` is blocked by execution policy (`npm.ps1 cannot be loaded`), run `npm.cmd` instead of `npm`.

```powershell
cd shaadisync\frontend
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:5173` in your browser and click **Explore Demo (400 Guests)** to sign in and load the synthetic **Aarav & Meera — Royal Winter Reception** wedding.

### 3. Regenerate Static Demo Dataset (Optional)

```powershell
cd shaadisync
.\backend\.venv\Scripts\python.exe scripts\export_demo_data.py
```

---

## Running Automated Tests

### Backend Tests (`pytest`)

```powershell
cd shaadisync\backend
.\.venv\Scripts\python.exe -m pytest -v --durations=0
```

**Observed Results:**
- `tests/test_solver.py`: **12 passed** (10, 50, 100, and 400-guest runs, all-400 confirmed, last-minute family confirmation, guest cancellation, locked seats, capacity & wheelchair infeasibility diagnostics, conflict clique infeasibility, slider weight sensitivity).
  - 10 guests: `0.19s` | 50 guests: `0.22s` | 400-guest demo (360 confirmed): `14.63s` | All 400 confirmed: `29.67s`.
- `tests/test_api.py`: **4 passed** (`test_health_check`, `test_auth_and_wedding_ownership_isolation`, `test_full_user_journey_and_stale_plan_rejection`, `test_demo_wedding_loader_and_dashboard` in `20.05s`).

### Frontend Build Check

```powershell
cd shaadisync\frontend
npm.cmd run build
```

**Observed Result:** `tsc && vite build` passed with 0 errors (`dist/` built in `45.39s`).

---

## Demo Scenarios Included (All Using the Real CP-SAT Solver)

1. **Scenario A — Initial Optimization**: Load Demo Wedding → **Seating Planner** → **Generate Seating**.
2. **Scenario B — Conflicting Guests**: See `R001` keeping *Rajesh Malhotra* (`G002`) and *Suresh Kapoor* (`G003`) at separate tables.
3. **Scenario C — Accessibility**: Switch Planner to **Accessibility** mode to verify all 15 wheelchair users sit strictly at the 10 accessible tables.
4. **Scenario D — Last-Minute RSVP**: Open **RSVP Changes** → click **Confirm Oberoi Family (4 guests)** → inspect Before/After comparison showing minimal moves to existing guests → **Accept & Publish**.
5. **Scenario E — Impossible Arrangement**: In **Venue Designer**, uncheck accessibility on enough tables so wheelchair spots < 15, save, and run solver → reports `Insufficient accessible seating capacity` without overwriting the published plan.
6. **Scenario F — Guest Cancellation**: Cancel an existing confirmed guest in **RSVP Changes** → reoptimize → verify their seat becomes available.

---

## Environment Variables

See [`.env.example`](.env.example) for all variables (`DATABASE_BACKEND`, `AUTH_MODE`, `CORS_ORIGINS`, `SOLVER_TIME_LIMIT_SECONDS`, `BEDROCK_ENABLED`, `STEP_FUNCTION_ARN`).

---

## AWS Deployment & Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [AWS Deployment & Cleanup Guide](docs/DEPLOYMENT.md)
- [Troubleshooting Guide](docs/TROUBLESHOOTING.md)
- [YouTube Demo Script](docs/YOUTUBE_DEMO_SCRIPT.md)
