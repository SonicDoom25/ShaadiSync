# ShaadiSync — 3-Minute (180s) Demo Video Script & Storyboard

**Hackathon:** WINTER HACKS  
**Team:** GlacialCoders (`Vedant Belsare`, `Pragati Srivastava`, `Roma Dedhia`, `Indira Dillikar`)  
**Total Duration:** **180 seconds (3:00 exact)**  
**Live App:** `https://shaadisync.amplify.app` *(pre-seeded showcase wedding: `wed-demo-b996d0a6`)*  
**Pre-Recording Warmup:** Hit `https://twre4g4a9a.execute-api.ap-south-1.amazonaws.com/prod/health` once ~60s before recording so Lambda is warm. Blur/crop the 12-digit AWS account ID in the Console top bar and ARN strings.

*(Assign which named teammate takes Member 1, 2, 3, and 4 before recording. Do not expose `Authorization` headers or JWT tokens if using DevTools.)*

---

## Segment 1 — Member 1 (0:00–0:30 | 30s)
**Goal:** Problem statement, motivation, and introduction to ShaadiSync.

| Item | Detail |
| :--- | :--- |
| **Timestamps** | `0:00 – 0:30` |
| **Screens to Record** | `0:00–0:10`: Slide/title card (*ShaadiSync — Team GlacialCoders — WINTER HACKS*) or quick visual of cluttered spreadsheet concept (no real PII).<br>`0:10–0:30`: Live browser at **`https://shaadisync.amplify.app/`** (HTTPS bar clearly visible) showing **Meera Sharma & Aarav Malhotra**. |
| **On-Screen Actions** | Slowly scroll or hover subtly on the Guest Portal card showing `wed-demo-b996d0a6` and the **Log in as a planner** link. |
| **Expected Result** | Audience immediately sees the live AWS Amplify HTTPS URL and understands the dual-portal concept. |
| **Suggested Narration** *(~72 words)* | *"Imagine organizing seating for 400 guests at a winter Indian wedding. Senior elders need warm tables away from chilly doors, 15 wheelchair users require accessible seating, 20 pairs of guests must sit apart, and 45 families want to stay together. One last-minute RSVP can break a spreadsheet. We're Team GlacialCoders, and for Winter Hacks we built ShaadiSync—a live, AWS-hosted wedding seating optimization platform powered by Google OR-Tools CP-SAT."* |
| **Transition to Member 2** | Click **Log in as a planner** (`/login`) → *"Let's step into the Planner Studio to see how it works."* |

---

## Segment 2 — Member 2 (0:30–1:20 | 50s)
**Goal:** Planner dashboard, guest & table management, seating constraints, and automated optimization.

| Item | Detail |
| :--- | :--- |
| **Timestamps** | `0:30 – 1:20` |
| **Screens to Record** | `0:30–0:42`: `/login` → click **Explore Demo** → Planner Studio **Overview** dashboard.<br>`0:42–0:54`: **Guests** section (filter/search showing families, seniors, wheelchair tags, RSVP badges).<br>`0:54–1:04`: **Rules / Constraints** view showing mandatory `keep_apart` rules (`20` configured rules) and **Venue / Accessibility** floor plan (42 tables, 420 seats, 10 accessible tables).<br>`1:04–1:20`: **Seating** section — click **Generate Seating** (keep DevTools **Response** body only ready to copy/highlight `job_id`, e.g., `job-...`, **never** showing `Authorization` header!). |
| **On-Screen Actions** | 1. Sign in via **Explore Demo**.<br>2. Briefly highlight KPI cards (`400` invited, `42` tables, `420` seats, `0` unassigned confirmed, `20` active conflict rules).<br>3. Point out warm vs. cold zones and wheelchair-accessible tables on the SVG floor plan.<br>4. Click **Generate Seating** → show job starting (`202 Accepted`) and resulting `FEASIBLE` plan with `0` violations, `15/15` wheelchair satisfied, `27/27` warm-required satisfied. *(Speed up wait if >8s with caption: "Actual CP-SAT run sped up — ~20–38s on AWS Lambda".)* |
| **Expected Result** | Audience sees real data, real constraints, and a real constraint-solver plan generated asynchronously—not hardcoded output. |
| **Suggested Narration** *(~118 words)* | *"Inside the Planner Studio, all 400 synthetic guests, 42 tables, and 22 seating rules load straight from Amazon DynamoDB. You can see 10 wheelchair-accessible tables, warm zones near the stage, and 20 mandatory keep-apart conflict rules. Rather than guessing or asking an LLM to count seats, ShaadiSync formulates this as a CP-SAT constraint problem in Google OR-Tools. Hard rules strictly enforce capacity, wheelchair spots, mandatory warmth, and conflicts; soft objectives keep families together and seniors comfortable. When I click Generate Seating, our API returns HTTP 202 with a job ID and triggers an asynchronous AWS Step Functions workflow, producing a verified seating plan with zero mandatory violations."* |
| **Transition to Member 3** | Keep the `job_id` noted for Member 4's AWS Console check → *"Now let's see what happens when guests respond at the last minute."* |

---

## Segment 3 — Member 3 (1:20–2:05 | 45s)
**Goal:** Last-minute RSVP changes, dynamic reoptimization, and guest portal.

