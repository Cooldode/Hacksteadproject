// Live mode is for private multi-phone testing with fictional data.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Call911Bar } from '../components/Call911Button'
import { RoleView } from '../components/RoleView'
import { Shell } from '../components/Shell'
import { Button, Card, EmptyState, Loading } from '../components/ui'
import { getDb } from '../db/schema'
import { startRealClock } from '../lib/clock'
import { DEFAULT_CONFIG } from '../lib/config'
import { buildGroupModel, liveLastSeen } from '../lib/householdModel'
import type { HouseholdPrivate } from '../lib/types'
import { useApp } from '../state/useApp'
import { useNow } from '../state/hooks'
import { loadGroupData } from '../state/loadGroupData'
import type { PrivateDataApi, ViewCtx } from '../state/viewContext'
import { supabase } from '../sync/client'
import { isNetworkError, startSync } from '../sync/sync'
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
  const [inviteMessage, setInviteMessage] = useState<string | null>(null)
  const [renewing, setRenewing] = useState(false)
  const data = useLiveQuery(() => loadGroupData(db, session.groupId), [db, session.groupId])
  const me = data?.members.find((m) => m.id === session.memberId)

  // A resident's phone reports "last seen" for their household.
  const residentHousehold = data?.households.find((h) => h.resident_member_id === session.memberId)?.id ?? null
  useEffect(() => startSync({ db, groupId: session.groupId, heartbeatHouseholdId: residentHousehold }), [db, session.groupId, residentHousehold])

  const memberId = session.memberId
  const groupId = session.groupId
  const privateData: PrivateDataApi = useMemo(
    () => ({
      get: async (householdId) => {
        // Only the current household owner can reuse a local draft. An accepted
        // neighbor reads from the server after permission has been confirmed.
        const household = await db.households.get(householdId)
        const owns = household?.group_id === groupId &&
          (household.caregiver_member_id === memberId || household.resident_member_id === memberId)
        const draft = owns ? await db.household_private.where('household_id').equals(householdId).first() : undefined
        if (draft?.sync_status === 'pending') return draft
        const { data: rows, error } = await supabase().rpc('get_household_private', { p_household_id: householdId })
        if (error) {
          if (owns && isNetworkError(error)) throw new Error('Private details need a connection')
          return null
        }
        const row = (rows as HouseholdPrivate[] | null)?.[0] ?? null
        if (draft?.sync_status === 'synced') await db.household_private.delete(draft.id)
        return row
      },
    }),
    [db, groupId, memberId],
  )

  // The live test database has no verified destination availability feed.
  const group = useMemo(() => (data ? buildGroupModel({ ...data, places: [] }, now, DEFAULT_CONFIG, liveLastSeen) : null), [data, now])

  if (!data || !group || !me) {
    return (
      <Shell mode="live" onExit={() => setScreen('landing')}>
        <Loading label="Loading your neighborhood…" />
        <Button variant="ghost" onClick={onLeave}>
          Return to join screen
        </Button>
      </Shell>
    )
  }

  // Residents see their household by the link the caregiver set (or one they created).
  const renewInvite = async () => {
    setRenewing(true)
    try {
      const { data: code, error } = await supabase().rpc('renew_group_invitation', { gid: groupId })
      if (error) throw error
      setInviteMessage(`New invitation, valid for 24 hours: ${code}`)
    } catch {
      setInviteMessage('Could not renew the invitation. Check your connection and try again.')
    } finally {
      setRenewing(false)
    }
  }
  const meWithHousehold = residentHousehold ? { ...me, household_id: residentHousehold } : me
  const ctx: ViewCtx = { mode: 'live', db, data, group, me: meWithHousehold, now, config: DEFAULT_CONFIG, privateData }

  return (
    <Shell
      mode="live"
      onExit={() => setScreen('landing')}
      top={
        <div role="region" aria-label="Your neighborhood" className="border-b border-night-800 bg-night-900 px-4 py-2 text-sm text-night-400">
          {data.group.name} · {me.display_name} ({me.role})
          {me.role === 'captain' && (
            <div>
              <p className="break-all">Join code <span className="font-mono font-bold text-porch-200">{data.group.join_code}</span> · valid for 24 hours after issue</p>
              <Button size="sm" disabled={renewing} onClick={() => void renewInvite()}>Renew invitation</Button>
              {inviteMessage && <p role="status" className="break-all">{inviteMessage}</p>}
            </div>
          )}
        </div>
      }
    >
      {me.role === 'resident' && !residentHousehold ? <ResidentLink ctx={ctx} /> : <RoleView ctx={ctx} role={me.role} />}
      <div className="mt-8">
        <Button variant="ghost" onClick={onLeave}>
          Return to join screen
        </Button>
      </div>
    </Shell>
  )
}

/** A resident who just joined: their caregiver links them, or they set up their own household. */
function ResidentLink({ ctx }: { ctx: ViewCtx }) {
  const [creating, setCreating] = useState(false)
  if (creating) return <><SetupForm ctx={ctx} onDone={() => setCreating(false)} onCancel={() => setCreating(false)} /><Call911Bar /></>
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Welcome, {ctx.me.display_name}.</h1>
      <Card>
        <p className="text-lg">
          If a family member set up your household, ask them to open <strong>Setup</strong> and link your phone ("Resident's phone").
        </p>
      </Card>
      <Button variant="primary" className="w-full" onClick={() => setCreating(true)}>
        Set up my household myself
      </Button>
      <Call911Bar />
      {ctx.data.households.length === 0 && <EmptyState>No households in this neighborhood yet.</EmptyState>}
    </div>
  )
}
