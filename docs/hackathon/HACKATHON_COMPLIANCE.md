# ShaadiSync — Hackathon Compliance Audit (`WINTER HACKS`)

**Team:** GlacialCoders (`Vedant Belsare`, `Pragati Srivastava`, `Roma Dedhia`, `Indira Dillikar`)  
**Event:** WINTER HACKS (Started: December 17, 2026, 8:00 AM IST)  
**Repository:** https://github.com/SonicDoom25/ShaadiSync  
**Live URL:** https://shaadisync.amplify.app  
**Audit Date:** December 20, 2026  

> **Overall Status:** **Not yet declared 100% compliant** — 3 items remain `Pending Confirmation` / `Requires Correction` (demo video not yet recorded, Pinterest visual reference creator/licence unverified, and no root `LICENSE` file). All technical, AWS, numerical, security, and AI disclosure requirements are verified.

---

## Compliance Matrix

| # | Requirement | Status | Evidence / Notes | Action Needed |
| :---: | :--- | :---: | :--- | :--- |
| 1 | **Original hackathon contributions identified & distinguished from libraries/templates** | **Verified** *(per-member roles pending)* | Git history shows all 4 commits (`ac163c0` Dec 18 16:57 → `3d2cb19` Dec 20 02:45 IST) strictly after the Dec 17 8:00 AM event start. Custom CP-SAT formulation (`backend/app/solver/`), API/auth/DynamoDB layer, dual React portals, and SAM/Amplify deployment are clearly separated from Google OR-Tools and other OSS libraries. | Optional: confirm individual task ownership across Vedant, Pragati, Roma, and Indira if judges ask (Git commits show `Pragati Srivastava` only). |
| 2 | **Pre-existing functionality disclosed where applicable** | **Verified** | All 4 commits occurred after Dec 17 8:00 AM IST. Initial commit `ac163c0` was a bulk commit (99 files); disclosed transparently in the report. No prior repository or pre-event codebase identified. | None (confirm no pre-Dec 17 code was pasted into `ac163c0`). |
| 3 | **Actual AWS integration accurately documented** | **Verified** | Live stack `shaadisync-prod` (`UPDATE_COMPLETE`) in `ap-south-1`: Amplify Gen 3 (`https://shaadisync.amplify.app`), API Gateway HTTP API v2 (`prod`), 4 containerized Lambdas, Step Functions Standard, DynamoDB single-table (`PAY_PER_REQUEST`, PITR), 4 ECR repos, CloudWatch Logs, X-Ray, S3 (SAM), IAM roles, AWS Budgets (`$5`/`$10`). Cognito and Bedrock are **not** used and explicitly excluded. | None. |
| 4 | **AWS demonstration video visibly shows AWS usage (≤ 3:00)** | **Pending Confirmation** | Video has **not yet been recorded**. Prepared `DEMO_VIDEO_SCRIPT.md` (180s, 4 speakers) and `DEMO_VIDEO_CHECKLIST.md` + reusable architecture diagram `shaadisync_architecture.png`. | Record video showing live Amplify URL, Step Functions execution matching `job_id`, Lambda/CloudWatch logs, DynamoDB rows, and guest portal. Confirm after recording. |
| 5 | **All AI coding tools disclosed** | **Verified** | Disclosed **Google Antigravity** and **ChatGPT** (confirmed as the **only** AI tools used by the team). Roles clearly described; report does not claim every AI-generated line was manually line-by-line reviewed. | None. |
| 6 | **Third-party code & libraries credited with verified licences** | **Verified** | Full audit completed: 228 npm packages (`package-lock.json`), 51 Python packages (`backend/.venv`), Lambda base image (`Apache-2.0`), Google Fonts (`OFL-1.1`). Detailed table in `THIRD_PARTY_NOTICES.md`. Flagged `caniuse-lite` (`CC-BY-4.0`, dev-only) and `certifi` (`MPL-2.0`, unmodified CA bundle). | Keep `THIRD_PARTY_NOTICES.md` with the repo/submission. |
| 7 | **Visual assets / Pinterest reference licence & attribution** | **Pending Confirmation** | Zero embedded raster images, `<img>` tags, `data:image` URIs, or Pinterest URLs in the codebase. `PastelMotifs.tsx` / `ShaadiMotifs.tsx` contain simple geometric inline SVGs inspired by a Pinterest reference image whose creator/licence has **not** been verified. Pinterest image excluded from PDF; `ShaadiLotusIcon` omitted from PDF header. | Either locate & verify the original Pinterest creator/licence, or replace `PastelMotifs.tsx`/`ShaadiMotifs.tsx` motifs with independently authored geometric SVGs after submission. |
| 8 | **Project licence file present at repo root** | **Requires Correction** | No `LICENSE` or `NOTICE` file currently exists at the repository root. | After team approval, add a permissive `LICENSE` file (e.g., MIT or Apache-2.0, compatible with all direct dependencies). Do not add without team agreement. |
| 9 | **Numerical claims & solver status verified** | **Verified** | Verified against live AWS backend (14/14 smoke tests + DynamoDB queries): `400` invited (`364` confirmed, `20` pending, `16` declined), `42` tables (`420` seats), `364/364` seated (`unassigned=0`), `20` = configured `keep_apart` rules (`0` violations), `15/15` wheelchair, `27/27` warm-required, `guests_moved=0` on reopt, `FEASIBLE` (never claimed `OPTIMAL`). | Note: browser DevTools visual/mobile check was run via headless Chrome screenshots for `/` and `/login`; interactive logged-in mobile viewport testing remains a quick manual team check. |
| 10 | **Live application URL & CORS verified** | **Verified** | `https://shaadisync.amplify.app` returns HTTP `200` on `/`, `/login`, `/planner`, `/guest/find-seat`. JS bundle points to deployed API Gateway URL with zero `localhost` references. Live CORS allows `https://shaadisync.amplify.app` and rejects untrusted origins (`400`). | None. |
| 11 | **No credentials, secrets, or real guest PII exposed** | **Verified** | 64-char random `DEMO_JWT_SECRET` stored outside Git and masked via `NoEcho: true` in CloudFormation. Zero secrets in Git commits (`ac163c0`–`3d2cb19`), PDF, Markdown docs, or screenshots. Only synthetic demo data (`seed=2026`) used. 12-digit AWS account ID omitted from PDF & architecture diagram. | Keep top-right AWS account ID and `Authorization` headers hidden when recording the demo video. |

---

## Summary of Open Items Before Full Submission

1. **Record 3-minute AWS demo video** using `DEMO_VIDEO_SCRIPT.md` and `DEMO_VIDEO_CHECKLIST.md` → updates item **#4** to Verified.
2. **Resolve Pinterest visual reference attribution** (verify original creator/licence or schedule motif replacement) → updates item **#7** to Verified.
3. **Choose & add a root `LICENSE` file** (requires team approval) → updates item **#8** to Verified.
4. **Optional manual check:** Quick interactive mobile-viewport spot-check on `/planner` after logging in on a phone or DevTools responsive mode, plus committing local `frontend/amplify.jsonc`, `docs/DEPLOYMENT.md`, and `docs/hackathon/*` when approved.
