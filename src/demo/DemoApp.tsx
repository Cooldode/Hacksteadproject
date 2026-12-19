// Demo mode: runs fully on one device with NO backend. Nothing in this file
// (or anything it imports) talks to Supabase. Acceptance test 4e checks that.

import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Shell } from '../components/Shell'
import { Loading } from '../components/ui'
import { getDb } from '../db/schema'
import { DEMO_IDS } from '../db/seed'
import { DEFAULT_CONFIG } from '../lib/config'
import { buildGroupModel, demoLastSeen } from '../lib/householdModel'
import type { Role } from '../lib/types'
import { useApp } from '../state/useApp'
import { useNow } from '../state/hooks'
import { loadGroupData } from '../state/loadGroupData'
import type { PrivateDataApi, ViewCtx } from '../state/viewContext'
import { RoleView } from '../components/RoleView'
import { DemoBar } from './DemoBar'
import { demoTick, ensureDemoSeeded, resetDemo } from './demoEngine'

const PERSONA: Record<Role, string> = {
  resident: DEMO_IDS.walt,
  caregiver: DEMO_IDS.maria,
  neighbor: DEMO_IDS.jordan,
  captain: DEMO_IDS.denise,
}

export function DemoApp() {
  const { role, setRole, setScreen } = useApp()
  const [ready, setReady] = useState(false)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ensureDemoSeeded()
      .then(() => setReady(true))
      .catch((e) => setError(String(e)))
  }, [])

  // Simulated residents check in on time (demo only).
  useEffect(() => {
    if (!ready) return
    let working = false
    const id = setInterval(() => {
      if (working) return
      working = true
      void demoTick().catch(() => setError('Could not update the simulation.'))
        .finally(() => { working = false })
    }, 1000)
    return () => clearInterval(id)
  }, [ready, version])

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- version forces a fresh DB handle after reset
  const db = useMemo(() => getDb('demo'), [version])
  const data = useLiveQuery(() => (ready ? loadGroupData(db, DEMO_IDS.group) : undefined), [db, ready])
  const now = useNow(1000)
  const group = useMemo(() => (data ? buildGroupModel(data, now, DEFAULT_CONFIG, demoLastSeen) : null), [data, now])

  const privateData: PrivateDataApi = useMemo(
    () => ({
      // Demo: fictional data, revealed locally. The neighbor screen only asks after accepting.
      get: async (householdId) => (await db.household_private.where('household_id').equals(householdId).first()) ?? null,
    }),
    [db],
  )

  const onReset = useCallback(async () => {
    setReady(false)
    setError(null)
    try {
      await resetDemo()
      setVersion((v) => v + 1)
      setReady(true)
    } catch {
      setError('Could not reset the demo. Close other Porchlight tabs and try again.')
    }
  }, [])

  if (error) return <Shell mode="demo" onExit={() => setScreen('landing')}><p role="alert" className="text-red-200">{error}</p><button type="button" onClick={() => void onReset()}>Retry demo setup</button></Shell>
  if (!ready || !data || !group) {
    return (
      <Shell mode="demo" onExit={() => setScreen('landing')}>
        <Loading label="Loading the fictional neighborhood…" />
      </Shell>
    )
  }
  const me = data.members.find((m) => m.id === PERSONA[role])!
  const ctx: ViewCtx = { mode: 'demo', db, data, group, me, now, config: DEFAULT_CONFIG, privateData }

  return (
    <Shell
      mode="demo"
      onExit={() => setScreen('landing')}
      top={<DemoBar role={role} setRole={setRole} group={group} data={data} now={now} onReset={onReset} />}
    >
      <RoleView ctx={ctx} role={role} />
    </Shell>
  )
}
