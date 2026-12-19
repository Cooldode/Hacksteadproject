// Maria's screen: alerts, remote countdown, check-in status, and setup.

import { useEffect, useState } from 'react'
import { Call911Button, PhoneLink } from '../../components/Call911Button'
import { LeaveByCard, NeedCard } from '../../components/Countdown'
import { PrepBanner } from '../../components/PrepBanner'
import { Timeline } from '../../components/Timeline'
import { Banner, Button, Card, EmptyState, SectionTitle, StateBadge, Tabs } from '../../components/ui'
import { addEvent } from '../../db/repo'
import { HOUR } from '../../lib/config'
import { needsAttention, powerIsOut } from '../../lib/escalation'
import type { HouseholdModel } from '../../lib/householdModel'
import { NEED_LABELS } from '../../lib/runtime'
import { formatClock, formatDuration } from '../../lib/time'
import type { EventType, HouseholdPrivate } from '../../lib/types'
import type { ViewCtx } from '../../state/viewContext'
import { Board } from '../board/Board'
import { Checklist } from './Checklist'
import { SetupForm } from './SetupForm'

type Tab = 'status' | 'setup' | 'checklist' | 'board'

export function CaregiverView({ ctx }: { ctx: ViewCtx }) {
  const mine = ctx.group.households.filter((m) => m.household.caregiver_member_id === ctx.me.id)
  const [selected, setSelected] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('status')
  const [creating, setCreating] = useState(false)

  const current = mine.find((m) => m.household.id === selected) ?? mine[0]

  if (creating || mine.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Set up a household</h1>
        <SetupForm ctx={ctx} onDone={() => setCreating(false)} onCancel={mine.length ? () => setCreating(false) : undefined} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="sr-only">Caregiver: {current.household.resident_name}</h1>
      {mine.length > 1 && (
        <select
          className="w-full rounded-xl border border-night-600 bg-night-900 p-3"
          value={current.household.id}
          onChange={(e) => setSelected(e.target.value)}
          aria-label="Household"
        >
          {mine.map((m) => (
            <option key={m.household.id} value={m.household.id}>
              {m.household.resident_name}
            </option>
          ))}
        </select>
      )}
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'status', label: current.household.resident_name.split(' ')[0], dot: needsAttention(current.esc.state) },
          { value: 'setup', label: 'Setup' },
          { value: 'checklist', label: 'Checklist' },
          { value: 'board', label: 'Board' },
        ]}
      />
      {tab === 'status' && <Status ctx={ctx} m={current} />}
      {tab === 'setup' && <SetupForm key={current.household.id} ctx={ctx} household={current.household} onDone={() => setTab('status')} />}
      {tab === 'checklist' && <Checklist ctx={ctx} household={current.household} />}
      {tab === 'board' && <Board ctx={ctx} />}
      {tab === 'status' && (
        <Button variant="ghost" onClick={() => setCreating(true)}>
          + Set up another household
        </Button>
      )}
    </div>
  )
}

