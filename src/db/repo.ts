// Every local write goes through here. Each write gets a client-generated id,
// timestamps from the virtual clock, and sync_status 'pending' (the outbox).
// In demo mode nothing ever reads the outbox; in live mode the sync module does.

import { now } from '../lib/clock'
import type { BackupSource, BaseRow, Contact, EventRow, EventType, Member, Post } from '../lib/types'
import type { PorchlightDB, SyncedTable } from './schema'

type Listener = () => void
const writeListeners = new Set<Listener>()

/** The sync module subscribes so it can flush soon after any local write. */
export function onLocalWrite(fn: Listener): () => void {
  writeListeners.add(fn)
  return () => writeListeners.delete(fn)
}

function notify() {
  for (const fn of writeListeners) fn()
}

/**
 * Client-generated UUID v4. crypto.randomUUID() only exists in secure contexts
 * (HTTPS or localhost), so testing on a phone over the LAN (http://192.168.x.x)
 * would break every write. crypto.getRandomValues() works everywhere.
 */
export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export type NewRow<T extends BaseRow> = Omit<T, 'id' | 'created_at' | 'updated_at' | 'sync_status'> & { id?: string }

export function stamp<T extends BaseRow>(row: NewRow<T>, at = now()): T {
  return { ...row, id: row.id ?? newId(), created_at: at, updated_at: at, sync_status: 'pending' } as T
}

// Dexie's table types differ per table; this keeps the call sites simple.
// oxlint-disable-next-line typescript/no-explicit-any
function table(db: PorchlightDB, name: SyncedTable): any {
  return db.table(name)
}

export async function insertRow<T extends BaseRow>(db: PorchlightDB, name: SyncedTable, row: NewRow<T>): Promise<T> {
  const full = stamp<T>(row)
  await table(db, name).put(full)
  notify()
  return full
}

/** Update an editable record (last-write-wins on updated_at when synced). */
export async function updateRow<T extends BaseRow>(
  db: PorchlightDB,
  name: SyncedTable,
  id: string,
  changes: Partial<T>,
): Promise<void> {
  await table(db, name).update(id, { ...changes, updated_at: now(), sync_status: 'pending' })
  notify()
}

/**
 * Remove a device or contact. A real delete would never reach other phones (the
 * outbox only sends rows that exist), so we mark it deleted and sync that instead.
 * loadGroupData() hides deleted rows.
 */
export async function softDelete(db: PorchlightDB, name: 'backup_sources' | 'contacts', id: string): Promise<void> {
  await updateRow<BackupSource | Contact>(db, name, id, { deleted: true })
}

export async function addEvent(
  db: PorchlightDB,
  e: { group_id: string; household_id: string; actor_member_id: string | null; type: EventType; note?: string; at?: number },
): Promise<EventRow> {
  const at = e.at ?? now()
  return insertRow<EventRow>(db, 'events', {
    group_id: e.group_id,
    household_id: e.household_id,
    actor_member_id: e.actor_member_id,
    type: e.type,
    note: e.note ?? '',
    at,
  })
}

export async function addPost(db: PorchlightDB, p: NewRow<Post>): Promise<Post> {
  return insertRow<Post>(db, 'posts', p)
}

export async function setMemberVerified(db: PorchlightDB, member: Member, verified: boolean) {
  await updateRow<Member>(db, 'members', member.id, { verified })
}
