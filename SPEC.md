# BUILD PROMPT — Porchlight (working title; rename freely)

> **How to use this (for the team, not the AI):** Fill in Section 2 (Team Context) before you paste this. Then paste the whole file into your AI coding tool (or save it in your repo as `SPEC.md` so the tool can read it). Tell the AI: *"Read this whole spec. Start with Phase 0. Don't skip ahead."* Work one phase at a time.

---

## 1. Who you are and how to work with us

You are a senior full-stack engineer and mentor helping a team of teenage students build a hackathon project. We are submitting to **Hackstead: Winterfest** (theme: *Winter Emergency Services*). The deadline is **Sunday, Dec 20, 2026 at 5:00pm EST**. We plan to submit by **noon on Dec 20**. Today is Dec 11–12.

- Hackathon page: https://hackstead.devpost.com · Rules: https://hackstead.devpost.com/rules
- It's a 14-day hackathon ending Dec 20, so it started around Dec 6 (confirm on the Devpost schedule page). Nothing was built before this week.
- Judging: organizers review for creativity, how well it works, and how clearly it's explained. Teams of 1–4, ages 13–18.

**Spec version 2 (Dec 11).** Updated after a review that found real flaws in v1: an untrue connectivity claim, escalation built on timers that can't fire, a wrong leave-by formula, an unrealistic oxygen setup, and address privacy enforced only by hiding it in the UI. If you remember v1, follow this version.

**Hackathon rules you must respect:**
- Everything must be built during the hackathon. You may use libraries, APIs, and AI tools, but the project has to be ours.
- We must state in our submission which tools we used and what we wrote ourselves. So **maintain a file `AI_USAGE.md`** in the repo. After every task, append a line: date, what you generated, what we wrote or changed ourselves. Be honest and specific.
- Required for submission: a working public link, a public GitHub repo, a 3–5 minute demo video, and a written description.

**How you should work:**
1. **Small steps.** One feature at a time. After each step, tell us exactly how to run it and what we should see.
2. **Explain as you go.** Briefly explain what each new file does and why. Judges may ask us about our code, and we need to understand it.
3. **Simple beats clever.** Use the stack in Section 9 unless we tell you otherwise. Don't add a dependency without saying why it's needed.
4. **Guard the scope.** If we ask for something outside Section 7 "Must-have," point it out and ask if we're ahead of schedule first. Feature freeze is end of day **Dec 17**.
5. **Flag risk early.** If something is taking longer than planned, say so and suggest what to cut (see Section 14 "Cut order").
6. **Never use real personal or medical data.** All seed data is fictional.
7. **Ask before big architecture changes.**
8. If Section 2 is blank, ask us those questions first before writing code.

---

## 2. Team context (FILL THIS IN)

- Team size and names/roles: `___`
- What each person knows (HTML/CSS/JS, React, TypeScript, Python, databases, design…): `___`
- Hours per day each person can work until Dec 20: `___`
- Devices we can test on (how many iPhones / Androids / laptops): `___`
- Accounts we already have (GitHub, Vercel/Netlify, Supabase/Firebase): `___`
- Anything we've already built since the hackathon started: `___`

---

## 3. How we'll be judged (and what that means for you)

Organizers judge on **creativity, how well it works, and how clearly it's explained**. No weights are published. Judges will likely spend only a few minutes per project, often on a phone.

What that means for the build, in priority order:
1. **The link works on the first click on a phone.** No signup required to see the product. There must be a **"Try the demo"** button on the landing page.
2. **The demo looks full and alive right away.** Seeded fictional neighborhood, realistic data, nothing empty.
3. **One judge with one device can see every side of the product.** Use a role switcher (Section 8).
4. **The core story works end to end.** One complete flow beats five half-finished ones.
5. Visual polish comes after all of that.

---

## 4. The problem (facts we've verified, with sources)

- **Long outages cut off phones too.** In the March 2025 northern Michigan ice storm, Michigan's governor declared a state of emergency. The declaration cited widespread power outages, including lost backup generators, lost phone and cellular service, and impassable roads. A one-year retrospective reported that cell and internet service went down, making it nearly impossible to reach loved ones or call for help.
  - https://content.govdelivery.com/accounts/MIEOG/bulletins/3d99ea0
  - https://www.clickondetroit.com/news/local/2026/03/27/1-year-since-northern-michigan-ice-storm-where-things-stand
