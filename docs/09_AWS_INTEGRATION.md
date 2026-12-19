# Part 10 — AWS Integration and Deployment Status

ShaadiSync was architected with an **infrastructure-ready AWS backend** (SAM template, Lambda container Dockerfile, Step Functions workflow, DynamoDB single-table repository, and Cognito verifier), while running **100% locally without AWS credentials** during hackathon development.

> **Current Status Summary:** As of `2026-12-18`, **no resources have been deployed to AWS**, and AWS-specific modules (`DynamoDBRepository`, `lambdas/workflow_handlers.py`, `backend/Dockerfile`, and Step Functions) have **not** been executed against live AWS, DynamoDB Local, or Moto.

---

## 10.1 AWS Services Status Matrix

| AWS Service | Intended Purpose | Actual Implementation in Codebase | Configuration Files | Deployment Status | Remaining Work Before Go-Live |
| --- | --- | --- | --- | --- | --- |
| **AWS Amplify** | Build & host React frontend | Build spec (`npm ci`, `npm run build`, `dist/` + security headers) | [`amplify.yml`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/amplify.yml) | **Configured locally only** | Connect Git repo in Amplify Console and set `VITE_API_BASE_URL` env var |
| **Amazon API Gateway** | Expose HTTPS REST endpoints | `ShaadiSyncHttpApi` (HTTP API + CORS + Cognito JWT authorizer) | [`infrastructure/template.yaml`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/infrastructure/template.yaml) | **Configured in SAM only** | Override `DefaultAuthorizer` on `/api/v1/guest/*` so guest portal invites don't 401 *(critical)* |
| **AWS Lambda** | Serverless API + solver workers | FastAPI wrapped via `Mangum` (`app.main.handler`) + 3 workflow handlers in container image | [`backend/Dockerfile`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/Dockerfile), [`lambdas/workflow_handlers.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/lambdas/workflow_handlers.py) | **Implemented locally, not deployed** | Build/test container with Docker, push to ECR, deploy via `sam deploy` |
| **AWS Step Functions** | Orchestrate async optimization pipeline | State machine (`ValidateAndPreflight` -> `CheckPreflightResult` -> `RunCPSATSolver` -> `FinalizeJob`) triggered when `STEP_FUNCTION_ARN` is set | [`seating_workflow.asl.json`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/infrastructure/step-functions/seating_workflow.asl.json) | **Implemented locally, not deployed** | Verify end-to-end execution in AWS account with real DynamoDB items |
| **Amazon DynamoDB** | Persistent serverless NoSQL storage | Complete `DynamoDBRepository` implementing `BaseRepository` with `PK`/`SK`/`GSI1` + conditional writes | [`dynamodb_repo.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/repositories/dynamodb_repo.py) | **Implemented locally, not tested** | Run integration tests with Moto / DynamoDB Local or deployed table |
| **Amazon Cognito** | Production planner authentication | `PlannerUserPool`, `PlannerUserPoolClient`, and backend JWKS RS256 verification (`AUTH_MODE=cognito`) | [`auth_service.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/auth_service.py), [`template.yaml`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/infrastructure/template.yaml) | **Backend ready, Frontend gap** | Wire Cognito Hosted UI / Amplify Auth SDK into [`AuthPage.tsx`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/frontend/src/pages/AuthPage.tsx) |
| **Amazon CloudWatch** | Structured logs & monitoring | Python `logging` in `main.py`/`workflow_handlers.py` + `OptimizationLogGroup` resource | [`template.yaml`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/infrastructure/template.yaml) | **Configured in SAM only** | Inspect logs post-deploy |
| **Amazon Bedrock** *(Optional)* | Natural-language rule parser | `boto3.client("bedrock-runtime").invoke_model` (`BEDROCK_ENABLED=false` by default) | [`bedrock_service.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/services/bedrock_service.py) | **Optional & disabled** | Enable Bedrock model access in AWS region & expose UI in `RulesModal` |

---

## 10.2 Architecture Comparison: Current Local vs. Intended AWS

### Current Local Architecture (Running Today)
```mermaid
flowchart LR
    Browser["Browser (React + Vite :5173)"] -->|HTTP JSON + Demo JWT| FastAPI["FastAPI + Uvicorn (:8000)"]
    FastAPI -->|Threaded Background Job| CPSAT["OR-Tools CP-SAT Solver"]
    FastAPI -->|sqlite3| SQLite[("shaadisync.db (Local SQLite)")]
    CPSAT -->|Read/Write Draft Plan| SQLite
```

