// Proves the Flood button uses the same call target and the same alert
// notification function as the existing emergency button. Uses mocks and an
// in-memory IndexedDB. No real call, SMS, or network request is made.

import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { PorchlightDB } from '../db/schema'
import { DEFAULT_CONFIG } from '../lib/config'
import { deriveEscalation } from '../lib/escalation'
import {
  DEMO_EMERGENCY_NOTE,
  EMERGENCY_CALL_TARGET,
  EMERGENCY_EVENT_TYPE,
  triggerEmergency,
  type EmergencyBase,
  type EmergencyNotifier,
} from '../lib/emergency'
import type { EventRow } from '../lib/types'
import { floodAlertNote, floodDepthNote } from './alertMessages'
import { estimateDepth } from './estimateDepth'

const base: EmergencyBase = { group_id: 'g1', household_id: 'h1', actor_member_id: 'm1' }

describe('Flood emergency uses the existing call + contact-alert path', () => {
  it('calls the same notify function and dial target as the existing emergency button', async () => {
    const db = new PorchlightDB(`flood-parity-${Math.random()}`)
    const seen: { db: PorchlightDB; base: EmergencyBase; note?: string }[] = []
    const notify: EmergencyNotifier = async (d, b, note) => {
      seen.push({ db: d, base: b, note })
      return { id: 'mock' } as EventRow
    }

    const existingTarget = await triggerEmergency(db, base, DEMO_EMERGENCY_NOTE, { notify })
    const floodTarget = await triggerEmergency(db, base, floodAlertNote(false), { notify })

    expect(existingTarget).toBe('tel:911')
    expect(floodTarget).toBe(existingTarget)
    expect(floodTarget).toBe(EMERGENCY_CALL_TARGET)
    expect(seen).toHaveLength(2)
    expect(seen[0].db).toBe(seen[1].db)
    expect(seen[0].base).toEqual(seen[1].base)
    expect(seen[0].note).toBe(DEMO_EMERGENCY_NOTE)
    expect(seen[1].note).toContain('Flood')
    await db.delete()
  })

  it('stores the Flood alert as result_emergency_911 and shows it as EMERGENCY_911 with the time line', async () => {
    const db = new PorchlightDB(`flood-alert-${Math.random()}`)
    await triggerEmergency(db, base, floodAlertNote(false))
    const events = await db.events.toArray()
    expect(events).toHaveLength(1)
    expect(events[0].type).toBe(EMERGENCY_EVENT_TYPE)
    expect(events[0].note).toContain('Flood')
    expect(events[0].note).toContain('Do not walk or drive through floodwater')
    expect(events[0].sync_status).toBe('pending')

    const outage: EventRow = {
      id: 'outage',
      created_at: 1000,
      updated_at: 1000,
      group_id: 'g1',
      household_id: 'h1',
      actor_member_id: 'm1',
      type: 'outage_start',
      at: 1000,
      note: '',
    }
    const flood = { ...events[0], at: 2000 }
    const esc = deriveEscalation({
      household: { id: 'h1', check_in_interval_min: 120, caregiver_member_id: null },
      events: [outage, flood],
      lastSeenAt: 3000,
      groupStats: { enrolledInOutage: 1, silentOverdue: 0, areaOutage: false },
      now: 3000,
      config: DEFAULT_CONFIG,
      names: { m1: 'Walt' },
    })
    expect(esc.state).toBe('EMERGENCY_911')
    const reasonText = esc.reasons.join(' ')
    expect(reasonText).toContain('reported an emergency')
    expect(reasonText).toContain('Flood')
    expect(reasonText).toMatch(/\d{1,2}:\d{2}/)
    await db.delete()
  })

  it('builds depth notes with a range, confidence, and the standing warning; unable stays explicit', () => {
    const estimate = estimateDepth([{ type: 'car_tire', boundingBox: { x: 0.3, y: 0.2, width: 0.4, height: 0.4 }, waterlineY: 0.4 }])
    const note = floodDepthNote(estimate)
    expect(note).toContain('Flood depth estimate')
    expect(note).toContain('30 to 38 cm')
    expect(note).toContain('confidence high')
    expect(note).toContain('Do not drive or walk through floodwater. This estimate may be wrong.')
    expect(note).not.toMatch(/safe|passable|ok to (drive|walk)/i)

    const unableNote = floodDepthNote(estimateDepth([]))
    expect(unableNote).toContain('Unable to estimate')
    expect(unableNote).toContain('Do not drive or walk through floodwater. This estimate may be wrong.')
  })
})
