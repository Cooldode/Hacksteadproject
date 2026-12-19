# Hackstead Winterfest submission materials

## Devpost description

**Porchlight — a winter blackout check-in demo**

When an ice storm cuts power, a caregiver may need to answer two questions at once: how long will a relative's backup equipment last, and who nearby can check on them?

Porchlight is a prototype for U.S. residents who depend on powered medical equipment, the people who care for them, and neighborhood volunteers. Its public demo follows a fictional northern Michigan neighborhood. As Walt, a resident with backup oxygen, start an outage and see an estimated runtime. Then switch to his caregiver, a verified neighbor, and the block captain as a missed check-in turns into a wellness check. The neighbor can accept, see the fictional address, and report the result. The captain sees a priority list with reasons.

The demo runs on one device with no signup, and the installed web app can reopen the demo offline after its first visit. The optional Supabase test mode synchronizes records across open app sessions when a connection is available. Emergency actions in the public demo are simulated, and device runtimes are estimates.

**How we built it.** Porchlight uses React, TypeScript, Vite and Tailwind CSS. Dexie saves events in IndexedDB. The escalation logic derives the current situation from those events and the clock. Workbox provides the app-shell cache, and the optional sync configuration uses Supabase. Leaflet, React Leaflet and OpenStreetMap power the map. A fictional National Weather Service–format alert keeps judging repeatable.

**Challenges and what we learned.** An overdue check-in and a phone that stopped syncing look similar from another device. Porchlight shows the last update and identifies a likely area outage when several phones go silent together. [Team: add one concrete lesson you personally learned while designing, merging or testing this behavior.]

**Tools and our work.** Claude helped draft the spec and generated most of the reference frontend, logic, database, tests and docs. Freebuff implemented the Flood reference feature, and Claude reviewed and tested it. Codex audited the reference and implemented release fixes for browser metadata, emergency copy and state, offline sync, access control, documentation and regression tests. Claude then tested the audit on a local Supabase stack and fixed the live-mode issues it exposed (lost neighbor opt-ins, a rare screen crash) and the trade-offs it introduced. Our team chose the problem, designed the scenarios and roles, reviewed the spec, created the repository, provided a test phone, and reviewed and merged the Flood changes. [Team: list the specific code or design you wrote yourselves, if any, and what you tested or changed after this audit.]

- **Live app** [paste public HTTPS link]
- **Source** [paste public GitHub link]
- **Demo video** [paste public or unlisted video link]


## 4:10 demo video outline

Record the deployed demo build in a fresh browser and show the fictional-data label. Time travel is simulated. The feature below that uses real offline browser behavior is identified separately in the outline.

| Time | Show on screen | Talk track |
| --- | --- | --- |
| 0:00–0:20 | Landing page and the fictional sample winter alert. | “When the power goes out, how long can Walt's backup oxygen last, and who can check on him?” Introduce the resident and caregiver audience. |
| 0:20–0:45 | Tap **Try the demo → Demo controls → Simulate outage**. Show Walt's oxygen source and remaining estimate, then the leave-by card if it is visible on the release. | “Walt has one battery and two backup cylinders. These numbers are planning estimates for this scenario.” |
| 0:45–1:25 | At 1× skip Walt's check-in, switch to Maria, then use 60× to pass the wait. Show the caregiver's deadline and the neighbor request state. Pause acceleration after the timeout. | “The demo advances its own clock. Porchlight shows the change in the app as the recorded situation evolves.” |
| 1:25–2:10 | Switch to Denise and show Walt at the top with reasons. Switch to Jordan, show that the exact address is absent, accept, then choose **Checked: OK**. Return to Maria to show the result. | “A nearby verified neighbor can act on the request. Their result is visible to the caregiver.” |
| 2:10–2:55 | Reset. Simulate outage, choose **Walt’s phone goes silent**, skip his check-in, and show **Unreachable**. Reset and repeat with **Simulate area network outage**, then switch to Denise for the aggregate banner. | “A quiet phone is a connectivity signal. Several quiet phones can mean a shared outage. The dashboard prioritizes information it still has.” |
| 2:55–3:25 | Once the service worker is active, turn the browser offline, reload, and show the cached demo and a working local tap. | “These screens and records are local. Cross-device updates wait for connectivity and appear inside the app.” |
| 3:25–4:10 | Show the one-line architecture and attribution, then the public URLs. | Explain stored events plus the clock, a specific verified lesson, the parts the team contributed, Claude/Freebuff usage, and the demo scope. End on the working app link. |


## Final pre-submission checklist

1. Confirm team eligibility and submit by **Dec 20 at 4:00 p.m. CST**. [Official schedule](https://hackstead.devpost.com/details/dates), [rules](https://hackstead.devpost.com/rules).
2. Pin the final submission SHA. Confirm all changes were made within the event window and keep dated provenance for the initial import and PR.
3. Resolve commit-email privacy with the affected contributors, confirm fixture provenance and review tracked history for real personal information or keys before publication.
4. Open the corrected GitHub source link signed out and confirm the README, all files, and third-party notices are viewable.
5. Deploy the root-path HTTPS **demo-only** build, with both Supabase variables absent. Paste the app URL at the top of the README and in Devpost.
6. From a clean clone, use the documented Node version, run `npm ci`, lint, unit tests, SQL checks, build and the two-engine demo suite. Confirm that the WebKit photo privacy test passes on the final release.
7. Open the actual public app on a small phone. Complete Walt → Maria → Denise → Jordan → Maria and check the simulated silence, area outage, reset and offline reload. Use fictional data throughout.
8. Confirm the judge-facing screen describes in-app updates, shows demo-safe 911 controls, and uses medical and flood estimates only as prototype examples.
9. Record and watch the full 3–5 minute video, include target user, working flow, fallback and team/AI attribution, and verify video playback signed out.
10. Finish the team-authorship and learning fields, add all three public links in Devpost, and check the submission preview for links, labels and access before submitting.
