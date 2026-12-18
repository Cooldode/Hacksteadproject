// Which wellness-check requests a neighbor should see. Like escalation, this is
// derived on the neighbor's own device: there is no "send" step to fail.

import type { Config } from './config'
import { haversineKm } from './geo'
import type { GroupModel, HouseholdModel } from './householdModel'
import type { Member } from './types'

export interface WellnessView {
  /** Households asking for a check that this neighbor can accept. */
  open: { model: HouseholdModel; km: number }[]
  /** Checks this neighbor already accepted. */
  mine: HouseholdModel[]
  /** Why this member can't receive requests (empty if they can). */
  blockers: string[]
}

export function wellnessFor(member: Member, group: GroupModel, config: Pick<Config, 'neighborRadiusM'>): WellnessView {
  const blockers: string[] = []
  if (!member.verified) blockers.push('Your block captain hasn\'t verified you yet.')
  if (!member.opted_in_wellness) blockers.push('You haven\'t opted in to wellness checks.')
  if (member.coarse_lat == null || member.coarse_lng == null) blockers.push('Add your approximate location.')

  const mine = group.households.filter((m) => m.esc.state === 'NEIGHBOR_EN_ROUTE' && m.esc.acceptedBy === member.id)
  if (blockers.length) return { open: [], mine, blockers }

  const open: WellnessView['open'] = []
  for (const m of group.households) {
    if (m.esc.state !== 'NEIGHBORS_NOTIFIED') continue
    if (m.household.id === member.household_id) continue
    const km = haversineKm(member.coarse_lat!, member.coarse_lng!, m.household.coarse_lat, m.household.coarse_lng)
    if (km * 1000 <= config.neighborRadiusM) open.push({ model: m, km })
  }
  open.sort((a, b) => a.km - b.km)
  return { open, mine, blockers }
}
