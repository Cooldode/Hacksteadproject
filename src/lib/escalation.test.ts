import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, HOUR, MIN } from './config'
import { checkInSnapshot, computeGroupStats, deriveEscalation, type GroupStats } from './escalation'
import { ev } from './testFactories'
import type { EventRow } from './types'

const T0 = Date.UTC(2026, 11, 14, 18, 0)
const DEADLINE = T0 + 2 * HOUR
const NO_AREA: GroupStats = { enrolledInOutage: 8, silentOverdue: 0, areaOutage: false }
const AREA: GroupStats = { enrolledInOutage: 8, silentOverdue: 5, areaOutage: true }
const household = { id: 'h', check_in_interval_min: 120, caregiver_member_id: 'maria' }
const names = { maria: 'Maria', jordan: 'Jordan', walt: 'Walt' }

function esc(events: EventRow[], now: number, opts: { lastSeenAt?: number | null; stats?: GroupStats; interval?: number | null } = {}) {
  return deriveEscalation({
    household: { ...household, check_in_interval_min: opts.interval === undefined ? 120 : opts.interval },
    events,
    // Default: the phone is online (synced just now).
    lastSeenAt: opts.lastSeenAt === undefined ? now : opts.lastSeenAt,
    groupStats: opts.stats ?? NO_AREA,
    now,
    config: DEFAULT_CONFIG,
    names,
  })
}

const outage = () => [ev('outage_start', T0, 'maria')]

describe('deriveEscalation: the basic story', () => {
  it('no outage -> NO_OUTAGE', () => {
    expect(esc([], T0).state).toBe('NO_OUTAGE')
  })

  it('outage, before the first deadline -> OK', () => {
    const r = esc(outage(), T0 + 1 * HOUR)
    expect(r.state).toBe('OK')
    expect(r.deadline).toBe(DEADLINE)
  })

  it('deadline passed, phone online, no tap -> CHECK_IN_MISSED', () => {
    const r = esc(outage(), DEADLINE + 1 * MIN)
    expect(r.state).toBe('CHECK_IN_MISSED')
    expect(r.reasons.join(' ')).toMatch(/Phone is online/)
  })

  it('caregiver does not respond within 15 min -> NEIGHBORS_NOTIFIED', () => {
    expect(esc(outage(), DEADLINE + 15 * MIN).state).toBe('CHECK_IN_MISSED')
    expect(esc(outage(), DEADLINE + 16 * MIN).state).toBe('NEIGHBORS_NOTIFIED')
  })

  it('caregiver ack -> CAREGIVER_HANDLING, then re-escalates when the ack expires', () => {
    const events = [...outage(), ev('caregiver_ack', DEADLINE + 5 * MIN, 'maria')]
    expect(esc(events, DEADLINE + 30 * MIN).state).toBe('CAREGIVER_HANDLING')
    const later = esc(events, DEADLINE + 5 * MIN + 61 * MIN)
    expect(later.state).toBe('NEIGHBORS_NOTIFIED')
    expect(later.reasons[0]).toMatch(/expired/)
  })

  it('neighbor accepts -> NEIGHBOR_EN_ROUTE, result OK -> back to OK with a new deadline', () => {
    const accepted = [...outage(), ev('neighbor_accept', DEADLINE + 20 * MIN, 'jordan')]
    const r1 = esc(accepted, DEADLINE + 25 * MIN)
    expect(r1.state).toBe('NEIGHBOR_EN_ROUTE')
    expect(r1.acceptedBy).toBe('jordan')

    const okAt = DEADLINE + 40 * MIN
    const resolved = [...accepted, ev('result_ok', okAt, 'jordan')]
    const r2 = esc(resolved, okAt + 1 * MIN)
    expect(r2.state).toBe('OK')
    expect(r2.deadline).toBe(okAt + 2 * HOUR)
    expect(r2.reasons[0]).toMatch(/Checked by Jordan/)
  })
})

describe('deriveEscalation: v2 bugs that are fixed', () => {
  it('a neighbor "Checked - OK" does not stick forever: the next missed check-in escalates again', () => {
    const okAt = DEADLINE + 40 * MIN
    const events = [...outage(), ev('neighbor_accept', DEADLINE + 20 * MIN, 'jordan'), ev('result_ok', okAt, 'jordan')]
    expect(esc(events, okAt + 2 * HOUR + 1 * MIN).state).toBe('CHECK_IN_MISSED')
    expect(esc(events, okAt + 2 * HOUR + 16 * MIN).state).toBe('NEIGHBORS_NOTIFIED')
  })

  it('a caregiver ack does NOT cancel "I need help"', () => {
    const events = [...outage(), ev('need_help', T0 + 30 * MIN, 'walt'), ev('caregiver_ack', T0 + 32 * MIN, 'maria')]
    const r = esc(events, T0 + 35 * MIN)
    expect(r.state).toBe('NEIGHBORS_NOTIFIED')
    expect(r.helpRequestedBy).toBe('resident')
  })

  it('a newer "I\'m OK" clears an accepted wellness check (new episode)', () => {
    const events = [...outage(), ev('neighbor_accept', DEADLINE + 20 * MIN, 'jordan'), ev('check_in_ok', DEADLINE + 25 * MIN, 'walt')]
    expect(esc(events, DEADLINE + 26 * MIN).state).toBe('OK')
  })

  it('no check-in since the outage started: the deadline counts from the outage start', () => {
    const r = esc(outage(), T0 + 1 * MIN)
    expect(r.deadline).toBe(T0 + 2 * HOUR)
  })
})

