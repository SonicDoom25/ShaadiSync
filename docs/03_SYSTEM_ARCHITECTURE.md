# Part 4 — Complete System Architecture

## 4.1 High-Level Architecture

ShaadiSync runs locally today using **React + Vite** in the browser, **FastAPI + Uvicorn** as the backend API server, **SQLite** (`shaadisync.db`) for persistence, and **Google OR-Tools CP-SAT** inside a background thread pool. It also includes **configured (not yet deployed)** AWS serverless artifacts for production.

### Current Local Architecture (Running & Tested)

```mermaid
flowchart TB
  subgraph Browser
    GWeb["Guest Website (/guest/*)"]
    PWeb["Planner Studio (/planner/*)"]
  end

  subgraph LocalBackend["FastAPI Server (uvicorn app.main:app :8000)"]
    Auth["auth_service.py (HS256 Planner & Guest JWT)"]
    Routes["REST Routes (/api/v1/*)"]
    OptSvc["optimization_service.py (ThreadPoolExecutor)"]
    Solver["OR-Tools CP-SAT Engine (solver/engine.py)"]
    Repo["SQLiteRepository (sqlite_repo.py)"]
  end

  DB[("SQLite File\nbackend/shaadisync.db")]

  GWeb -- "HTTP /api/v1/guest/*" --> Routes
  PWeb -- "HTTP /api/v1/weddings/* & /auth/*" --> Routes
  Routes --> Auth
  Routes --> Repo
  Routes --> OptSvc
  OptSvc --> Solver
  OptSvc --> Repo
  Repo --> DB
```

### Configured AWS Production Architecture (In Code/IaC, Not Deployed)

```mermaid
flowchart LR
  User["Planner / Guest Browser"] --> Amplify["AWS Amplify Hosting\n(React dist/)"]
  Amplify -- "HTTPS" --> APIGW["Amazon API Gateway\n(HTTP API + Cognito Authorizer*)"]
  APIGW --> APILambda["API Lambda Container\n(FastAPI + Mangum)"]
  APILambda <--> DDB[("Amazon DynamoDB\nShaadiSyncTable")]
  APILambda -- "StartExecution" --> SFN["AWS Step Functions\nStandard Workflow"]
  SFN --> L1["ValidatePreflight Lambda"]
  SFN --> L2["Solver Lambda (2GB / OR-Tools)"]
  SFN --> L3["FinalizeJob Lambda"]
  L1 <--> DDB
  L2 <--> DDB
  L3 <--> DDB
  APILambda -. "Logs" .-> CW["Amazon CloudWatch"]
  SFN -. "Logs" .-> CW
  APILambda -. "Optional (disabled by default)" .-> Bedrock["Amazon Bedrock"]
```

*\*Architecture Note: In `infrastructure/template.yaml`, `ShaadiSyncHttpApi` currently puts all `/api/v1/{proxy+}` routes behind `CognitoJwtAuthorizer`. Before deploying the Guest Website (`/api/v1/guest/*`) to AWS, `/api/v1/guest/*` must be given `Auth: Authorizer: NONE` so unauthenticated wedding guests can verify invitation codes.*

---

## 4.2 Frontend Architecture

### Organization & Routing
- **Entry**: [`frontend/src/main.tsx`](../frontend/src/main.tsx) mounts [`App.tsx`](../frontend/src/App.tsx) wrapped in `AppProvider` (`frontend/src/hooks/useAuthWedding.tsx`).
- **Two-Website Split in `App.tsx`**:
  - Public routes: `/` (`LandingPage.tsx`), `/login` (`AuthPage.tsx`), and `/guest/*` (`GuestWebsitePage.tsx`).
  - Planner-protected routes (`RequirePlannerAuth` checks `user` from `AppProvider`): `/weddings/new` (`CreateWeddingPage.tsx`) and `/planner/*` (`PlannerStudioPage.tsx`).
  - Legacy v1 URLs (`/dashboard`, `/guests`, `/venue`, `/rsvp`, `/reports`) redirect to `/planner/*`.

