// DEMO ONLY. Runs on one device with no backend: seeding, the resident
// autopilot, and the buttons in the demo control panel.

import { getSpeed, jumpTo, now, resetDemoClock, setSpeed, startDemoClock } from '../lib/clock'
import { checkInSnapshot } from '../lib/escalation'
import { MIN } from '../lib/config'
import type { EventRow, GroupData } from '../lib/types'
import { stamp } from '../db/repo'
import { deleteDemoDb, getDb } from '../db/schema'
import { loadSeed } from '../db/loadSeed'
import { DEMO_IDS, demoStartTime, idFor } from '../db/seed'
import { autopilotCheckIns } from './autopilot'
import { loadGroupData } from '../state/loadGroupData'

const CLOCK_KEY = 'porchlight-demo-clock'

/** Households silenced by "Simulate area network outage" (5 of the 8 check-in households). */
export const AREA_OUTAGE_KEYS = ['walt', 'frank', 'carol', 'gene', 'bev']

export async function ensureDemoSeeded(): Promise<void> {
  const db = getDb('demo')
  const seeded = await db.meta.get('seeded_at')
  const start = demoStartTime()
  if (!seeded) {
    await loadSeed(db, start)
    startDemoClock(CLOCK_KEY, start)
    resetDemoClock(start)
  } else {
    startDemoClock(CLOCK_KEY, seeded.value as number)
  }
}

export async function resetDemo(): Promise<void> {
  await deleteDemoDb()
  try {
    localStorage.removeItem(CLOCK_KEY)
  } catch {
    // ignore
  }
  const start = demoStartTime()
  await loadSeed(getDb('demo'), start)
  startDemoClock(CLOCK_KEY, start)
  resetDemoClock(start)
}

/** Called about once a second in demo mode: simulated residents check in. */
export async function demoTick(): Promise<void> {
  const db = getDb('demo')
  const data = await loadGroupData(db, DEMO_IDS.group)
  if (!data) return
  const planned = autopilotCheckIns(data, now(), new Set([DEMO_IDS.waltHousehold]))
  if (planned.length === 0) return
  await db.events.bulkAdd(planned.map((p) => ({ ...stamp<EventRow>(p, p.at), sync_status: 'synced' as const })))
}

async function data(): Promise<GroupData | null> {
  return loadGroupData(getDb('demo'), DEMO_IDS.group)
}

function activeOutage(d: GroupData, householdId: string): boolean {
  const events = d.events.filter((e) => e.household_id === householdId)
  return checkInSnapshot({ check_in_interval_min: null }, events, null, now()).inOutage
}

export async function simulateOutage(): Promise<void> {
  const d = await data()
  if (!d) return
  const t = now()
  const rows = d.households
    .filter((h) => !activeOutage(d, h.id))
    .map((h) =>
      stamp<EventRow>(
        { group_id: d.group.id, household_id: h.id, actor_member_id: DEMO_IDS.denise, type: 'outage_start', at: t, note: 'Ice storm (simulated)' },
        t,
      ),
    )
  await getDb('demo').events.bulkAdd(rows.map((r) => ({ ...r, sync_status: 'synced' as const })))
}

export async function restorePower(): Promise<void> {
  const d = await data()
  if (!d) return
  const t = now()
  const rows = d.households
    .filter((h) => activeOutage(d, h.id))
    .map((h) =>
      stamp<EventRow>({ group_id: d.group.id, household_id: h.id, actor_member_id: DEMO_IDS.denise, type: 'outage_end', at: t, note: '' }, t),
    )
  await getDb('demo').events.bulkAdd(rows.map((r) => ({ ...r, sync_status: 'synced' as const })))
  await setSilent([...AREA_OUTAGE_KEYS], false)
}

/** "Skip Walt's check-in": jump the clock to 1 minute past his next deadline. */
export async function skipWaltCheckIn(): Promise<string | null> {
  const d = await data()
  if (!d) return null
  const walt = d.households.find((h) => h.id === DEMO_IDS.waltHousehold)!
  const snap = checkInSnapshot(walt, d.events.filter((e) => e.household_id === walt.id), now(), now())
  if (!snap.inOutage || snap.deadline == null) return 'Start an outage first.'
  if (snap.overdue) return 'Walt is already overdue.'
  jumpTo(snap.deadline + 1 * MIN)
  await demoTick()
  return null
}

export async function setSilent(keys: string[], silent: boolean): Promise<void> {
  const db = getDb('demo')
  const t = now()
  for (const key of keys) {
    const hid = idFor(`household:${key}`)
    const hb = await db.device_heartbeats.where('household_id').equals(hid).first()
    if (!hb) continue
    await db.device_heartbeats.update(hb.id, {
      silent_since: silent ? t : null,
      last_seen_at: silent ? t : hb.last_seen_at,
      updated_at: t,
    })
  }
}

export async function isSilent(key: string): Promise<boolean> {
  const hb = await getDb('demo').device_heartbeats.where('household_id').equals(idFor(`household:${key}`)).first()
  return hb?.silent_since != null
}

export { getSpeed, setSpeed }