- **Millions of people depend on electricity to stay alive at home.** The federal HHS emPOWER program counts over 3 million Medicare beneficiaries who rely on electricity-dependent medical equipment (oxygen concentrators, ventilators, powered wheelchairs, etc.). It provides de-identified counts by ZIP code to planners, not live help to individuals.
  - https://empowerprogram.hhs.gov/faqs.html
- **Utilities don't guarantee these people get power back first.** Utility "critical care" or "medical certificate" programs commonly state they cannot guarantee priority restoration and that customers must arrange their own backup plan.
  - Example: https://www.psegliny.com/outages/stormprepandrestoration/criticalcareprogram
- **What already exists, and why there's still a gap:**
  - **Smart911** lets people pre-register medical info that 911 call takers see *when the person calls*, at participating 911 centers. https://seattle.gov/care/9-1-1-communications-center/create-smart911-profile
  - **iPhone and Android Emergency SOS** already call 911 when you press the side/power button 5 times, and iPhone can share Medical ID with 911 in the U.S. https://support.apple.com/102262 · https://support.google.com/android/answer/9319337
  - **Text-to-911** is only available in some areas; the FCC says voice calls are preferred. https://www.fcc.gov/node/23971
  - **Bluetooth mesh chat apps** (e.g., Bridgefy) exist for messaging without internet. https://apps.apple.com/gb/app/bridgefy/id975776347
  - **Be honest about connectivity (this shapes the pitch):** Porchlight's alerts to family and neighbors need *some* connection. Our design is built for **patchy, weak, or intermittent** connectivity (the common case): everything works on the device, and updates go out whenever any signal returns. In a **total** cell blackout, the on-device parts still work (countdown, leave-by, plan, Call 911 button). Network alerts don't, and the app must show that honestly ("Walt unreachable") instead of pretending. Neighborhood hotspot mode is the stretch/future answer for total blackouts. Never claim Porchlight works with no network at all.
  - **The gap:** All of these help *once someone calls or presses a button*. **Nobody watches over a person who lives alone with a medical device during the hours before it becomes a 911 call**, especially if they can't press anything. And neighbors who could help (generator, first-aid training, a warm house) can't find out who needs them.

---

## 5. The product in one sentence

**Porchlight watches over people who live alone with medical needs during winter power outages: it counts down their backup power, checks they're OK on a timer, and if they stop responding it alerts their family and then nearby verified neighbors, before it becomes a 911 call.**

**Positioning rules (put these in the UI copy and the pitch):**
- It does **not** replace 911. It covers the hours *before* you'd need to call 911, and helps families and neighbors act sooner.
- "Call 911" is always one tap away on every resident and neighbor screen.
- It **never** calls 911 automatically. A human always decides.
- It works with existing tools (Emergency SOS, Medical ID, Smart911, utility medical programs) instead of rebuilding them.
- It's built for **patchy** connectivity, and it tells you plainly when someone is unreachable rather than guessing.

---

## 6. Users (all fictional; use these in seed data and the demo)