describe('deriveEscalation: unreachable and area outage', () => {
  it('a silent phone is only information until the check-in is due', () => {
    const silentSince = T0 + 10 * MIN
    const before = esc(outage(), T0 + 50 * MIN, { lastSeenAt: silentSince })
    expect(before.state).toBe('OK')
    expect(before.staleDevice).toBe(true)
    expect(before.reasons.join(' ')).toMatch(/last synced 40m ago/)
  })

  it('silent phone + overdue -> UNREACHABLE, then neighbors after the caregiver timeout', () => {
    const silentSince = T0 + 10 * MIN
    const r = esc(outage(), DEADLINE + 1 * MIN, { lastSeenAt: silentSince })
    expect(r.state).toBe('UNREACHABLE')
    expect(r.reasons.join(' ')).toMatch(/Phone unreachable, last synced/)
    // With an earlier check-in, the last known status is shown too.
    const withCheckIn = [...outage(), ev('check_in_ok', T0 + 5 * MIN, 'walt')]
    const r2 = esc(withCheckIn, T0 + 5 * MIN + 2 * HOUR + 1 * MIN, { lastSeenAt: silentSince })
    expect(r2.state).toBe('UNREACHABLE')
    expect(r2.reasons.join(' ')).toMatch(/Last known: OK at/)
    expect(esc(outage(), DEADLINE + 16 * MIN, { lastSeenAt: silentSince }).state).toBe('NEIGHBORS_NOTIFIED')
  })

  it('a phone that synced AFTER the deadline is "online", not unreachable', () => {
    const r = esc(outage(), DEADLINE + 5 * MIN, { lastSeenAt: DEADLINE + 2 * MIN })
    expect(r.state).toBe('CHECK_IN_MISSED')
  })

  it('area outage: silent households get one banner state and no neighbor requests', () => {
    const r = esc(outage(), DEADLINE + 60 * MIN, { lastSeenAt: T0, stats: AREA })
    expect(r.state).toBe('UNREACHABLE_AREA_OUTAGE')
    expect(r.reasons[0]).toMatch(/5 of 8/)
  })

  it('area outage does NOT suppress a household whose phone is online', () => {
    expect(esc(outage(), DEADLINE + 60 * MIN, { stats: AREA }).state).toBe('NEIGHBORS_NOTIFIED')
  })

  it('area outage does NOT suppress an explicit "I need help"', () => {
    const events = [...outage(), ev('need_help', T0 + 30 * MIN, 'walt')]
    expect(esc(events, DEADLINE + 60 * MIN, { lastSeenAt: T0 + 30 * MIN, stats: AREA }).state).toBe('NEIGHBORS_NOTIFIED')
  })
})

describe('deriveEscalation: results and cases', () => {
  it('"Emergency - calling 911" persists through the resident\'s own "I\'m OK"', () => {
    const events = [
      ...outage(),
      ev('neighbor_accept', DEADLINE + 20 * MIN, 'jordan'),
      ev('result_emergency_911', DEADLINE + 30 * MIN, 'jordan'),
      ev('check_in_ok', DEADLINE + 35 * MIN, 'walt'),
    ]
    expect(esc(events, DEADLINE + 36 * MIN).state).toBe('EMERGENCY_911')
    const closed = [...events, ev('case_closed', DEADLINE + 50 * MIN, 'maria')]
    expect(esc(closed, DEADLINE + 51 * MIN).state).toBe('OK')
  })

  it('"Needs supplies" shows until closed, but never hides a later missed check-in', () => {
    const at = DEADLINE + 30 * MIN
    const events = [...outage(), ev('neighbor_accept', DEADLINE + 20 * MIN, 'jordan'), ev('result_needs_supplies', at, 'jordan', 'Needs a charged battery')]
    const r1 = esc(events, at + 10 * MIN)
    expect(r1.state).toBe('NEEDS_SUPPLIES')
    expect(r1.reasons.join(' ')).toMatch(/charged battery/)
    const r2 = esc(events, at + 2 * HOUR + 5 * MIN)
    expect(r2.state).toBe('CHECK_IN_MISSED')
    expect(r2.reasons.join(' ')).toMatch(/Open request/)
  })

  it('caregiver can ask a neighbor directly (need_help by the caregiver)', () => {
    const events = [...outage(), ev('need_help', DEADLINE + 3 * MIN, 'maria')]
    const r = esc(events, DEADLINE + 4 * MIN)
    expect(r.state).toBe('NEIGHBORS_NOTIFIED')
    expect(r.helpRequestedBy).toBe('caregiver')
  })

  it('outage_end returns to NO_OUTAGE and a new outage starts fresh', () => {
    const events = [...outage(), ev('need_help', T0 + 30 * MIN, 'walt'), ev('outage_end', T0 + 3 * HOUR, 'maria')]
    expect(esc(events, T0 + 3 * HOUR + 1 * MIN).state).toBe('NO_OUTAGE')
    const again = [...events, ev('outage_start', T0 + 5 * HOUR, 'maria')]
    const r = esc(again, T0 + 5 * HOUR + 10 * MIN)
    expect(r.state).toBe('OK')
    expect(r.deadline).toBe(T0 + 7 * HOUR)
  })

  it('ignores events stamped in the future', () => {
    const events = [...outage(), ev('check_in_ok', DEADLINE + 10 * MIN, 'walt')]
    expect(esc(events, DEADLINE + 1 * MIN).state).toBe('CHECK_IN_MISSED')
  })

  it('households without check-ins stay OK but "I need help" still escalates', () => {
    expect(esc(outage(), T0 + 10 * HOUR, { interval: null }).state).toBe('OK')
    const events = [...outage(), ev('need_help', T0 + 1 * HOUR, 'walt')]
    expect(esc(events, T0 + 1 * HOUR + 1 * MIN, { interval: null }).state).toBe('NEIGHBORS_NOTIFIED')
  })
})

