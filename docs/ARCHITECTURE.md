# ShaadiSync System Architecture

## 1. Solving the Hardest Problem: Contention Under Tight Constraints

Winter Indian weddings combine **hard safety & social constraints** (grandparents away from cold draughts, wheelchair-accessible seating, and strict keep-apart conflicts) with **limited physical resources** (only 14 heated tables and 10 accessible tables in a 42-table hall) and **last-minute RSVP volatility**.

Random heuristics or LLM text generation fail here because they cannot guarantee feasibility across 400+ coupled decisions, nor can they prove infeasibility or minimize disruption when a late family confirms.

### Mathematical Formulation (Google OR-Tools CP-SAT)
ShaadiSync models seating as a binary Integer Linear / Constraint Programming problem independent of the API and database layers (`backend/app/solver/`):

1. **Domain Pruning**: Decision variables $x_{g,t} \in \{0,1\}$ are created **only** for eligible $(g,t)$ pairs:
   - Wheelchair users are restricted to tables where `is_accessible=True` and `effective_wheelchair_capacity > 0`.
   - Mandatory warm-seating guests are restricted to `zone="warm"` tables.
   - Locked guests have their domain restricted to their pinned table.
2. **Mandatory Constraints**:
   - **Unique Assignment**: $\sum_t x_{g,t} = 1$ for every confirmed guest $g$ (declined/pending excluded).
   - **Table Capacity**: $\sum_g x_{g,t} \le \text{cap}_t$.
   - **Wheelchair Capacity**: $\sum_{g \in WC} x_{g,t} \le \text{wc\_cap}_t$.
   - **Keep-Apart Conflicts**: $x_{u,t} + x_{v,t} \le 1$ for every conflicting pair $(u,v)$ and shared eligible table $t$.
3. **Weighted Linear Objective** (driven directly by the 0–100 planner sliders):
   - **Family Grouping**: Auxiliary booleans $y_{f,t}$ with $x_{g,t} \le y_{f,t}$ penalize the number of distinct tables occupied by family $f$, keeping families together without forbidding large joint families from splitting across tables when necessary.
   - **Warm Preference**: Penalizes placing warm-preferring guests or senior elders outside warm tables (with extra penalty for cold entrance zones).
   - **Minimum Disruption Reoptimization**: When reoptimizing after an RSVP change, previous assignments are passed as CP-SAT warm-start hints (`AddHint`), and moving an unlocked guest incurs a strong penalty $w_{\text{move}}(1 - x_{g, t_{\text{prev}}})$.
4. **Pre-Flight Diagnostics & Post-Solve Verification**:
   - `run_preflight_checks` catches proven capacity/accessibility/lock contradictions before solving.
   - `validate_assignments` independently verifies every output before persisting a proposed plan.

---

## 2. Local vs. AWS Production Architecture

```text
┌────────────────────────┐       HTTPS + Cognito JWT       ┌──────────────────────────┐
│  React + Vite + SVG    │ ──────────────────────────────► │   Amazon API Gateway     │
│  (AWS Amplify Hosting) │                                 │       (HTTP API)         │
└────────────────────────┘                                 └────────────┬─────────────┘
                                                                        │
                                                                        ▼
┌────────────────────────┐       Boto3 + Conditional       ┌──────────────────────────┐
│   Amazon DynamoDB      │ ◄─────────────────────────────► │   FastAPI + Mangum       │
│ (Single-Table Design)  │        Version Checks           │ (AWS Lambda Container)   │
└───────────▲────────────┘                                 └────────────┬─────────────┘
            │                                                           │ StartExecution
            │                                                           ▼
┌───────────┴────────────┐     1. ValidatePreflight        ┌──────────────────────────┐
│  Amazon CloudWatch     │ ◄── 2. OR-Tools CP-SAT Solver ◄─│   AWS Step Functions     │
│   Logs & Tracing       │     3. FinalizeJob              │   Standard Workflow      │
└────────────────────────┘                                 └──────────────────────────┘
```

### Key Reliability Guarantees
- **Async Optimization Jobs**: `POST /seating/generate` and `/seating/reoptimize` immediately return `HTTP 202 Accepted` with a `job_id`, preventing API Gateway 29-second timeouts.
- **Optimistic Concurrency / Stale Plan Protection**: Every guest, venue, or constraint mutation increments `wedding.data_version`. Publishing a plan checks `plan.input_data_version == wedding.data_version` (using DynamoDB `ConditionExpression` in production), returning `HTTP 409 Conflict` if data changed mid-solve.
- **Dual Repository Pattern**: `SQLiteRepository` enables zero-credential local development and testing; `DynamoDBRepository` handles production AWS persistence.
