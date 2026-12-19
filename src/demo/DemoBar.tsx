// Role switcher + time controls + demo buttons. One judge, one phone, every side of the product.

import { useState } from 'react'
import { Button } from '../components/ui'
import { handleTabKeys } from '../components/tabKeys'
import { getSpeed, setSpeed } from '../lib/clock'
import type { GroupModel } from '../lib/householdModel'
import { needsAttention } from '../lib/escalation'
import { formatClock } from '../lib/time'
import type { Role } from '../lib/types'
import { wellnessFor } from '../lib/wellness'
import { DEFAULT_CONFIG } from '../lib/config'
import { DEMO_IDS, idFor } from '../db/seed'
import type { GroupData } from '../lib/types'
import { AREA_OUTAGE_KEYS, restorePower, setSilent, simulateOutage, skipWaltCheckIn } from './demoEngine'
import { storyHint } from './storyHint'

const ROLES: { role: Role; name: string; label: string }[] = [
  { role: 'resident', name: 'Walt', label: 'Resident' },
  { role: 'caregiver', name: 'Maria', label: 'Caregiver' },
  { role: 'neighbor', name: 'Jordan', label: 'Neighbor' },
  { role: 'captain', name: 'Denise', label: 'Captain' },
]

export function DemoBar({
  role,
  setRole,
  group,
  data,
  now,
  onReset,
}: {
  role: Role
  setRole: (r: Role) => void
  group: GroupModel
  data: GroupData
  now: number
  onReset: () => void
}) {
  const [open, setOpen] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const speed = getSpeed()
  const walt = group.byId.get(DEMO_IDS.waltHousehold)
  const inOutage = group.counters.inOutage > 0
  const silent = (key: string) => data.heartbeats.some((h) => h.household_id === idFor(`household:${key}`) && h.silent_since != null)
  const waltSilent = silent('walt')
  const areaSilent = AREA_OUTAGE_KEYS.filter((k) => k !== 'walt').every((k) => silent(k))

  const jordan = data.members.find((m) => m.id === DEMO_IDS.jordan)
  const dots: Record<Role, boolean> = {
    resident: !!walt && ['CHECK_IN_MISSED', 'UNREACHABLE', 'CAREGIVER_HANDLING'].includes(walt.esc.state),
    caregiver: !!walt && needsAttention(walt.esc.state),
    neighbor: !!jordan && (wellnessFor(jordan, group, DEFAULT_CONFIG).open.length > 0 || walt?.esc.state === 'NEIGHBOR_EN_ROUTE'),
    captain: group.counters.notChecked > 0 || group.stats.areaOutage,
  }

  const run = async (fn: () => Promise<string | null | void>) => {
    setMsg(null)
    try {
      const message = await fn()
      if (typeof message === 'string') setMsg(message)
    } catch {
      setMsg('Could not save the scenario change. Please try again.')
    }
  }

  return (
    <nav aria-label="Demo: choose a person and control time" className="border-b border-night-800 bg-night-900 px-3 pb-3 pt-2">
      <div className="grid grid-cols-4 gap-1" role="tablist" aria-label="View as" onKeyDown={handleTabKeys}>
        {ROLES.map((r) => (
          <button
            key={r.role}
            type="button"
            role="tab"
            aria-selected={role === r.role}
            tabIndex={role === r.role ? 0 : -1}
            onClick={() => setRole(r.role)}
            className={`relative min-h-12 rounded-lg px-1 text-center leading-tight ${role === r.role ? 'bg-porch-400 text-night-950' : 'bg-night-800 text-night-200'}`}
          >
            <span className="block text-sm font-bold">{r.name}</span>
            <span className="block text-[11px] opacity-80">{r.label}</span>
            {dots[r.role] && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-night-900" aria-label="needs attention" />}
          </button>
        ))}
      </div>

      <div className="mt-2 flex items-center gap-2">
        <span className="min-w-16 font-mono text-sm tabular-nums text-porch-200" aria-label="Demo clock">
          {formatClock(now)}
        </span>
        <div className="flex rounded-lg bg-night-800 p-0.5" role="group" aria-label="Demo speed">
          {[1, 60, 300].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              aria-pressed={speed === s}
              className={`min-h-8 rounded-md px-2 text-xs font-bold ${speed === s ? 'bg-night-600 text-porch-200' : 'text-night-400'}`}
            >
              {s}×
            </button>
          ))}
        </div>
        <Button size="sm" className="ml-auto" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Demo controls {open ? '▴' : '▾'}
        </Button>
      </div>

      {open && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {inOutage ? (
            <Button size="sm" onClick={() => run(restorePower)}>
              Restore power
            </Button>
          ) : (
            <Button size="sm" variant="primary" onClick={() => run(simulateOutage)}>
              Simulate outage
            </Button>
          )}
          <Button size="sm" variant={inOutage ? 'primary' : 'secondary'} onClick={() => run(skipWaltCheckIn)}>
            Skip Walt's check-in
          </Button>
          <Button size="sm" onClick={() => run(() => setSilent(['walt'], !waltSilent))}>
            {waltSilent ? "Walt's phone reconnects" : "Walt's phone goes silent"}
          </Button>
          <Button size="sm" onClick={() => run(() => setSilent(AREA_OUTAGE_KEYS, !areaSilent))}>
            {areaSilent ? 'End area network outage' : 'Simulate area network outage'}
          </Button>
          <Button size="sm" className="col-span-2" onClick={onReset}>
            Reset demo
          </Button>
          {areaSilent && !group.stats.areaOutage && (
            <p className="col-span-2 text-xs text-night-400">
              5 of 8 check-in households went silent. It's flagged as an area outage once at least 3 (and 40%) are overdue. Use 300× to get there.
            </p>
          )}
        </div>
      )}
      {msg && <p className="mt-2 text-sm text-amber-200" role="status">{msg}</p>}
      <p className="mt-2 rounded-lg bg-night-800 px-3 py-2 text-sm text-porch-100" aria-live="polite">
        {storyHint(group, role)}
      </p>
    </nav>
  )
}
