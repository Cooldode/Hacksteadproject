// Builds the view model for every household in a group: runtime per need,
// leave-by, escalation state, and the captain's priority order with reasons.
// Pure: give it data + now, get the same answer on every device.

import type { Config } from './config'
import {
  checkInSnapshot,
  computeGroupStats,
  deriveEscalation,
  needsAttention,
  powerIsOut,
  type EscalationResult,
  type GroupStats,
} from './escalation'
import { computeLeaveBy, type LeaveByResult } from './leaveBy'
import { minLifeCriticalRemaining, needStatuses, NEED_LABELS, type NeedStatus } from './runtime'
import { formatDuration } from './time'
import { HOUR } from './config'
import type { BackupSource, DeviceHeartbeat, GroupData, Household } from './types'

export interface HouseholdModel {
  household: Household
  sources: BackupSource[]
  needs: NeedStatus[]
  esc: EscalationResult
  leaveBy: LeaveByResult | null
  /** Has at least one life-critical need. */
  dependent: boolean
  minCriticalRemaining: number | null
  minAnyRemaining: number | null
  lastSeenAt: number | null
  priorityReasons: string[]
}

export interface GroupModel {
  households: HouseholdModel[]
  byId: Map<string, HouseholdModel>
  stats: GroupStats
  counters: {
    inOutage: number
    checkedOn: number
    notChecked: number
    openNeeds: number
    openOffers: number
  }
}

export type LastSeenFn = (hb: DeviceHeartbeat | undefined, now: number) => number | null

/** Demo: every simulated phone is online unless it was "silenced". */
export const demoLastSeen: LastSeenFn = (hb, now) => (hb?.silent_since != null ? hb.silent_since : now)
/** Live: whatever the resident's device last reported. */
export const liveLastSeen: LastSeenFn = (hb) => hb?.last_seen_at ?? null

export const STATE_RANK: Record<EscalationResult['state'], number> = {
  EMERGENCY_911: 0,
  NEIGHBORS_NOTIFIED: 1,
  CHECK_IN_MISSED: 2,
  UNREACHABLE: 3,
  UNREACHABLE_AREA_OUTAGE: 4,
  NEIGHBOR_EN_ROUTE: 5,
  CAREGIVER_HANDLING: 6,
  NEEDS_SUPPLIES: 7,
  OK: 8,
  NO_OUTAGE: 9,
}

export function buildGroupModel(data: GroupData, now: number, config: Config, lastSeen: LastSeenFn): GroupModel {
  const names: Record<string, string> = {}
  for (const m of data.members) names[m.id] = m.display_name

  const eventsByHousehold = groupBy(data.events, (e) => e.household_id)
  const sourcesByHousehold = groupBy(data.sources, (s) => s.household_id)
  const hbByHousehold = new Map(data.heartbeats.map((h) => [h.household_id, h]))

  // Pass 1: check-in facts for every household, so we can spot an area-wide network outage.
  const prepared = data.households.map((h) => {
    const events = eventsByHousehold.get(h.id) ?? []
    const lastSeenAt = lastSeen(hbByHousehold.get(h.id), now)
    return { h, events, lastSeenAt, snap: checkInSnapshot(h, events, lastSeenAt, now) }
  })
  const stats = computeGroupStats(
    prepared.map((p) => p.snap),
    config,
  )

  // Pass 2: full model per household.
  const households = prepared.map(({ h, events, lastSeenAt }) => {
    const esc = deriveEscalation({ household: h, events, lastSeenAt, groupStats: stats, now, config, names })
    const sources = sourcesByHousehold.get(h.id) ?? []
    const needs = needStatuses(sources, esc.outageStartedAt, now)
    // Leave-by works with or without a known place: with none, it assumes a fixed
    // travel time and says so. Which places count (sample or real) is the caller's choice.
    const leaveBy =
      esc.outageStartedAt == null
        ? null
        : computeLeaveBy({
            needs,
            lat: h.coarse_lat,
            lng: h.coarse_lng,
            places: data.places,
            safetyBufferMin: h.safety_buffer_min ?? config.safetyBufferMin,
            now,
            config,
          })
    const minCritical = minLifeCriticalRemaining(needs)
    const minAny = needs.length ? Math.min(...needs.map((n) => n.remainingHours)) : null
    const model: HouseholdModel = {
      household: h,
      sources,
      needs,
      esc,
      leaveBy,
      dependent: needs.some((n) => n.lifeCritical),
      minCriticalRemaining: minCritical,
      minAnyRemaining: minAny,
      lastSeenAt,
      priorityReasons: [],
    }
    model.priorityReasons = priorityReasons(model)
    return model
  })

  households.sort(comparePriority)

  const inOutage = households.filter((m) => powerIsOut(m.esc))
  const enrolled = inOutage.filter((m) => m.household.check_in_interval_min != null)
  return {
    households,
    byId: new Map(households.map((m) => [m.household.id, m])),
    stats,
    counters: {
      inOutage: inOutage.length,
      checkedOn: enrolled.filter((m) => m.esc.state === 'OK').length,
      notChecked: enrolled.filter((m) => needsAttention(m.esc.state)).length,
      openNeeds: data.posts.filter((p) => p.kind === 'need' && p.status !== 'resolved').length,
      openOffers: data.posts.filter((p) => p.kind === 'offer' && p.status !== 'resolved').length,
    },
  }
}

