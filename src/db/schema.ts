// Local database (IndexedDB via Dexie). The UI ONLY reads and writes here.
//
// Two separate databases on purpose:
//   porchlight-demo  - seeded fictional neighborhood, never synced anywhere
//   porchlight-live  - real use; the sync module pushes/pulls it to Supabase
// Keeping them apart means demo data can never leak to the server, and
// "Reset demo" can never wipe live data.

import { Dexie, type Table } from 'dexie'
import type {
  BackupSource,
  Contact,
  DeviceHeartbeat,
  EventRow,
  Group,
  Household,
  HouseholdPrivate,
  Member,
  Place,
  Post,
} from '../lib/types'

export type Mode = 'demo' | 'live'

export interface MetaRow {
  key: string
  value: unknown
}

export class PorchlightDB extends Dexie {
  // `declare` (not `!`) so class-field initialization can't overwrite Dexie's tables.
  declare groups: Table<Group, string>
  declare households: Table<Household, string>
  declare household_private: Table<HouseholdPrivate, string>
  declare backup_sources: Table<BackupSource, string>
  declare contacts: Table<Contact, string>
  declare members: Table<Member, string>
  declare events: Table<EventRow, string>
  declare posts: Table<Post, string>
  declare places: Table<Place, string>
  declare device_heartbeats: Table<DeviceHeartbeat, string>
  /** Local-only key/value settings. Never synced. */
  declare meta: Table<MetaRow, string>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      groups: 'id, sync_status',
      households: 'id, group_id, sync_status',
      household_private: 'id, household_id, group_id, sync_status',
      backup_sources: 'id, household_id, group_id, sync_status',
      contacts: 'id, household_id, group_id, sync_status',
      members: 'id, group_id, sync_status',
      events: 'id, household_id, group_id, at, sync_status',
      posts: 'id, group_id, status, sync_status',
      places: 'id, group_id, sync_status',
      device_heartbeats: 'id, household_id, group_id, sync_status',
      meta: 'key',
    })
  }
}

/** Tables that sync to Supabase, in an order that respects foreign keys. */
export const SYNCED_TABLES = [
  'groups',
  'members',
  'households',
  'household_private',
  'backup_sources',
  'contacts',
  'places',
  'posts',
  'events',
  'device_heartbeats',
] as const
export type SyncedTable = (typeof SYNCED_TABLES)[number]

const instances: Partial<Record<Mode, PorchlightDB>> = {}

export function getDb(mode: Mode): PorchlightDB {
  let db = instances[mode]
  if (!db) {
    db = new PorchlightDB(mode === 'demo' ? 'porchlight-demo' : 'porchlight-live')
    instances[mode] = db
  }
  return db
}

/** Demo reset: drop the demo database entirely (the live database is untouched). */
export async function deleteDemoDb(): Promise<void> {
  const db = instances.demo
  if (db) {
    db.close()
    delete instances.demo
  }
  await Dexie.delete('porchlight-demo')
}
