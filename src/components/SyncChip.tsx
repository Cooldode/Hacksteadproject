import { useSyncExternalStore } from 'react'
import type { Mode } from '../db/schema'
import { getSyncStatus, subscribeSyncStatus } from '../sync/status'
import { useNow } from '../state/hooks'

export function SyncChip({ mode }: { mode: Mode }) {
  const s = useSyncExternalStore(subscribeSyncStatus, getSyncStatus)
  // Live mode runs the clock at real time, so this is wall-clock "now".
  const now = useNow(5000)
  if (mode === 'demo') {
    return <Chip tone="info">Demo mode</Chip>
  }
  if (s.rejected > 0) {
    return <Chip tone="warn">{s.rejected} {s.rejected === 1 ? 'update needs' : 'updates need'} review · reopen the affected screen</Chip>
  }
  if (s.state === 'offline') {
    return (
      <Chip tone="warn">
        Offline{s.pending > 0 ? ` · ${s.pending} update${s.pending === 1 ? '' : 's'} waiting to sync` : ''}
      </Chip>
    )
  }
  if (s.state === 'connecting') return <Chip tone="info">Connecting…</Chip>
  if (s.error) return <Chip tone="warn" title={s.error}>Online · sync problem</Chip>
  if (s.pending > 0) return <Chip tone="info">Online · syncing {s.pending}</Chip>
  const ago = s.lastSyncAt ? now - s.lastSyncAt : null
  return <Chip tone="ok">{ago != null && ago < 60_000 ? 'Synced just now' : 'Online'}</Chip>
}

function Chip({ tone, children, title }: { tone: 'ok' | 'warn' | 'info'; children: React.ReactNode; title?: string }) {
  const tones = {
    ok: 'border-emerald-600 text-emerald-200',
    warn: 'border-amber-500 text-amber-200',
    info: 'border-night-600 text-night-200',
  }
  return (
    <span role="status" aria-live="polite" title={title} className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>
      {children}
    </span>
  )
}
