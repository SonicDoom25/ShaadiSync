# ShaadiSync — Smart Wedding Seating Solver Tasks

## Phase 1 — Technical Proof of Concept
- [x] Initialize repository structure under `shaadisync/`
- [x] Set up Python virtual environment and install OR-Tools CP-SAT
- [x] Design solver data models and independent feasibility checker
- [x] Implement OR-Tools CP-SAT seating solver (`backend/app/solver/`)
- [x] Generate deterministic 400-guest / 42-table synthetic demo dataset (`demo-data/`)
- [x] Test solver on 10, 50, 100, and 400 guests + reoptimization + infeasibility diagnostics
- [x] Author Lambda container packaging (`backend/Dockerfile`) *(Note: local Docker runtime not installed; container build untested locally)*

## Phase 2 — Core Backend
- [x] Implement repository pattern (`SQLiteRepository` local + `DynamoDBRepository` production)
- [x] Implement wedding, guest, venue, constraint, optimization job, dashboard, and report APIs
- [x] Implement auth middleware (Cognito JWT + clearly labeled local demo mode)
- [x] Implement background optimization runner (local async thread pool + AWS Step Functions Lambda handlers)
- [x] Write and pass comprehensive pytest suite (12 solver tests + 4 API integration tests)

## Phase 3 — Core Frontend
- [x] Initialize React + Vite + TypeScript + Tailwind CSS project
- [x] Apply ShaadiSync design system (Playfair Display, Inter, maroon/gold/ivory/sage palette)
- [x] Build Landing page, Auth page, Wedding Creation wizard
- [x] Build App Shell (left sidebar + header with wedding name, date, profile)
- [x] Build Dashboard (12 KPIs, Recharts occupancy & RSVP charts, activity feed, checklist)
- [x] Build Guest Management (search, filters, pagination, bulk actions, CSV import/preview/export)
- [x] Build Venue Designer (interactive SVG floor plan, 42 tables, zones, zoom, drag/edit)
- [x] Build Rules & Preferences (mandatory constraints, conflict pairs, family grouping, priority sliders, optional Bedrock UI)
- [x] Build Smart Seating Planner (generate/reoptimize/publish/restore, interactive floor plan modes, table inspector, validated manual reassignment)
- [x] Build Last-Minute RSVP Manager (before/after comparison, diff highlights, accept/reject)
- [x] Build Seating Reports & Settings (table-wise, guest-wise, lookup, CSV/print export)

## Phase 4 — Integration & Testing
- [x] Connect all frontend pages to live FastAPI endpoints
- [x] Verify full journey via backend integration test + live server probe
- [x] Verify TypeScript check & Vite production bundle (`tsc && vite build`)

## Phase 5 — AWS Deployment & Deliverables
- [x] AWS SAM template (`infrastructure/template.yaml`) + Step Functions ASL (`infrastructure/step-functions/seating_workflow.asl.json`)
- [x] Amplify build config (`amplify.yml`)
- [x] Comprehensive documentation (`README.md`, `docs/`) and YouTube demo script
- [x] Live AWS provisioning (`sam deploy`) — intentionally not executed without explicit user AWS approval

## Redesign Phase — Pastel Two-Website & Touch Studio
- [x] Preserve working OR-Tools CP-SAT engine, repositories, and AWS infrastructure
- [x] Extend backend with Guest Portal APIs (`/api/v1/guest/*`) & role-scoped guest JWT isolation
- [x] Add 6 selectable Venue Layout Templates (`classic_rounds`, `offset_wave`, `serpentine`, `double_imperial`, `horseshoe`, `mixed_rect_round`) & architectural decor
- [x] Add backend manual drag-and-drop move validator (`POST /seating/validate-move`)
- [x] Redesign frontend with pastel blush pink (`#EBC5CC`) & sage green (`#B8CBB7`) system, Playfair Display + DM Sans, peacock/blossom backdrop, and Jharokha/Chhatri SVG motifs
- [x] Build separate Guest Invitation & Seat Finder website (`/guest`, `/guest/rsvp`, `/guest/find-seat`, `/guest/venue-map`)
- [x] Build mobile-first section-based Wedding Planner Studio (`/planner`) with horizontal icon strip (no sidebar)
- [x] Build interactive touch/mouse drag-and-drop Seating Canvas with perimeter seat markers, bottom sheets, before/after comparison, and backend validation
- [x] Verify 17/17 backend tests (`test_api.py` + `test_solver.py`) and `tsc && vite build`
