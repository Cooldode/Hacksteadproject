import { describe, expect, it } from 'vitest'
import {
  cmToInches,
  estimateDepth,
  formatDepthRangeCm,
  SAFETY_WARNING,
  UNABLE_TO_ESTIMATE,
  type Box,
  type ReferenceObservation,
} from './estimateDepth'
import { REFERENCE_OBJECTS } from './referenceObjects'

function obs(type: ReferenceObservation['type'], height: number, submergedFraction: number, y = 0.2): ReferenceObservation {
  const boundingBox: Box = { x: 0.3, y, width: 0.4, height }
  const bottom = y + height
  return { type, boundingBox, waterlineY: bottom - height * submergedFraction }
}

describe('estimateDepth: reference object ranges are approximations', () => {
  it('stores approximate ranges for all four reference objects', () => {
    for (const spec of Object.values(REFERENCE_OBJECTS)) {
      expect(spec.minCm).toBeGreaterThan(0)
      expect(spec.maxCm).toBeGreaterThan(spec.minCm)
      expect(spec.note.toLowerCase()).toContain('approximate')
    }
  })
})

describe('estimateDepth: single reference object', () => {
  it('returns a range (not a single number) from the visible versus submerged part', () => {
    // Car tire diameter is an approximate 60-75 cm. Half under water -> 30-37.5 cm.
    const result = estimateDepth([obs('car_tire', 0.4, 0.5)])
    expect(result.depth_min_cm).toBe(30)
    expect(result.depth_max_cm).toBe(37.5)
    expect(result.depth_min_cm).not.toBe(result.depth_max_cm)
    expect(result.confidence).toBe('high')
    expect(result.reference_object).toBe('car_tire')
    expect(result.bounding_box).toEqual({ x: 0.3, y: 0.2, width: 0.4, height: 0.4 })
    expect(result.notes).toContain(SAFETY_WARNING)
    expect(result.notes.join(' ')).not.toMatch(/safe|passable|ok to (drive|walk)/i)
  })

  it('uses the approximate ranges for adult height and curb height', () => {
    const adult = estimateDepth([obs('adult', 0.4, 0.5)])
    expect(adult.depth_min_cm).toBe(75)
    expect(adult.depth_max_cm).toBe(97.5)
    const curb = estimateDepth([obs('curb', 0.4, 0.5)])
    expect(curb.depth_min_cm).toBe(5)
    expect(curb.depth_max_cm).toBe(10)
  })

  it('reports medium confidence when the waterline is near an end of the object', () => {
    const result = estimateDepth([obs('car_tire', 0.4, 0.85)])
    expect(result.confidence).toBe('medium')
    expect(result.depth_min_cm).not.toBeNull()
  })

  it('adds a stop sign\'s mounting height: water at a sign is at least 5 ft deep', () => {
    // Water halfway up the sign face. Before the fix this read 37-40 cm, "high".
    const result = estimateDepth([obs('stop_sign', 0.4, 0.5)])
    expect(result.depth_min_cm).toBe(189) // 152 + 74 * 0.5
    expect(result.depth_max_cm).toBe(268.5) // 229 + 79 * 0.5
    expect(result.confidence).toBe('medium') // mounting height varies, so never "high"
  })

  it('never reports less than the sign\'s lowest mounting height for a stop sign', () => {
    for (const f of [0.15, 0.3, 0.6, 0.85]) {
      const r = estimateDepth([obs('stop_sign', 0.4, f)])
      expect(r.depth_min_cm).toBeGreaterThanOrEqual(152)
    }
  })

  it('returns Unable to estimate for low confidence (too little above or below water)', () => {
    const nearlyGone = estimateDepth([obs('car_tire', 0.4, 0.03)])
    expect(nearlyGone.depth_min_cm).toBeNull()
    expect(nearlyGone.depth_max_cm).toBeNull()
    expect(nearlyGone.confidence).toBe('low')
    expect(nearlyGone.notes).toContain(UNABLE_TO_ESTIMATE)
    expect(nearlyGone.notes).toContain(SAFETY_WARNING)
  })

  it('returns Unable to estimate when the waterline is at or outside the box edges', () => {
    const base = obs('curb', 0.4, 0.5)
    const top = estimateDepth([{ ...base, waterlineY: base.boundingBox.y }])
    const bottom = estimateDepth([{ ...base, waterlineY: base.boundingBox.y + base.boundingBox.height }])
    const outside = estimateDepth([{ ...base, waterlineY: 2 }])
    for (const r of [top, bottom, outside]) {
      expect(r.depth_min_cm).toBeNull()
      expect(r.depth_max_cm).toBeNull()
      expect(r.notes).toContain(UNABLE_TO_ESTIMATE)
    }
  })

  it('returns Unable to estimate when there is no reference object or the box is invalid', () => {
    const none = estimateDepth([])
    expect(none.depth_min_cm).toBeNull()
    expect(none.notes).toContain(UNABLE_TO_ESTIMATE)
    const badBox = estimateDepth([{ type: 'curb', boundingBox: { x: 0.9, y: 0.2, width: 0.4, height: 0.2 }, waterlineY: 0.3 }])
    expect(badBox.depth_min_cm).toBeNull()
    expect(badBox.notes).toContain(UNABLE_TO_ESTIMATE)
  })
})

describe('estimateDepth: multiple reference objects', () => {
  it('combines objects conservatively and reports disagreement', () => {
    // Tire half under water: 30-37.5 cm. Curb half under water: 5-10 cm. They disagree.
    const result = estimateDepth([obs('car_tire', 0.4, 0.5, 0.1), obs('curb', 0.4, 0.5, 0.5)])
    expect(result.reference_object).toBe('multiple')
    expect(result.depth_min_cm).toBe(5)
    expect(result.depth_max_cm).toBe(37.5)
    expect(result.confidence).toBe('high')
    expect(result.notes.join(' ')).toContain('Combined 2 reference objects')
    expect(result.notes.join(' ').toLowerCase()).toContain('disagree')
  })

  it('does not report disagreement when ranges overlap, and keeps the lowest confidence', () => {
    // Tire 12% under water: 7.2-9 cm (medium). Curb 50% under water: 5-10 cm (high). They overlap.
    const result = estimateDepth([obs('car_tire', 0.4, 0.12, 0.1), obs('curb', 0.4, 0.5, 0.5)])
    expect(result.confidence).toBe('medium')
    expect(result.depth_min_cm).toBe(5)
    expect(result.depth_max_cm).toBe(10)
    expect(result.notes.join(' ').toLowerCase()).not.toContain('disagree')
  })

  it('ignores an unusable object and estimates from the usable one', () => {
    const result = estimateDepth([obs('car_tire', 0.4, 0.5), obs('curb', 0.4, 0.01)])
    expect(result.reference_object).toBe('car_tire')
    expect(result.depth_min_cm).toBe(30)
    expect(result.depth_max_cm).toBe(37.5)
  })
})

describe('formatting', () => {
  it('converts cm to inches and formats a cm + inch range', () => {
    expect(cmToInches(2.54)).toBeCloseTo(1)
    expect(formatDepthRangeCm(estimateDepth([obs('car_tire', 0.4, 0.5)]))).toBe('30 to 38 cm (12 to 15 in)')
  })

  it('formats an unable result as Unable to estimate', () => {
    expect(formatDepthRangeCm(estimateDepth([]))).toBe('Unable to estimate')
  })
})
