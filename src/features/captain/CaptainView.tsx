// F5: Denise's dashboard. Who's at risk, who hasn't been checked on, what's
// unmet. The list is sorted by a transparent priority and every row says why.

import { lazy, Suspense, useState } from 'react'
import { Call911Button } from '../../components/Call911Button'
import { Banner, Button, Card, EmptyState, SectionTitle, StateBadge, Tabs } from '../../components/ui'
import { addEvent, insertRow, setMemberVerified, updateRow } from '../../db/repo'
import type { Place } from '../../lib/types'
import { formatDistance, haversineKm } from '../../lib/geo'
import { needsAttention, powerIsOut } from '../../lib/escalation'
import type { ViewCtx } from '../../state/viewContext'
import { useBrowserOnline } from '../../state/hooks'
import { Board } from '../board/Board'

const MapView = lazy(() => import('../../components/MapView'))
const LocationPicker = lazy(() => import('../../components/LocationPicker'))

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
        <p className="rounded-xl bg-night-800 p-3 text-sm text-night-400">
          {online ? 'Map hidden.' : "Offline: the map needs a connection (OpenStreetMap's free map tiles can't be used offline). The list below works offline."}
        </p>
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

      <PlacesCard ctx={ctx} />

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

/**
 * Places with power (warming centers, buildings on a generator). Leave-by times
 * use the nearest one. Demo places are fictional samples; in live mode the
 * captain adds real ones they have confirmed.
 */
function PlacesCard({ ctx }: { ctx: ViewCtx }) {
  const { db, data } = ctx
  const online = useBrowserOnline()
  const center = { lat: data.group.center_lat, lng: data.group.center_lng }
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState<'warming_center' | 'has_power'>('warming_center')
  const [hours, setHours] = useState('')
  const [pos, setPos] = useState(center)
  const [error, setError] = useState<string | null>(null)
  const places = data.places.filter((p) => p.type !== 'fire_station')

  const reset = () => {
    setAdding(false)
    setName('')
    setHours('')
    setType('warming_center')
    setPos(center)
    setError(null)
  }
  const save = async () => {
    if (!name.trim()) return setError('Enter the place name.')
    try {
      await insertRow<Place>(db, 'places', {
        group_id: data.group.id,
        name: name.trim(),
        type,
        lat: pos.lat,
        lng: pos.lng,
        hours: hours.trim(),
        notes: '',
        is_sample: false,
      })
      reset()
    } catch {
      setError("Couldn't save the place on this device. Try again.")
    }
  }

  return (
    <Card>
      <SectionTitle>Places with power</SectionTitle>
      <p className="text-sm text-night-400">Leave-by times use the nearest place here. Add only places you have confirmed.</p>
      {places.length === 0 ? (
        <p className="mt-2 text-sm text-night-300">None yet. Without one, leave-by times assume about 15 minutes of travel.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {places.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-2 rounded-lg bg-night-950 p-2 text-sm">
              <span>
                <span className="font-semibold">{p.name}</span>
                {p.is_sample && <span className="text-night-400"> (sample)</span>}
                <span className="block text-night-400">
                  {p.type === 'warming_center' ? 'Warming center' : 'Has power'}
                  {p.hours ? ` · ${p.hours}` : ''} · {formatDistance(haversineKm(center.lat, center.lng, p.lat, p.lng))} from the neighborhood center
                </span>
              </span>
              {!p.is_sample && (
                <Button size="sm" variant="ghost" onClick={() => void updateRow<Place>(db, 'places', p.id, { deleted: true })} aria-label={`Remove ${p.name}`}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <div className="mt-3 space-y-2">
          <label className="block text-sm font-semibold">
            Name
            <input className="w-full rounded-lg border border-night-600 bg-night-950 px-3 py-2 text-base" value={name} onChange={(e) => setName(e.target.value)} placeholder="Public library" />
          </label>
          <label className="block text-sm font-semibold">
            Type
            <select className="w-full rounded-lg border border-night-600 bg-night-950 px-3 py-2 text-base" value={type} onChange={(e) => setType(e.target.value as 'warming_center' | 'has_power')}>
              <option value="warming_center">Warming center</option>
              <option value="has_power">Has power (generator, other building)</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Hours (optional)
            <input className="w-full rounded-lg border border-night-600 bg-night-950 px-3 py-2 text-base" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="Open 24 hours during outages" />
          </label>
          {online ? (
            <Suspense fallback={<div className="h-56 rounded-xl bg-night-800" />}>
              <p className="text-sm text-night-400">Tap the map where the place is.</p>
              <LocationPicker lat={pos.lat} lng={pos.lng} onPick={(lat, lng) => setPos({ lat, lng })} />
            </Suspense>
          ) : (
            <p className="text-sm text-night-400">Offline: the place will be saved at the neighborhood center. To set the exact spot, remove it and add it again when you're back online.</p>
          )}
          {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
          <div className="flex gap-2">
            <Button variant="primary" onClick={() => void save()}>Save place</Button>
            <Button variant="ghost" onClick={reset}>Cancel</Button>
          </div>
        </div>
      ) : (
        <Button className="mt-3" size="sm" onClick={() => setAdding(true)}>Add a place with power</Button>
      )}
    </Card>
  )
}
