// Recent human actions for one household, newest first.

import type { EventRow, EventType } from '../lib/types'
import { formatClock } from '../lib/time'

const LABEL: Record<EventType, string> = {
  outage_start: 'Power went out',
  outage_end: 'Power restored',
  check_in_ok: 'Checked in: "I\'m OK"',
  need_help: 'Asked for help',
  caregiver_ack: 'Caregiver: "I\'m handling it"',
  neighbor_accept: 'Neighbor accepted a wellness check',
  result_ok: 'Neighbor checked: OK',
  result_needs_supplies: 'Neighbor checked: needs supplies or help',
  result_emergency_911: 'Neighbor: emergency, calling 911',
  case_closed: 'Case closed',
}

export function Timeline({ events, names, now, limit = 8 }: { events: EventRow[]; names: Record<string, string>; now: number; limit?: number }) {
  const items = [...events].filter((e) => e.at <= now).sort((a, b) => b.at - a.at).slice(0, limit)
  if (items.length === 0) return <p className="text-sm text-night-400">No activity yet.</p>
  return (
    <ol className="space-y-2">
      {items.map((e) => (
        <li key={e.id} className="flex gap-3 text-sm">
          <span className="w-16 shrink-0 tabular-nums text-night-400">{formatClock(e.at)}</span>
          <span>
            {LABEL[e.type]}
            {e.actor_member_id && names[e.actor_member_id] ? <span className="text-night-400"> · {names[e.actor_member_id]}</span> : null}
            {e.note && e.note !== 'simulated resident' ? <span className="block text-night-400">{e.note}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  )
}
