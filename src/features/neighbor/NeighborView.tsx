// Jordan's screen: wellness-check requests nearby, accepting one (which is the
// only moment the exact address and access notes are revealed), and reporting
// the result. Call 911 is always one tap away.

import { useEffect, useState } from 'react'
import { Call911Bar, PhoneLink } from '../../components/Call911Button'
import { useIsDemo } from '../../state/demoContext'
import { Banner, Button, Card, EmptyState, SectionTitle, StateBadge, Tabs } from '../../components/ui'
import { addEvent } from '../../db/repo'
import { DEMO_EMERGENCY_NOTE, EMERGENCY_CALL_TARGET, triggerEmergency } from '../../lib/emergency'
import { formatDistance } from '../../lib/geo'
import type { HouseholdModel } from '../../lib/householdModel'
import type { EventType, HouseholdPrivate } from '../../lib/types'
import { wellnessFor } from '../../lib/wellness'
import type { ViewCtx } from '../../state/viewContext'
import { Board } from '../board/Board'

type Tab = 'checks' | 'board'

export function NeighborView({ ctx }: { ctx: ViewCtx }) {
  const [tab, setTab] = useState<Tab>('checks')
  const view = wellnessFor(ctx.me, ctx.group, ctx.config)
  return (
    <div className="space-y-4">
      <h1 className="sr-only">Neighbor: wellness checks and needs</h1>
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'checks', label: 'Wellness checks', dot: view.open.length > 0 },
          { value: 'board', label: 'Needs & offers' },
        ]}
      />
      {tab === 'checks' ? <Checks ctx={ctx} view={view} /> : <Board ctx={ctx} />}
      <Call911Bar />
    </div>
  )
}

function Checks({ ctx, view }: { ctx: ViewCtx; view: ReturnType<typeof wellnessFor> }) {
  const { db, me } = ctx
  const accept = (m: HouseholdModel) =>
    addEvent(db, { group_id: m.household.group_id, household_id: m.household.id, actor_member_id: me.id, type: 'neighbor_accept' })

  return (
    <div className="space-y-4">
      {view.blockers.length > 0 && (
        <Banner tone="info">
          <p className="font-semibold">You won't get wellness-check requests yet.</p>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {view.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </Banner>
      )}

      {view.mine.map((m) => (
        <ActiveCheck key={m.household.id} ctx={ctx} m={m} />
      ))}

      <section>
        <SectionTitle>Requests near you</SectionTitle>
        {view.open.length === 0 ? (
          <EmptyState>
            {ctx.group.stats.areaOutage
              ? 'Likely an area network outage. Requests are paused because most people are probably offline.'
              : 'No one nearby needs a check right now. You\'ll see requests here if a neighbor misses a check-in and their caregiver doesn\'t respond.'}
          </EmptyState>
        ) : (
          <div className="space-y-3">
            {view.open.map(({ model, km }) => (
              <Card key={model.household.id} className="border-red-700">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold">{model.household.resident_name}</p>
                    <p className="text-sm text-night-400">About {formatDistance(km)} away · exact address shown after you accept</p>
                  </div>
                  <StateBadge state={model.esc.state} />
                </div>
                <ul className="mt-2 space-y-0.5 text-sm text-night-200">
                  {model.priorityReasons.map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
                <Button variant="primary" className="mt-3 w-full" onClick={() => accept(model)}>
                  Accept wellness check
                </Button>
                <p className="mt-2 text-xs text-night-400">Only accept if you can go now and it's safe to travel.</p>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function ActiveCheck({ ctx, m }: { ctx: ViewCtx; m: HouseholdModel }) {
  const demo = useIsDemo()
  const [priv, setPriv] = useState<HouseholdPrivate | null | 'denied'>(null)
  const [note, setNote] = useState('')
  const [askNote, setAskNote] = useState(false)
  const h = m.household
  useEffect(() => {
    let alive = true
    ctx.privateData
      .get(h.id)
      .then((p) => alive && setPriv(p ?? 'denied'))
      .catch(() => alive && setPriv('denied'))
    return () => {
      alive = false
    }
  }, [ctx.privateData, h.id])

  const report = (type: EventType, n = '') =>
    addEvent(ctx.db, { group_id: h.group_id, household_id: h.id, actor_member_id: ctx.me.id, type, note: n })
  const emergencyBase = { group_id: h.group_id, household_id: h.id, actor_member_id: ctx.me.id }

  return (
    <Card className="border-violet-600">
      <SectionTitle>Your wellness check</SectionTitle>
      <p className="text-xl font-bold">{h.resident_name}</p>
      {priv === null && <p className="text-sm text-night-400">Loading address…</p>}
      {priv === 'denied' && <p className="text-sm text-amber-200">Couldn't load the address. Check your connection, or call the caregiver.</p>}
      {priv && priv !== 'denied' && (
        <div className="mt-2 space-y-1">
          <p className="text-lg">{priv.address_label || 'Address not entered'}</p>
          <a
            className="text-porch-300 underline"
            href={`https://www.openstreetmap.org/?mlat=${priv.exact_lat}&mlon=${priv.exact_lng}#map=18/${priv.exact_lat}/${priv.exact_lng}`}
            target="_blank"
            rel="noreferrer"
          >
            Open map at the exact spot
          </a>
          {priv.access_notes && <p className="rounded-lg bg-night-800 p-2 text-sm">Access: {priv.access_notes}</p>}
          {priv.landline && <PhoneLink number={priv.landline} label="Call their landline first" className="block text-left text-porch-300 underline" />}
        </div>
      )}
      <ul className="mt-2 text-sm text-night-200">
        {m.priorityReasons.map((r) => (
          <li key={r}>• {r}</li>
        ))}
      </ul>

      <p className="mt-3 font-semibold">How is {h.resident_name.split(' ')[0]}?</p>
      {askNote ? (
        <div className="mt-2 space-y-2">
          <textarea
            className="w-full rounded-lg border border-night-600 bg-night-950 p-2"
            rows={2}
            placeholder="What's needed? (e.g. charged battery, a ride to the warming center)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button variant="primary" className="w-full" onClick={() => report('result_needs_supplies', note.trim())}>
            Send: needs supplies or help
          </Button>
          <Button className="w-full" onClick={() => setAskNote(false)}>
            Back
          </Button>
        </div>
      ) : (
        <div className="mt-2 grid gap-2">
          <Button variant="ok" onClick={() => report('result_ok')}>
            Checked: OK
          </Button>
          <Button variant="primary" onClick={() => setAskNote(true)}>
            Needs supplies or help
          </Button>
          {demo ? (
            <button
              type="button"
              onClick={() => void triggerEmergency(ctx.db, emergencyBase, DEMO_EMERGENCY_NOTE)}
              className="flex min-h-11 items-center justify-center rounded-xl bg-red-600 px-4 font-bold text-white"
            >
              Emergency: calling 911 (demo, won't dial)
            </button>
          ) : (
            <a
              href={EMERGENCY_CALL_TARGET}
              onClick={() => void triggerEmergency(ctx.db, emergencyBase)}
              className="flex min-h-11 items-center justify-center rounded-xl bg-red-600 px-4 font-bold text-white"
            >
              Emergency: calling 911
            </a>
          )}
        </div>
      )}
    </Card>
  )
}
