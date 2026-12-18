import { describe, expect, it } from 'vitest'
import { estimateDepth, type DepthEstimate } from './estimateDepth'
import { computeEvalMetrics } from './metrics'

function range(min: number, max: number): DepthEstimate {
  return { depth_min_cm: min, depth_max_cm: max, confidence: 'high', reference_object: 'car_tire', bounding_box: null, notes: [] }
}

describe('computeEvalMetrics', () => {
  it('returns empty metrics (not invented numbers) when there are no labeled rows', () => {
    expect(computeEvalMetrics([])).toEqual({
      total: 0,
      estimated: 0,
      unable: 0,
      unable_rate: null,
      mae_cm: null,
      within_10cm_rate: null,
      within_20cm_rate: null,
    })
  })

  it('reports MAE of range midpoints, within-10/20 rates, and the unable rate', () => {
    const metrics = computeEvalMetrics([
      { trueDepthCm: 30, estimate: range(20, 40) }, // midpoint 30, error 0
      { trueDepthCm: 50, estimate: range(60, 80) }, // midpoint 70, error 20
      { trueDepthCm: 100, estimate: estimateDepth([]) }, // unable
    ])
    expect(metrics.total).toBe(3)
    expect(metrics.estimated).toBe(2)
    expect(metrics.unable).toBe(1)
    expect(metrics.unable_rate).toBeCloseTo(1 / 3, 3)
    expect(metrics.mae_cm).toBe(10)
    expect(metrics.within_10cm_rate).toBe(0.5)
    expect(metrics.within_20cm_rate).toBe(1)
  })

  it('reports a 100% unable rate and null MAE when every row is unable', () => {
    const metrics = computeEvalMetrics([{ trueDepthCm: 20, estimate: estimateDepth([]) }])
    expect(metrics.unable_rate).toBe(1)
    expect(metrics.mae_cm).toBeNull()
    expect(metrics.within_10cm_rate).toBeNull()
    expect(metrics.within_20cm_rate).toBeNull()
  })
})