### Intended AWS Architecture (Defined in `template.yaml` + `seating_workflow.asl.json`)
```mermaid
flowchart TB
    User["Planner & Guest Browsers"] --> Amplify["AWS Amplify (React SPA)"]
    Amplify -->|HTTPS REST| APIGW["API Gateway HTTP API"]
    APIGW -->|Planner JWT Check| Cognito["Amazon Cognito User Pool"]
    APIGW -->|Event via Mangum| ApiLambda["ShaadiSyncApiFunction (Container Lambda)"]
    ApiLambda <-->|Boto3 CRUD & Conditionals| DDB[("Amazon DynamoDB (ShaadiSyncTable)")]
    ApiLambda -->|StartExecution| SFN["AWS Step Functions State Machine"]
    SFN --> L1["1. ValidateAndPreflight Lambda"]
    L1 -->|preflight_ok| Choice{"Preflight Valid?"}
    Choice -->|true| L2["2. SolverFunction Lambda (2048 MB, 120s, OR-Tools)"]
    Choice -->|false| L3["3. FinalizeJob Lambda"]
    L2 --> L3
    L1 & L2 & L3 <--> DDB
    ApiLambda & L2 -.-> CW["Amazon CloudWatch Logs"]
```

---

## 10.3 How Native OR-Tools Runs on AWS Lambda

Google OR-Tools (`ortools>=9.11.4210`) bundles compiled C++ shared libraries that frequently exceed standard Lambda `.zip` size limits or fail on mismatched GLIBC versions. ShaadiSync solves this cleanly using an **OCI Lambda Container Image** defined in [`backend/Dockerfile`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/Dockerfile):

1. Starts from AWS's official base image: `FROM public.ecr.aws/lambda/python:3.12`.
2. Installs `requirements.txt` (`fastapi`, `ortools`, `boto3`, `mangum`, `PyJWT`).
3. Runs a **build-time OR-Tools smoke test** (`python -c "from ortools.sat.python import cp_model; ..."`).
4. Reuses one container image for all 4 Lambdas by overriding `CMD` in `template.yaml`:
   - API Lambda: `app.main.handler` (via `Mangum`)
   - Step Functions Lambdas: `app.lambdas.workflow_handlers.validate_and_preflight_handler`, `solver_handler`, and `finalize_job_handler`.
5. Allocates **2048 MB RAM** and **120 seconds timeout** to `SolverFunction` (`template.yaml`), providing multi-vCPU headroom for 400-guest CP-SAT solves.

> **Note:** Docker is not installed in the current local Windows test environment, so `docker build` has not yet been executed locally.

---

## 10.4 Environment Variables & Permissions Required

Defined in [`backend/app/config.py`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/backend/app/config.py#L11-L37):

| Variable | Local Default | Production AWS Value |
| --- | --- | --- |
| `DATABASE_BACKEND` | `sqlite` | `dynamodb` |
| `SQLITE_DB_PATH` | `./shaadisync.db` | *(unused in DynamoDB mode)* |
| `DYNAMODB_TABLE_NAME` | `ShaadiSyncTable` | SAM table name (`ShaadiSyncTable`) |
| `AWS_REGION` | `ap-south-1` | Deployment region (e.g., `ap-south-1`) |
| `AUTH_MODE` | `demo` | `cognito` |
| `COGNITO_USER_POOL_ID` | `""` | Output of `PlannerUserPool` |
| `COGNITO_APP_CLIENT_ID` | `""` | Output of `PlannerUserPoolClient` |
| `DEMO_JWT_SECRET` | `dev-local-only-secret-change-in-prod` | Strong random secret (used to sign `/guest/verify` JWTs!) |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Amplify HTTPS origin |
| `STEP_FUNCTION_ARN` | `""` *(uses local threads)* | ARN of `ShaadiSyncOptimizationStateMachine` |
| `SOLVER_TIME_LIMIT_SECONDS` | `30.0` | `30.0` (or up to `90.0` inside 120s Lambda) |
| `SOLVER_NUM_WORKERS` | `4` | `2`–`4` depending on Lambda RAM |
| `BEDROCK_ENABLED` | `false` | `false` (or `true` if optional AI rule helper wanted) |

---

## 10.5 Critical AWS Deployment Blockers Identified in Code

1. **Guest Portal blocked by HTTP API `DefaultAuthorizer`:** In [`infrastructure/template.yaml`](file:///C:/Users/Pragati%20Srivastava/.gemini/antigravity/scratch/shaadisync/infrastructure/template.yaml), `ShaadiSyncHttpApi` applies `CognitoJwtAuthorizer` as the default authorizer across `/api/v1/{proxy+}`. Because guests on `/guest` do **not** have Cognito accounts (they call unauthenticated `/api/v1/guest/invitation-preview` & `/verify`, and then pass an app-issued guest JWT to `/guest/me*`), API Gateway would block guest portal calls with `401 Unauthorized` unless explicit routes with `Auth: Authorizer: NONE` are declared for `/api/v1/guest/{proxy+}` (letting FastAPI handle guest JWT validation).
2. **No Cognito UI flow in `AuthPage.tsx`:** Switching `AUTH_MODE=cognito` disables `/api/v1/auth/login` (`400`), `/register` (`400`), and `/demo` (`403`) on the backend (`routes/auth.py`), and `AuthPage.tsx` does not yet integrate Cognito Hosted UI or `amazon-cognito-identity-js`.
3. **Zero DynamoDB/Step Functions runtime tests:** `DynamoDBRepository` and `workflow_handlers.py` pass syntax/import inspection but have not yet been executed against DynamoDB Local, Moto, or AWS.
