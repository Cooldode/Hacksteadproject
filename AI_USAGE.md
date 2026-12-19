# AI usage log

Hackstead rules: AI tools are allowed, and the submission must say which tools were used and what the team wrote itself. Keep this file honest and specific. After every task, add a line.

## Important: what this repository is

This repository began as a reference implementation generated largely by Claude (Anthropic) on December 11, 2026, from the team's specification. The log identifies team contributions and AI-assisted work. The submitted description should disclose any retained AI-generated code, design, tests, and text.

## Log

| Date | What AI generated | What the team wrote or changed |
|---|---|---|
| Dec 11, 2026 | Claude (chat) helped refine the project idea and draft spec v1 and v2 (`SPEC.md`). | The team chose the problem, theme fit, and personas, and reviewed the spec. |
| Dec 11, 2026 | Claude generated the Phase 0 commands and `vite.config.ts`. | No team code recorded for this task. |
| Dec 11, 2026 | Claude reviewed spec v2 and found three escalation bugs and a live-mode reachability problem (see README, "Why this differs from spec v2"). | Team accepted the recommended fixes. |
| Dec 11, 2026 | Claude generated **the entire reference app**: all of `src/` (logic, tests, UI, demo engine, sync), `supabase/migrations/20261211000000_init.sql` and its tests, `scripts/test-sql.sh`, icons (`public/favicon.svg`, PNGs), the sample NWS alert JSON, `README.md`, `SOURCES.md`, and this file. Claude also looked up and checked the sources listed in `SOURCES.md`. | None yet. |
| Dec 11, 2026 | Claude tested the demo on the team's iPhone (through Xcode's Device Hub), found and fixed a bug (`crypto.randomUUID` missing on plain-http pages), and made demo mode never dial 911 or phone numbers. | Team provided the device and ran the local server. |
| Dec 17, 2026 | Claude ran live mode end to end against a local Supabase stack (5 simulated phones), fixed a database rule that blocked linking a resident at household creation (plus a test), added local-Supabase scripts and config, GitHub Actions CI, and pushed the code to the team's private repo. Commits are authored as "Claude" so the history shows what AI wrote. | Team created the GitHub repo. |
| Dec 17, 2026 (later) | Claude: accessibility audit and fixes (0 WCAG 2.1 A/AA violations), synced deletes (new migration + tests), live-mode tests over fast-forwarded time on local Supabase, Playwright browser tests (Chrome + WebKit) and live-mode tests added to the repo and CI, Postgres auto-detection in the SQL test script, lint cleanup, README and .gitignore rewrite. | – |
| Dec 18, 2026 | Freebuff (Buffy coding agent): added the Flood situation button, flood guidance, optional on-device photo depth estimate with reference-object highlighting, pure depth module (`src/flood/`), shared emergency helper, EXIF/GPS strip utility, evaluation harness and README, unit tests with mocks, and companion docs (`README.md`, `SOURCES.md`, `AI_USAGE.md`). | – |
| Dec 18, 2026 (later) | Claude reviewed and tested PR #1 and fixed: Flood alerts with the power on (escalation now counts emergencies without an outage; screens use the outage itself for "power is out"), stop-sign depth (adds the sign's mounting height, caps confidence at medium; source in `SOURCES.md`), the resident's own-emergency wording, and the Flood panel closing when the power state changes. Added unit, browser (`e2e/flood.spec.ts`) and live-mode Flood tests. | Team merged PR #1 and approved the fixes. |
| Release audit | Codex (OpenAI) audited the repository and implemented fixes for browser metadata handling, estimates, incident states, sync, database access, UI, documentation and regression tests at the team’s request. | Team requested the changes and authorized pushing them. |
| Dec 18, 2026 (night) | Claude tested the release audit (PR #2) and fixed: neighbor opt-in / verification overwriting each other (new `set_member_verified` server function; phones upload only their own profile fields), a rare live-mode crash from incomplete realtime records, outdated live tests. Removed the audit's trade-offs: readable join codes + invite link + share button, neighbor opt-in at join, leave-by in live mode with captain-added places (migration `20261219010000_live_fixes.sql`). Documented why the offline map can't return (OpenStreetMap tile policy). | Team asked for the trade-offs to be removed and the bugs fixed. |

## Tools used

- Claude (Anthropic): spec drafting and review, code generation, source lookup.
- Freebuff (Buffy coding agent): Flood feature (Dec 18, 2026).
- Libraries and build tools: React, Vite, TypeScript, Tailwind CSS, vite-plugin-pwa (Workbox), Dexie, dexie-react-hooks, Leaflet, react-leaflet, supabase-js, Vitest, fake-indexeddb, Playwright, axe-core.
- Supabase CLI (local development stack in Docker).
- Services: OpenStreetMap tiles, National Weather Service API, Supabase (live mode only).
