# ShaadiSync Troubleshooting Guide

## 1. Windows PowerShell `npm` Execution Policy Error
**Symptom:** `npm.ps1 cannot be loaded because running scripts is disabled on this system.`
**Fix:** Use `npm.cmd` instead of `npm`, e.g.:
```powershell
npm.cmd install
npm.cmd run dev
```

## 2. Solver Returns `PRECHECK_FAILED` or `INFEASIBLE`
**Symptom:** Optimization job finishes with `failed` status and preserves the previous seating plan.
**Common Causes & Fixes:**
- **Insufficient accessible seating:** Confirmed wheelchair users exceed the sum of `wheelchair_capacity` across `is_accessible=true` tables. Open **Venue Designer**, mark more aisle tables as accessible, and increase `wheelchair_capacity`.
- **Insufficient warm seating:** Guests with `warm_seating_required=true` exceed seats in `zone="warm"`. Mark additional tables near the stage as `warm`.
- **Conflicting mandatory rules:** Two guests in a `keep_apart` rule are also locked to the same table, or 3+ mutually conflicting guests cannot fit in fewer tables than the clique size. Unlock one guest or relax non-critical rules.

## 3. HTTP `409 Conflict` When Publishing a Seating Plan
**Symptom:** `"Cannot publish stale plan (built on data version X, current wedding data version is Y)."`
**Cause:** A guest RSVP, venue table, or rule was modified after the solver started.
**Fix:** Click **Reoptimize** (or **Generate Seating**) to generate a fresh plan matching the current `data_version`, then click **Publish Plan**.

## 4. `EPERM` or Missing `.env` During Local Startup
- Copy `.env.example` to `backend/.env` if customizing ports or origins.
- By default, ShaadiSync runs locally with `DATABASE_BACKEND=sqlite` and `AUTH_MODE=demo`, requiring **no AWS credentials**.

## 5. OR-Tools Packaging in AWS Lambda
- Standard AWS Lambda zip layers often exceed the 250 MB unzipped limit or fail on C++ `ortools` shared libraries.
- Always deploy using the provided `backend/Dockerfile` (`public.ecr.aws/lambda/python:3.12`) via `sam build --use-container` or Docker image push to ECR, which verifies `ortools` imports at image build time.
