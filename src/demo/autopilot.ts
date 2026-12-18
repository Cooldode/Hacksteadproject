// DEMO ONLY. Simulated residents who check in on time.
//
// Without this, every check-in household in the fictional neighborhood would go
// overdue at the same moment and the demo would be a wall of red. Walt is never
// auto-checked-in (he's the story), and neither is any household whose simulated
// phone has been "silenced".
//
// This is the only code in the app that acts on a schedule, and it lives in
// src/demo/, not src/lib/. The real escalation logic never needs a timer.

import { checkInSnapshot } from '../lib/escalation'
import { MIN } from '../lib/config'
import type { EventRow, GroupData } from '../lib/types'

/** Each simulated resident taps "I'm OK" 5-15 minutes before their deadline. */
export function jitterMin(householdId: string): number {
  let h = 0
  for (let i = 0; i < householdId.length; i++) h = (h * 31 + householdId.charCodeAt(i)) >>> 0
  return 5 + (h % 11)
}

export type PlannedEvent = Pick<EventRow, 'group_id' | 'household_id' | 'actor_member_id' | 'type' | 'at' | 'note'>

/**
 * Check-ins the simulated residents would have made up to `now`. Catches up
 * if the clock jumped forward, one interval at a time.
 */
export function autopilotCheckIns(data: GroupData, now: number, excludeHouseholdIds: Set<string>): PlannedEvent[] {
  const planned: PlannedEvent[] = []
  const silenced = new Set(data.heartbeats.filter((h) => h.silent_since != null).map((h) => h.household_id))
  for (const h of data.households) {
    if (h.check_in_interval_min == null) continue
    if (excludeHouseholdIds.has(h.id) || silenced.has(h.id)) continue
    const events = data.events.filter((e) => e.household_id === h.id)
    for (let guard = 0; guard < 100; guard++) {
      const snap = checkInSnapshot(h, events, now, now)
      if (!snap.inOutage || snap.deadline == null || snap.episodeStart == null) break
      // Don't auto-check-in over an active help request or an open case.
      if (snap.episodeEvents.some((e) => e.type === 'need_help' || e.type === 'neighbor_accept')) break
      const at = Math.max(snap.deadline - jitterMin(h.id) * MIN, snap.episodeStart + 1)
      if (at > now) break
      const ev: PlannedEvent = {
        group_id: h.group_id,
        household_id: h.id,
        actor_member_id: h.resident_member_id,
        type: 'check_in_ok',
        at,
        note: 'simulated resident',
      }
      planned.push(ev)
      events.push({ ...ev, id: `planned-${guard}`, created_at: at, updated_at: at })
    }
  }
  return planned
}
