// End-to-end story tests on the pure logic + seed data (no browser, no database).
// These mirror the hand acceptance tests in SPEC.md Section 15.

import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, HOUR, MIN } from '../lib/config'
import { buildGroupModel, demoLastSeen } from '../lib/householdModel'
import { wellnessFor } from '../lib/wellness'
import type { EventRow, EventType, GroupData } from '../lib/types'
import { buildSeed, DEMO_IDS, idFor } from '../db/seed'
import { autopilotCheckIns } from './autopilot'

const START = new Date(2026, 11, 14, 13, 30).getTime()
const T = START + 5 * MIN // outage begins

function world() {
  const s = buildSeed(START)
  const data: GroupData = {
    group: s.group,
    households: s.households,
    sources: s.sources,
    contacts: s.contacts,
    members: s.members,
    events: [],
    posts: s.posts,
    places: s.places,
    heartbeats: s.heartbeats,
  }
  let n = 0
  const add = (type: EventType, householdId: string, actor: string | null, at: number) => {
    const e: EventRow = { id: `e${++n}`, created_at: at, updated_at: at, group_id: s.group.id, household_id: householdId, actor_member_id: actor, type, at, note: '' }
    data.events.push(e)
  }
  const tick = (now: number) => {
    for (const p of autopilotCheckIns(data, now, new Set([DEMO_IDS.waltHousehold]))) {
      data.events.push({ ...p, id: `e${++n}`, created_at: p.at, updated_at: p.at })
    }
    return buildGroupModel(data, now, DEFAULT_CONFIG, demoLastSeen)
  }
  const outageForAll = (at: number) => data.households.forEach((h) => add('outage_start', h.id, DEMO_IDS.denise, at))
  const silence = (keys: string[], at: number) => {
    for (const k of keys) {
      const hb = data.heartbeats.find((h) => h.household_id === idFor(`household:${k}`))!
      hb.silent_since = at
    }
  }
  const member = (key: string) => data.members.find((m) => m.id === idFor(`member:${key}`))!
  return { s, data, add, tick, outageForAll, silence, member }
}

const W = DEMO_IDS.waltHousehold

describe('seed data', () => {
  it('is deterministic', () => {
    expect(buildSeed(START)).toEqual(buildSeed(START))
  })

  it('has a full neighborhood: 16 households, posts, sample places', () => {
    const { s } = world()
    expect(s.households).toHaveLength(16)
    expect(s.posts.length).toBeGreaterThanOrEqual(4)
    expect(s.places.every((p) => p.is_sample)).toBe(true)
  })

  it('never puts exact coordinates in public tables', () => {
    const { s } = world()
    const decimals = (x: number) => (x.toString().split('.')[1] ?? '').length
    for (const h of s.households) {
      expect(decimals(h.coarse_lat)).toBeLessThanOrEqual(3)
      expect(decimals(h.coarse_lng)).toBeLessThanOrEqual(3)
    }
    for (const p of s.posts) expect(decimals(p.coarse_lat)).toBeLessThanOrEqual(3)
    for (const m of s.members) if (m.coarse_lat != null) expect(decimals(m.coarse_lat)).toBeLessThanOrEqual(3)
    // ...and the exact location lives only in household_private.
    expect(s.privates.every((p) => decimals(p.exact_lat) > 3)).toBe(true)
    expect(Object.keys(s.households[0])).not.toContain('exact_lat')
  })

  it('gives Walt 6h16m of oxygen (3h POC + 1h52m + 1h24m)', () => {
    const { data } = world()
    const m = buildGroupModel(data, START, DEFAULT_CONFIG, demoLastSeen).byId.get(W)!
    expect(m.needs[0].totalHours * 60).toBeCloseTo(376, 6)
  })

  it('puts Jordan within the 800 m wellness radius of Walt', () => {
    const { data, member } = world()
    const walt = data.households.find((h) => h.id === W)!
    const j = member('jordan')
    const dLat = (j.coarse_lat! - walt.coarse_lat) * 111
    expect(Math.abs(dLat)).toBeLessThan(0.8)
  })
})

