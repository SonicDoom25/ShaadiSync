# Part 2 — Complete User Manual

This guide explains how to use **ShaadiSync** entirely from a wedding planner's and guest's point of view—no programming knowledge required.

---

## 2.1 Getting Started

### Starting the Application Locally
1. Open one terminal in `shaadisync/backend` and start the API server:
   `.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000`
2. Open a second terminal in `shaadisync/frontend` and start the website:
   `npm.cmd run dev` (on Windows PowerShell, use `npm.cmd` if `npm` scripts are restricted).
3. Open your browser to **`http://localhost:5173`**.

### What You See First
You land on the **ShaadiSync Gateway Page** (`/`), styled in warm ivory, blush pink, and pastel sage green. From here, two separate experiences are available:
- **Explore Planner Demo (400 Guests)** — signs you into a local demonstration planner account and loads *"Aarav & Meera — Royal Winter Reception"* with 400 guests, 45 families, 42 tables, and an initial seating plan.
- **Open Guest Invitation Website** (`/guest`) — opens the guest-facing digital wedding invitation.
- **Create Your Wedding** — takes you to sign in or register, then create a blank custom wedding.

### Registration & Login
- **For Planners**: In local mode, click **Explore Demo** for instant access, or register a new planner account with your name, email, and password (minimum 6 characters).
- **For Guests**: No planner account is needed. Guests open `/guest` and verify with their **Wedding ID**, **Full Name**, and personal **Invitation Code** (for example, `SH-G001` in the demo wedding).

---

## 2.2 Page-by-Page Walkthrough

> **Navigation Note:** The redesigned application has **two separate websites** and **no left sidebar**. Inside the Planner Studio (`/planner`), a compact horizontal icon bar at the top smoothly scrolls you between connected sections (`Overview`, `Guests`, `Venue`, `Seating Canvas`, `Accessibility`, `RSVPs`, `Final Plan`). Legacy routes (`/dashboard`, `/guests`, `/venue`, `/rsvp`, `/reports`) automatically redirect to their matching Planner Studio section; `/rules` and `/settings` are not separate pages in the redesigned app (rules are opened via the **Rules** button inside Overview).

### Website A — Entry, Auth & Setup Pages

#### 1. Gateway Landing Page (`/`)
- **Purpose**: Introduces ShaadiSync and lets visitors choose between the **Guest Portal** and the **Planner Studio**.
- **Displayed**: ShaadiSync lotus emblem, tagline (*"Every guest. The right seat. A beautiful celebration."*), two-experience preview card, and 4 highlight cards (6 Venue Templates, Touch Drag & Drop, Accessible First, Minimum-Change RSVP).
- **Controls**: **Guest Portal** button, **Planner Studio** button, **Explore Planner Demo (400 Guests)** button, **Open Guest Invitation Website** button, **Create Your Wedding** button.
- **Next step**: Click **Explore Planner Demo (400 Guests)** to jump straight into `/planner`, or **Guest Portal** to test `/guest`.

#### 2. Planner Login & Registration (`/login`)
- **Purpose**: Authenticates wedding planners so each planner only accesses their own weddings.
- **Controls**: **Explore Demo** banner button (instant sign-in), **Sign In / Register** tabs, inputs for Full Name, Studio/Family Name (optional), Email Address, and Password.
- **Errors**: Displays a soft pink alert if an email already exists during registration or if login credentials are invalid.
- **Next step**: Redirects to `/planner` (or `/weddings/new` if you clicked **Create Your Wedding**).

#### 3. Create Wedding Event (`/weddings/new`)
- **Purpose**: Creates a new wedding with a default table grid.
- **Controls**: **Back to Studio**, **Load 400-Guest Demo**, and form fields for Wedding Name, Bride's Name, Groom's Name, Wedding Date, Venue Name, Expected Guests (default `400`), Tables (default `42`), and Seats/Table (default `10`).
- **Action & Result**: Clicking **Create & Open Studio** saves the wedding, auto-generates the requested number of tables, and opens `/planner`.

---

### Website B — Guest Experience (`/guest`, `/guest/rsvp`, `/guest/find-seat`, `/guest/venue-map`)

#### 4. Guest Digital Invitation & Portal (`/guest`)
- **Purpose**: Feels like an interactive digital wedding invitation—never shows planner dashboards, analytics, or other guests' private data.
- **How to reach it**: Click **Guest Portal** on `/`, click **Guest Site** in the Planner Studio header, or open `/guest` directly.
- **Before verification**: Displays the Jharokha arch motif, the couple's names, date, venue, welcome message, and a **Verify Your Invitation** card. If the 400-guest demo wedding exists, a sage **Use Sample Pass** button auto-fills *Kamla Sharma (Dadi)* with code `SH-G001`.
- **Navigation buttons**: **RSVP** (`/guest/rsvp`), **Find My Seat** (`/guest/find-seat`), and **Venue Map** (`/guest/venue-map`, shown after verification).
- **In Find My Seat / Venue Map**: Displays `"You're seated at Table X."`, your seating zone, your permitted family members' table assignments (if enabled), and a simplified read-only floor plan with your table highlighted in blush pink.
- **In RSVP**: Shows your family members within your invitation allocation with checkboxes, plus **Joyfully Accept** and **Regretfully Decline** buttons. Cannot add guests outside your invited family or edit after the deadline.
- **Errors**: Shows an error if the invitation code/name do not match, or if the RSVP deadline has passed.

