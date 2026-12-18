// Shared emergency action so every 911 button (the existing Call 911 button,
// the neighbor "Emergency: calling 911" button, and the new Flood button) uses
// the same dial target and the same alert path (an event -> caregiver/captain).

import { addEvent } from '../db/repo'
import type { PorchlightDB } from '../db/schema'
import type { EventRow, EventType } from './types'

/** Live mode opens the phone dialer. Demo mode never dials. */
export const EMERGENCY_CALL_TARGET = 'tel:911'
/** Reuses the existing EMERGENCY_911 alert state. No new event type is needed. */
export const EMERGENCY_EVENT_TYPE: EventType = 'result_emergency_911'
export const DEMO_EMERGENCY_NOTE = 'Demo: no real call was made'

export interface EmergencyBase {
  group_id: string
  household_id: string
  actor_member_id: string | null
}

export type EmergencyNotifier = (db: PorchlightDB, base: EmergencyBase, note?: string) => Promise<EventRow>

/** The existing in-app notification: one event that the caregiver and captain screens show. */
export const sendEmergencyAlert: EmergencyNotifier = (db, base, note = '') =>
  addEvent(db, { ...base, type: EMERGENCY_EVENT_TYPE, note })

/**
 * Log the emergency alert, then return the dial target for the link/button.
 * The alert is local-first (Dexie outbox), so it works offline and never waits
 * on the network or on the optional flood depth step.
 */
export async function triggerEmergency(
  db: PorchlightDB,
  base: EmergencyBase,
  note = '',
  deps: { notify?: EmergencyNotifier } = {},
): Promise<string> {
  const notify = deps.notify ?? sendEmergencyAlert
  await notify(db, base, note)
  return EMERGENCY_CALL_TARGET
}
