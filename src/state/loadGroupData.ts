// Loads everything for one group from the local database (never the network).

import type { GroupData, Household } from '../lib/types'
import type { PorchlightDB } from '../db/schema'

export async function loadGroupData(db: PorchlightDB, groupId: string): Promise<GroupData | null> {
  const group = await db.groups.get(groupId)
  if (!group) return null
  const [households, sources, contacts, members, events, posts, places, heartbeats] = await Promise.all([
    db.households.where('group_id').equals(groupId).toArray(),
    db.backup_sources.where('group_id').equals(groupId).toArray(),
    db.contacts.where('group_id').equals(groupId).toArray(),
    db.members.where('group_id').equals(groupId).toArray(),
    db.events.where('group_id').equals(groupId).toArray(),
    db.posts.where('group_id').equals(groupId).toArray(),
    db.places.where('group_id').equals(groupId).toArray(),
    db.device_heartbeats.where('group_id').equals(groupId).toArray(),
  ])
  // Devices, contacts and places that were removed are kept (so the removal syncs) but hidden here.
  return {
    group,
    // Never let one incomplete row take down every screen (seen once in live mode:
    // a household without a name crashed the priority sort). It reappears once complete.
    households: households.filter(isCompleteHousehold),
    sources: sources.filter((s) => !s.deleted),
    contacts: contacts.filter((c) => !c.deleted),
    members: members.filter((m) => typeof m.display_name === 'string' && typeof m.role === 'string'),
    events: events.filter((event) => event.sync_status !== 'rejected'),
    posts,
    places: places.filter((p) => !p.deleted),
    heartbeats,
  }
}

export function isCompleteHousehold(h: Partial<Household> | undefined): h is Household {
  return (
    h != null &&
    typeof h.id === 'string' &&
    typeof h.group_id === 'string' &&
    typeof h.resident_name === 'string' &&
    typeof h.coarse_lat === 'number' &&
    typeof h.coarse_lng === 'number'
  )
}
