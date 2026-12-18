// Time remaining per need. Backup sources for the same need are used one after
// another, in order_in_need (POC battery, then cylinder #1, then cylinder #2).
//
//   total_hours[need] = sum(runtime_hours of the sources for that need)
//   remaining[need]   = max(0, total_hours[need] - hours since the outage started)
//   current source    = the first source (in order) that isn't used up yet
//
// Simplification (stated in the README): assumes each source starts at the level
// the user entered and is switched to as soon as the previous one runs out.

import { HOUR } from './config'
import type { BackupSource, Need } from './types'

export type Color = 'green' | 'amber' | 'red'

export interface SourceStep {
  source: BackupSource
  startH: number
  endH: number
  state: 'used' | 'in_use' | 'waiting'
}

export interface NeedStatus {
  need: Need
  lifeCritical: boolean
  totalHours: number
  elapsedHours: number
  remainingHours: number
  current: BackupSource | null
  steps: SourceStep[]
  color: Color
  /** Absolute time this need runs out, or null if there's no outage. */
  runOutAt: number | null
}

export const NEED_LABELS: Record<Need, string> = {
  oxygen: 'Oxygen',
  breathing_assist: 'Breathing machine',
  refrigeration: 'Refrigerated medicine',
  mobility: 'Mobility',
  other: 'Other device',
}

const NEED_ORDER: Need[] = ['oxygen', 'breathing_assist', 'refrigeration', 'mobility', 'other']

/** green > 4h, amber 2-4h, red < 2h. */
export function colorFor(remainingHours: number): Color {
  if (remainingHours > 4) return 'green'
  if (remainingHours >= 2) return 'amber'
  return 'red'
}

export function needStatuses(
  sources: BackupSource[],
  outageStartedAt: number | null,
  now: number,
): NeedStatus[] {
  const elapsedHours = outageStartedAt == null ? 0 : Math.max(0, (now - outageStartedAt) / HOUR)
  const byNeed = new Map<Need, BackupSource[]>()
  for (const s of sources) {
    const list = byNeed.get(s.need) ?? []
    list.push(s)
    byNeed.set(s.need, list)
  }

  const result: NeedStatus[] = []
  for (const need of NEED_ORDER) {
    const list = byNeed.get(need)
    if (!list || list.length === 0) continue
    const ordered = [...list].sort((a, b) => a.order_in_need - b.order_in_need)
    let cursor = 0
    let current: BackupSource | null = null
    const steps: SourceStep[] = ordered.map((source) => {
      const startH = cursor
      const endH = cursor + Math.max(0, source.runtime_hours)
      cursor = endH
      let state: SourceStep['state'] = 'waiting'
      if (elapsedHours >= endH) state = 'used'
      else if (elapsedHours >= startH) state = 'in_use'
      if (state === 'in_use' && !current) current = source
      return { source, startH, endH, state }
    })
    const totalHours = cursor
    const remainingHours = Math.max(0, totalHours - elapsedHours)
    result.push({
      need,
      // A need is life-critical if any of its sources is marked life-critical.
      lifeCritical: ordered.some((s) => s.life_critical),
      totalHours,
      elapsedHours,
      remainingHours,
      current,
      steps,
      color: colorFor(remainingHours),
      runOutAt: outageStartedAt == null ? null : outageStartedAt + totalHours * HOUR,
    })
  }
  return result
}

/** Smallest remaining time across life-critical needs, or null if there are none. */
export function minLifeCriticalRemaining(needs: NeedStatus[]): number | null {
  const critical = needs.filter((n) => n.lifeCritical)
  if (critical.length === 0) return null
  return Math.min(...critical.map((n) => n.remainingHours))
}
