// Loads everything for one group from the local database (never the network).

import type { GroupData } from '../lib/types'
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
  // Devices and contacts removed in Setup are kept (so the removal syncs) but hidden here.
  return {
    group,
    households,
    sources: sources.filter((s) => !s.deleted),
    contacts: contacts.filter((c) => !c.deleted),
    members,
    events: events.filter((event) => event.sync_status !== 'rejected'),
    posts,
    places,
    heartbeats,
  }
}