describe('acceptance test 2 + 3: Walt -> Maria -> Jordan -> resolved', () => {
  it('runs the whole story', () => {
    const w = world()
    w.outageForAll(T)

    let g = w.tick(T + 30 * MIN)
    expect(g.byId.get(W)!.esc.state).toBe('OK')
    expect(g.counters.inOutage).toBe(16)

    // Skip Walt's check-in: jump past his 2h deadline. Everyone else checks in on time.
    g = w.tick(T + 2 * HOUR + 1 * MIN)
    expect(g.byId.get(W)!.esc.state).toBe('CHECK_IN_MISSED')
    // Captain: Walt is at the top, with reasons.
    expect(g.households[0].household.id).toBe(W)
    expect(g.households[0].priorityReasons.join(' · ')).toMatch(/No check-in for 2h 1m/)
    expect(g.households[0].priorityReasons.join(' · ')).toMatch(/Oxygen ~4h 15m left/)
    expect(g.households.slice(1).every((m) => m.esc.state === 'OK' || m.esc.state === 'NO_OUTAGE')).toBe(true)

    // Caregiver timeout passes with no ack -> neighbors.
    g = w.tick(T + 2 * HOUR + 16 * MIN)
    expect(g.byId.get(W)!.esc.state).toBe('NEIGHBORS_NOTIFIED')
    const jordanView = wellnessFor(w.member('jordan'), g, DEFAULT_CONFIG)
    expect(jordanView.open.map((o) => o.model.household.id)).toContain(W)
    // Unverified Paula and opted-out Sam get nothing.
    expect(wellnessFor(w.member('paula'), g, DEFAULT_CONFIG).blockers[0]).toMatch(/verified/)
    expect(wellnessFor(w.member('sam'), g, DEFAULT_CONFIG).open).toHaveLength(0)

    // Jordan accepts -> en route; it disappears from other neighbors' open lists.
    w.add('neighbor_accept', W, DEMO_IDS.jordan, T + 2 * HOUR + 18 * MIN)
    g = w.tick(T + 2 * HOUR + 19 * MIN)
    expect(g.byId.get(W)!.esc.state).toBe('NEIGHBOR_EN_ROUTE')
    expect(wellnessFor(w.member('jordan'), g, DEFAULT_CONFIG).mine.map((m) => m.household.id)).toContain(W)
    expect(wellnessFor(w.member('ahmed'), g, DEFAULT_CONFIG).open.map((o) => o.model.household.id)).not.toContain(W)

    // Jordan: "Checked - OK". Maria and Denise see OK; next check-in in 2h.
    const okAt = T + 2 * HOUR + 30 * MIN
    w.add('result_ok', W, DEMO_IDS.jordan, okAt)
    g = w.tick(okAt + 1 * MIN)
    const walt = g.byId.get(W)!
    expect(walt.esc.state).toBe('OK')
    expect(walt.esc.reasons[0]).toMatch(/Checked by Jordan/)
    expect(walt.esc.deadline).toBe(okAt + 2 * HOUR)
  })
})

describe('acceptance test 4c: Walt\'s phone goes silent', () => {
  it('shows Unreachable (not "missed check-in") once his check-in is due', () => {
    const w = world()
    w.outageForAll(T)
    w.silence(['walt'], T + 10 * MIN)
    let g = w.tick(T + 60 * MIN)
    expect(g.byId.get(W)!.esc.state).toBe('OK')
    expect(g.byId.get(W)!.esc.staleDevice).toBe(true)
    g = w.tick(T + 2 * HOUR + 1 * MIN)
    expect(g.byId.get(W)!.esc.state).toBe('UNREACHABLE')
    expect(g.byId.get(W)!.esc.reasons.join(' ')).toMatch(/Phone unreachable/)
  })
})

describe('acceptance test 4d: area network outage', () => {
  it('shows one banner state and sends no flood of wellness requests', () => {
    const w = world()
    w.outageForAll(T)
    w.silence(['walt', 'frank', 'carol', 'gene', 'bev'], T + 10 * MIN)
    for (const minutes of [121, 140, 200, 260]) {
      const g = w.tick(T + minutes * MIN)
      expect(g.stats.areaOutage).toBe(true)
      expect(g.byId.get(W)!.esc.state).toBe('UNREACHABLE_AREA_OUTAGE')
      expect(wellnessFor(w.member('jordan'), g, DEFAULT_CONFIG).open).toHaveLength(0)
      expect(wellnessFor(w.member('ahmed'), g, DEFAULT_CONFIG).open).toHaveLength(0)
    }
  })
})

describe('captain priority', () => {
  it('before the outage, the lowest-backup person who lives alone with a life-critical device is first', () => {
    const { data } = world()
    const g = buildGroupModel(data, START, DEFAULT_CONFIG, demoLastSeen)
    expect(g.households[0].household.resident_name).toBe('Frank D.')
    expect(g.households[1].household.resident_name).toBe('Walt H.')
  })
})