| Role | Persona | What they need |
|---|---|---|
| **Resident** | Walt, 78, lives alone, uses a **portable oxygen concentrator (POC)** with a rechargeable battery, plus **2 backup E cylinders on continuous flow**. (Stationary home concentrators generally have no battery; that's why Walt has a POC.) | Huge simple buttons. "I'm OK." "I need help." "Call 911." Clear time left. |
| **Caregiver** | Maria, Walt's daughter, lives 2 hours away (or a teen grandkid) | Sets everything up. Gets alerts. Sees countdown and check-in status remotely. |
| **Neighbor helper** | Jordan, 3 houses down, has a generator with 2 free outlets and first-aid training | Sees nearby needs. Accepts wellness checks. Posts offers. |
| **Block captain** | Denise, a CERT (Community Emergency Response Team) volunteer | One dashboard: who's at risk, who hasn't been checked on, what needs are unmet. |

---

## 7. Features

### Must-have (MVP)

**F1 — Household setup (caregiver)**
- Create a household: resident name, approximate location (pick on map or type an address; store exact location privately), lives alone yes/no.
- Add medical devices/supplies. For each: type (portable oxygen concentrator, oxygen cylinder, CPAP/BiPAP, powered wheelchair, insulin needing refrigeration, other), **the need it serves** (`oxygen` | `breathing_assist` | `refrigeration` | `mobility` | `other`), whether that need is **life-critical** (default: oxygen and breathing_assist = yes, mobility = no), and **backup runtime in hours** entered by the user. Backup sources for the same need are used **one after another** (POC battery, then cylinder 1, then cylinder 2), so the user also sets their order.
- **Oxygen cylinder helper** (see Section 11): user picks cylinder size, enters gauge PSI and flow rate (L/min), app calculates estimated runtime. Label it **"Continuous flow only."** Pulse-dose conservers make cylinders last several times longer, so for pulse dose the user enters runtime from their supplier instead.
- Emergency contacts (caregiver first, then others) and check-in interval (default every 2 hours during an outage).
- Join a neighborhood group with a short **join code** (no complex auth needed).
- **Setup checklist** of existing safety tools, each with a short "how to" and a checkbox: turn on iPhone/Android Emergency SOS, set up and share Medical ID / emergency info, create a Smart911 profile if available locally, enroll in the utility's medical program, keep backup batteries charged. Link to official pages only.

**F2 — Outage mode and countdown**
- Outage mode starts by: (a) resident or caregiver tapping **"Power's out"**, or (b) the **"Simulate outage"** button in demo mode.
- **Prep mode** before storms: fetch National Weather Service active alerts for the household location. If a winter storm/ice storm alert is active, show a prep banner: "Storm expected. Charge backups, check cylinder levels, confirm your plan." If the API fails, show a cached sample alert in demo mode.
- During an outage, **per need** (e.g., "Oxygen"): total time remaining, which source is in use now ("On: E cylinder #1"), a progress bar, and color states (green > 4h, amber 2–4h, red < 2h).
- **"Leave by" time**: per need, add up the backup sources used one after another (e.g., POC battery + cylinder 1 + cylinder 2 = total oxygen time). Take the **earliest run-out across life-critical needs only** (a wheelchair battery never sets leave-by). Subtract a safety buffer (default 90 minutes, configurable) and the estimated travel time to the nearest place with power. Always labeled **"Estimate — follow your doctor's plan."** These on-device features must work with **zero connectivity**.
- Nearest warming center / place with power from a seeded `places` list (fictional or clearly labeled sample data), with distance.

**F3 — Check-in timer and escalation**
- Resident screen shows one giant **"I'm OK"** button during an outage, plus **"I need help"** and **"Call 911"** (`tel:911` link).
- **Escalation is derived, not timed.** No device runs a timer that must fire. Escalation state is a pure function of recorded human actions plus the current time, recomputed by whichever device is drawing the screen (Section 11). This works even if Walt's phone is dead, and it makes the demo time-speed trivial.
- **"Unreachable" is its own status, separate from "missed check-in."** If Walt's device hasn't synced in N minutes (default 30), caregiver and captain see **"Unreachable — last known: OK at 3:10pm, oxygen ~4h then (~2h50m now, estimated)."** A silent device is information, but it isn't proof he's unresponsive.
- **Area-outage guard:** if a large share of the group (default ≥ 40%) goes unreachable at the same time, it's probably a network outage, not 12 emergencies. Show one banner ("Likely area network outage: 9 of 14 households unreachable") and sort by last-known risk, instead of firing neighbor requests for every household. Neighbors in the same area are likely offline too, so the caregiver view should suggest calling the household's landline or a local non-emergency line, or 911 if life-critical time is running out.
- If a check-in is missed (device **reachable** but no "I'm OK"), escalation goes through these stages (Section 11):
  1. Alert the caregiver: "Walt missed his 4:00pm check-in. Oxygen backup ~1h 40m left."
  2. If the caregiver doesn't acknowledge within N minutes (default 15), send a **wellness-check request** to verified neighbors within a radius (default 800 m) who have opted in.
  3. A neighbor accepts. Only then do they see the exact address and any access notes.
  4. Neighbor marks result: **"Checked — OK"**, **"Needs supplies/help"**, or **"Emergency — calling 911"**. The caregiver sees the update live.
- "I need help" skips the timer and goes straight to step 1 and step 2 together.

**F4 — Neighbor board (needs and offers)**
- Post a **need** ("Need to charge an insulin cooler") or an **offer** ("Generator, 2 free outlets", "Warm house, room for 2", "First-aid trained").
- Categories, short text, coarse location (see privacy rules), time posted.
- "I can help" button on needs; "Mark resolved" flow.
- If someone offers a generator, show a one-line safety tip about running generators outdoors and far from windows (team: cite the CDC carbon monoxide page; verify current wording).

**F5 — Block captain dashboard**
- Map plus a list of households in the group, **sorted by priority** (Section 11): unresponsive and device-dependent first, then lowest backup time remaining.
- Each row explains *why* it's ranked there: "No check-in for 2h 10m · oxygen ~1h 30m left · lives alone."
- Counters: households in outage, checked on, not yet checked, open needs, open offers.
- Captain can mark neighbors as **verified** (simulated trust model).

**F6 — Offline-first (core to the pitch)**
- Installable **PWA**. App shell and last-known data load with **no connection**.
- All writes (check-ins, posts, wellness-check results) save **locally first** to an outbox, then sync to the server when any connection returns.
- Visible status chip: "Online" / "Offline — 3 updates waiting to sync" / "Synced just now."
- **Flushing the outbox (iOS-safe):** Safari doesn't support the Background Sync API. Flush the outbox on the `online` event, on `visibilitychange`/focus, and on a short interval (e.g., every 15 s while the app is open). Don't trust `navigator.onLine` alone (it can say "online" on a dead network); count a **successful Supabase request** as "online," and record `last_seen_at` for the device on each successful sync.
- Must survive this test: put phone A in airplane mode → tap "I'm OK" and post a need → turn airplane mode off → both appear on phone B within ~10 seconds.

### Stretch (only if all must-haves pass acceptance tests by Dec 17)
- **Hotspot mode:** one laptop/phone runs a local relay so nearby phones sync over local Wi-Fi with no internet. Describe honestly as local networking, not a mesh.
- Multilingual UI for core resident screens (pre-translated and checked by a human, never live machine translation for safety text).
- Web push notifications for installed PWAs.
- Auto-detect outage from "phone stopped charging" (where supported).

### Out of scope (don't build; mention as "future work" in the write-up)
- Bluetooth/Wi-Fi Direct mesh networking.
- Any real 911 integration (future: send data to existing 911 data platforms such as RapidSOS).
- Native iOS/Android apps, real SMS, payments, real user accounts with passwords, real outage data feeds.

---

## 8. Demo mode (critical for judging)

- Landing page has a big **"Try the demo"** button. No login.
- Demo loads a **seeded fictional neighborhood**: ~12–20 households placed around a map center in northern Michigan (random points, **not real addresses**, clearly labeled "fictional demo data"). Include Walt, Jordan, Denise, Maria, plus a mix of: other device-dependent households, households with generators, a family with a baby, a few posts on the board.
- **Role switcher** at the top: Resident (Walt) / Caregiver (Maria) / Neighbor (Jordan) / Block captain (Denise). Switching is instant.
- **Time controls**: speed up time (1×, 60×, 300×) so a 2-hour check-in window passes in under 2 minutes, and **"Simulate outage"**, **"Skip Walt's check-in"**, **"Walt's phone goes silent"**, **"Simulate area network outage"**, and **"Reset demo"** buttons. Implement time as a **virtual clock** (`now()` from `src/lib/clock.ts`) that all logic reads from.
- **Demo mode must run fully on one device with no backend.** The public link must open into demo mode **without making any Supabase request.** Supabase's free plan can pause a project after a period of low activity, and judging will likely run past Dec 20. Multi-device live sync is a separate "live mode" for the video and for our own testing.
- Demo mode **always** shows the cached sample NWS winter storm alert. A live alert is a bonus, because there may be no storm when judges look.

---

## 9. Tech stack (default — change only if our team context says otherwise)

| Layer | Choice | Why |
|---|---|---|
| Frontend | **Vite + React + TypeScript** | Fast, common, lots of help available |
| Styling | **Tailwind CSS** | Quick, consistent UI |
| PWA / offline | **vite-plugin-pwa** (Workbox service worker) | Installable, caches app shell |
| Local data + outbox | **Dexie.js** (IndexedDB) | Local-first storage that works offline |
| Backend (live mode) | **Supabase** (Postgres + Realtime) | Free tier, realtime sync without writing a server |
| Maps | **Leaflet + react-leaflet + OpenStreetMap tiles** | Free, no API key. If offline and tiles aren't cached, fall back to the list view. |
| Weather alerts | **National Weather Service API** — `https://api.weather.gov/alerts/active?point={lat},{lon}` (docs: https://www.weather.gov/documentation/services-web-api) | Free, no key. **Test from the browser in Phase 0**; if CORS or rate limits cause problems, use a cached sample JSON in demo mode. |
| Hosting | **Vercel** or **Netlify** + public **GitHub** repo | Free, gives a public link |

**Verified Dec 11 (Node 22):** Vite 8.4, React 19.3, TypeScript 7.0, Tailwind 4.3, vite-plugin-pwa 2.0, Vitest 5.1, Dexie 4.4, supabase-js 2.x. The Phase 0 scaffold, PWA build (produces `sw.js` + `manifest.webmanifest`), and a Vitest smoke test all ran successfully. **Tailwind v4 has no `tailwind.config.js` and no PostCSS setup.** Use the `@tailwindcss/vite` plugin and `@import "tailwindcss";`. Ignore any tutorial that says `npx tailwindcss init`. The NWS API returned CORS-enabled responses from the browser. **Don't pre-download OpenStreetMap tiles** for offline use (their tile policy discourages bulk downloads); offline falls back to the list view. No router: the role switcher is app state.

**Architecture rule:** the app is **local-first**. The UI only reads/writes Dexie. A separate **sync module** pushes the outbox to Supabase and pulls remote changes into Dexie. Demo mode simply runs with sync turned off. This keeps offline working by design and keeps the demo independent of the server.

**Why no CRDT library:** almost all our data is append-only events (check-ins, posts, status updates) with client-generated IDs, so conflicts are rare. Use **last-write-wins on `updated_at`** for the few editable records (profile, device settings). Only add Yjs/Automerge if we actually hit a conflict problem.

---

## 10. Data model (starting point — adjust as needed)

Every table: `id` (UUID generated on the client), `created_at`, `updated_at`, `group_id` where relevant, and a local-only `sync_status` (`pending` | `synced`).

- **groups** — name, join_code, center_lat, center_lng
- **households** — group_id, resident_name, lives_alone, coarse_lat, coarse_lng (public), check_in_interval_min, status (`normal` | `outage`), outage_started_at, last_seen_at (last successful sync from the resident's device)
- **household_private** — household_id, exact_lat, exact_lng, access_notes, landline. **A separate table from day one.** A separate table protects nothing by itself, though: in Phase 4 turn on Row Level Security with **no** policy that lets the public key read it, and reveal one address only through a single database function that checks there's an accepted wellness check for that neighbor (see Section 13).
- **backup_sources** — household_id, need (`oxygen` | `breathing_assist` | `refrigeration` | `mobility` | `other`), life_critical (bool), label ("POC battery", "E cylinder #1"), kind (`battery` | `cylinder` | `cooler` | `other`), order_in_need (1, 2, 3…), runtime_hours (entered or from cylinder helper), cylinder_size, cylinder_psi, flow_lpm
- **contacts** — household_id, name, relation, role (`caregiver` | `other`), priority_order
- **members** — group_id, display_name, role (`resident` | `caregiver` | `neighbor` | `captain`), verified (bool), skills/offers tags, coarse location, last_seen_at
- **events** (append-only, the only thing escalation reads) — household_id, actor_member_id, type (`check_in_ok` | `need_help` | `caregiver_ack` | `neighbor_accept` | `result_ok` | `result_needs_supplies` | `result_emergency_911` | `outage_start` | `outage_end`), at, note
- **posts** — group_id, author_id, kind (`need` | `offer`), category, text, coarse_lat, coarse_lng, status (`open` | `claimed` | `resolved`), claimed_by
- **places** — group_id, name, type (`warming_center` | `has_power` | `fire_station`), lat, lng, hours, notes, is_sample (bool)

Security note for the README: this is **demo-grade** security (join codes, simulated verification). Don't store real people's data. If time allows, add basic Supabase Row Level Security so a group can only read its own rows.

---

## 11. Core logic (implement exactly, with unit tests where noted)

**Time remaining per need** (unit test this):
```
// Backup sources for the same need are used one after another, in order_in_need.
total_hours[need] = sum(runtime_hours of all sources for that need)
remaining[need]   = max(0, total_hours[need] - hours_since(outage_started_at))
current_source    = the first source (in order) not yet used up, shown as "On: E cylinder #1"
// Simplification to state in the README: assumes each source starts full and is
// switched to as soon as the previous one runs out.
```

**Oxygen cylinder runtime helper** (unit test this; TEAM MUST VERIFY the formula and factors against a clinical/respiratory-therapy source and cite it in the README). **Continuous flow only:**
```
minutes = (gauge_psi - 200) * cylinder_factor / flow_lpm
factors (verify): D = 0.16, E = 0.28, M = 1.56, H/K = 3.14
200 psi = safe residual pressure (don't count the last 200)
```

**Leave-by time** (unit test with Walt: POC battery 3h + two E cylinders; leave-by must NOT trigger when the POC battery runs out):
```
earliest_runout = min over LIFE-CRITICAL needs of (outage_started_at + total_hours[need])
travel_min = straight_line_km_to_nearest_place / 30 km/h * 60 + 15   // rough winter estimate
leave_by = earliest_runout - safety_buffer_min (default 90) - travel_min
```
Label everything "Estimate." If leave_by is in the past, show a red "Leave now or call for help" state with the Call 911 button.

**Escalation: a pure function, no timers** (unit test this heavily; it's the heart of the app):
```ts
deriveEscalation(household, events, groupStats, now, config) → { state, reasons: string[] }
```
- **Only human actions are stored** (the `events` table). State is **recomputed** from events + `now` by any device drawing the screen. Nothing needs to "fire."
- `now` comes from the virtual clock, so 60×/300× demo speed just works and tests can pass any time they like.

Rules, checked in this order (first match wins):
```
1. Latest result event exists after the latest outage_start →
     RESOLVED_OK | NEEDS_SUPPLIES | EMERGENCY_911
2. A neighbor_accept exists (no result yet) → NEIGHBOR_EN_ROUTE
3. Latest event is need_help → NEIGHBORS_NOTIFIED (caregiver shown it at the same time)
4. Device unreachable: now - last_seen_at > unreachable_after (default 30 min):
     - if groupStats.unreachableShare >= area_outage_threshold (default 0.4)
         → UNREACHABLE_AREA_OUTAGE (no neighbor requests; one area banner)
     - else → UNREACHABLE (caregiver alerted; show last-known status + estimated time left)
5. Check-in overdue: now - last check_in_ok > check_in_interval:
     - caregiver_ack exists after the overdue moment → CAREGIVER_HANDLING
     - overdue by more than caregiver_timeout (default 15 min) with no ack → NEIGHBORS_NOTIFIED
     - else → CHECK_IN_MISSED
6. Otherwise → OK
A check_in_ok event newer than any of the above clears it back to OK.
```
`reasons` is human-readable text the UI shows ("No check-in for 2h 10m", "Oxygen ~1h 30m left (estimate)", "Last seen 3:10pm").

**Honest limitation (put in the README and say it if a judge asks):** in live mode, Maria and neighbors see a new state when their app is open or next opened. Without web push (a stretch feature), the app can't wake their phones.

**Captain priority score** (keep it transparent, show the reasons):
```
Sort order:
1. Escalation state (EMERGENCY_911, NEIGHBORS_NOTIFIED, CHECK_IN_MISSED, UNREACHABLE first)
2. Has an electricity-dependent device AND lives alone
3. Lowest device time remaining
4. Longest time since last check-in
```

**Coarse location for anything public:** round coordinates to ~3 decimal places (~100 m) or snap to a grid. Exact location and access notes are only revealed to an accepted, verified neighbor and to the caregiver.

---

## 12. UX and accessibility requirements

- Mobile-first. Must look right at **375px** wide. Test on a real phone daily.
- **Resident screens:** very large tap targets (at least 64px tall), 20px+ text, high contrast (WCAG AA minimum), at most 3 actions on screen, plain words, no jargon.
- **Call 911** visible on every resident and neighbor screen.
- Persistent small disclaimer: "Not a medical device. Estimates only. In an emergency, call 911."
- Clear online/offline/sync status chip on every screen.
- Loading states and empty states everywhere (no blank screens, ever).
- Simple, warm visual identity: think "porch light in a snowstorm" (warm amber accent on a calm dark or light background). Keep it consistent.

---

## 13. Safety, privacy, and ethics rules (non-negotiable)

1. **Never auto-call or auto-text 911.** A person always decides.
2. **No real personal or medical data** anywhere, including seed data and screenshots.
3. **Public = coarse, and enforced by the database, not only the UI.** Board posts and the public map only show coarse locations. Exact location and access notes live only in `household_private`. In live mode: Row Level Security on, no public read policy, and one database function reveals a single address only when that neighbor has an accepted wellness check. Write this limit in the README: without real accounts (e.g., Supabase anonymous sign-in plus RLS tied to the user), a determined person could fake being a neighbor, so this is **demo-grade** protection. In demo mode the reveal happens locally with fictional data.
4. **Every safety or medical statement in the UI comes from an official source** (Ready.gov, CDC, National Weather Service, the device manufacturer). Keep a `SOURCES.md` file listing them.
5. **Estimates are labeled as estimates** and tell people to follow their doctor's plan.
6. Don't tell a resident to set up or move a generator. Generator tips are for neighbors offering power, with the CDC safety guidance.

---

## 14. Build plan (dates are hard)

| Phase | Dates | Goal | Done when… |
|---|---|---|---|
| **0 — Setup** | Dec 11–12 | Repo, Vite+React+TS+Tailwind, PWA plugin, deployed "hello world" on Vercel/Netlify, `README.md`, `AI_USAGE.md`, `SOURCES.md`. Test the NWS API from the browser. | Public link loads on a phone. |
| **1 — Data + demo** | Dec 12–13 | Dexie schema, seed data, role switcher, time controls, "Reset demo." | Demo loads a full fictional neighborhood on one device with no backend. |
| **2 — Resident + caregiver** | Dec 13–15 | F1 setup, F2 outage countdown + leave-by + prep banner, F3 check-in + escalation state machine. Unit tests for Section 11 math. | Full Walt → Maria → Jordan story works in demo mode at 60× speed. |
| **3 — Community** | Dec 15–16 | F4 neighbor board, F5 captain dashboard with map + priority list. | Denise's dashboard reorders live as Walt's state changes. |
| **4 — Sync + offline** | Dec 16–17 | Supabase tables, sync module (outbox push, realtime pull), offline status chip, PWA install. | Airplane-mode test in Section 15 passes on two real phones. |
| **FEATURE FREEZE** | **End of Dec 17** | After this, only bug fixes and polish. | |
| **5 — Polish** | Dec 18 | Fix bugs, test on every phone we have, have someone who's never seen it try the demo cold. | Fresh user completes the demo story without help. |
| **6 — Story** | Dec 19 | Record video, write Devpost description, finish README and `AI_USAGE.md`. | Video is 3–5 min and uploaded. |
| **Submit** | Dec 20 by noon | Submit on Devpost. Double-check all links in a private/incognito window. | Submitted. |

**Cut order if we fall behind** (cut from the top first):
1. All stretch features.
2. Map on the captain dashboard → list only.
3. Live NWS alerts → cached sample alert.
4. Offers on the neighbor board → needs only.
5. Simplify the captain dashboard to counters + sorted list.
**Never cut:** demo mode, the resident/caregiver/neighbor escalation story, offline outbox + sync, Call 911 button, disclaimers.

---

## 15. Acceptance tests (we test these by hand before Dec 18)

1. Open the public link on a phone we've never used → "Try the demo" → full neighborhood visible in **2 taps or fewer**.
2. Demo at 60×: simulate outage → Walt's oxygen countdown runs → skip Walt's check-in → Maria gets an alert → wait out the caregiver timeout → Jordan gets a wellness-check request → Jordan accepts and sees the address → marks "Checked — OK" → Maria and Denise both see it.
3. Denise's dashboard puts Walt at the top while he's unresponsive, with the reason text shown.
4. Oxygen cylinder helper returns the expected value for at least 3 test cases we computed by hand.
4b. Walt's leave-by does **not** move when his POC battery runs out (cylinders take over). A wheelchair battery running low never changes leave-by.
4c. "Walt's phone goes silent" → after 30 simulated minutes he shows **Unreachable** with last-known info, not "missed check-in."
4d. "Simulate area network outage" → one area banner appears and neighbors do **not** get a flood of wellness-check requests.
4e. Opening the public link fires **zero** network requests to Supabase (check the Network tab).
5. Phone A in airplane mode: tap "I'm OK" and post a need → status chip shows "2 waiting to sync" → airplane mode off → both appear on phone B within ~10 s.
6. Reload the app while offline → it still opens with last-known data.
7. "Reset demo" returns everything to the starting state.
8. Every resident/neighbor screen has a working Call 911 link and the disclaimer.
9. No console errors on load. Lighthouse PWA/installability check passes.
10. Works in Safari on iPhone and Chrome on Android.

---

## 16. Demo video outline (3–5 minutes)

1. **0:00–0:20 — The problem, one person, one moment.** "March 2025, northern Michigan. An ice storm takes out power, and phones go down with it. Walt is 78, lives alone, and his oxygen machine runs on a battery." Show the real news headline or the governor's emergency declaration on screen.
2. **0:20–0:40 — One-sentence product.** What Porchlight does and that it doesn't replace 911.
3. **0:40–2:45 — The story, live.** Split screen with phones: Maria sets up Walt → outage → countdown and leave-by → Walt misses a check-in → Maria alerted → Jordan gets the wellness check → resolved → Denise's dashboard updates.
4. **2:45–3:30 — The patchy-connection moment.** Airplane mode on, check in and post, airplane mode off, watch it sync. Then show "Walt's phone goes silent" → **Unreachable** with last-known info, and the area-outage banner. Say plainly: "In a total blackout, the countdown and plan still work on Walt's phone. Alerts need some signal, so we show 'unreachable' honestly instead of guessing. Neighborhood hotspot mode is next."
5. **3:30–4:15 — How we built it.** Local-first architecture, the escalation state machine, the cylinder math, privacy choices, and how we used AI (honestly).
6. **4:15–4:45 — What's next.** Pilot with a CERT group, hotspot mode, sending data to existing 911 data platforms.

---

## 17. Devpost description outline

- **Inspiration** — the Michigan ice storm and the gap described in Section 4 (cite sources).
- **What it does** — the one sentence plus the four roles.
- **How we built it** — stack, local-first architecture, sync, escalation logic.
- **What we built vs. what AI helped with** — summarize `AI_USAGE.md` honestly. Required by the rules.
- **Challenges** — e.g., offline sync, keeping private data private, making estimates honest.
- **Accomplishments** and **What we learned.**
- **What's next** — including the out-of-scope items as future work.
- **Existing tools we build on** — Smart911, Emergency SOS, utility medical programs, HHS emPOWER. Mentioning these shows we did our research.

---

## 18. Your first response

Phase 0 commands and the folder structure were already agreed (see below). When you read this v2 spec, reply with:
1. Any remaining questions about Section 2 if it's incomplete.
2. A short list of what changed in your plan because of v2 (escalation as a pure function, needs-based runtime, unreachable status, `household_private`).
3. The Phase 1 plan, in small steps, starting with `src/lib/clock.ts`, the Dexie schema, and the seed data.

Then wait for us to confirm before writing Phase 1 code.

**Agreed folder structure:**
```
porchlight/
├─ public/            pwa-192.png, pwa-512.png, sample/nws-alert-sample.json
├─ src/
│  ├─ lib/            pure logic + tests: clock, runtime, leaveBy, escalation, priority, geo
│  ├─ db/             Dexie schema, outbox, seed data
│  ├─ sync/           the only code that talks to Supabase
│  ├─ demo/           role switcher, time controls, reset
│  ├─ features/       resident/ caregiver/ neighbor/ board/ captain/
│  ├─ components/     Call911Button, Disclaimer, SyncChip, Countdown, MapView
│  └─ App.tsx, main.tsx, index.css
├─ supabase/migrations/   (Phase 4)
└─ README.md, AI_USAGE.md, SOURCES.md, SPEC.md
```

**AI_USAGE.md must also record** that the project idea was refined and this spec was drafted with help from Claude (in chat, Dec 11), and that Phase 0 commands and `vite.config.ts` were AI-generated.
---

## Addendum: changes made while building (Dec 11, after v2)

These were applied in the reference implementation. Details and reasons are in README.md.

1. **Escalation episodes.** Every rule only looks at events after the latest of: outage start, "I'm OK", a neighbor's result, or a closed case. Fixes v2 rule 1 (stuck RESOLVED), rule 3 (a caregiver ack canceled a help request), and the "newer check-in clears it" contradiction.
2. **Overdue is the trigger, silence is a label.** "Unreachable" = overdue and no sync since the deadline. It escalates like a missed check-in. The area-outage share counts only overdue-and-silent households, with a minimum of 3. Acceptance test 4c now expects "Unreachable" at the check-in deadline.
3. **Emergency results persist** until a caregiver or neighbor closes the case (new event type `case_closed`). "Needs supplies" never hides a later missed check-in.
4. **Caregiver ack expires** after 60 minutes, then re-escalates. The caregiver can also ask neighbors directly.
5. **Two local databases** (demo and live). Demo data can't sync, and Reset can't wipe live data.
6. **`device_heartbeats` table** holds "last seen", so the resident's phone and the caregiver don't overwrite each other's edits to the household row.
7. **Outage status comes from events only** (`outage_start` / `outage_end`). The household row has no `status` / `outage_started_at` fields, so there's one source of truth.
8. **Demo autopilot**: simulated residents check in on time, so only Walt's story escalates.
9. **Server-side `synced_at`** for pulling, so a device with a wrong clock can't hide changes. Times are bigint milliseconds.
10. **Privacy guards** beyond v2: caregiver/resident links are guarded, reveals require an active outage, and reveals are logged.
11. **Synced deletes.** Removing a device or contact sets `deleted = true` (migration `20261217000000_soft_delete.sql`), so the removal reaches other phones.
