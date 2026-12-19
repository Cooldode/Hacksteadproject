# Porchlight

**Porchlight is a Winter Emergency Services prototype for people who live alone and rely on medical equipment, their caregivers, and nearby volunteers.** In a fictional northern Michigan ice storm, follow Walt’s backup oxygen estimate and watch a missed check-in turn into a neighborhood wellness check.

The public demo runs without an account or a backend. After an online visit and service worker installation, the cached app can reopen offline. Live testing is for private groups using fictional data in the U.S. Updates appear inside Porchlight after sync and recipients must open the app. Live emergency links open the phone’s dialer. Demo actions record a simulation. Backup and travel times are planning estimates.

See [AI and team contributions](AI_USAGE.md), [data and safety sources](SOURCES.md), and [submission materials](SUBMISSION.md).

**Contents:** [Quick start](#quick-start) · [Try the demo](#try-the-demo) · [Testing](#testing) · [Live mode](#live-mode-optional-for-syncing-real-phones) · [Deploy](#deploy-vercel) · [How it works](#how-it-works) · [Known limitations](#known-limitations-honest-list) · [Acceptance tests](#acceptance-tests-spec-section-15) · [Project layout](#project-layout)

---

## Quick start

Requires **Node 22.18+** (the flood evaluation script imports TypeScript directly).

```bash
npm ci
npm run dev        # http://localhost:5173
# For the production build and using the service worker locally:
npm run build
npm run preview    # http://localhost:4173
```

Open it and tap **Try the demo**. No accounts, no backend, no `.env` needed.

## Try the demo

A fictional neighborhood near Gaylord, MI loads on your device. The bar at the top lets one person see every side:

| Tab | Who | What you see |
|---|---|---|
| Walt | Resident, 78, lives alone, portable oxygen concentrator + 2 E cylinders | Huge "I'm OK" / "I need help" / "Call 911", oxygen time left, leave-by time |
| Maria | Walt's daughter, 2 hours away | Alerts, remote countdown, setup, safety checklist |
| Jordan | Neighbor 3 houses down, first aid, generator | Wellness-check requests, address revealed only after accepting |
| Denise | Block captain (CERT) | Map, priority list with reasons, counters, verify neighbors |

The yellow hint line always tells you the next step. The short version:
1. Demo controls → **Simulate outage**. Set speed to **60×**.
2. **Skip Walt's check-in**. Switch to **Maria**: she's alerted.
3. Wait about 15 seconds (the 15-minute caregiver timeout at 60×). Switch to **Jordan**: wellness-check request.
4. **Accept**. Only now do Walt's (fictional) address and access notes appear. Tap **Checked: OK**.
5. Maria and Denise see it resolved. Then try **Walt's phone goes silent** and **Simulate area network outage**.

**Demo mode never dials.** Call 911 and the (fictional) phone numbers show a note instead of opening the dialer, so nobody calls 911 by accident while trying the demo. Live mode uses real `tel:` links (the phone still asks the person to confirm).

---

## Flood situation (optional depth estimate)

On Walt's (resident) screen there is a large **Flood** button. It works like the other emergency buttons:

- **Live mode:** the button is a `tel:911` link, so the phone and the person decide. It also logs a `result_emergency_911` event, so the caregiver and captain see the existing **Emergency: 911** alert with the time, the flood safety line, and no new location data.
- **Demo mode:** it never dials. It shows a note and logs the alert locally, like the neighbor emergency button.
- **After the tap:** large-text guidance says to move to higher ground, not to walk or drive through floodwater ("Turn Around, Don't Drown"), to stay away from downed power lines, and to stay on the line with 911.

An **optional** photo step can estimate water depth. It is skippable at any time and never blocks the call or the alert.

- Take or choose a photo. The app asks for camera/photo access only at that moment, with a plain-language reason. The photo is re-encoded on a canvas to strip EXIF/GPS, stays in memory on the phone, and is never uploaded or stored.
- Put a box around a reference object (car tire, stop sign, adult, or curb), mark how much is under water, and tap **Estimate depth**. The result card highlights the reference object and shows a **range in cm and inches**, an unvalidated **reference-quality rating**, and the warning: "Do not drive or walk through floodwater. This estimate may be wrong." If no usable object is found or confidence is low, it says **Unable to estimate**.
- **Add estimate to report** saves the estimate text in the in-app report. Live participants see it after sync.
- The estimator abstains when reference ranges disagree. It has no measured accuracy claim.
- On-device detector hook: `src/flood/detector.ts` can accept a future on-device model, with manual placement as the fallback. No model or new dependency is bundled.

The pure depth code is in `src/flood/` (`referenceObjects.ts` holds approximate ranges). The evaluation harness reads `src/flood/eval/labels.csv` (see `src/flood/eval/README.md`). **No accuracy numbers are claimed** until real labeled photos are collected. Run it with `npm run flood:eval`.

## Testing

| Command | What it checks | Needs |
|---|---|---|
| `npm run lint` | oxlint (0 warnings) | – |
| `npm test` | 106 Vitest tests: time-left and leave-by math, cylinder helper, escalation rules (including regressions for the spec v2 bugs and emergencies with the power on), the whole demo story on the logic level, sync outbox and member uploads, incomplete-record handling, soft deletes, join codes, flood depth math, photo cleaning | – |
| `npm run build` | Type check + production build with service worker | – |
| `npm run test:sql` | All migrations + Row Level Security tests (who can see/change what, address reveal rules, soft delete) on a throwaway Postgres | PostgreSQL 15+ server tools (`brew install postgresql@16` / `apt install postgresql`) |
| `npm run e2e` | 11 browser tests × 2 engines (Chrome on a Pixel 7, WebKit/Safari on an iPhone 14): full story, never dials in demo, unreachable, area outage, reset, offline reload, WCAG 2.1 A/AA accessibility, Flood button (alert with the power on, photo location data removed, stop-sign depth) | Once: `npm run e2e:install` |
| `npm run e2e:live` | 6 live-mode tests with up to 5 simulated phones on a **local Supabase**: sync, airplane-mode outbox, address privacy, escalation over (fast-forwarded) time, unreachable phone, removing a device syncs, Flood alert reaches caregiver and captain (the test blocks the 911 link), invite link + opt-in at join + verification that never undoes the opt-in, leave-by with and without the captain's place | Docker + `npm run db:start` |

**CI:** every push and pull request runs lint, unit tests, build, SQL tests, and the browser tests (`.github/workflows/ci.yml`). The heavier live-mode tests run on demand: GitHub → **Actions** → **Live mode tests (local Supabase)** → **Run workflow**.

### Testing on a real phone over Wi-Fi

`npm run dev` (or `npm run preview`) listens on your network. On a phone on the same Wi-Fi, open `http://<your-computer-name>.local:5173` in dev mode or `http://<your-computer-name>.local:4173` in preview (or use the IP Vite prints). Over plain http the app works, but there's no service worker, so no offline mode or install. Test those on the final HTTPS deployment. (Lesson learned on a real iPhone: `crypto.randomUUID()` doesn't exist on plain-http pages, so IDs use a `getRandomValues` fallback.)

