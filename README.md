# Porchlight

**Porchlight watches over people who live alone with medical needs during winter power outages: it counts down their backup power, checks they're OK on a timer, and if they stop responding it alerts their family and then nearby verified neighbors, before it becomes a 911 call.**

- It does **not** replace 911, and it **never** calls 911 by itself. "Call 911" is one tap away on every resident and neighbor screen.
- It's built for **patchy** connectivity. The countdown, leave-by time, plan, and Call 911 work with zero signal. Alerts go out when any signal returns. If someone can't be reached, it says "unreachable" instead of guessing.
- It works with existing tools (Emergency SOS, Medical ID, Smart911, utility medical programs) instead of rebuilding them.

> Built for Hackstead: Winterfest (theme: Winter Emergency Services). All demo data is fictional. Not a medical device. Estimates only.

---

## Try it

Open the public link and tap **Try the demo**. No signup, no backend. A fictional neighborhood near Gaylord, MI loads on your device.

The demo bar at the top lets one person see every side:

| Tab | Who | What you see |
|---|---|---|
| Walt | Resident, 78, lives alone, portable oxygen concentrator + 2 E cylinders | Huge "I'm OK" / "I need help" / "Call 911", oxygen time left, leave-by time |
| Maria | Walt's daughter, 2 hours away | Alerts, remote countdown, setup, safety checklist |
| Jordan | Neighbor 3 houses down, first aid, generator | Wellness-check requests, address revealed only after accepting |
| Denise | Block captain (CERT) | Map, priority list with reasons, counters, verify neighbors |

**Demo mode never dials.** Call 911 and the (fictional) phone numbers show a note instead of opening the dialer, so nobody calls 911 by accident while trying the demo. Live mode uses real `tel:` links (a person still has to confirm the call).

The yellow hint line tells you the next step. The short version:
1. Demo controls, **Simulate outage**. Set speed to **60×**.
2. **Skip Walt's check-in**. Switch to **Maria**: she's alerted.
3. Wait about 15 seconds (the 15-minute caregiver timeout at 60×). Switch to **Jordan**: wellness-check request.
4. **Accept**, and only now Walt's (fictional) address and access notes appear. Tap **Checked: OK**.
5. Maria and Denise see it resolved. Then try **Walt's phone goes silent** and **Simulate area network outage**.

## Run it locally

Requires Node 22+.

```bash
npm install
npm run dev          # http://localhost:5173 (also on your LAN, for testing on a phone)
npm test             # 63 unit + story + sync tests (Vitest)
npm run test:sql     # Supabase schema + Row Level Security tests (needs Postgres 16 installed)
npm run lint         # oxlint
npm run build        # production build in dist/ (includes the service worker)
npm run preview      # serve the production build
```

### Testing on a real phone over Wi-Fi

`npm run dev` (or `npm run preview`) listens on your network. On a phone on the same Wi-Fi, open `http://<your-computer-name>.local:5173` (or the IP Vite prints). Over plain http the app works, but there's no service worker, so no offline mode or install. Test those on the HTTPS Vercel link. (Lesson learned: `crypto.randomUUID()` doesn't exist on plain-http pages, so IDs use a `getRandomValues` fallback.)

GitHub Actions (`.github/workflows/ci.yml`) runs lint, unit tests, the build, and the database tests on every push and pull request.

## Deploy (Vercel)

1. Push to GitHub (public repo).
2. Vercel, **Add New Project**, import the repo. Framework preset: Vite. Build: `npm run build`. Output: `dist`.
3. Don't set any environment variables if you only want the demo. The public link then never contacts a backend (acceptance test 4e).

## Live mode (optional, for syncing real phones)

Live mode syncs across phones through Supabase. The public demo doesn't need it.

### Option A: local Supabase on your laptop (no account, needs Docker Desktop)

```bash
npm run db:start      # first run downloads Supabase's Docker images (a few minutes)
npm run db:status     # shows API URL and the anon key
```

Create `.env.local` with `VITE_SUPABASE_URL=http://127.0.0.1:54321` and `VITE_SUPABASE_ANON_KEY=<anon key from db:status>`, then `npm run dev`. The migration in `supabase/migrations/` is applied automatically, and anonymous sign-ins are already on in `supabase/config.jsonc`. To test with phones on the same Wi-Fi, use your laptop's address instead of 127.0.0.1 in `.env.local`. `npm run db:reset` wipes and reapplies the schema; `npm run db:stop` shuts it down.

