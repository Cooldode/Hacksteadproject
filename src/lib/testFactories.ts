// Small builders used by unit tests. Not imported by the app.

import type { BackupSource, EventRow, EventType, Place } from './types'

let n = 0
const id = (p: string) => `${p}-${++n}`

export function ev(type: EventType, at: number, actor: string | null = null, note = ''): EventRow {
  return {
    id: id('ev'),
    created_at: at,
    updated_at: at,
    group_id: 'g',
    household_id: 'h',
    actor_member_id: actor,
    type,
    at,
    note,
  }
}

export function src(partial: Partial<BackupSource> & Pick<BackupSource, 'need' | 'runtime_hours' | 'order_in_need'>): BackupSource {
  return {
    id: id('src'),
    created_at: 0,
    updated_at: 0,
    group_id: 'g',
    household_id: 'h',
    device_type: 'other',
    life_critical: partial.need === 'oxygen' || partial.need === 'breathing_assist',
    label: `${partial.need} #${partial.order_in_need}`,
    kind: 'battery',
    cylinder_size: null,
    cylinder_psi: null,
    flow_lpm: null,
    ...partial,
  }
}

export function place(lat: number, lng: number, type: Place['type'] = 'warming_center'): Place {
  return {
    id: id('place'),
    created_at: 0,
    updated_at: 0,
    group_id: 'g',
    name: 'Sample place',
    type,
    lat,
    lng,
    hours: '24h',
    notes: '',
    is_sample: true,
  }
}
