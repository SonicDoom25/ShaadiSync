# ShaadiSync — AWS Demo Video Checklist

**Hackathon:** WINTER HACKS  
**Team:** GlacialCoders  
**Maximum Video Length:** **3:00 (180 seconds)**  
**Compliance Status:** **Pending Confirmation** *(video not yet recorded)*

Use this checklist before and after recording to confirm the video visibly proves **actual AWS usage** (mentioning AWS in the write-up alone does not satisfy the rule).

---

## Mandatory AWS Usage Evidence (Must Be Visible on Screen)

- [ ] **Live AWS Amplify-hosted website:** Browser address bar clearly shows **`https://shaadisync.amplify.app`** (HTTPS padlock visible, not `localhost`).
- [ ] **Real seating generation OR reoptimization request:** Triggered live from the Planner Studio (`Auto-Reoptimize` or `Generate Seating`).
- [ ] **Corresponding AWS Step Functions execution:** Console shows `ShaadiSyncOptimizationStateMachine` execution (`Succeeded` / `Running`) with matching **`job_id`** execution name (from the API response/DevTools Network tab).
- [ ] **AWS Lambda or CloudWatch execution evidence:** Show either the Lambda Monitor/CloudWatch Logs for `/aws/lambda/shaadisync-prod-SolverFunction-*` or `/aws/lambda/shaadisync-prod-ShaadiSyncApiFunction-*` displaying recent invocation logs/timestamp matching the demo run.
- [ ] **Amazon DynamoDB persistence:** Console shows `shaadisync-prod-ShaadiSyncTable` → **Explore table items** with `WEDDING#wed-demo-...` items (`PLAN#`, `ASSIGN#`, `JOB#`, `GUEST#`) persisted in `ap-south-1`.
- [ ] **Guest portal reading live AWS data:** Show `https://shaadisync.amplify.app/` with phone **`9800000001`** displaying **Kamla Sharma (Dadi)**, **Table 9** (`warm` zone), and her family's seating (synthetic data only).

---

## Privacy, Security & Cleanliness Redaction Check

Before exporting the final video, scrub every frame and confirm **none** of the following are visible:

- [ ] **NO AWS account ID** (12-digit number in top-right Console menu, ARNs, or URLs — crop or blur top-right account menu and ARN account segments).
- [ ] **NO IAM credentials, session tokens, or `~/.aws` contents.**
- [ ] **NO `DEMO_JWT_SECRET` or raw JWT Bearer tokens** (if opening DevTools Network tab, show only the **Response JSON** `job_id` — do **not** show the `Authorization: Bearer ...` request header!).
- [ ] **NO personal email addresses or phone numbers** (use only synthetic guest phone `9800000001` and demo wedding `wed-demo-b996d0a6`).
- [ ] **NO real guest PII** anywhere on screen.
- [ ] **No open tabs with unrelated private info** (close Gmail, WhatsApp, personal bookmarks bar).

---

## Technical & Accuracy Checks

- [ ] **Total runtime ≤ 3:00 (180 seconds)** — check exported file duration.
- [ ] **All 4 team members speak** in their assigned segments (`0:00–0:30`, `0:30–1:20`, `1:20–2:05`, `2:05–3:00`).
- [ ] **Warm Lambda before recording:** Open `https://twre4g4a9a.execute-api.ap-south-1.amazonaws.com/prod/health` once 1 minute before recording to avoid an ~18s initial cold start during the take.
- [ ] **Honest cuts / time-lapse:** If cutting or speeding up the ~20–38s solver wait, add a small caption (e.g., *"Solver execution sped up 3x — ~21s actual time"*) so execution time is **never** misrepresented.
- [ ] **Narration accuracy:** Only describe implemented & tested features (do **not** claim Amazon Bedrock, Cognito, or global `OPTIMAL` if the plan status shows `FEASIBLE`).
- [ ] **Visual quality:** 1080p (`1920×1080`), 125% browser zoom for readable dashboard/console text, clean audio levels across all 4 speakers.
- [ ] **Architecture diagram overlay:** Use `docs/hackathon/shaadisync_architecture.png` (or `.svg`) in Member 4's segment.