---

### Website C — Wedding Planner Studio (`/planner` Scrolling Sections)

#### 5. Section A — Wedding Overview (`#overview`)
- **Purpose**: Quick snapshot of event readiness without chart clutter.
- **Displayed**: Wedding title, couple's names, date, venue, Chhatri pavilion illustration, **4 summary badges** (`Confirmed`, `Assigned`, `Available`, `Pending`), and the 2 most recent activity updates.
- **Controls**: **Add Guest**, **Import Guests**, **Design Venue**, **Open Seating Canvas**, and **Rules** (opens the Rules & Weights modal).
- **Top Studio Header Controls**: Active wedding dropdown selector, **New** (`/weddings/new`), **Demo 400**, **Guest Site**, Sign Out, and the horizontal section strip.

#### 6. Section B — Guests (`#guests`, `/planner/guests`)
- **Purpose**: Manage guests visually via compact cards rather than a heavy spreadsheet.
- **Displayed**: Paginated grid of guest cards (18 per page) showing initials avatar, guest name, family name, age (`Sr` badge for seniors), wheelchair icon, flame icon (warm seating), RSVP status icon, assigned table pill, and guest invitation code (`SH-GXXX`).
- **Controls**: Card/List view toggle, **CSV** upload button, **Add Guest** button, search box, Family dropdown, RSVP pill filters (`all`, `confirmed`, `pending`, `declined`), multi-select checkboxes + bulk **Apply RSVP** bar.
- **Actions**: Tap any card arrow to expand details (`side`, `age`, `notes`) and **Edit** or **Remove**. Uploading a CSV opens a preview modal listing any duplicate IDs or missing fields before importing.

#### 7. Section C — Interactive Venue Designer (`#venue`, `/planner/venue`)
- **Purpose**: Visually design the hall layout and configure accessibility and thermal zones.
- **6 Visual Layout Templates**:
  1. Classic Round Tables
  2. Offset Wave Rounds
  3. Serpentine Banquet
  4. Double Imperial Rows
  5. Horseshoe Layout
  6. Mixed Rectangles + Rounds
- **Canvas & Controls**: Interactive SVG floor plan showing the Mandap & Sweetheart Stage, Lotus fountains, Jasmine/Rose gardens, central floral medallion, Grand Entrance Gateway, accessible aisle lines, and Warm/Regular/Cold zones. You can drag tables directly, click **+ Table**, change capacity, switch **Round / Rect**, rotate/resize rectangular tables, toggle **Wheelchair Accessible Table** (and set Wheelchair Spots + Companion Seats), set **Min Accessible Aisle Width (cm)**, **Undo / Redo**, and **Save Venue**.
- **Warnings**: Flags in soft red if `Min Accessible Aisle Width` is below `120 cm`, and provides a verification checkbox distinguishing planner-configured flags from physical venue measurements.

#### 8. Section D — Seating Canvas (`#seating`, `/planner/seating`)
- **Purpose**: The centerpiece interactive drag-and-drop workspace backed by Google OR-Tools CP-SAT.
- **Displayed**: Compact **Guest Tray** (`Unseated`, `New`, `Cancelled`, `Families` tabs + search) beside the large **Architectural Floor Plan** showing table numbers, `occupied/capacity` counts, and perimeter seat dots around each round or rectangular table.
- **Controls & Actions**:
  - **Auto-Seat All**: Runs CP-SAT to generate a fresh seating plan for all confirmed guests.
  - **Reoptimize (Min Δ)**: Runs CP-SAT prioritizing keeping existing guests at their current tables.
  - **Drag-and-Drop (Mouse & Touch)**: Drag any unseated guest, family group, or seated guest onto a target table. Dropping triggers real-time backend validation (`/seating/validate-move`). Invalid drops (over capacity, non-accessible table for wheelchair user, non-warm table for mandatory warm guest, keep-apart conflict, or locked guest) are rejected immediately with a toast message.
  - **Mobile Tap-to-Assign**: Tap **Seat** on any guest chip (or tap a table to open the mobile bottom sheet and tap **Move**) to choose a destination table from a touch-friendly list.
  - **Lock / Unlock**: Click the lock icon on a seated guest to pin them to their table during future reoptimizations.
  - **Undo / Restore Prev**: Undo manual moves or restore a previous saved plan version.
  - **Before & After Proposal Strip**: When a new optimized plan is generated, shows `+X newly assigned • Y existing moved • Z tables updated • 0 violations` with **View Previous**, **View Proposed**, **Accept Changes** (publishes), and **Reject** buttons.