function Status({ ctx, m }: { ctx: ViewCtx; m: HouseholdModel }) {
  const { db, me, now, data } = ctx
  const h = m.household
  const first = h.resident_name.split(' ')[0]
  const [priv, setPriv] = useState<HouseholdPrivate | null>(null)
  useEffect(() => {
    let alive = true
    ctx.privateData.get(h.id).then((p) => alive && setPriv(p)).catch(() => alive && setPriv(null))
    return () => {
      alive = false
    }
  }, [ctx.privateData, h.id])

  const names = Object.fromEntries(data.members.map((x) => [x.id, x.display_name.split(' (')[0]]))
  const act = (type: EventType) => addEvent(db, { group_id: h.group_id, household_id: h.id, actor_member_id: me.id, type })
  const events = data.events.filter((e) => e.household_id === h.id)
  const state = m.esc.state
  // e.g. "Oxygen backup ~4h 15m left (estimate)." for the life-critical need that runs out first.
  const limiting = [...m.needs].filter((n) => n.lifeCritical).sort((a, b) => a.remainingHours - b.remainingHours)[0]
  const critLine =
    limiting && m.esc.outageStartedAt != null
      ? `${NEED_LABELS[limiting.need]} backup ~${formatDuration(limiting.remainingHours * HOUR)} left (estimate).`
      : ''
  const landline = priv?.landline ? (
    <PhoneLink
      number={priv.landline}
      label={`Call ${first}'s landline`}
      className="flex min-h-11 w-full items-center justify-center rounded-xl border border-night-600 bg-night-800 px-4 font-semibold"
    />
  ) : null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-2xl font-bold">{h.resident_name}</h2>
        <StateBadge state={state} />
      </div>

      {(state === 'CHECK_IN_MISSED' || state === 'UNREACHABLE') && (
        <Banner tone="warn">
          <p className="text-lg font-bold">
            {first} missed the {m.esc.deadline ? formatClock(m.esc.deadline) : ''} check-in. {critLine}
          </p>
          <p className="mt-1 text-sm">
            {state === 'UNREACHABLE'
              ? `${first}'s phone isn't reachable. That can mean a dead battery or no signal, not necessarily that something is wrong.`
              : `${first}'s phone is online, but nobody tapped "I'm OK".`}{' '}
            If you don't respond, nearby verified neighbors will be asked to check at{' '}
            {m.esc.deadline ? formatClock(m.esc.deadline + ctx.config.caregiverTimeoutMin * 60_000) : 'soon'}.
          </p>
          <div className="mt-3 grid gap-2">
            <Button variant="primary" onClick={() => act('caregiver_ack')}>
              I'm handling it
            </Button>
            <Button onClick={() => act('need_help')}>Ask a neighbor to check now</Button>
            {landline}
          </div>
        </Banner>
      )}

      {state === 'UNREACHABLE_AREA_OUTAGE' && (
        <Banner tone="info">
          <p className="text-lg font-bold">Likely an area-wide network outage.</p>
          <p className="mt-1 text-sm">
            {first} and several neighbors are unreachable, and nearby neighbors are probably offline too, so automatic wellness requests are paused. Try{' '}
            {first}'s landline or your local non-emergency line. If {first}'s life-critical backup is running out, call 911. {critLine}
          </p>
          <div className="mt-3 grid gap-2">
            {landline}
            <Button onClick={() => act('caregiver_ack')}>I'm handling it</Button>
            <Call911Button compact />
          </div>
        </Banner>
      )}

      {state === 'CAREGIVER_HANDLING' && (
        <Banner tone="info">
          <p className="font-bold">You're handling it.</p>
          <p className="mt-1 text-sm">Neighbors won't be asked unless this lasts more than {ctx.config.caregiverAckValidMin} minutes.</p>
          <div className="mt-3 grid gap-2">
            <Button onClick={() => act('need_help')}>Ask a neighbor to check now</Button>
            {landline}
          </div>
        </Banner>
      )}

      {state === 'NEIGHBORS_NOTIFIED' && (
        <Banner tone="danger">
          <p className="text-lg font-bold">Wellness check open for nearby verified neighbors to view.</p>
          <p className="mt-1 text-sm">{critLine}</p>
          <div className="mt-3 grid gap-2">
            {landline}
            <Call911Button compact />
          </div>
        </Banner>
      )}

      {state === 'NEIGHBOR_EN_ROUTE' && (
        <Banner tone="info">
          <p className="text-lg font-bold">
            {m.esc.acceptedBy ? names[m.esc.acceptedBy] : 'A neighbor'} is on the way to {first}.
          </p>
        </Banner>
      )}

      {(state === 'EMERGENCY_911' || state === 'NEEDS_SUPPLIES') && (
        <Banner tone={state === 'EMERGENCY_911' ? 'danger' : 'warn'}>
          <p className="text-lg font-bold">{m.esc.reasons[0]}</p>
          {m.esc.reasons.slice(1).map((r) => (
            <p key={r} className="text-sm">
              {r}
            </p>
          ))}
          <div className="mt-3 grid gap-2">
            {landline}
            <Button onClick={() => act('case_closed')}>Close this case (it's been handled)</Button>
          </div>
        </Banner>
      )}

      {state === 'OK' && (
        <Banner tone="ok">
          <p className="font-bold">{m.esc.reasons[0]}</p>
          {m.esc.reasons.slice(1).map((r) => (
            <p key={r} className="text-sm">
              {r}
            </p>
          ))}
        </Banner>
      )}

      {!powerIsOut(m.esc) && <PrepBanner mode={ctx.mode} lat={h.coarse_lat} lng={h.coarse_lng} inOutage={false} />}

      {m.needs.length === 0 ? (
        <EmptyState>No devices added yet. Add them in Setup.</EmptyState>
      ) : (
        m.needs.map((n) => <NeedCard key={n.need} need={n} inOutage={powerIsOut(m.esc)} />)
      )}
      {m.leaveBy && <LeaveByCard leaveBy={m.leaveBy} now={now} />}

      <Card>
        <SectionTitle>Recent activity</SectionTitle>
        <Timeline events={events} names={names} now={now} />
        {m.lastSeenAt != null && powerIsOut(m.esc) && (
          <p className="mt-3 text-xs text-night-400">
            {first}'s phone last synced {now - m.lastSeenAt < 60_000 ? 'just now' : `at ${formatClock(m.lastSeenAt)}`}.
          </p>
        )}
      </Card>

      <div className="grid gap-2">
        {!powerIsOut(m.esc) ? (
          <Button onClick={() => act('outage_start')}>Power's out at {first}'s</Button>
        ) : (
          <Button onClick={() => act('outage_end')}>Power's back on at {first}'s</Button>
        )}
      </div>
    </div>
  )
}
