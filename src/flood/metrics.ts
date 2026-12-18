// Evaluation metrics for labeled flood photos. Pure and used by the eval
// script and its unit test. No accuracy numbers are claimed until real
// labeled photos exist in src/flood/eval/labels.csv.

import type { DepthEstimate } from './estimateDepth.ts'

export interface EvalSample {
  trueDepthCm: number
  estimate: DepthEstimate
}

export interface EvalMetrics {
  total: number
  estimated: number
  unable: number
  /** Share of all rows that returned "Unable to estimate". null when there are no rows. */
  unable_rate: number | null
  /** Mean absolute error of range midpoints, in cm, over rows with an estimate. */
  mae_cm: number | null
  /** Share of rows WITH an estimate whose midpoint is within +/- 10 cm of the true depth. */
  within_10cm_rate: number | null
  /** Share of rows WITH an estimate whose midpoint is within +/- 20 cm of the true depth. */
  within_20cm_rate: number | null
}

function round(n: number, places: number): number {
  const p = 10 ** places
  return Math.round(n * p) / p
}

export function computeEvalMetrics(rows: EvalSample[]): EvalMetrics {
  const total = rows.length
  if (total === 0) {
    return {
      total: 0,
      estimated: 0,
      unable: 0,
      unable_rate: null,
      mae_cm: null,
      within_10cm_rate: null,
      within_20cm_rate: null,
    }
  }

  const errored: number[] = []
  for (const row of rows) {
    const { depth_min_cm, depth_max_cm } = row.estimate
    if (depth_min_cm == null || depth_max_cm == null) continue
    const mid = (depth_min_cm + depth_max_cm) / 2
    errored.push(Math.abs(row.trueDepthCm - mid))
  }

  const estimated = errored.length
  const unable = total - estimated
  const within = (limit: number) => errored.filter((e) => e <= limit).length / estimated

  return {
    total,
    estimated,
    unable,
    unable_rate: round(unable / total, 4),
    mae_cm: estimated > 0 ? round(errored.reduce((a, b) => a + b, 0) / estimated, 2) : null,
    within_10cm_rate: estimated > 0 ? round(within(10), 4) : null,
    within_20cm_rate: estimated > 0 ? round(within(20), 4) : null,
  }
}