---

## Live mode (optional, for syncing real phones)

Live mode syncs across phones through Supabase. The public demo doesn't need it.

### Option A: local Supabase on your laptop (no account, needs Docker Desktop)

```bash
npm run db:start      # first run downloads Supabase's Docker images (a few minutes)
npm run db:status     # shows API URL and the anon key
```

Create `.env.local`:

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<anon key from db:status>
```

Then `npm run dev`. The migrations in `supabase/migrations/` are applied automatically, and anonymous sign-ins are already on in `supabase/config.jsonc`. For phones on the same Wi-Fi, use your laptop's address instead of 127.0.0.1. `npm run db:reset` wipes and reapplies the schema; `npm run db:stop` shuts it down.

### Option B: Supabase cloud (for the deployed Vercel link)

1. Create a Supabase project (free plan).
2. SQL Editor: run each file in `supabase/migrations/` **in order** (oldest first).
3. Authentication settings: turn on **Allow anonymous sign-ins**.
4. Put the Project URL and **anon** key in `.env.local` and in Vercel's environment variables (Project Settings → Environment Variables), then redeploy. The anon key is meant to be public; Row Level Security protects the data. **Never** put the `service_role` / secret key in the app.

### Using it

The landing page shows a small "Live mode" link once the two variables are set. On phone 1: **Start a neighborhood** (you become block captain). Tap **Share invite link** on the captain screen (or read out the 12-character code, like `K7QF-M2XA-9TPC`). Codes work for 24 hours; **New code** replaces it. Opening the link fills the code in; typing it ignores case, spaces and dashes. On other phones: **Join with a code** as resident, caregiver, or neighbor; neighbors can opt in to wellness requests right on the join form. The caregiver links the resident's phone in **Setup**. The captain verifies neighbors in **Neighbors**. Neighbors explicitly opt in (on the join form or later) and need an approximate location. The captain can add real **Places with power** on the Dashboard; leave-by times use the nearest one, or assume about 15 minutes of travel when there is none. Declare an outage before testing a wellness check. To test a wellness check without waiting for a missed check-in, have the resident tap **I need help** (or the caregiver tap **Ask a neighbor to check now**).

Note: the Supabase free plan can pause a project after a period of low activity. That's why the public link runs demo mode with no backend.

## Deploy (Vercel)

1. Vercel → **Add New Project** → import this repo (Vercel can import private repos). Framework preset: Vite. Build: `npm run build`. Output: `dist`.
2. For demo only, set **no** environment variables. The public link then never contacts a backend (acceptance test 4e).
3. Devpost needs a **public** repo link: make the repo you submit public before the deadline.

---

## How it works

### Architecture: local-first

```
UI ──reads/writes──▶ Dexie (IndexedDB) ◀──push/pull──▶ sync module ──▶ Supabase (live mode only)
```

- Most role-screen writes go to the local database first. Join, invitation renewal and authorized private-detail reads use the server. Outbox records carry a client-generated UUID and `sync_status: 'pending'` (that's the outbox).
- **Two local databases**: `porchlight-demo` (seeded, never synced) and `porchlight-live`. Demo data can never leak to the server, and "Reset demo" can never touch live data.
- `src/sync/` handles the outbox, and only live mode executes its network sync. The demo makes zero Supabase API requests. Workbox may precache the lazy live bundle.
- **Flushing on iOS**: Safari has no Background Sync API, so the outbox is flushed on the `online` event, on visibility/focus, after every local write, and every 15 s while the app is open. "Online" means a Supabase request actually succeeded, not `navigator.onLine`.
- **Conflicts**: almost everything is append-only events with client IDs, so conflicts are rare. Editable records use last-write-wins on `updated_at` (a server trigger ignores an older edit that arrives late). Clients pull by a **server-set** `synced_at`, so a phone with a wrong clock can't hide its changes. If the server refuses one row, it's marked `rejected` so it can't block the outbox forever.
- **Deletes** (removing a device or contact in Setup) are synced as `deleted = true`, because a real delete would never leave the phone.
- No CRDT library. We'd only add Yjs/Automerge if we actually hit a conflict problem.

### Time remaining, leave-by, cylinders (`src/lib/`)

```
total_hours[need] = sum of that need's backup sources, used one after another
remaining[need]   = max(0, total - hours since outage start)
leave_by          = earliest run-out across LIFE-CRITICAL needs - safety buffer (90 min) - travel
travel_min        = straight-line km to nearest place with power / 30 km/h * 60 + 15
cylinder minutes  = (gauge psi - 200) * factor / L/min     (continuous flow only)
                    factors: D 0.16, E 0.28, G 2.41, M 1.56, H/K 3.14
