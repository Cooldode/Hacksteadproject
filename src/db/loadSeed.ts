// Writes the fictional seed into the DEMO database only.

import type { PorchlightDB } from './schema'
import { buildSeed } from './seed'

export async function loadSeed(db: PorchlightDB, start: number): Promise<void> {
  const s = buildSeed(start)
  // Demo rows are marked synced so nothing ever looks like it's waiting to upload.
  const mark = <T extends object>(rows: T[]) => rows.map((r) => ({ ...r, sync_status: 'synced' as const }))
  await db.transaction(
    'rw',
    [db.groups, db.households, db.household_private, db.backup_sources, db.contacts, db.members, db.posts, db.places, db.device_heartbeats, db.events, db.meta],
    async () => {
      await db.groups.put({ ...s.group, sync_status: 'synced' })
      await db.households.bulkPut(mark(s.households))
      await db.household_private.bulkPut(mark(s.privates))
      await db.backup_sources.bulkPut(mark(s.sources))
      await db.contacts.bulkPut(mark(s.contacts))
      await db.members.bulkPut(mark(s.members))
      await db.posts.bulkPut(mark(s.posts))
      await db.places.bulkPut(mark(s.places))
      await db.device_heartbeats.bulkPut(mark(s.heartbeats))
      await db.meta.put({ key: 'seeded_at', value: start })
    },
  )
}
