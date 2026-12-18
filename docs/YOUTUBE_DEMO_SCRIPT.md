# ShaadiSync — Suggested YouTube Hackathon Demonstration Script (3–4 Minutes)

**Target Runtime:** 3 minutes 30 seconds  
**Theme:** Winter Indian Wedding (400 guests, 42 tables, 420 seats)

---

### [0:00 – 0:30] Hook & Problem Statement
- **Visual:** Show the ShaadiSync Landing Page (`/`).
- **Narration:** *"Planning seating for a 400-guest Indian winter wedding is a logistical puzzle: grandparents need warm tables away from cold entrance draughts, wheelchair users require verified accessible aisles, certain relatives cannot share a table, and families love confirming at the last minute. Spreadsheets break instantly—so we built ShaadiSync, powered by Google OR-Tools CP-SAT."*

### [0:30 – 1:05] One-Click 400-Guest Demo & Live Dashboard
- **Visual:** Click **Explore Demo** → lands on **Dashboard** (`/dashboard`).
- **Narration:** *"With one click, we load the Aarav & Meera Royal Winter Reception: 400 guests across 45 families, 42 tables totaling 420 seats, 60 senior elders, 15 wheelchair users, and 20 mandatory conflict pairs. Notice every KPI, occupancy donut, and readiness checklist is calculated live from the backend."*

### [1:05 – 1:40] Venue Designer & Rules
- **Visual:** Open **Venue Designer** (`/venue`) → highlight Warm Zone near the Mandap, Cold Entrance Zone, and Sage Green Wheelchair-Accessible tables. Switch briefly to **Rules & Preferences** (`/rules`) to show mandatory keep-apart rules and priority sliders.
- **Narration:** *"In Venue Designer, planners configure warm zones, cold entrance zones, and physically verified wheelchair seating capacities. In Rules & Preferences, hard constraints are strictly enforced while priority sliders directly weight the CP-SAT mathematical objective."*

### [1:40 – 2:25] Smart Seating Planner & Verification (Scenarios A, B, C)
- **Visual:** Open **Seating Planner** (`/planner`). Switch modes (`Warm Zones`, `Accessibility`, `Family Groups`), search for `Kamla Sharma (Dadi)` to highlight her warm accessible table, and click a table to show occupants and lock toggles.
- **Narration:** *"Our CP-SAT solver assigns all confirmed guests in seconds with zero mandatory violations: every wheelchair user sits at an accessible table, warm-requiring elders avoid the cold entrance, and conflicting pairs never share a table."*

### [2:25 – 3:05] Last-Minute RSVP Reallocation (Scenario D)
- **Visual:** Open **RSVP Changes** (`/rsvp`). Click **Confirm Oberoi Family (4 guests)** → watch the solver reoptimize → show the **Before vs. After Comparison** card.
- **Narration:** *"Now watch what happens when a pending family of four confirms at the last minute. Instead of shuffling 400 guests, ShaadiSync runs a minimum-disruption reoptimization—seating the newly confirmed family while moving almost zero existing guests. We inspect the diff and click Accept & Publish."*

### [3:05 – 3:30] Infeasibility Safety & Reports (Scenario E + AWS Architecture)
- **Visual:** Briefly show **Reports** (`/reports`) with guest lookup and printable table chart, and mention the SAM + Step Functions + DynamoDB architecture.
- **Narration:** *"If a planner accidentally removes too many accessible tables, ShaadiSync detects infeasibility up front and preserves the last valid plan rather than ever publishing an invalid one. Deployed serverless on AWS Amplify, API Gateway, Lambda Containers, Step Functions, and DynamoDB—that's ShaadiSync."*
