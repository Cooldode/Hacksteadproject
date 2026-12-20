# Sources

Every safety or medical statement in the UI should trace to one of these. "Checked" means someone opened or searched the page on the date shown. **Re-check before you submit**: pages change.

## Statements shown in the app

| Where in the app | Statement | Source | Checked |
|---|---|---|---|
| Board, generator offers (`GENERATOR_TIP`) | Run generators outside only, more than 20 feet from windows, doors, and vents; never in a home or garage even with doors open; use a battery-powered CO alarm | CDC, Carbon Monoxide Poisoning Basics: https://www.cdc.gov/carbon-monoxide/ | Rechecked against the CDC page during the release audit |
| Setup checklist, CO alarm | Battery-powered/backup CO detectors | Same CDC page | Dec 11, 2026 |
| Cylinder helper | `minutes = (psi - 200) x factor / L/min`; factors D 0.16, E 0.28, G 2.41, M 1.56, H/K 3.14; 200 psi safe residual | EMS training references: ProTrainings "How long does an oxygen cylinder last?" (https://www.protrainings.uk/courses/first-responder-fros/annual-refresher/videos/how-long-does-an-oxygen-cylinder-last), Skyscape "Cylinder Flow Duration" calculator, Texas A&M EMS "Oxygen Duration" PDF (https://ems.tamu.edu/wp-content/uploads/2023/03/APP-00-Oxygen-Duration.pdf). **Note:** the TAMU sheet lists H/K as 3.15. **TODO for the team:** replace with a clinical or respiratory-therapy source (e.g. an RT textbook or AARC material) as the spec requires. | Dec 11, 2026 |
| Setup checklist, Emergency SOS | iPhone and Android can call 911 from the side/power button | Apple: https://support.apple.com/102262 · Google: https://support.google.com/android/answer/9319337 | Apple link from spec v2, not re-checked. Google checked Dec 11, 2026 |
| Setup checklist, Medical ID | iPhone Medical ID; "Share During Emergency Call" sends it to emergency services when you call or text (U.S.) | Apple: https://support.apple.com/105072 | Dec 11, 2026 |
| Setup checklist, Android emergency info | Medical info and emergency contacts on the lock screen | Google: https://support.google.com/android/answer/9319337 (and Pixel: https://support.google.com/pixelphone/answer/7055029) | Dec 11, 2026 |
| Setup checklist, Smart911 | Call takers see the profile when you call, at participating centers | https://www.smart911.com/ (explainer used in spec: https://seattle.gov/care/9-1-1-communications-center/create-smart911-profile) | smart911.com **not checked** |
| Setup checklist, utility | Michigan Medical Certification Form protects against shutoffs; it does not promise faster restoration | Michigan PSC critical care sheet: https://www.michigan.gov/documents/mpsc/Critical_Care_2018_Final_628072_7.pdf · Consumers Energy Critical Care Program (shutoff protection): https://www.consumersenergy.com/residential/account-and-billing/billing-and-payment/payment-assistance-2 · Example of "no guaranteed priority restoration": https://www.psegliny.com/outages/stormprepandrestoration/criticalcareprogram | Dec 11, 2026 (PSEG link from spec) |
| Setup checklist, outage plan | Talk to your medical provider about a power-outage plan for devices and refrigerated medicine | Ready.gov: https://www.ready.gov/power-outages | Dec 11, 2026 |
| Setup checklist, charge backups | Charge phones, battery-powered devices, and backup power when a storm is coming | CDC: https://blogs.cdc.gov/publichealthmatters/2022/10/power-prep | Dec 11, 2026 |
| Prep banner (demo) | SAMPLE winter storm alert | Claude-generated fixture based on the team’s specification, in NWS API format. **Not a real alert.** Live mode uses https://api.weather.gov/alerts/active?point=LAT,LON (docs: https://www.weather.gov/documentation/services-web-api) | n/a |
| Prep banner text | "Storm expected. Charge backups, check cylinder levels, confirm your plan." | Product copy based on the Ready.gov and CDC pages above | n/a |
| Flood guidance (`FloodSituation.tsx`) | Move to higher ground now; do not walk or drive through floodwater ("Turn Around, Don't Drown"); stay away from downed power lines and electrical wires; stay on the line with 911 | Ready.gov floods: https://www.ready.gov/floods · NWS Turn Around Don't Drown: https://www.weather.gov/safety/flood-turn-around-dont-drown · CDC floods safety: https://www.cdc.gov/floods/safety/ | Not re-checked (added Dec 18, 2026) |
| Flood depth card | "Do not drive or walk through floodwater. This estimate may be wrong." and "Unable to estimate" when no usable reference object or confidence is low | Product safety copy (rough, advisory estimate only) | n/a |
| Flood reference-object sizes (`src/flood/referenceObjects.ts`) | Approximate ranges for car tire diameter, stop-sign face, adult height, and curb height | Product estimates only; these are approximate typical ranges, not official standards | n/a |
| Flood guidance, burst pipe (`src/features/flood/FloodSituation.tsx`) | If a pipe bursts, turn off the water at the main shut-off valve | American Red Cross frozen-pipe tips (reproduced by Outagamie County, WI: https://www.outagamie.gov/files/assets/county/v/1/hhs-ph/documents/preventing-and-thawing-frozen-pipes.pdf) · City of Bellevue, WA: https://bellevuewa.gov/es/node/70491 · City of Hillsboro, OR: https://www.hillsboro-oregon.gov/home/showpublisheddocument/18120/638052510508000000 | Dec 20, 2026 |
| Stop-sign mounting height (`src/flood/referenceObjects.ts`) | Bottom of a roadside sign at least 5 ft (152 cm) above the road in rural areas, 7 ft (213 cm) where there are sidewalks or parking; we use 152 to 229 cm (up to 7.5 ft). Added to every stop-sign depth. | MUTCD Section 2A.18 (as adopted by states, e.g. https://regulations.justia.com/states/delaware/title-2/2000/2400/2402/part-2/chapter-2a/section-2a-18) · FHWA maintenance guide: https://highways.dot.gov/safety/local-rural/guide-street-and-highway-maintenance-personnel/iii-repair-and-replacement-small · TxDOT (7 to 7.5 ft): https://onlinemanuals.txdot.gov/TxDOTOnlineManuals/TxDOTManuals/smk/determining_location.htm | Dec 18, 2026 |

## Problem statement (pitch and Devpost)

From spec v2, Section 4 (verified by the team before Dec 11):
- Michigan governor's emergency declaration, March 2025 ice storm: https://content.govdelivery.com/accounts/MIEOG/bulletins/3d99ea0
- One-year retrospective: https://www.clickondetroit.com/news/local/2026/03/27/1-year-since-northern-michigan-ice-storm-where-things-stand
- HHS emPOWER (3M+ Medicare beneficiaries rely on electricity-dependent equipment; de-identified counts for planners): https://empowerprogram.hhs.gov/faqs.html
- FCC text-to-911: https://www.fcc.gov/node/23971
- Bluetooth mesh chat apps (Bridgefy): https://apps.apple.com/gb/app/bridgefy/id975776347

## Existing tool that overlaps (be ready for this question)

- Google Personal Safety app, **Safety check**: alerts your emergency contacts if you don't respond to a check-in. Described in AT&T's device tutorial (https://www.att.com/device-support/article/wireless/KM1412193/Google/GoogleGD1YQ). **Verify on Google's own support pages** before citing it. Porchlight's differences: device-runtime countdown and leave-by, neighbor escalation to verified neighbors, captain dashboard, and area-outage handling.

## Data and services

- Map tiles: OpenStreetMap (attribution shown on the map). Tile usage policy: https://operations.osmfoundation.org/policies/tiles/. The policy doesn't permit offline use of tile.openstreetmap.org (checked Dec 18, 2026), so the app keeps only normal browser HTTP caching. Offline screens use the priority list.
- All people, addresses, and phone numbers in the demo are fictional. Phone numbers use the 555-01xx range reserved for fiction.

- Icons were generated for the reference prototype with Claude assistance. The stop-sign image used by the browser tests is synthetic and carries deliberately injected test metadata.
- React Leaflet and its core library use Hippocratic License 2.1. The production build includes installed licenses and copyright notices at /third-party-notices.txt.
