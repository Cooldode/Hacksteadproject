// Live mode: real phones, synced through Supabase. Loaded lazily, so the demo
// link never downloads this file or supabase-js.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { RoleView } from '../components/RoleView'
import { Shell } from '../components/Shell'
import { Button, Card, EmptyState, Loading } from '../components/ui'
import { updateRow } from '../db/repo'
import { getDb } from '../db/schema'
import { startRealClock } from '../lib/clock'
import { DEFAULT_CONFIG } from '../lib/config'
import { buildGroupModel, liveLastSeen } from '../lib/householdModel'
import type { Household, HouseholdPrivate } from '../lib/types'
import { useApp } from '../state/useApp'
import { useNow } from '../state/hooks'
import { loadGroupData } from '../state/loadGroupData'
import type { PrivateDataApi, ViewCtx } from '../state/viewContext'
import { supabase } from '../sync/client'
import { startSync } from '../sync/sync'
import { SetupForm } from '../features/caregiver/SetupForm'
import { clearSession, loadSession, type LiveSession } from './session'
import { JoinScreen } from './JoinScreen'

export default function LiveApp() {
  const { setScreen } = useApp()
  const [session, setSession] = useState<LiveSession | null>(() => loadSession())
  useEffect(() => startRealClock(), [])

  if (!session) {
    return (
      <Shell mode="live" onExit={() => setScreen('landing')}>
        <JoinScreen onJoined={setSession} />
      </Shell>
    )
  }
  return (
    <LiveSessionView
      session={session}
      onLeave={() => {
        clearSession()
        setSession(null)
      }}
    />
  )
}

function LiveSessionView({ session, onLeave }: { session: LiveSession; onLeave: () => void }) {
  const { setScreen } = useApp()
  const db = getDb('live')
  const now = useNow(1000)
  const data = useLiveQuery(() => loadGroupData(db, session.groupId), [db, session.groupId])
  const me = data?.members.find((m) => m.id === session.memberId)

  // A resident's phone reports "last seen" for their household.
  const residentHousehold = data?.households.find((h) => h.resident_member_id === session.memberId)?.id ?? null
  useEffect(() => startSync({ db, groupId: session.groupId, heartbeatHouseholdId: residentHousehold }), [db, session.groupId, residentHousehold])

  const privateData: PrivateDataApi = useMemo(
    () => ({
      get: async (householdId) => {
        // Ask the server (which enforces who may see it); fall back to a local copy when offline.
        try {
          const { data: rows, error } = await supabase().rpc('get_household_private', { p_household_id: householdId })
          if (error) throw error
          const row = (rows as HouseholdPrivate[] | null)?.[0]
          if (row) {
            const local = await db.household_private.get(row.id)
            if (!local || local.sync_status !== 'pending') await db.household_private.put({ ...row, sync_status: 'synced' })
            return row
          }
          return (await db.household_private.where('household_id').equals(householdId).first()) ?? null
        } catch {
          return (await db.household_private.where('household_id').equals(householdId).first()) ?? null
        }
      },
    }),
    [db],
  )

  const group = useMemo(() => (data ? buildGroupModel(data, now, DEFAULT_CONFIG, liveLastSeen) : null), [data, now])

  if (!data || !group || !me) {
    return (
      <Shell mode="live" onExit={() => setScreen('landing')}>
        <Loading label="Loading your neighborhood…" />
        <Button variant="ghost" onClick={onLeave}>
          Leave this neighborhood on this device
        </Button>
      </Shell>
    )
  }

  // Residents see their household by the link the caregiver set (or one they created).
  const meWithHousehold = residentHousehold ? { ...me, household_id: residentHousehold } : me
  const ctx: ViewCtx = { mode: 'live', db, data, group, me: meWithHousehold, now, config: DEFAULT_CONFIG, privateData }

  return (
    <Shell
      mode="live"
      onExit={() => setScreen('landing')}
      top={
        <div role="region" aria-label="Your neighborhood" className="border-b border-night-800 bg-night-900 px-4 py-2 text-sm text-night-400">
          {data.group.name} · join code <span className="font-mono font-bold text-porch-200">{data.group.join_code}</span> · you're{' '}
          {me.display_name} ({me.role})
        </div>
      }
    >
      {me.role === 'resident' && !residentHousehold ? <ResidentLink ctx={ctx} /> : <RoleView ctx={ctx} role={me.role} />}
      <div className="mt-8">
        <Button variant="ghost" onClick={onLeave}>
          Leave this neighborhood on this device
        </Button>
      </div>
    </Shell>
  )
}

/** A resident who just joined: their caregiver links them, or they set up their own household. */
function ResidentLink({ ctx }: { ctx: ViewCtx }) {
  const [creating, setCreating] = useState(false)
  const unclaimed = ctx.data.households.filter((h) => h.resident_member_id == null && h.caregiver_member_id == null)
  if (creating) return <SetupForm ctx={ctx} onDone={() => setCreating(false)} onCancel={() => setCreating(false)} />
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Welcome, {ctx.me.display_name}.</h1>
      <Card>
        <p className="text-lg">
          If a family member set up your household, ask them to open <strong>Setup</strong> and link your phone ("Resident's phone").
        </p>
      </Card>
      {unclaimed.length > 0 && (
        <Card>
          <p className="mb-2 font-semibold">Or pick your household:</p>
          <div className="grid gap-2">
            {unclaimed.map((h) => (
              <Button key={h.id} onClick={() => updateRow<Household>(ctx.db, 'households', h.id, { resident_member_id: ctx.me.id })}>
                {h.resident_name}
              </Button>
            ))}
          </div>
        </Card>
      )}
      <Button variant="primary" className="w-full" onClick={() => setCreating(true)}>
        Set up my household myself
      </Button>
      {ctx.data.households.length === 0 && <EmptyState>No households in this neighborhood yet.</EmptyState>}
    </div>
  )
}