| Item | Detail |
| :--- | :--- |
| **Timestamps** | `1:20 – 2:05` |
| **Screens to Record** | `1:20–1:42`: Planner Studio **RSVP Changes** → confirm pending Family F45 (4 guests) → click **Reoptimize** → inspect proposed plan showing `364` assigned and minimal/zero moves to existing guests → click **Accept & Publish**.<br>`1:42–2:05`: Switch to **`https://shaadisync.amplify.app/`** (Guest Portal) → click **Use Sample Pass** or enter phone `9800000001` → **Open My Invitation** → show **Kamla Sharma (Dadi)**, **Table 9 (`warm` zone)**, and her 10 family members. |
| **On-Screen Actions** | 1. Confirm 4 pending guests in Family F45.<br>2. Run **Reoptimize** *(use honest time-lapse caption if speeding up the ~21s warm Step Functions run: "Spun up 4x — ~21s actual time")*.<br>3. Highlight `guests_moved: 0` (or exact live number shown) and click **Publish**.<br>4. Log in on `/` with `9800000001` and scroll gently to show assigned table & family view (no other families' private notes or conflict rules exposed). |
| **Expected Result** | Demonstrates minimum-disruption reallocation AND strict role/privacy isolation between Planner and Guest JWTs. |
| **Suggested Narration** *(~105 words)* | *"When a family of four confirms at the last minute, planners normally have to reshuffle dozens of tables. In ShaadiSync, confirming Family F45 bumps our wedding data version—preventing stale plans from being published. Clicking Reoptimize warm-starts OR-Tools with our previous assignments and adds a heavy penalty for moving seated guests. In our live AWS run, all 364 confirmed guests were seated while keeping existing guests in place—zero unnecessary moves. After publishing, guests open our separate Guest Portal using just their phone number. Kamla Sharma sees only her own warm Table 9 assignment and her family members—never other guests' private notes or conflict rules."* |
| **Transition to Member 4** | *"Behind the scenes, this entire workflow runs serverlessly on AWS. Over to Member 4 to show the live cloud infrastructure."* |

---

## Segment 4 — Member 4 (2:05–3:00 | 55s)
**Goal:** Actual AWS deployment, architecture diagram, cloud execution evidence (correlated by `job_id`), and conclusion.

| Item | Detail |
| :--- | :--- |
| **Timestamps** | `2:05 – 3:00` |
| **Screens to Record** | `2:05–2:18`: Full-screen **`docs/hackathon/shaadisync_architecture.png`** (or `.svg`) showing Amplify Gen 3, API Gateway HTTP API, FastAPI Lambda, Step Functions (`ValidateAndPreflight → SolverFunction → FinalizeJob`), DynamoDB, ECR, CloudWatch, IAM, S3, and Budgets.<br>`2:18–2:32`: **AWS Step Functions Console** (`ap-south-1`, account ID cropped/blurred) → open `ShaadiSyncOptimizationStateMachine` → click the exact **`job_id`** execution from Member 2/3 showing all 3 steps green (`Succeeded`).<br>`2:32–2:43`: **CloudWatch Logs Console** → `/aws/lambda/shaadisync-prod-SolverFunction-*` showing timestamped execution log lines (no secrets/tokens).<br>`2:43–2:52`: **DynamoDB Console** → `shaadisync-prod-ShaadiSyncTable` → **Explore table items** filtered to `PK = WEDDING#wed-demo-...` showing `PLAN#`, `ASSIGN#`, and `JOB#` rows.<br>`2:52–3:00`: Closing slide with `https://shaadisync.amplify.app`, `https://github.com/SonicDoom25/ShaadiSync`, and team name **GlacialCoders**. |
| **On-Screen Actions** | 1. Briefly trace the arrow flow on the architecture diagram.<br>2. Click the matching `job_id` execution in Step Functions and briefly hover over `RunCPSATSolver`.<br>3. Show CloudWatch `REPORT RequestId` / solver completion log.<br>4. Show persisted `ASSIGN#` / `PLAN#` items in DynamoDB.<br>5. Hold closing card for final 4–5 seconds. |
| **Expected Result** | Unmistakable, correlated live AWS proof tying the browser action directly to Step Functions, Lambda/CloudWatch, and DynamoDB in `ap-south-1`. |
| **Suggested Narration** *(~128 words)* | *"Here is our live architecture in AWS ap-south-1. The React frontend is hosted over HTTPS on AWS Amplify Gen 3 and calls an API Gateway HTTP API backed by containerized FastAPI on AWS Lambda. Because solving 400 guests can exceed API Gateway's 30-second limit, optimization runs asynchronously through AWS Step Functions—chaining ValidateAndPreflight, our OR-Tools SolverFunction in a Python 3.12 container from Amazon ECR, and FinalizeJob. Here in the Console is the exact Step Functions execution from our demo run—all three steps green—along with its CloudWatch Lambda logs and the resulting plans and seat assignments persisted in Amazon DynamoDB. Everything deploys via AWS SAM, stays within our Free Plan budget alerts, and delivers reliable, accessible wedding seating at scale. Thank you from Team GlacialCoders!"* |

---

## Timing Check
- Member 1: `0:00 – 0:30` (**30s**)
- Member 2: `0:30 – 1:20` (**50s**)
- Member 3: `1:20 – 2:05` (**45s**)
- Member 4: `2:05 – 3:00` (**55s**)
- **Total:** **`30 + 50 + 45 + 55 = 180s` (3:00 exact)** ✅
