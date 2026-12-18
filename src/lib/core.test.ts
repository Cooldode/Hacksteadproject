import { describe, expect, it } from 'vitest'
import { virtualTime, withJump, withSpeed, type ClockState } from './clock'
import { CYLINDER_FACTORS, cylinderMinutes } from './cylinder'
import { coarsen, haversineKm, mulberry32, randomPointAround, seededUuid } from './geo'
import { computeLeaveBy, travelMinutes } from './leaveBy'
import { colorFor, needStatuses } from './runtime'
import { formatDuration } from './time'
import { HOUR, MIN } from './config'
import { place, src } from './testFactories'

describe('virtual clock', () => {
  const s0: ClockState = { anchorReal: 1_000, anchorVirtual: 50_000, speed: 1 }

  it('runs at 1x by default', () => {
    expect(virtualTime(s0, 1_000 + 5_000)).toBe(55_000)
  })

  it('60x advances one virtual minute per real second', () => {
    const s = withSpeed(s0, 60, 1_000)
    expect(virtualTime(s, 2_000) - virtualTime(s, 1_000)).toBe(60_000)
  })

  it('changing speed never makes time jump', () => {
    const before = virtualTime(s0, 10_000)
    const s = withSpeed(s0, 300, 10_000)
    expect(virtualTime(s, 10_000)).toBe(before)
    const s2 = withSpeed(s, 1, 12_000)
    expect(virtualTime(s2, 12_000)).toBe(virtualTime(s, 12_000))
  })

  it('jumping keeps the speed', () => {
    const s = withJump(withSpeed(s0, 60, 0), 999_000, 5_000)
    expect(s.speed).toBe(60)
    expect(virtualTime(s, 5_000)).toBe(999_000)
  })
})

describe('oxygen cylinder helper (continuous flow), hand-computed cases', () => {
  it('E cylinder, 2000 psi, 2 L/min = (1800 x 0.28) / 2 = 252 min', () => {
    expect(cylinderMinutes('E', 2000, 2)).toBeCloseTo(252, 6)
  })
  it('D cylinder, 1500 psi, 3 L/min = (1300 x 0.16) / 3 = 69.33 min', () => {
    expect(cylinderMinutes('D', 1500, 3)).toBeCloseTo(69.333, 2)
  })
  it('M cylinder, 2200 psi, 4 L/min = (2000 x 1.56) / 4 = 780 min', () => {
    expect(cylinderMinutes('M', 2200, 4)).toBeCloseTo(780, 6)
  })
  it('D cylinder, 2000 psi, 15 L/min = 19.2 min (published worked example)', () => {
    expect(cylinderMinutes('D', 2000, 15)).toBeCloseTo(19.2, 6)
  })
  it('returns 0 at or below the 200 psi safe residual', () => {
    expect(cylinderMinutes('E', 200, 2)).toBe(0)
    expect(cylinderMinutes('E', 150, 2)).toBe(0)
  })
  it('rejects a zero flow rate', () => {
    expect(() => cylinderMinutes('E', 2000, 0)).toThrow()
  })
  it('uses the standard factor table', () => {
    expect(CYLINDER_FACTORS).toEqual({ D: 0.16, E: 0.28, G: 2.41, M: 1.56, 'H/K': 3.14 })
  })
})

