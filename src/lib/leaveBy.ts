// "Leave by" time: the latest moment to head to a place with power.
//
//   earliest_runout = min over LIFE-CRITICAL needs of (outage start + total hours)
//   travel_min      = straight-line km to nearest place / 30 km/h * 60 + 15
//   leave_by        = earliest_runout - safety buffer (default 90 min) - travel_min
//
// Only life-critical needs count: a wheelchair battery never sets leave-by, and
// the POC battery running out doesn't move it either (cylinders take over).
// Always an ESTIMATE. The UI must say "follow your doctor's plan."

import { MIN, type Config } from './config'
import { haversineKm } from './geo'
import type { NeedStatus } from './runtime'
import type { Need, Place } from './types'

export interface NearestPlace {
  place: Place
  km: number
}

export interface LeaveByResult {
  leaveBy: number
  earliestRunout: number
  limitingNeed: Need
  travelMin: number
  nearest: NearestPlace | null
  /** leave_by is now or in the past. */
  leaveNow: boolean
}

const DESTINATION_TYPES = new Set(['warming_center', 'has_power'])

export function nearestPlace(lat: number, lng: number, places: Place[]): NearestPlace | null {
  let best: NearestPlace | null = null
  for (const place of places) {
    if (!DESTINATION_TYPES.has(place.type)) continue
    const km = haversineKm(lat, lng, place.lat, place.lng)
    if (!best || km < best.km) best = { place, km }
  }
  return best
}

export function travelMinutes(km: number | null, config: Pick<Config, 'travelSpeedKmh' | 'travelFixedMin'>): number {
  if (km == null) return config.travelFixedMin
  return (km / config.travelSpeedKmh) * 60 + config.travelFixedMin
}

export function computeLeaveBy(args: {
  needs: NeedStatus[]
  lat: number
  lng: number
  places: Place[]
  safetyBufferMin: number
  now: number
  config: Pick<Config, 'travelSpeedKmh' | 'travelFixedMin'>
}): LeaveByResult | null {
  const critical = args.needs.filter((n) => n.lifeCritical && n.runOutAt != null)
  if (critical.length === 0) return null
  let limiting = critical[0]
  for (const n of critical) if ((n.runOutAt as number) < (limiting.runOutAt as number)) limiting = n
  const earliestRunout = limiting.runOutAt as number
  const nearest = nearestPlace(args.lat, args.lng, args.places)
  const travelMin = travelMinutes(nearest?.km ?? null, args.config)
  const leaveBy = earliestRunout - args.safetyBufferMin * MIN - travelMin * MIN
  return {
    leaveBy,
    earliestRunout,
    limitingNeed: limiting.need,
    travelMin,
    nearest,
    leaveNow: leaveBy <= args.now,
  }
}
