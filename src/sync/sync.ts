// The sync module: the only code that moves data between the local database
// and Supabase. The UI never waits on it.
//
//  push:  rows with sync_status 'pending' (the outbox) -> Supabase
//  pull:  rows changed on the server since our cursor -> local database
//  realtime: Supabase pushes changes to us while the app is open
//
// iOS-safe flushing: Safari has no Background Sync API, so we flush on the
// `online` event, when the app becomes visible or focused, after local writes,
// and every 15 s while open. We never trust navigator.onLine: "online" means a
// request to Supabase actually succeeded.

import type { RealtimeChannel } from '@supabase/supabase-js'
import type { BaseRow } from '../lib/types'
import { onLocalWrite } from '../db/repo'
import type { PorchlightDB, SyncedTable } from '../db/schema'
import { supabase } from './client'
import { setSyncStatus } from './status'

/** Push order respects foreign keys. Groups and new members are created by RPC, never pushed. */
export const PUSH_ORDER: SyncedTable[] = [
  'households',
  'members',
  'household_private',
  'backup_sources',
  'contacts',
  'places',
  'posts',
  'events',
  'device_heartbeats',
]
export const PULL_TABLES: SyncedTable[] = [
  'groups',
  'members',
  'households',
  'backup_sources',
  'contacts',
  'places',
  'posts',
  'events',
  'device_heartbeats',
]

const FLUSH_INTERVAL_MS = 15_000

type Row = BaseRow & Record<string, unknown>

/** Drop local-only and server-only fields before sending. */
export function toServer(row: Row): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row }
  delete out.sync_status
  delete out.synced_at
  delete out.auth_uid
  return out
}

/**
 * Merge rows from the server. Last-write-wins on updated_at, except that a
 * local row still waiting to upload is kept if it is newer.
 */
export async function mergeRemote(db: PorchlightDB, table: SyncedTable, rows: Record<string, unknown>[]): Promise<number> {
  if (rows.length === 0) return 0
  const t = db.table(table)
  let applied = 0
  await db.transaction('rw', t, async () => {
    for (const raw of rows) {
      const remote = toServer(raw as Row) as Row
      const local = (await t.get(remote.id)) as Row | undefined
      if (!local || local.sync_status !== 'pending' || (remote.updated_at as number) >= (local.updated_at as number)) {
        await t.put({ ...remote, sync_status: 'synced' })
        applied++
      }
    }
  })
  return applied
}

export async function countPending(db: PorchlightDB): Promise<number> {
  let n = 0
  for (const t of PUSH_ORDER) n += await db.table(t).where('sync_status').equals('pending').count()
  return n
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message
  if (typeof e === 'object' && e && 'message' in e) return String((e as { message: unknown }).message)
  return String(e)
}

/** "Failed to fetch" (Chrome) / "Load failed" (Safari) mean no connection, not a server refusal. */
export function isNetworkError(e: unknown): boolean {
  return /failed to fetch|networkerror|network request failed|load failed|timeout|offline|fetch failed/i.test(errorMessage(e))
}

export interface SyncOptions {
  db: PorchlightDB
  groupId: string
  /** Resident's household: this device reports "last seen" for it. */
  heartbeatHouseholdId: string | null
}

