import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { PorchlightDB } from '../db/schema'
import { softDelete } from '../db/repo'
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
