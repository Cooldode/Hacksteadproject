// Sync status store. Deliberately has NO Supabase import, so the status chip
// can be shown in demo mode without loading any backend code.

export interface SyncStatus {
  /** 'online' only after a successful request to the server, not navigator.onLine. */
  state: 'online' | 'offline' | 'connecting'
  pending: number
  rejected: number
  lastSyncAt: number | null
  error: string | null
}

let status: SyncStatus = { state: 'connecting', pending: 0, rejected: 0, lastSyncAt: null, error: null }
const listeners = new Set<() => void>()

export function getSyncStatus(): SyncStatus {
  return status
}

export function setSyncStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch }
  for (const l of listeners) l()
}

export function subscribeSyncStatus(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