/**
 * Captain priority (transparent on purpose, the reasons are shown in the UI):
 * 1. escalation state, 2. life-critical device AND lives alone,
 * 3. lowest device time remaining, 4. longest since last check-in.
 */
export function comparePriority(a: HouseholdModel, b: HouseholdModel): number {
  const s = STATE_RANK[a.esc.state] - STATE_RANK[b.esc.state]
  if (s !== 0) return s
  const aRisk = a.dependent && a.household.lives_alone ? 0 : 1
  const bRisk = b.dependent && b.household.lives_alone ? 0 : 1
  if (aRisk !== bRisk) return aRisk - bRisk
  const aRem = a.minCriticalRemaining ?? a.minAnyRemaining ?? Infinity
  const bRem = b.minCriticalRemaining ?? b.minAnyRemaining ?? Infinity
  if (aRem !== bRem) return aRem - bRem
  const aSince = a.esc.lastConfirmedAt ?? a.esc.outageStartedAt ?? Infinity
  const bSince = b.esc.lastConfirmedAt ?? b.esc.outageStartedAt ?? Infinity
  if (aSince !== bSince) return aSince - bSince
  return (a.household.resident_name ?? '').localeCompare(b.household.resident_name ?? '') || a.household.id.localeCompare(b.household.id)
}

export function priorityReasons(m: HouseholdModel): string[] {
  const out: string[] = []
  const r = m.esc.reasons
  if (m.esc.state === 'UNREACHABLE_AREA_OUTAGE') out.push(...r.slice(1, 3)) // the area banner already says "likely network outage"
  else if (m.esc.state !== 'NO_OUTAGE' && m.esc.state !== 'OK') out.push(...r.slice(0, 2))
  else if (m.esc.state === 'OK' && r[0] !== 'Check-ins are not turned on') out.push(r[0])
  for (const n of m.needs) {
    const t = m.esc.outageStartedAt == null ? `${formatDuration(n.totalHours * HOUR)} backup` : `~${formatDuration(n.remainingHours * HOUR)} left`
    out.push(`${NEED_LABELS[n.need]} ${t}${n.lifeCritical ? '' : ' (not life-critical)'}`)
  }
  if (m.household.lives_alone) out.push('Lives alone')
  return out
}

function groupBy<T>(list: T[], key: (t: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const item of list) {
    const k = key(item)
    const arr = map.get(k)
    if (arr) arr.push(item)
    else map.set(k, [item])
  }
  return map
}