#### 9. Rules & Optimization Weights Modal (Opened via **Rules** in Overview)
- **Purpose**: Configure keep-apart guest conflicts and priority sliders.
- **Controls**: 3 sliders (`0–100`) for **Family Together**, **Warm Elders**, and **Min Moves**, **Save Weights** button, a two-guest selector + **Keep Apart** button, and a list of active rules with delete icons.

#### 10. Section E — Wheelchair & Warm Seating (`#accessibility`, `/planner/accessibility`)
- **Purpose**: Dedicated accessibility safety audit.
- **Displayed**: 5 summary cards (`Wheelchair Users`, `Accessible Tables`, `Wheelchair Capacity`, `Available WC Spots`, `Unassigned WC`), a red warning banner if wheelchair users exceed configured wheelchair spots, clickable cards for every accessible table, and an occupant detail panel.

#### 11. Section F — RSVP Updates (`#rsvp`, `/planner/rsvp`)
- **Purpose**: Handle late confirmations and cancellations cleanly.
- **Displayed**: Live RSVP activity strip (including self-service updates from `/guest`) and 3 columns (`Confirmed`, `Pending`, `Declined`).
- **Actions**: Click **Confirm \<Family\> (N)** to confirm an entire pending family and trigger minimum-disruption reoptimization, or confirm/cancel/reinstate individual guests and click **Reoptimize Plan**.

#### 12. Section G — Final Seating Plan (`#final-plan`, `/planner/final-plan`)
- **Purpose**: Review, print, export, and publish the final arrangement.
- **Controls**: **Guest View** (opens `/guest?wedding=...` in a new tab), **Print**, **Export** (CSV download), **Publish Plan**, **Venue Map & Table List** vs **Family Groupings** tabs, and a highlight search box.

---

## 2.3 Complete Example User Journey (400-Guest Demo Scenario)

Follow these exact steps using the built-in 400-guest demonstration dataset:

1. **Open the Demo Wedding**: Go to `http://localhost:5173`, click **Explore Planner Demo (400 Guests)**. You arrive on `/planner` with *Aarav & Meera — Royal Winter Reception* loaded (`400` guests across `45` families, `42` tables / `420` seats, and published Plan v1).
2. **Inspect Guests, Families & Special Needs**: Scroll to **Guests** (`#guests`). Filter by `confirmed` or search `Kamla Sharma (Dadi)` to see her senior (`Sr`), wheelchair (`♿`), and warm (`🔥`) icons, family badge (`Sharma Family`), and invitation code (`SH-G001`). Click **Add Guest** or **CSV** to see how new guests or bulk CSV files are added.
3. **Inspect Venue & Apply a Template**: Scroll to **Venue** (`#venue`). Click template **2 (Offset Wave Rounds)** or **1 (Classic Round Tables)** to preview layouts. Click table `T01` or `T02` to inspect its zone (`warm`), `Wheelchair Accessible Table` checkbox, and `Wheelchair Spots` (`2`). Click **Save Venue** if modified.
4. **Configure Conflicts & Preferences**: Scroll back to **Overview** and click **Rules**. Observe rule `R001` keeping *Rajesh Malhotra* and *Suresh Kapoor* apart. Adjust **Family Together** (`85`), **Warm Elders** (`80`), or **Min Moves** (`90`) and click **Save Weights**.
5. **Generate / Inspect Seating**: Scroll to **Seating Canvas** (`#seating`). Click **Auto-Seat All** to watch OR-Tools CP-SAT solve all confirmed guests, then tap any table circle (e.g., `T02`) to view its seated guests and lock/unlock toggles. Try dragging *Rajesh Malhotra* onto *Suresh Kapoor*'s table—ShaadiSync rejects the drop with a conflict error.
6. **Handle a Last-Minute Family RSVP**: Scroll to **RSVP Updates** (`#rsvp`). Under **Pending**, click **Confirm Oberoi Family (4)** (Family `F45`, 4 pending guests). ShaadiSync marks all 4 confirmed and runs **Reoptimize (Min Δ)**.
7. **Review Before & After Changes**: On **Seating Canvas**, inspect the pink proposal strip showing `+4 newly assigned`, how few existing guests moved, and `0 violations`. Click **Accept Changes** to publish Plan v2.
8. **Finalize & Test Guest Experience**: Scroll to **Final Seating Plan** (`#final-plan`), search `Oberoi`, click **Print** or **Export** CSV, then click **Guest View** to open `/guest`. Click **Use Sample Pass** → **Open My Invitation** to confirm the guest sees `"You're seated at Table X."` on the private map!