### State Management, API Calls & UI Updates
- **Global Context (`useAuthWedding.tsx`)**: Holds `user`, `weddings`, `activeWedding`, `loadingAuth`, and `loadingDemo`. Persists `shaadisync_token` and `shaadisync_active_wedding` in `localStorage`.
- **Guest Isolation (`GuestWebsitePage.tsx`)**: Stores its own separate token (`shaadisync_guest_token`) and passes it explicitly via `tokenOverride` in `frontend/src/services/api.ts:27` so planner and guest sessions never collide.
- **Data Fetching & Sync**: `PlannerStudioPage.tsx:64-85` loads dashboard, guests, venue (`tables` + `decor`), constraints, current/proposed plans, and plan history in parallel (`Promise.all`). Whenever any section mutates data, it invokes `onRefresh()` (`handleRefreshAll`), re-fetching fresh server state so UI counts and canvas occupancy never drift from SQLite.
- **Loading & Error States**: Async buttons track `loading`/`saving`/`solving` flags; `api.ts` throws `ApiError(message, status, detail)` so components render inline pastel error banners or floating validation toasts.

---

## 4.3 Backend Architecture

### Layered Structure
1. **Transport / API Layer (`backend/app/routes/`)**: FastAPI `APIRouter` modules handle HTTP routing, dependency injection (`get_current_user`, `get_current_guest`, `get_repository`, `get_settings`), and HTTP status codes (`201`, `202`, `204`, `400`, `401`, `403`, `404`, `409`, `422`).
2. **Validation Layer (`backend/app/schemas/`)**: Pydantic v2 models validate every incoming JSON payload (field types, string lengths, numeric ranges, enum literals).
3. **Service Layer (`backend/app/services/`)**: Orchestrates authentication (`auth_service.py`), async optimization jobs & manual move validation (`optimization_service.py`), live dashboard/CSV report calculation (`dashboard_service.py`), demo wedding creation (`demo_service.py`), and optional Bedrock parsing (`bedrock_service.py`).
4. **Pure Optimization Core (`backend/app/solver/`)**: Completely decoupled from FastAPI, SQLite, and DynamoDB (`models.py`, `validator.py`, `engine.py`). Receives plain Python dataclasses (`SolverInput`) and returns `SolverResult`.
5. **Repository Layer (`backend/app/repositories/`)**: Abstract `BaseRepository` interface (`base.py`) implemented by `SQLiteRepository` (`sqlite_repo.py`) and `DynamoDBRepository` (`dynamodb_repo.py`), selected by `DATABASE_BACKEND` in `config.py`.
6. **Serverless Adapters**: `app.main.handler` wraps FastAPI lazily with `Mangum` for API Gateway Lambda; `app/lambdas/workflow_handlers.py` provides the 3 Step Functions Lambda entrypoints.

---

## 4.4 Project Directory Structure

