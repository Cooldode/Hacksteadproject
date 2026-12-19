// Per-need countdown ("Oxygen: 4h 10m left, On: E cylinder #1") and the leave-by card.

import { HOUR } from '../lib/config'
import { formatDistance } from '../lib/geo'
import type { LeaveByResult } from '../lib/leaveBy'
import { NEED_LABELS, type NeedStatus } from '../lib/runtime'
import { formatClock, formatDuration } from '../lib/time'

const BAR = { green: 'bg-emerald-500', amber: 'bg-amber-400', red: 'bg-red-500' }
const TEXT = { green: 'text-emerald-300', amber: 'text-amber-300', red: 'text-red-300' }

export function NeedCard({ need, inOutage, large = false }: { need: NeedStatus; inOutage: boolean; large?: boolean }) {
  const pct = need.totalHours > 0 ? Math.max(0, Math.min(100, (need.remainingHours / need.totalHours) * 100)) : 0
  const color = inOutage ? need.color : 'green'
  return (
    <div className="rounded-2xl border border-night-700 bg-night-900 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={`${large ? 'text-2xl' : 'text-lg'} font-bold text-night-200`}>{NEED_LABELS[need.need]}</h2>
        {!need.lifeCritical && <span className="text-xs text-night-400">not life-critical</span>}
      </div>
      <p className={`${large ? 'text-4xl' : 'text-2xl'} mt-1 font-extrabold ${TEXT[color]}`}>
        {inOutage ? (
          <>
            ~{formatDuration(need.remainingHours * HOUR)} <span className="text-base font-semibold text-night-400">left</span>
          </>
        ) : (
          <>
            {formatDuration(need.totalHours * HOUR)} <span className="text-base font-semibold text-night-400">of backup</span>
          </>
        )}
      </p>
      <div
        className="mt-3 h-3 w-full overflow-hidden rounded-full bg-night-700"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label={`${NEED_LABELS[need.need]} backup remaining`}
      >
        <div className={`h-full ${BAR[color]}`} style={{ width: `${inOutage ? pct : 100}%` }} />
      </div>
      <p className={`${large ? 'text-lg' : 'text-sm'} mt-2 text-night-200`}>
        {inOutage ? (need.current ? `On: ${need.current.label}` : 'All backup sources used up') : `Starts on: ${need.steps[0]?.source.label ?? 'n/a'}`}
      </p>
      {!large && (
        <ol className="mt-2 space-y-1 text-sm">
          {need.steps.map((s) => (
            <li key={s.source.id} className="flex justify-between gap-2 text-night-400">
              <span className={s.state === 'in_use' && inOutage ? 'font-semibold text-night-200' : s.state === 'used' && inOutage ? 'line-through' : ''}>
                {s.source.order_in_need}. {s.source.label}
              </span>
              <span>{formatDuration(s.source.runtime_hours * HOUR)}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-2 text-xs text-night-400">Estimate. Follow your doctor's plan.</p>
    </div>
  )
}

export function LeaveByCard({ leaveBy, now, large = false }: { leaveBy: LeaveByResult; now: number; large?: boolean }) {
  const label = NEED_LABELS[leaveBy.limitingNeed].toLowerCase()
  const place = leaveBy.nearest
  // Demo places are fictional and say so. Live places were added by the block captain.
  const placeLine = place
    ? `${place.place.is_sample ? 'Sample place with power' : 'Nearest place with power'}: ${place.place.name}, ${formatDistance(place.km)} away (straight line).`
    : `No place with power is set in Porchlight yet, so this assumes about ${Math.round(leaveBy.travelMin)} minutes of travel. Follow your outage plan.`
  if (leaveBy.leaveNow) {
    return (
      <div className="rounded-2xl border-2 border-red-500 bg-red-950 p-4 text-red-100" role="alert">
        <p className={`${large ? 'text-3xl' : 'text-xl'} font-extrabold`}>Time to leave (estimate)</p>
        <p className="mt-1">Backup {label} may run out around {formatClock(leaveBy.earliestRunout)}.</p>
        <p className="mt-1 text-sm">{placeLine}</p>
        <p className="mt-2 text-xs">Estimate. Follow your doctor's plan.</p>
      </div>
    )
  }
  return (
    <div className="rounded-2xl border border-porch-600 bg-night-900 p-4">
      <p className="text-sm font-semibold uppercase tracking-wide text-porch-300">Leave by (estimate)</p>
      <p className={`${large ? 'text-4xl' : 'text-2xl'} font-extrabold text-porch-200`}>{formatClock(leaveBy.leaveBy)}</p>
      <p className="mt-1 text-sm text-night-200">
        in {formatDuration(leaveBy.leaveBy - now)}. Backup {label} may run out around {formatClock(leaveBy.earliestRunout)}. Includes a{' '}
        {Math.round((leaveBy.earliestRunout - leaveBy.leaveBy) / 60000 - leaveBy.travelMin)}-minute safety buffer and about{' '}
        {Math.round(leaveBy.travelMin)} minutes of travel.
      </p>
      <p className="mt-2 text-sm text-night-200">{placeLine}</p>
      <p className="mt-2 text-xs text-night-400">Estimate. Follow your doctor's plan.</p>
    </div>
  )
}
