import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { PorchlightDB } from '../db/schema'
import { addEvent, softDelete, updateRow } from '../db/repo'
import { DEFAULT_CONFIG } from '../lib/config'
import { buildGroupModel, demoLastSeen } from '../lib/householdModel'
import type { Place } from '../lib/types'
import { loadSeed } from '../db/loadSeed'
import { DEMO_IDS } from '../db/seed'
import { loadGroupData } from './loadGroupData'

describe('removing a device or contact', () => {
  it('is a synced soft delete: hidden from the app, still in the outbox', async () => {
    const db = new PorchlightDB(`soft-delete-${Math.random()}`)
    await loadSeed(db, Date.UTC(2026, 11, 14, 18, 30))
    const before = await loadGroupData(db, DEMO_IDS.group)
    const waltSources = before!.sources.filter((s) => s.household_id === DEMO_IDS.waltHousehold)
    expect(waltSources).toHaveLength(3)

    await softDelete(db, 'backup_sources', waltSources[2].id)
    const after = await loadGroupData(db, DEMO_IDS.group)
    expect(after!.sources.filter((s) => s.household_id === DEMO_IDS.waltHousehold)).toHaveLength(2)

    // The row still exists, marked deleted and pending, so the sync module uploads the removal.
    const row = await db.backup_sources.get(waltSources[2].id)
    expect(row?.deleted).toBe(true)
    expect(row?.sync_status).toBe('pending')
  })
})

describe('live-mode fixes (Dec 18)', () => {
  it('drops an incomplete household instead of crashing every screen', async () => {
    const db = new PorchlightDB(`incomplete-${Math.random()}`)
    await loadSeed(db, Date.UTC(2026, 11, 14, 18, 30))
    const before = (await loadGroupData(db, DEMO_IDS.group))!.households.length
    // A row without a name (seen once in live mode) must not reach the priority sort.
    await db.households.put({ id: 'partial', group_id: DEMO_IDS.group, sync_status: 'synced' } as never)
    const data = (await loadGroupData(db, DEMO_IDS.group))!
    expect(data.households).toHaveLength(before)
    expect(() => buildGroupModel(data, Date.UTC(2026, 11, 14, 19), DEFAULT_CONFIG, demoLastSeen)).not.toThrow()
  })

  it('hides removed places', async () => {
    const db = new PorchlightDB(`places-${Math.random()}`)
    await loadSeed(db, Date.UTC(2026, 11, 14, 18, 30))
    const all = (await loadGroupData(db, DEMO_IDS.group))!.places
    await updateRow<Place>(db, 'places', all[0].id, { deleted: true })
    expect((await loadGroupData(db, DEMO_IDS.group))!.places).toHaveLength(all.length - 1)
  })

  it('shows a leave-by time without any place (assumes the fixed travel time)', async () => {
    const db = new PorchlightDB(`leaveby-${Math.random()}`)
    const t0 = Date.UTC(2026, 11, 14, 18, 30)
    await loadSeed(db, t0)
    await addEvent(db, { group_id: DEMO_IDS.group, household_id: DEMO_IDS.waltHousehold, actor_member_id: DEMO_IDS.maria, type: 'outage_start' })
    const data = (await loadGroupData(db, DEMO_IDS.group))!
    const live = buildGroupModel({ ...data, places: [] }, Date.now() + 60_000, DEFAULT_CONFIG, demoLastSeen).byId.get(DEMO_IDS.waltHousehold)!
    expect(live.leaveBy).not.toBeNull()
    expect(live.leaveBy!.nearest).toBeNull()
    expect(live.leaveBy!.travelMin).toBe(DEFAULT_CONFIG.travelFixedMin)
  })
})
