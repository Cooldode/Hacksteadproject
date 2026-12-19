// A one-line "what to do next" hint for the demo, so someone who has never seen
// Porchlight can walk the whole story without help.

import type { GroupModel } from '../lib/householdModel'
import type { Role } from '../lib/types'
import { DEMO_IDS } from '../db/seed'

export function storyHint(group: GroupModel, role: Role): string {
  const walt = group.byId.get(DEMO_IDS.waltHousehold)
  if (!walt) return ''
  const s = walt.esc.state
  if (group.stats.areaOutage)
    return 'Area network outage detected. Look at Denise (Captain): one banner, sorted by last-known risk, no flood of neighbor requests.'
  switch (s) {
    case 'NO_OUTAGE':
      return 'Step 1: open Demo controls and tap "Simulate outage" (or tap "My power is out" as Walt).'
    case 'OK':
      if (walt.esc.reasons[0]?.startsWith('Checked by'))
        return 'Story complete. See Denise (Captain), then try "Walt\'s phone goes silent" or "Area network outage".'
      return role === 'resident'
        ? 'You are Walt. Tap "I\'m OK", or open Demo controls and tap "Skip Walt\'s check-in" to see what happens if he doesn\'t.'
        : 'Step 2: Demo controls, "Skip Walt\'s check-in".'
    case 'CHECK_IN_MISSED':
    case 'UNREACHABLE':
      return role === 'caregiver'
        ? 'Maria can respond, or do nothing: at 60x the 15-minute caregiver timeout passes in about 15 seconds.'
        : 'Step 3: Walt missed his check-in. Switch to Maria (Caregiver) to see her alert.'
    case 'CAREGIVER_HANDLING':
      return 'Maria is handling it. If it isn\'t resolved within 60 minutes, neighbors are asked anyway.'
    case 'NEIGHBORS_NOTIFIED':
      return role === 'neighbor'
        ? 'Step 5: accept the wellness check. Only then is Walt\'s address revealed.'
        : 'Step 4: nearby verified neighbors were asked. Switch to Jordan (Neighbor).'
    case 'NEIGHBOR_EN_ROUTE':
      return role === 'neighbor' ? 'Step 6: report the result, e.g. "Checked: OK".' : 'Jordan is on the way. Switch to Jordan to report the result.'
    case 'NEEDS_SUPPLIES':
      return 'Jordan reported Walt needs supplies. Maria can close the case once it\'s handled.'
    case 'EMERGENCY_911':
      return walt.esc.emergencyBy === DEMO_IDS.walt
        ? 'Walt reported an emergency himself. Maria and Denise see it right away. Maria can close the case once it\'s handled.'
        : 'Jordan reported an emergency. Porchlight never calls 911 itself; a report was recorded. Maria can close the case afterward.'
    case 'UNREACHABLE_AREA_OUTAGE':
      return 'Walt is unreachable during a likely area network outage.'
  }
}