```

Simplifications to state honestly: each source is assumed to start at the level entered and to be switched to the moment the previous one runs out. Travel is straight-line, not road distance. Pulse-dose conservers vary too much for a formula, so for pulse dose the user enters the supplier's runtime. Everything is labeled **"Estimate. Follow your doctor's plan."**

Walt's demo numbers: POC battery 3h + E cylinder #1 at 1,000 psi (1h 52m) + E cylinder #2 at 800 psi (1h 24m), both at 2 L/min = **6h 16m**. Leave-by doesn't move when the POC battery runs out (the cylinders take over), and a wheelchair battery never sets leave-by. Both are unit-tested.

### Escalation: a pure function, no timers (`src/lib/escalation.ts`)

Only human actions are stored (the `events` table). The state is **recomputed** from events plus the current time by whatever device is drawing the screen. Nothing has to "fire", so it works even when Walt's phone is dead, and the demo's 60×/300× speed just works.

Rules, first match wins:

1. An open **Emergency: 911** report stays until a caregiver closes it or an authorized wellness result resolves it. A regular check-in or restoration of power leaves the emergency open.
2. Everything else only looks at the current **episode**: events after the latest of outage start, "I'm OK", a neighbor's result, or a closed case.
3. A neighbor accepted → **Neighbor on the way**.
4. Someone tapped "I need help" (resident or caregiver) → **Neighbors asked**. A caregiver's ack does *not* cancel it.
5. Not overdue → **OK** (a quiet phone is shown as information only).
6. Overdue:
   - caregiver said "I'm handling it" in the last 60 min → **Caregiver handling** (then it re-escalates)
   - phone hasn't synced since the deadline AND it looks like an area outage → **Unreachable (area outage)**: one banner, no neighbor requests
   - more than 15 min past the deadline with no ack → **Neighbors asked**
   - otherwise **Unreachable** (no sync since the deadline) or **Missed check-in** (phone online, nobody tapped)

**Area outage guard**: if at least 3 check-in households, and at least 40% of them, are overdue *and* silent at once, it's probably the network, not a dozen emergencies.

Neighbors see a request only if they are **verified** by the captain, **opted in**, and within **800 m**. This is also derived on their own device.

#### Why this differs from spec v2

Three bugs in the v2 rules, each with a regression test in `escalation.test.ts`:
- v2 rule 1 stayed RESOLVED for the rest of the outage. Walt could miss every later check-in.
- v2 rule 3 checked whether the *latest* event was `need_help`, so a caregiver's ack silently canceled a help request.
- v2's "newer check-in clears it" contradicted first-match-wins.

One design change: v2 marked a device **unreachable** after 30 minutes without a sync. Web apps can't run in the background (iOS suspends a PWA as soon as it's backgrounded), so in live mode almost every resident would show "unreachable" just because the app was closed. That would trip the area-outage guard and **suppress** real neighbor requests. Now **overdue is the trigger and silence is a label**, and the area-outage share only counts households that are overdue *and* silent.

### Captain priority (`src/lib/householdModel.ts`)

1. Escalation state (emergency, neighbors asked, missed, unreachable, … first)
2. Life-critical device AND lives alone
3. Lowest device time remaining
4. Longest since last check-in

Each row shows *why* it's ranked there, e.g. "Missed the 3:30pm check-in · No check-in for 2h 1m · Oxygen ~4h 14m left · Lives alone".

### Privacy boundaries for live testing

- Anything public (board posts, map, the household row) has coordinates rounded to 3 decimals (about 100 m). The server rounds member and group locations too.
- Exact location, address, access notes, and landline live only in `household_private`. That table has Row Level Security **on with no policies**, so there's no direct read or write.
- The only way to read it is `get_household_private()`, which answers for the household's caregiver or resident, or for a **verified** neighbor in the same group who **accepted a wellness check in the last 12 hours during an active outage**. Every reveal to a neighbor is written to `reveal_log`, which only the captain can read.
- Guards: you can't make yourself caregiver of someone else's household, link a non-resident (or yourself) as their resident, verify yourself, change your role, or post an event as someone else. `npm run test:sql` checks this against a real Postgres, and `npm run e2e:live` checks it through the real Supabase API.

Use fictional data for live tests. Joining uses an anonymous account and an invitation valid for 24 hours. The database checks group, role and ownership on writes. Exact address access requires household ownership or a current accepted assignment for a verified, opted-in neighbor within the configured radius. Returning to the join screen keeps browser data for the next visit. Clear the app’s site data through browser settings when testing is finished and the test outbox is empty.

### Accessibility

Resident screens use 64px+ tap targets, 20px+ text, and a persistent emergency control on resident and neighbor screens. Every screen has one main heading and labeled regions, and the automated check (axe-core, WCAG 2.1 A/AA) runs in CI on the landing page and all four role screens.

---

## Known limitations (honest list)

- **Phones can't be woken.** Without web push (a stretch feature), Maria and neighbors see a new state when their app is open or next opened. Walt's app also can't remind him to check in, so the setup checklist tells him to set a repeating phone alarm. Web push would also need a server-side scheduler, which we don't have.
- **"Unreachable" can't tell a dead phone from a closed app** in live mode. It's labeled carefully ("can mean a dead battery or no signal") and escalates the same way as a missed check-in.
- **Device clocks**: live mode times events with each phone's clock. A phone that's minutes off shifts its own check-in times by that much.
- **Total blackout**: with no signal at all, on-device features work (countdown, leave-by, plan, Call 911), but alerts can't go out. Neighborhood hotspot mode is future work.
- Demo-mode taps made while "Walt's phone goes silent" is on still show up for everyone (one device plays every role). Real offline queuing is live mode.
- **Offline map**: OpenStreetMap's free tile server doesn't allow offline use, so the map needs a connection (recently viewed tiles may still show from the browser's normal cache). Offline, the captain sees the priority list and everyone keeps their countdowns. A self-hosted or offline-licensed tile source would fix this.
- **Rare incomplete realtime records**: twice in live testing, a realtime message left a member or household without a name for a moment, which crashed the screen. The sync now merges such updates into the existing row and skips incomplete new rows (the next pull brings the full row), and the app ignores incomplete rows. The server-side cause wasn't found.
- The PWA build pins a patched glob dependency. Run the package advisory check before releasing a new lockfile.
- **Overlap to mention**: Google's Personal Safety app has a "Safety check" that alerts emergency contacts if you don't respond. Porchlight's difference is device-runtime countdowns, leave-by, neighbor escalation with verified neighbors, the captain view, and area-outage logic. Verify Google's current feature set before the pitch.

## Acceptance tests (spec Section 15)

| # | Test | How it's checked |
|---|---|---|
| 1 | Full neighborhood in ≤ 2 taps | Try the demo → Denise (`e2e`) |
| 2 | Walt → Maria → Jordan → resolved | `src/demo/story.test.ts`, `e2e` (both engines) |
| 3 | Walt at top of Denise's list with reasons | `story.test.ts`, `e2e` |
| 4 | Cylinder helper vs hand calculations | `core.test.ts` (4 hand cases) |
| 4b | Leave-by unaffected by POC battery / wheelchair | `core.test.ts` |
| 4c | Silent phone → Unreachable with last-known info | `story.test.ts`, `e2e`, `e2e:live`. Changed from v2: shown at the check-in deadline, not after 30 min |
| 4d | Area outage → one banner, no flood | `story.test.ts`, `e2e` |
| 4e | Zero Supabase requests from the public link | `e2e` |
| 5 | Airplane mode outbox → phone B within ~10 s | `sync.test.ts` (logic), `e2e:live` (real Supabase: ~1 s after reconnecting). **One run on two real phones is still worth doing.** |
| 6 | Reload offline opens with last-known data | `e2e` (demo, both engines), `e2e:live` (live mode) |
| 7 | Reset demo restores the start | `e2e` |
| 8 | Call 911 + disclaimer on every resident/neighbor screen | `e2e` (demo-safe Call 911), manual check |
| 9 | No console errors; installable PWA | Browser runs: 0 errors. Chrome's installability check: manifest valid, service worker in control. Confirm "Add to Home Screen" on a phone. |
| 10 | Safari on iPhone, Chrome on Android | Real iPhone 14 (iOS 27.2.1 Safari, Dec 11): full story passed. `e2e` covers the WebKit and Chrome engines. **A real Android phone is still untested.** |

### Verification log

- **Release branch**: fresh Node 22 install, 97 Vitest tests, 22 Chromium/WebKit browser checks, production build and PostgreSQL migration and policy tests. The Docker-backed live suite remains a separate verification step.

- **Dec 11**: real iPhone 14 over Wi-Fi: full story passed; found and fixed the http-only `crypto.randomUUID` bug; made demo mode never dial.
- **Dec 17**: local Supabase (CLI 3.7, Postgres 17, real auth + realtime), up to 5 simulated phones. Found and fixed: the database refused a caregiver linking the resident while creating the household. Added: synced deletes, escalation over fast-forwarded time (missed check-in → caregiver timeout → neighbor; dead phone → Unreachable), offline reload in live mode, leave + rejoin, accessibility fixes (0 WCAG A/AA violations), browser tests in CI.
- **Dec 18**: reviewed and tested PR #1 (Flood button). Found and fixed: a Flood tap with the power on alerted nobody while telling the resident his contacts were alerted; water halfway up a stop sign read as ~38 cm ("high" confidence) because the sign's 5–7.5 ft mounting height was ignored (now 189–269 cm, "medium"); the resident's own Flood tap showed "A neighbor is calling 911 for you"; the Flood panel closed when the power state changed. Added browser and live-mode Flood tests.
- **Dec 18 (later)**: after the release audit (PR #2), the live tests found that a neighbor's opt-in could silently disappear (the captain's verification and the neighbor's own edit both uploaded the whole profile, and the newer copy won) and a rare screen crash from incomplete realtime records. Fixed both, and removed the audit's trade-offs: readable 12-character join codes with a share link, opt-in at join, leave-by back in live mode with captain-added places. All suites pass: 106 unit, SQL, 22 browser (Chrome + WebKit), 6 live-mode.

## Project layout

```
src/
  lib/        pure logic + tests: clock, runtime, leaveBy, cylinder, escalation, householdModel, wellness, geo
  db/         Dexie schema (two databases), write helpers (outbox, soft delete), fictional seed data
  sync/       the only code that talks to Supabase (lazy-loaded) + sync tests
  demo/       demo engine, simulated residents, role switcher/time controls, story tests
  live/       live-mode join screen and app
  features/   resident/ caregiver/ neighbor/ board/ captain/
  components/ Call911Button, Disclaimer, SyncChip, Countdown, MapView, PrepBanner, …
  state/      app state, data loading, view context
e2e/          browser tests of the demo (Playwright, Chrome + WebKit)
e2e-live/     live-mode browser tests against local Supabase
supabase/
  config.jsonc                          local Supabase settings (anonymous sign-ins on)
  migrations/20261211000000_init.sql    tables, RLS, guard triggers, RPC functions, realtime
  migrations/20261217000000_soft_delete.sql
  migrations/20261219000000_role_permissions.sql   per-role write rules, address reveal, 24-hour invitations
  migrations/20261219010000_live_fixes.sql        server-side verification, readable join codes, opt-in at join, removable places
  tests/                                RLS tests run by scripts/test-sql.sh
.github/workflows/  ci.yml (every push), live-e2e.yml (on demand)
public/sample/nws-alert-sample.json     cached SAMPLE alert for demo mode
```

## Working on it as a team

- Branch off `main`, open a pull request, and let CI go green before merging.
- Keep logic in `src/lib/` pure (no React, no database) and add a test next to it.
- Never commit `.env*` files or real personal data. Seed and demo data stay fictional.

See `SPEC.md` for the product spec (with a build addendum), `SOURCES.md` for every safety and medical statement in the UI, and `AI_USAGE.md` for what was generated by AI.
