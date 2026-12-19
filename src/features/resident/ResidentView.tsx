// Walt's screen. Huge buttons, plain words, at most 3 actions on screen:
// "I'm OK", "I need help", "Call 911". Everything here works with zero
// connectivity: countdown, leave-by, and the Call 911 link are computed on the device.

import { useState } from 'react'
import { Call911Bar } from '../../components/Call911Button'
import { FloodSituation } from '../flood/FloodSituation'
import { LeaveByCard, NeedCard } from '../../components/Countdown'
import { PrepBanner } from '../../components/PrepBanner'
import { Banner, Button, EmptyState } from '../../components/ui'
import { addEvent } from '../../db/repo'
import { HOUR, MIN } from '../../lib/config'
import { powerIsOut } from '../../lib/escalation'
import { NEED_LABELS } from '../../lib/runtime'
import { formatDistance } from '../../lib/geo'
import { nearestPlace } from '../../lib/leaveBy'
import { formatClock, formatDuration } from '../../lib/time'
import type { ViewCtx } from '../../state/viewContext'

export function ResidentView({ ctx }: { ctx: ViewCtx }) {
  const { me, group, data, db, now } = ctx
  const m = me.household_id ? group.byId.get(me.household_id) : undefined
  const [confirmHelp, setConfirmHelp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState(false)

  if (!m) {
    return <EmptyState>Your household isn't set up yet. Ask your caregiver to set it up in Porchlight.</EmptyState>
  }
  const h = m.household
  const firstName = h.resident_name.split(' ')[0]
  const names = Object.fromEntries(data.members.map((x) => [x.id, x.display_name.split(' (')[0]]))
  const caregiverName = h.caregiver_member_id ? (names[h.caregiver_member_id] ?? 'Your caregiver') : 'Your contacts'
  const inOutage = powerIsOut(m.esc)
  // Who reported the open emergency decides the wording: Walt's own Flood tap
  // must not read as if a neighbor were already calling 911 for him.
  const emergencyText =
    m.esc.state !== 'EMERGENCY_911'
      ? null
      : m.esc.emergencyBy === me.id
        ? 'You reported an emergency. If you need emergency help, use your phone to call 911.'
        : `${(m.esc.emergencyBy && names[m.esc.emergencyBy]) || 'Someone'} reported an emergency. If you need emergency help, use your phone to call 911.`

  const act = async (type: 'check_in_ok' | 'need_help' | 'outage_start') => {
    setBusy(true)
    setSaveError(false)
    try {
      await addEvent(db, { group_id: h.group_id, household_id: h.id, actor_member_id: me.id, type })
    } catch {
      setSaveError(true)
    } finally {
      setBusy(false)
      setConfirmHelp(false)
    }
  }

  const recentlyOk = m.esc.lastConfirmedAt != null && now - m.esc.lastConfirmedAt < 10 * MIN
  const critical = m.needs.filter((n) => n.lifeCritical)
  const other = m.needs.filter((n) => !n.lifeCritical)

  if (!inOutage) {
    const place = ctx.mode === 'demo' ? nearestPlace(h.coarse_lat, h.coarse_lng, data.places) : null
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-extrabold text-night-200">Hi, {firstName}.</h1>
        <p className="text-2xl text-night-200">The power is on.</p>
        {saveError && <Banner tone="danger">Couldn't save this update on this device. Try again.</Banner>}
        {emergencyText && (
          <Banner tone="danger">
            <p className="text-2xl font-bold">{emergencyText}</p>
          </Banner>
        )}
        <PrepBanner mode={ctx.mode} lat={h.coarse_lat} lng={h.coarse_lng} inOutage={false} />
        {m.needs.map((n) => (
          <NeedCard key={n.need} need={n} inOutage={false} />
        ))}
        {place && (
          <p className="text-lg text-night-200">
            Sample place with power: <span className="font-semibold">{place.place.name}</span>, {formatDistance(place.km)} away.
          </p>
        )}
        <Button variant="primary" size="xl" className="w-full" disabled={busy} onClick={() => act('outage_start')}>
          My power is out
        </Button>
        <Call911Bar />
        {/* Same key in both layouts so the Flood panel stays open when the power state changes. */}
        <FloodSituation key="flood" ctx={ctx} />
      </div>
    )
  }

  const state = m.esc.state
  const acceptedBy = m.esc.acceptedBy ? (names[m.esc.acceptedBy] ?? 'A neighbor') : 'A neighbor'
  let message: { tone: 'ok' | 'warn' | 'danger' | 'info'; text: string } | null = null
  if (emergencyText) message = { tone: 'danger', text: emergencyText }
  else if (state === 'NEIGHBOR_EN_ROUTE') message = { tone: 'info', text: `${acceptedBy} is on the way to check on you.` }
  else if (state === 'NEIGHBORS_NOTIFIED' && m.esc.helpRequestedBy)
    message = { tone: 'info', text: `Help requested in Porchlight. A response is still pending.` }
  else if (state === 'CHECK_IN_MISSED' || state === 'UNREACHABLE' || state === 'NEIGHBORS_NOTIFIED' || state === 'UNREACHABLE_AREA_OUTAGE')
    message = { tone: 'warn', text: `Please tap "I'm OK". Your check-in is overdue in Porchlight.` }
  else if (state === 'CAREGIVER_HANDLING') message = { tone: 'warn', text: `${caregiverName} acknowledged the missed check-in. Tap "I'm OK" if you're alright.` }
  else if (state === 'NEEDS_SUPPLIES') message = { tone: 'info', text: 'A neighbor reported that you need supplies.' }
  else if (recentlyOk) message = { tone: 'ok', text: `Thank you, ${firstName}. ${ctx.mode === 'demo' ? 'This check-in appears in the demo.' : 'Check-in saved on this device. It appears on other devices after sync.'}` }

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-extrabold text-night-200">The power is out.</h1>
      {saveError && <Banner tone="danger">Couldn't save this update on this device. Try again.</Banner>}
      {message && (
        <Banner tone={message.tone}>
          <p className="text-2xl font-bold">{message.text}</p>
        </Banner>
      )}
      {m.esc.deadline != null && (state === 'OK' || state === 'NEEDS_SUPPLIES') && (
        <p className="text-2xl text-night-200">
          Next check-in by <span className="font-bold text-porch-200">{formatClock(m.esc.deadline)}</span>
        </p>
      )}

      {critical.map((n) => (
        // Time left is visible without scrolling, above the buttons.
        <p key={n.need} className="text-2xl text-night-200">
          {NEED_LABELS[n.need]}: <span className={`font-extrabold ${n.color === 'red' ? 'text-red-300' : n.color === 'amber' ? 'text-amber-300' : 'text-emerald-300'}`}>~{formatDuration(n.remainingHours * HOUR)} left</span>
          <span className="block text-lg text-night-400">{n.current ? `On: ${n.current.label}` : 'Backup used up'} · estimate</span>
        </p>
      ))}

      {confirmHelp ? (
        <div className="space-y-3 rounded-2xl border-2 border-porch-400 p-4">
          <p className="text-2xl font-bold">Ask {caregiverName} and nearby neighbors to come help?</p>
          <Button variant="primary" size="xl" className="w-full" disabled={busy} onClick={() => act('need_help')}>
            Yes, ask for help
          </Button>
          <Button size="xl" className="w-full" onClick={() => setConfirmHelp(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <Button variant="ok" size="xl" className="min-h-24 w-full text-3xl" disabled={busy} onClick={() => act('check_in_ok')}>
            I'm OK
          </Button>
          <Button variant="primary" size="xl" className="w-full" disabled={busy} onClick={() => setConfirmHelp(true)}>
            I need help
          </Button>
        </div>
      )}
      <Call911Bar />
      <FloodSituation key="flood" ctx={ctx} />

      {critical.map((n) => (
        <NeedCard key={n.need} need={n} inOutage large />
      ))}
      {m.leaveBy && <LeaveByCard leaveBy={m.leaveBy} now={now} large />}
      {ctx.mode === 'live' && critical.length > 0 && <p className="text-sm text-night-300">No confirmed destination. Follow your power-outage plan.</p>}
      {other.map((n) => (
        <NeedCard key={n.need} need={n} inOutage />
      ))}
      <PrepBanner mode={ctx.mode} lat={h.coarse_lat} lng={h.coarse_lng} inOutage />
    </div>
  )
}