### Option B: Supabase cloud (for the deployed Vercel link)

1. Create a Supabase project (free plan).
2. SQL Editor: paste and run `supabase/migrations/20261211000000_init.sql`.
3. Authentication settings: turn on **Allow anonymous sign-ins**.
4. Put the Project URL and **anon** key in `.env.local` and in Vercel's environment variables (Project Settings, Environment Variables), then redeploy. Never put the `service_role` / secret key in the app.

### Using it

The landing page shows a small "Live mode" link once the two variables are set. On phone 1: **Start a neighborhood** (you become block captain). Share the join code. On other phones: **Join with a code** as resident, caregiver, or neighbor. The captain verifies neighbors in **Neighbors**. To test a wellness check without waiting for a missed check-in, have the resident tap **I need help** (or the caregiver tap **Ask a neighbor to check now**).

Note: the Supabase free plan can pause a project after a period of low activity. That's why the public link runs demo mode with no backend.

---

## How it works

### Architecture: local-first

```
UI ──reads/writes──▶ Dexie (IndexedDB) ◀──push/pull──▶ sync module ──▶ Supabase (live mode only)
```

- The UI **only** talks to the local database. Every write gets a client-generated UUID and `sync_status: 'pending'` (that's the outbox).
- **Two local databases**: `porchlight-demo` (seeded, never synced) and `porchlight-live`. Demo data can never leak to the server, and "Reset demo" can never touch live data.
- `src/sync/` is the only code that talks to Supabase, and it's loaded lazily. The demo bundle contains no Supabase code at all.
- **Flushing on iOS**: Safari has no Background Sync API, so the outbox is flushed on the `online` event, on visibility/focus, after every local write, and every 15 s while the app is open. "Online" means a Supabase request actually succeeded, not `navigator.onLine`.
- **Conflicts**: almost everything is append-only events with client IDs, so conflicts are rare. Editable records use last-write-wins on `updated_at` (a server trigger ignores an older edit that arrives late). Clients pull by a **server-set** `synced_at`, so a phone with a wrong clock can't hide its changes. If the server refuses one row, it's marked `rejected` so it can't block the outbox forever.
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

1. An open **Emergency: calling 911** report stays until a caregiver or neighbor closes it. Walt's own "I'm OK" doesn't clear it.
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

### Privacy: enforced by the database, not just hidden in the UI

- Anything public (board posts, map, the household row) has coordinates rounded to 3 decimals (about 100 m). The server rounds member and group locations too.
- Exact location, address, access notes, and landline live only in `household_private`. That table has Row Level Security **on with no policies**, so there's no direct read or write.
- The only way to read it is `get_household_private()`, which answers for the household's caregiver or resident, or for a **verified** neighbor in the same group who **accepted a wellness check in the last 12 hours during an active outage**. Every reveal to a neighbor is written to `reveal_log`, which the captain can read.
- Guards: you can't make yourself caregiver of someone else's household, link yourself as their resident, verify yourself, change your role, or post an event as someone else. `npm run test:sql` checks all of this against a real Postgres.

**Limit (say this if a judge asks):** this is demo-grade. Anyone with the join code can join, and the captain's "verify" is a simulated trust model. A verified neighbor can record an "accept" for any household during an outage. Real deployment would need real identity and an audit process.

---

## Known limitations (honest list)

- **Phones can't be woken.** Without web push (a stretch feature), Maria and neighbors see a new state when their app is open or next opened. Walt's app also can't remind him to check in, so the setup checklist tells him to set a repeating phone alarm. Web push would also need a server-side scheduler, which we don't have.
- **"Unreachable" can't tell a dead phone from a closed app** in live mode. It's labeled carefully ("can mean a dead battery or no signal") and escalates the same way as a missed check-in.
- **Total blackout**: with no signal at all, on-device features work (countdown, leave-by, plan, Call 911), but alerts can't go out. Neighborhood hotspot mode is future work.
- Deletes during setup (removing a device or contact) aren't synced to other phones.
- Demo-mode taps made while "Walt's phone goes silent" is on still show up for everyone (one device plays every role). Real offline queuing is live mode.
- `npm audit` reports moderate issues in build-time dependencies of the PWA plugin (`workbox-build` → `minimatch`). They don't ship to users. The suggested "fix" downgrades the plugin, so we left it.
- **Overlap to mention**: Google's Personal Safety app has a "Safety check" that alerts emergency contacts if you don't respond. Porchlight's difference is device-runtime countdowns, leave-by, neighbor escalation with verified neighbors, the captain view, and area-outage logic. Verify Google's current feature set before the pitch.

## Acceptance tests (spec Section 15)

| # | Test | How it's checked |
|---|---|---|
| 1 | Full neighborhood in ≤ 2 taps | Try the demo, then Denise. Automated browser run. |
| 2 | Walt → Maria → Jordan → resolved | `src/demo/story.test.ts` + browser run |
| 3 | Walt at top of Denise's list with reasons | `story.test.ts` + browser run |
| 4 | Cylinder helper vs hand calculations | `core.test.ts` (4 hand cases) |
| 4b | Leave-by unaffected by POC battery / wheelchair | `core.test.ts` |
| 4c | Silent phone → Unreachable with last-known info | `story.test.ts`. Changed from v2: shown at the check-in deadline, not after 30 min |
| 4d | Area outage → one banner, no flood | `story.test.ts` + browser run |
| 4e | Zero Supabase requests from the public link | Browser run, also with live mode configured |
| 5 | Airplane mode outbox → phone B within ~10 s | `src/sync/sync.test.ts` (logic), plus a Dec 17 run against **local Supabase** (CLI 3.7, Postgres 17, real auth + realtime) with 5 simulated phones: queued writes arrived in ~1 s after reconnecting. **Still worth one run on two real phones.** |
| 6 | Reload offline opens with last-known data | Browser run (service worker): offline reload shows the demo, outage + countdown still work |
| 7 | Reset demo restores the start | Browser run |
| 8 | Call 911 + disclaimer on every resident/neighbor screen | Manual check |
| 9 | No console errors; installable PWA | Browser run: 0 errors. Chrome's installability check: manifest valid, service worker in control, no errors except "in-incognito" (an artifact of the test browser). Confirm "Add to Home Screen" on a phone. |
| 10 | Safari on iPhone, Chrome on Android | iPhone 14, iOS 27.2.1 Safari (over Wi-Fi, Dec 11): full Walt → Maria → Jordan → Denise story passed. **Android still untested.** |

### Live mode, verified against local Supabase (Dec 17)

Five simulated phones (captain, resident, caregiver, verified neighbor, unverified neighbor) against the real Supabase services, 17 checks passed: anonymous sign-in, create/join by code (case-insensitive), caregiver creates a household and links the resident's phone, captain verifies a neighbor, check-ins and outages reach other phones in about 1 s, offline writes queue with an honest status chip and arrive after reconnecting, an unverified neighbor gets no address (even after inserting an "accept" through the API, and a direct table read is refused), a verified neighbor who accepted sees the address, the reveal is logged and only the captain can read the log, and the resident can read his own details. This run caught one bug: the database refused a caregiver linking the resident at the moment of creating the household (fixed, with a test).

## Project layout

```
src/
  lib/        pure logic + tests: clock, runtime, leaveBy, cylinder, escalation, householdModel, wellness, geo
  db/         Dexie schema (two databases), write helpers (outbox), fictional seed data
  sync/       the only code that talks to Supabase (lazy-loaded), + sync tests
  demo/       demo engine, simulated residents, role switcher/time controls, story tests
  live/       live-mode join screen and app
  features/   resident/ caregiver/ neighbor/ board/ captain/
  components/ Call911Button, Disclaimer, SyncChip, Countdown, MapView, PrepBanner, …
supabase/
  config.jsonc               local Supabase settings (anonymous sign-ins on)
  migrations/20261211000000_init.sql   tables, RLS, guard triggers, RPC functions, realtime
  tests/                     RLS tests run by scripts/test-sql.sh
public/sample/nws-alert-sample.json   cached SAMPLE alert for demo mode
```

See `SOURCES.md` for every safety and medical statement in the UI, and `AI_USAGE.md` for what was generated by AI.