```text
shaadisync/
├── .env.example                       # Reference environment variables
├── amplify.yml                        # AWS Amplify frontend build config
├── README.md                          # Quick-start and command reference
├── TASKS.md                           # Phase & redesign checklist
├── demo-data/
│   ├── guests.csv                     # 400 synthetic Indian wedding guests
│   ├── tables.json                    # 42 tables (420 seats)
│   └── constraints.json               # 20 keep-apart pairs + 2 stage preferences
├── scripts/
│   └── export_demo_data.py            # Regenerates demo-data/ files
├── infrastructure/
│   ├── template.yaml                  # AWS SAM template (DynamoDB, Cognito, API GW, Lambdas, SFN)
│   └── step-functions/
│       └── seating_workflow.asl.json  # Step Functions state machine definition
├── docs/                              # Technical documentation & guides
├── backend/
│   ├── Dockerfile                     # Python 3.12 AWS Lambda container image with OR-Tools
│   ├── requirements.txt               # Python dependencies
│   ├── shaadisync.db                  # Local SQLite database file (created at runtime)
│   ├── tests/
│   │   ├── test_solver.py             # 12 unit & scale tests (10..400 guests)
│   │   └── test_api.py                # 5 FastAPI end-to-end integration tests
│   └── app/
│       ├── config.py                  # Pydantic BaseSettings
│       ├── main.py                    # FastAPI app, CORS, /health, lazy Mangum handler
│       ├── lambdas/workflow_handlers.py
│       ├── repositories/              # base.py, sqlite_repo.py, dynamodb_repo.py
│       ├── routes/                    # auth, weddings, guests, venue, constraints, optimization, dashboard, guest_portal
│       ├── schemas/                   # Pydantic request/response models
│       ├── services/                  # auth, optimization, dashboard, demo, bedrock
│       ├── solver/                    # models.py, validator.py, engine.py
│       └── utils/                     # demo_generator.py, venue_templates.py
└── frontend/
    ├── index.html, package.json, tailwind.config.js, vite.config.ts
    └── src/
        ├── App.tsx                    # Active two-website router (/guest & /planner)
        ├── index.css                  # Pastel theme helpers & print styles
        ├── types/index.ts             # TypeScript interfaces
        ├── services/api.ts            # Fetch API wrapper
        ├── hooks/useAuthWedding.tsx   # Auth & active wedding context
        ├── components/
        │   ├── ArchitecturalFloorPlan.tsx   # Interactive 2D SVG canvas (tables, decor, DnD, pinch-zoom)
        │   ├── PastelMotifs.tsx             # Peacock/blossom backdrop, Jharokha, Chhatri, Lotus SVGs
        │   ├── VenueTemplateThumbnails.tsx  # 6 selectable layout thumbnails
        │   └── planner/                     # 7 Studio sections + RulesModal
        └── pages/
            ├── LandingPage.tsx, AuthPage.tsx, CreateWeddingPage.tsx
            ├── GuestWebsitePage.tsx         # Separate Guest Invitation & Seat Finder app
            ├── PlannerStudioPage.tsx        # Active section-based Planner Studio
            └── [Legacy unrouted v1 pages]   # DashboardPage, GuestsPage, VenueDesignerPage, RulesPage, SeatingPlannerPage, RsvpChangesPage, ReportsPage, SettingsPage
```

### Important Files to Read First
| File or folder | Purpose | What it contains | Other components that depend on it |
| :--- | :--- | :--- | :--- |
| `backend/app/solver/engine.py` | Core optimization | CP-SAT model, greedy warm hints, objective weights | `optimization_service.py`, `demo_service.py`, `workflow_handlers.py` |
| `backend/app/solver/validator.py` | Safety & diagnostics | Pre-flight checks & independent post-solve validator | `engine.py`, `optimization_service.py`, `optimization.py` |
| `backend/app/repositories/sqlite_repo.py` | Local persistence | SQLite schema, migrations, conditional publish check | All API routes and services (locally) |
| `backend/app/routes/guest_portal.py` | Guest isolation | Invitation verification, family-limited RSVP, sanitized map | `GuestWebsitePage.tsx` |
| `frontend/src/App.tsx` | Frontend routing | Separates `/guest/*` from `/planner/*` | Entire React app |
| `frontend/src/pages/PlannerStudioPage.tsx` | Planner workspace | Sticky icon strip & all 7 scrolling sections | `components/planner/*`, `api.ts` |
| `frontend/src/components/ArchitecturalFloorPlan.tsx` | Visual centerpiece | SVG hall, round/rect tables, DnD targets, pinch-zoom | `VenueDesignerSection`, `SeatingCanvasSection`, `FinalPlanSection`, `GuestWebsitePage` |
| `frontend/src/components/planner/SeatingCanvasSection.tsx` | Interactive seating | Mouse/touch DnD, guest tray, mobile bottom sheet, undo, diff preview | `PlannerStudioPage.tsx`, `api.ts` |