describe('geo', () => {
  it('haversine: 1 degree of latitude is about 111 km', () => {
    expect(haversineKm(45, -84, 46, -84)).toBeCloseTo(111.19, 1)
  })
  it('coarsen rounds to 3 decimals', () => {
    expect(coarsen(45.027548)).toBe(45.028)
    expect(coarsen(-84.674812)).toBe(-84.675)
  })
  it('seeded PRNG is deterministic', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
    expect(seededUuid(mulberry32(7))).toBe(seededUuid(mulberry32(7)))
    expect(seededUuid(mulberry32(7))).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
  it('random points stay inside the radius', () => {
    const rng = mulberry32(1)
    for (let i = 0; i < 200; i++) {
      const p = randomPointAround(rng, 45.03, -84.67, 1.2)
      expect(haversineKm(45.03, -84.67, p.lat, p.lng)).toBeLessThanOrEqual(1.2001)
    }
  })
})

describe('formatDuration', () => {
  it('formats hours and minutes', () => {
    expect(formatDuration(2 * HOUR + 10 * MIN)).toBe('2h 10m')
    expect(formatDuration(45 * MIN)).toBe('45m')
    expect(formatDuration(3 * HOUR)).toBe('3h')
    expect(formatDuration(-5)).toBe('under 1m')
  })
})

// Walt: POC battery 3h, then E cylinder #1 (1000 psi), then E cylinder #2 (800 psi), 2 L/min.
const T0 = Date.UTC(2026, 11, 14, 18, 0) // outage start
const walt = () => [
  src({ need: 'oxygen', order_in_need: 1, runtime_hours: 3, label: 'POC battery', kind: 'battery' }),
  src({ need: 'oxygen', order_in_need: 2, runtime_hours: cylinderMinutes('E', 1000, 2) / 60, label: 'E cylinder #1', kind: 'cylinder' }),
  src({ need: 'oxygen', order_in_need: 3, runtime_hours: cylinderMinutes('E', 800, 2) / 60, label: 'E cylinder #2', kind: 'cylinder' }),
]

describe('time remaining per need', () => {
  it("adds Walt's sources one after another: 3h + 1h52m + 1h24m = 6h16m", () => {
    const [ox] = needStatuses(walt(), T0, T0)
    expect(ox.totalHours * 60).toBeCloseTo(376, 6)
    expect(ox.current?.label).toBe('POC battery')
  })

  it('switches to cylinder #1 when the POC battery runs out', () => {
    const [ox] = needStatuses(walt(), T0, T0 + 3 * HOUR + 1 * MIN)
    expect(ox.current?.label).toBe('E cylinder #1')
    expect(ox.steps.map((s) => s.state)).toEqual(['used', 'in_use', 'waiting'])
    expect(ox.remainingHours * 60).toBeCloseTo(376 - 181, 6)
  })

  it('never goes below zero and has no current source when everything is used', () => {
    const [ox] = needStatuses(walt(), T0, T0 + 10 * HOUR)
    expect(ox.remainingHours).toBe(0)
    expect(ox.current).toBeNull()
    expect(ox.color).toBe('red')
  })

  it('before an outage shows the full total', () => {
    const [ox] = needStatuses(walt(), null, T0)
    expect(ox.remainingHours).toBeCloseTo(ox.totalHours, 9)
    expect(ox.runOutAt).toBeNull()
  })

  it('colors: green > 4h, amber 2-4h, red < 2h', () => {
    expect(colorFor(4.01)).toBe('green')
    expect(colorFor(4)).toBe('amber')
    expect(colorFor(2)).toBe('amber')
    expect(colorFor(1.99)).toBe('red')
  })
})

describe('leave-by', () => {
  const config = { travelSpeedKmh: 30, travelFixedMin: 15 }
  // A place exactly 0.1 degrees of latitude north (~11.12 km).
  const places = [place(45.1, -84.67)]

  const leave = (sources = walt(), now = T0) =>
    computeLeaveBy({
      needs: needStatuses(sources, T0, now),
      lat: 45.0,
      lng: -84.67,
      places,
      safetyBufferMin: 90,
      now,
      config,
    })

  it('= earliest life-critical run-out - 90 min buffer - travel', () => {
    const r = leave()!
    const km = haversineKm(45.0, -84.67, 45.1, -84.67)
    const travel = (km / 30) * 60 + 15
    expect(r.travelMin).toBeCloseTo(travel, 6)
    expect((r.leaveBy - T0) / MIN).toBeCloseTo(376 - 90 - travel, 6)
    expect(r.limitingNeed).toBe('oxygen')
  })

  it('does NOT move when the POC battery runs out (cylinders take over)', () => {
    const before = leave(walt(), T0 + 1 * HOUR)!.leaveBy
    const after = leave(walt(), T0 + 3 * HOUR + 30 * MIN)!.leaveBy
    expect(after).toBe(before)
  })

  it('a wheelchair battery running low never changes leave-by', () => {
    const withChair = [...walt(), src({ need: 'mobility', order_in_need: 1, runtime_hours: 0.5, life_critical: false })]
    expect(leave(withChair)!.leaveBy).toBe(leave()!.leaveBy)
  })

  it('returns null when there are no life-critical needs', () => {
    const chairOnly = [src({ need: 'mobility', order_in_need: 1, runtime_hours: 8, life_critical: false })]
    expect(leave(chairOnly)).toBeNull()
  })

  it('flags "leave now" when leave-by has passed', () => {
    expect(leave(walt(), T0 + 5 * HOUR)!.leaveNow).toBe(true)
    expect(leave(walt(), T0)!.leaveNow).toBe(false)
  })

  it('uses only the fixed minutes when no place is known', () => {
    expect(travelMinutes(null, config)).toBe(15)
  })
})