export function startSync({ db, groupId, heartbeatHouseholdId }: SyncOptions): () => void {
  const sb = supabase()
  let stopped = false
  let flushing = false
  let again = false
  let debounce: ReturnType<typeof setTimeout> | null = null
  let channel: RealtimeChannel | null = null

  const ok = () => setSyncStatus({ state: 'online', lastSyncAt: Date.now(), error: null })
  const refreshPending = async () => setSyncStatus({ pending: await countPending(db) })

  /** Send one batch of rows for a table. Throws on any error. */
  async function send(table: SyncedTable, payload: Record<string, unknown>[]) {
    if (table === 'household_private') {
      for (const p of payload) {
        const { error } = await sb.rpc('upsert_household_private', { p })
        if (error) throw error
      }
    } else if (table === 'members') {
      // Members are created by join_group; afterwards we only update editable fields.
      for (const p of payload) {
        const { id, display_name, opted_in_wellness, skills, coarse_lat, coarse_lng, household_id, verified, updated_at } = p
        const { error } = await sb
          .from('members')
          .update({ display_name, opted_in_wellness, skills, coarse_lat, coarse_lng, household_id, verified, updated_at })
          .eq('id', id as string)
        if (error) throw error
      }
    } else if (table === 'events') {
      // Append-only: a retry of an event that already arrived is simply ignored.
      const { error } = await sb.from('events').upsert(payload, { onConflict: 'id', ignoreDuplicates: true })
      if (error) throw error
    } else {
      const { error } = await sb.from(table).upsert(payload, { onConflict: 'id' })
      if (error) throw error
    }
  }

  async function markSynced(table: SyncedTable, rows: Row[], status: 'synced' | 'rejected') {
    // Only if the row wasn't edited again while we were uploading.
    await db.transaction('rw', db.table(table), async () => {
      for (const r of rows) {
        const cur = (await db.table(table).get(r.id)) as Row | undefined
        if (cur && cur.updated_at === r.updated_at) await db.table(table).update(r.id, { sync_status: status })
      }
    })
  }

  async function push() {
    for (const table of PUSH_ORDER) {
      const rows = (await db.table(table).where('sync_status').equals('pending').toArray()) as Row[]
      if (rows.length === 0) continue
      try {
        await send(table, rows.map(toServer))
        await markSynced(table, rows, 'synced')
      } catch (e) {
        if (isNetworkError(e)) throw e
        // The server refused something (e.g. a permission rule). Retry one by one so a
        // single bad row can't block the whole outbox forever; refused rows are marked
        // 'rejected' and reported instead of retried.
        for (const r of rows) {
          try {
            await send(table, [toServer(r)])
            await markSynced(table, [r], 'synced')
          } catch (e2) {
            if (isNetworkError(e2)) throw e2
            await markSynced(table, [r], 'rejected')
            setSyncStatus({ error: `Server refused a change to ${table}: ${errorMessage(e2)}` })
          }
        }
      }
      ok()
    }
  }

  async function heartbeat() {
    if (!heartbeatHouseholdId) return
    const t = Date.now()
    const row = {
      id: heartbeatHouseholdId,
      group_id: groupId,
      household_id: heartbeatHouseholdId,
      last_seen_at: t,
      silent_since: null,
      created_at: t,
      updated_at: t,
    }
    const { error } = await sb.from('device_heartbeats').upsert(row, { onConflict: 'id' })
    if (error) throw error
    await db.device_heartbeats.put({ ...row, sync_status: 'synced' })
    ok()
  }

  async function pull() {
    for (const table of PULL_TABLES) {
      const key = `pulled:${table}`
      const since = ((await db.meta.get(key))?.value as number | undefined) ?? 0
      // Pull by the SERVER's synced_at, so a device with a wrong clock can't hide changes.
      let q = sb.from(table).select('*').gte('synced_at', since).order('synced_at', { ascending: true }).limit(1000)
      q = table === 'groups' ? q.eq('id', groupId) : q.eq('group_id', groupId)
      const { data, error } = await q
      if (error) throw error
      if (data && data.length) {
        await mergeRemote(db, table, data)
        await db.meta.put({ key, value: (data[data.length - 1] as { synced_at: number }).synced_at })
      }
    }
    ok()
  }

  async function flush() {
    if (stopped) return
    if (flushing) {
      again = true
      return
    }
    flushing = true
    try {
      await push()
      await heartbeat()
      await pull()
    } catch (e) {
      if (isNetworkError(e)) setSyncStatus({ state: 'offline', error: null })
      else setSyncStatus({ error: errorMessage(e) })
    } finally {
      flushing = false
      await refreshPending()
      if (again && !stopped) {
        again = false
        void flush()
      }
    }
  }

  const soon = () => {
    void refreshPending()
    if (debounce) clearTimeout(debounce)
    debounce = setTimeout(() => void flush(), 300)
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') void flush()
  }

  window.addEventListener('online', soon)
  window.addEventListener('focus', soon)
  document.addEventListener('visibilitychange', onVisible)
  const interval = setInterval(() => void flush(), FLUSH_INTERVAL_MS)
  const unsubscribeWrites = onLocalWrite(soon)

  // Realtime: apply other devices' changes as they happen.
  channel = sb.channel(`group:${groupId}`)
  for (const table of PULL_TABLES) {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table, filter: table === 'groups' ? `id=eq.${groupId}` : `group_id=eq.${groupId}` },
      (payload) => {
        const row = payload.new as Record<string, unknown> | undefined
        if (row && 'id' in row) void mergeRemote(db, table, [row]).then(ok)
      },
    )
  }
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') void flush()
  })

  setSyncStatus({ state: 'connecting' })
  void flush()

  return () => {
    stopped = true
    clearInterval(interval)
    if (debounce) clearTimeout(debounce)
    unsubscribeWrites()
    window.removeEventListener('online', soon)
    window.removeEventListener('focus', soon)
    document.removeEventListener('visibilitychange', onVisible)
    if (channel) void sb.removeChannel(channel)
  }
}
