// Shared domain types. Every synced table row has a client-generated UUID,
// created_at / updated_at (milliseconds since epoch), and a local-only
// sync_status that the sync module uses as its outbox.

export type Need = 'oxygen' | 'breathing_assist' | 'refrigeration' | 'mobility' | 'other'
export type SourceKind = 'battery' | 'cylinder' | 'cooler' | 'other'
export type CylinderSize = 'D' | 'E' | 'G' | 'M' | 'H/K'
export type DeviceType =
  | 'poc'
  | 'oxygen_cylinder'
  | 'home_concentrator'
  | 'cpap_bipap'
  | 'ventilator'
  | 'power_wheelchair'
  | 'insulin_cooler'
  | 'other'
export type Role = 'resident' | 'caregiver' | 'neighbor' | 'captain'
export type EventType =
  | 'outage_start'
  | 'outage_end'
  | 'check_in_ok'
  | 'need_help'
  | 'caregiver_ack'
  | 'neighbor_accept'
  | 'result_ok'
  | 'result_needs_supplies'
  | 'result_emergency_911'
  | 'case_closed'
export type PostKind = 'need' | 'offer'
export type PostStatus = 'open' | 'claimed' | 'resolved'
export type PostCategory = 'power' | 'warmth' | 'medical' | 'supplies' | 'food_water' | 'transport' | 'other'
export type PlaceType = 'warming_center' | 'has_power' | 'fire_station'
export type SyncStatus = 'pending' | 'synced' | 'rejected'

export interface BaseRow {
  id: string
  created_at: number
  updated_at: number
  sync_status?: SyncStatus
}

export interface Group extends BaseRow {
  name: string
  join_code: string
  center_lat: number
  center_lng: number
  /** Live mode: when the join code stops working (server time, ms). */
  join_code_expires_at?: number
}

export interface Household extends BaseRow {
  group_id: string
  resident_name: string
  lives_alone: boolean
  coarse_lat: number
  coarse_lng: number
  /** null = this household hasn't turned on check-ins. */
  check_in_interval_min: number | null
  safety_buffer_min: number
  resident_member_id: string | null
  caregiver_member_id: string | null
  /** Setup-checklist item ids the caregiver has ticked. */
  checklist_done: string[]
}

/** Exact location and access details. Never shown publicly; see SECURITY in README. */
export interface HouseholdPrivate extends BaseRow {
  group_id: string
  household_id: string
  exact_lat: number
  exact_lng: number
  address_label: string
  access_notes: string
  landline: string
}

export interface BackupSource extends BaseRow {
  group_id: string
  household_id: string
  device_type: DeviceType
  need: Need
  life_critical: boolean
  label: string
  kind: SourceKind
  order_in_need: number
  runtime_hours: number
  cylinder_size: CylinderSize | null
  cylinder_psi: number | null
  flow_lpm: number | null
  /** Removed in Setup. Kept (not deleted) so the removal syncs to other phones. */
  deleted?: boolean
}

export interface Contact extends BaseRow {
  group_id: string
  household_id: string
  name: string
  relation: string
  role: 'caregiver' | 'other'
  priority_order: number
  phone: string
  /** Removed in Setup. Kept (not deleted) so the removal syncs to other phones. */
  deleted?: boolean
}

export interface Member extends BaseRow {
  group_id: string
  display_name: string
  role: Role
  verified: boolean
  opted_in_wellness: boolean
  skills: string[]
  coarse_lat: number | null
  coarse_lng: number | null
  household_id: string | null
}

export interface EventRow extends BaseRow {
  group_id: string
  household_id: string
  actor_member_id: string | null
  type: EventType
  at: number
  note: string
}

export interface Post extends BaseRow {
  group_id: string
  author_id: string
  kind: PostKind
  category: PostCategory
  text: string
  coarse_lat: number
  coarse_lng: number
  status: PostStatus
  claimed_by: string | null
}

export interface Place extends BaseRow {
  group_id: string
  name: string
  type: PlaceType
  lat: number
  lng: number
  hours: string
  notes: string
  is_sample: boolean
  /** Removed by the captain; kept so the removal syncs. */
  deleted?: boolean
}

/**
 * Last time the resident's device synced. Kept in its own table so the
 * resident's phone and the caregiver never overwrite each other's edits
 * to the household row.
 */
export interface DeviceHeartbeat extends BaseRow {
  group_id: string
  household_id: string
  last_seen_at: number
  /** Demo only: when the simulated phone went silent. */
  silent_since: number | null
}

export interface GroupData {
  group: Group
  households: Household[]
  sources: BackupSource[]
  contacts: Contact[]
  members: Member[]
  events: EventRow[]
  posts: Post[]
  places: Place[]
  heartbeats: DeviceHeartbeat[]
}
