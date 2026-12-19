// Oxygen cylinder runtime helper. CONTINUOUS FLOW ONLY.
//
//   minutes = (gauge_psi - 200) * cylinder_factor / flow_lpm
//
// 200 psi is the "safe residual" left in the tank. Factors (liters per psi) are the
// standard values used in EMS / respiratory-therapy references; see SOURCES.md.
// One reference lists H/K as 3.15 instead of 3.14; we use 3.14 (the more common value).
//
// Pulse-dose conservers make cylinders last several times longer and vary by
// device, so for pulse dose the user enters the runtime from their supplier instead.

import type { CylinderSize } from './types'

export const CYLINDER_FACTORS: Record<CylinderSize, number> = {
  D: 0.16,
  E: 0.28,
  G: 2.41,
  M: 1.56,
  'H/K': 3.14,
}

export const SAFE_RESIDUAL_PSI = 200

/** Estimated minutes of continuous flow. Returns 0 at or below the safe residual. */
export function cylinderMinutes(size: CylinderSize, gaugePsi: number, flowLpm: number): number {
  if (!Number.isFinite(flowLpm) || flowLpm <= 0) throw new Error('Flow rate must be greater than 0 L/min')
  if (!Number.isFinite(gaugePsi) || gaugePsi < 0) throw new Error('Gauge pressure must be a number')
  const usable = Math.max(0, gaugePsi - SAFE_RESIDUAL_PSI)
  return (usable * CYLINDER_FACTORS[size]) / flowLpm
}

export function cylinderHours(size: CylinderSize, gaugePsi: number, flowLpm: number): number {
  return cylinderMinutes(size, gaugePsi, flowLpm) / 60
}
