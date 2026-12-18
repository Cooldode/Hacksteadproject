// F5: Denise's dashboard. Who's at risk, who hasn't been checked on, what's
// unmet. The list is sorted by a transparent priority and every row says why.

import { lazy, Suspense, useState } from 'react'
import { Call911Button } from '../../components/Call911Button'
import { Banner, Button, Card, EmptyState, SectionTitle, StateBadge, Tabs } from '../../components/ui'
import { addEvent, setMemberVerified } from '../../db/repo'
import { needsAttention, powerIsOut } from '../../lib/escalation'
import type { ViewCtx } from '../../state/viewContext'
import { useBrowserOnline } from '../../state/hooks'
import { Board } from '../board/Board'

const MapView = lazy(() => import('../../components/MapView'))

type Tab = 'dashboard' | 'board' | 'neighbors'

export function CaptainView({ ctx }: { ctx: ViewCtx }) {
  const [tab, setTab] = useState<Tab>('dashboard')
  const attention = ctx.group.counters.notChecked > 0 || ctx.group.stats.areaOutage
  return (
    <div className="space-y-4">
      <h1 className="sr-only">Block captain dashboard</h1>
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'dashboard', label: 'Dashboard', dot: attention },
          { value: 'board', label: 'Board' },
          { value: 'neighbors', label: 'Neighbors' },
        ]}
      />
      {tab === 'dashboard' && <Dashboard ctx={ctx} />}
      {tab === 'board' && <Board ctx={ctx} />}
      {tab === 'neighbors' && <Neighbors ctx={ctx} />}
    </div>
  )
}

function Dashboard({ ctx }: { ctx: ViewCtx }) {
  const { group, data } = ctx
  const online = useBrowserOnline()
  const [showMap, setShowMap] = useState(true)
  const [selected, setSelected] = useState<string | null>(null)
  const c = group.counters
  const anyOutage = c.inOutage > 0

  const declare = async (type: 'outage_start' | 'outage_end') => {
    for (const m of group.households) {
      const inOutage = powerIsOut(m.esc)
      if ((type === 'outage_start' && !inOutage) || (type === 'outage_end' && inOutage)) {
        await addEvent(ctx.db, { group_id: data.group.id, household_id: m.household.id, actor_member_id: ctx.me.id, type })
      }
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <Counter label="In outage" value={c.inOutage} />
        <Counter label="Checked on" value={c.checkedOn} tone="ok" />
        <Counter label="Not yet checked" value={c.notChecked} tone={c.notChecked ? 'warn' : undefined} />
        <Counter label="Open needs" value={c.openNeeds} tone={c.openNeeds ? 'warn' : undefined} />
        <Counter label="Open offers" value={c.openOffers} />
        <Counter label="Households" value={group.households.length} />
      </div>

      {group.stats.areaOutage && (
        <Banner tone="info">
          <p className="font-bold">
            Likely area network outage: {group.stats.silentOverdue} of {group.stats.enrolledInOutage} check-in households unreachable.
          </p>
          <p className="mt-1 text-sm">
            Wellness-check requests are paused for unreachable households (neighbors are probably offline too). Sorted by last-known risk below. Consider door-to-door checks starting at the top.
          </p>
        </Banner>
      )}

      {online && showMap ? (
        <Suspense fallback={<div className="h-72 rounded-2xl bg-night-800" />}>
          <MapView center={{ lat: data.group.center_lat, lng: data.group.center_lng }} households={group.households} places={data.places} onSelect={setSelected} />
        </Suspense>
      ) : (
        <p className="rounded-xl bg-night-800 p-3 text-sm text-night-400">{online ? 'Map hidden.' : 'Offline: map unavailable, showing the list.'}</p>
      )}
      {online && (
        <Button size="sm" variant="ghost" onClick={() => setShowMap((s) => !s)}>
          {showMap ? 'Hide map' : 'Show map'}
        </Button>
      )}

      <section>
        <SectionTitle>Households by priority</SectionTitle>
        {group.households.length === 0 ? (
          <EmptyState>No households yet. Share the join code: {data.group.join_code}</EmptyState>
        ) : (
          <ol className="space-y-2">
            {group.households.map((m, i) => (
              <li
                key={m.household.id}
                className={`rounded-xl border p-3 ${selected === m.household.id ? 'border-porch-400' : needsAttention(m.esc.state) ? 'border-night-600 bg-night-900' : 'border-night-800 bg-night-900/60'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">
                    <span className="mr-2 text-night-400 tabular-nums">{i + 1}.</span>
                    {m.household.resident_name}
                  </p>
                  <StateBadge state={m.esc.state} />
                </div>
                <p className="mt-1 text-sm text-night-400">{m.priorityReasons.join(' · ') || 'No devices registered'}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="grid gap-2">
        {anyOutage ? (
          <Button onClick={() => declare('outage_end')}>Power's back for the whole neighborhood</Button>
        ) : (
          <Button onClick={() => declare('outage_start')}>Declare an outage for the whole neighborhood</Button>
        )}
        <Call911Button compact />
      </div>
    </div>
  )
}

function Counter({ label, value, tone }: { label: string; value: number; tone?: 'ok' | 'warn' }) {
  const color = tone === 'ok' ? 'text-emerald-300' : tone === 'warn' ? 'text-amber-300' : 'text-night-200'
  return (
    <div className="rounded-xl border border-night-700 bg-night-900 p-2">
      <p className={`text-2xl font-extrabold tabular-nums ${color}`}>{value}</p>
      <p className="text-xs text-night-400">{label}</p>
    </div>
  )
}

function Neighbors({ ctx }: { ctx: ViewCtx }) {
  const members = ctx.data.members.filter((m) => m.role === 'neighbor' || m.role === 'captain')
  return (
    <div className="space-y-3">
      <p className="text-sm text-night-400">
        Only verified neighbors who opted in get wellness-check requests and can see an address after accepting. Verify people you know in person.
        (Simulated trust model for the hackathon.)
      </p>
      {members.map((m) => (
        <Card key={m.id}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-semibold">{m.display_name}</p>
              <p className="text-xs text-night-400">
                {m.skills.join(', ') || 'No skills listed'} · {m.opted_in_wellness ? 'does wellness checks' : 'not doing wellness checks'}
              </p>
            </div>
            {m.role === 'captain' ? (
              <span className="text-xs text-night-400">Captain</span>
            ) : (
              <Button size="sm" variant={m.verified ? 'secondary' : 'primary'} onClick={() => setMemberVerified(ctx.db, m, !m.verified)}>
                {m.verified ? 'Verified ✓' : 'Verify'}
              </Button>
            )}
          </div>
        </Card>
      ))}
    </div>
  )
}