describe('computeGroupStats', () => {
  const snap = (overdue: boolean, silent: boolean) => {
    const s = checkInSnapshot({ check_in_interval_min: 120 }, outage(), silent ? T0 : DEADLINE + 61 * MIN, overdue ? DEADLINE + 60 * MIN : T0 + 10 * MIN)
    return s
  }

  it('flags an area outage at >= 40% silent-and-overdue with at least 3 households', () => {
    const snaps = [snap(true, true), snap(true, true), snap(true, true), snap(false, false), snap(false, false)]
    const stats = computeGroupStats(snaps, DEFAULT_CONFIG)
    expect(stats.silentOverdue).toBe(3)
    expect(stats.areaOutage).toBe(true)
  })

  it('does not call 1 of 2 an area outage', () => {
    const stats = computeGroupStats([snap(true, true), snap(false, false)], DEFAULT_CONFIG)
    expect(stats.areaOutage).toBe(false)
  })

  it('closed apps that checked in on time do not count as silent', () => {
    // Phone last synced at its check-in, deadline not reached yet: not overdue, so not silent.
    const stats = computeGroupStats([snap(false, true), snap(false, true), snap(false, true)], DEFAULT_CONFIG)
    expect(stats.silentOverdue).toBe(0)
    expect(stats.areaOutage).toBe(false)
  })
})

describe('deriveEscalation: emergencies without a power outage (Flood button)', () => {
  const flood = (at: number) => ev('result_emergency_911', at, 'walt')

  it('an emergency reported with the power on alerts, without pretending the power is out', () => {
    const r = esc([flood(T0)], T0 + 5 * MIN)
    expect(r.state).toBe('EMERGENCY_911')
    expect(r.outageStartedAt).toBeNull()
    expect(r.emergencyBy).toBe('walt')
    expect(r.reasons[0]).toMatch(/^Walt reported an emergency/)
  })

  it('stays open until the case is closed', () => {
    expect(esc([flood(T0)], T0 + 6 * HOUR).state).toBe('EMERGENCY_911')
    expect(esc([flood(T0), ev('case_closed', T0 + 1 * HOUR, 'maria')], T0 + 2 * HOUR).state).toBe('NO_OUTAGE')
  })

  it('carries into an outage that starts later', () => {
    const events = [flood(T0), ev('outage_start', T0 + 10 * MIN, 'maria')]
    const r = esc(events, T0 + 20 * MIN)
    expect(r.state).toBe('EMERGENCY_911')
    expect(r.outageStartedAt).toBe(T0 + 10 * MIN)
  })

  it('keeps the original outage start when a second device reports the same outage', () => {
    const events = [ev('outage_start', T0, 'maria'), ev('outage_start', T0 + 10 * MIN, 'walt')]
    const result = esc(events, T0 + 20 * MIN)
    expect(result.outageStartedAt).toBe(T0)
  })

  it('an emergency stays open after power returns until the caregiver closes it', () => {
    const events = [
      ev('outage_start', T0, 'maria'),
      ev('result_emergency_911', T0 + 10 * MIN, 'jordan'),
      ev('outage_end', T0 + 1 * HOUR, 'maria'),
    ]
    expect(esc(events, T0 + 2 * HOUR).state).toBe('EMERGENCY_911')
    const again = [...events, ev('outage_start', T0 + 3 * HOUR, 'maria')]
    expect(esc(again, T0 + 3 * HOUR + 5 * MIN).state).toBe('EMERGENCY_911')
    const closed = [...again, ev('case_closed', T0 + 3 * HOUR + 6 * MIN, 'maria')]
    expect(esc(closed, T0 + 3 * HOUR + 7 * MIN).state).toBe('OK')
  })

  it('names the neighbor who reported it', () => {
    const r = esc([...outage(), ev('result_emergency_911', T0 + 10 * MIN, 'jordan')], T0 + 20 * MIN)
    expect(r.emergencyBy).toBe('jordan')
  })
})
