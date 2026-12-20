// FICTIONAL DEMO DATA. Every person, address, and phone number here is made up.
// Points are random around a center near Gaylord, MI, and are not real addresses.
// Phone numbers use the 555-01xx range reserved for fiction.
//
// The seed is deterministic: ids and positions come from a seeded PRNG, so
// "Reset demo" always rebuilds the identical neighborhood.

import { cylinderHours } from '../lib/cylinder'
import { coarsen, mulberry32, randomPointAround, seededUuid } from '../lib/geo'
import { HOUR, MIN } from '../lib/config'
import type {
  BackupSource,
  Contact,
  CylinderSize,
  DeviceHeartbeat,
  DeviceType,
  EventRow,
  Group,
  Household,
  HouseholdPrivate,
  Member,
  Need,
  Place,
  Post,
  PostCategory,
  Role,
  SourceKind,
} from '../lib/types'

export const DEMO_CENTER = { lat: 45.0275, lng: -84.6748 }

/** Stable UUID per name, independent of creation order. */
export function idFor(name: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return seededUuid(mulberry32(h >>> 0))
}

export const DEMO_IDS = {
  group: idFor('group'),
  walt: idFor('member:walt'),
  maria: idFor('member:maria'),
  jordan: idFor('member:jordan'),
  denise: idFor('member:denise'),
  waltHousehold: idFor('household:walt'),
}

/** Demo story starts at 1:30pm local time on the current day. */
export function demoStartTime(realNow = Date.now()): number {
  const d = new Date(realNow)
  d.setHours(13, 30, 0, 0)
  return d.getTime()
}

export interface SeedData {
  group: Group
  households: Household[]
  privates: HouseholdPrivate[]
  sources: BackupSource[]
  contacts: Contact[]
  members: Member[]
  posts: Post[]
  places: Place[]
  heartbeats: DeviceHeartbeat[]
  events: EventRow[]
}

interface SourceSpec {
  device: DeviceType
  need: Need
  label: string
  kind: SourceKind
  hours?: number
  cylinder?: { size: CylinderSize; psi: number; flow: number }
  lifeCritical?: boolean
}

interface HouseholdSpec {
  key: string
  name: string
  alone: boolean
  interval: number | null
  street: string
  access: string
  sources?: SourceSpec[]
  near?: { key: string; meters: number; bearing: number }
  resident?: { name: string; role?: Role }
  caregiver?: string
  checklist?: string[]
}

const HOUSEHOLDS: HouseholdSpec[] = [
  {
    key: 'walt',
    name: 'Walt H.',
    alone: true,
    interval: 120,
    street: '1186 Lantern Way',
    access:
      'Side door off the driveway. Spare key in lockbox (Maria has the code). Oxygen cylinders in the hall closet. Small friendly dog.',
    resident: { name: 'Walt H.' },
    caregiver: 'maria',
    checklist: ['sos', 'medical_id'],
    sources: [
      { device: 'poc', need: 'oxygen', label: 'POC battery', kind: 'battery', hours: 3 },
      { device: 'oxygen_cylinder', need: 'oxygen', label: 'E cylinder #1', kind: 'cylinder', cylinder: { size: 'E', psi: 1000, flow: 2 } },
      { device: 'oxygen_cylinder', need: 'oxygen', label: 'E cylinder #2', kind: 'cylinder', cylinder: { size: 'E', psi: 800, flow: 2 } },
    ],
  },
  { key: 'jordan', name: 'Jordan R.', alone: false, interval: null, street: '1192 Lantern Way', access: '', near: { key: 'walt', meters: 120, bearing: 80 } },
  { key: 'denise', name: 'Denise M.', alone: false, interval: null, street: '407 Snowberry Ln', access: '' },
  {
    key: 'ruth',
    name: 'Ruth & Harold P.',
    alone: false,
    interval: 180,
    street: '415 Snowberry Ln',
    access: 'Front door. Harold is hard of hearing; knock loudly.',
    sources: [{ device: 'cpap_bipap', need: 'breathing_assist', label: 'CPAP battery pack', kind: 'battery', hours: 8 }],
  },
  {
    key: 'luis',
    name: 'Luis G.',
    alone: true,
    interval: 240,
    street: '22 Cedar Drift Rd',
    access: 'Back door. Insulin is in a cooler on the kitchen counter.',
    resident: { name: 'Luis G.' },
    sources: [
      // Life-critical is the household's decision (ask a pharmacist); here they chose "no".
      { device: 'insulin_cooler', need: 'refrigeration', label: 'Insulin cooler with ice packs', kind: 'cooler', hours: 24, lifeCritical: false },
    ],
  },
  {
    key: 'bev',
    name: 'Bev T.',
    alone: true,
    interval: 180,
    street: '30 Cedar Drift Rd',
    access: 'Ramp at the side entrance.',
    sources: [{ device: 'power_wheelchair', need: 'mobility', label: 'Wheelchair battery', kind: 'battery', hours: 10 }],
  },
  { key: 'nguyen', name: 'The Nguyens', alone: false, interval: null, street: '9 Juniper Hollow', access: '', resident: { name: 'Linh N.' } },
  {
    key: 'frank',
    name: 'Frank D.',
    alone: true,
    interval: 120,
    street: '61 Juniper Hollow',
    access: 'Front door is usually unlocked during the day.',
    sources: [
      { device: 'home_concentrator', need: 'oxygen', label: 'Home concentrator (no battery)', kind: 'other', hours: 0 },
      { device: 'oxygen_cylinder', need: 'oxygen', label: 'E cylinder', kind: 'cylinder', cylinder: { size: 'E', psi: 1800, flow: 2 } },
      { device: 'oxygen_cylinder', need: 'oxygen', label: 'D cylinder', kind: 'cylinder', cylinder: { size: 'D', psi: 1200, flow: 2 } },
    ],
  },
  {
    key: 'carol',
    name: 'Carol S.',
    alone: false,
    interval: 120,
    street: '144 Birch Hollow Rd',
    access: 'Husband (Dale) is home. Ventilator is in the front room.',
    sources: [
      { device: 'ventilator', need: 'breathing_assist', label: 'Ventilator internal battery', kind: 'battery', hours: 4 },
      { device: 'ventilator', need: 'breathing_assist', label: 'Ventilator external battery', kind: 'battery', hours: 8 },
    ],
  },
  { key: 'ahmed', name: 'Ahmed K.', alone: false, interval: null, street: '150 Birch Hollow Rd', access: '' },
  { key: 'paula', name: 'Paula W.', alone: false, interval: null, street: '8 Pine Knot Ct', access: '' },
  { key: 'gene', name: 'Gene & Dot L.', alone: false, interval: 120, street: '12 Pine Knot Ct', access: 'Back porch door.' },
  { key: 'sam', name: 'Sam O.', alone: false, interval: null, street: '77 Lantern Way', access: '' },
  { key: 'irene', name: 'Irene V.', alone: true, interval: 240, street: '19 Pine Knot Ct', access: 'Front door; she uses a walker.' },
  { key: 'patterson', name: 'The Pattersons', alone: false, interval: null, street: '420 Snowberry Ln', access: '' },
  { key: 'mike', name: 'Mike B.', alone: false, interval: null, street: '35 Cedar Drift Rd', access: '' },
]

interface MemberSpec {
  key: string
  name: string
  role: Role
  verified: boolean
  optedIn: boolean
  skills: string[]
  household: string | null
}

const MEMBERS: MemberSpec[] = [
  { key: 'walt', name: 'Walt H.', role: 'resident', verified: false, optedIn: false, skills: [], household: 'walt' },
  { key: 'maria', name: 'Maria (Walt\'s daughter)', role: 'caregiver', verified: false, optedIn: false, skills: [], household: null },
  { key: 'jordan', name: 'Jordan R.', role: 'neighbor', verified: true, optedIn: true, skills: ['First aid', 'Generator'], household: 'jordan' },
  { key: 'denise', name: 'Denise M. (block captain)', role: 'captain', verified: true, optedIn: true, skills: ['CERT'], household: 'denise' },
  { key: 'ahmed', name: 'Ahmed K.', role: 'neighbor', verified: true, optedIn: true, skills: ['CPR'], household: 'ahmed' },
  { key: 'paula', name: 'Paula W.', role: 'neighbor', verified: false, optedIn: true, skills: ['Warm house'], household: 'paula' },
  { key: 'sam', name: 'Sam O.', role: 'neighbor', verified: true, optedIn: false, skills: ['Generator'], household: 'sam' },
  { key: 'linh', name: 'Linh N.', role: 'resident', verified: false, optedIn: false, skills: [], household: 'nguyen' },
  { key: 'luis', name: 'Luis G.', role: 'resident', verified: false, optedIn: false, skills: [], household: 'luis' },
]

const PLACES: { key: string; name: string; type: Place['type']; km: number; bearing: number; hours: string; notes: string }[] = [
  { key: 'hall', name: 'Community Hall warming center (sample)', type: 'warming_center', km: 4.8, bearing: 200, hours: 'Open 24 hours during outages', notes: 'Cots, outlets, hot drinks.' },
  { key: 'library', name: 'Public library, has generator (sample)', type: 'has_power', km: 3.6, bearing: 330, hours: '9am to 8pm', notes: 'Charging tables near the entrance.' },
  { key: 'fire', name: 'Fire Station 2 (sample)', type: 'fire_station', km: 2.4, bearing: 110, hours: 'Staffed 24 hours', notes: '' },
]

function offset(lat: number, lng: number, km: number, bearingDeg: number) {
  const b = (bearingDeg * Math.PI) / 180
  const dLat = (km / 6371) * (180 / Math.PI) * Math.cos(b)
  const dLng = ((km / 6371) * (180 / Math.PI) * Math.sin(b)) / Math.cos((lat * Math.PI) / 180)
  return { lat: lat + dLat, lng: lng + dLng }
}

export function buildSeed(start: number): SeedData {
  const rng = mulberry32(2026)
  const g = DEMO_IDS.group
  const base = start - 6 * HOUR
  const row = (id: string, created = base) => ({ id, created_at: created, updated_at: created })

  const group: Group = {
    ...row(g),
    name: 'Lantern Way & Snowberry (fictional demo neighborhood)',
    join_code: 'DEMO-2026',
    center_lat: DEMO_CENTER.lat,
    center_lng: DEMO_CENTER.lng,
  }

  // Positions: random within 600 m, except Jordan, who lives a few houses from Walt.
  const exact = new Map<string, { lat: number; lng: number }>()
  for (const h of HOUSEHOLDS) {
    if (h.near) continue
    exact.set(h.key, randomPointAround(rng, DEMO_CENTER.lat, DEMO_CENTER.lng, 0.6))
  }
  for (const h of HOUSEHOLDS) {
    if (!h.near) continue
    const anchor = exact.get(h.near.key)!
    exact.set(h.key, offset(anchor.lat, anchor.lng, h.near.meters / 1000, h.near.bearing))
  }

  const households: Household[] = []
  const privates: HouseholdPrivate[] = []
  const sources: BackupSource[] = []
  const heartbeats: DeviceHeartbeat[] = []
  for (const h of HOUSEHOLDS) {
    const id = idFor(`household:${h.key}`)
    const p = exact.get(h.key)!
    households.push({
      ...row(id),
      group_id: g,
      resident_name: h.name,
      lives_alone: h.alone,
      coarse_lat: coarsen(p.lat),
      coarse_lng: coarsen(p.lng),
      check_in_interval_min: h.interval,
      safety_buffer_min: 90,
      resident_member_id: h.resident ? idFor(`member:${h.key === 'nguyen' ? 'linh' : h.key}`) : null,
      caregiver_member_id: h.caregiver ? idFor(`member:${h.caregiver}`) : null,
      checklist_done: h.checklist ?? [],
    })
    privates.push({
      ...row(idFor(`private:${h.key}`)),
      group_id: g,
      household_id: id,
      exact_lat: p.lat,
      exact_lng: p.lng,
      address_label: `${h.street} (fictional)`,
      access_notes: h.access,
      landline: `(989) 555-01${String(10 + households.length).padStart(2, '0')}`,
    })
    heartbeats.push({ ...row(idFor(`hb:${h.key}`)), group_id: g, household_id: id, last_seen_at: start, silent_since: null })
    ;(h.sources ?? []).forEach((s, i) => {
      const hours = s.cylinder ? cylinderHours(s.cylinder.size, s.cylinder.psi, s.cylinder.flow) : (s.hours ?? 0)
      sources.push({
        ...row(idFor(`source:${h.key}:${i}`)),
        group_id: g,
        household_id: id,
        device_type: s.device,
        need: s.need,
        life_critical: s.lifeCritical ?? (s.need === 'oxygen' || s.need === 'breathing_assist'),
        label: s.label,
        kind: s.kind,
        order_in_need: i + 1,
        runtime_hours: hours,
        cylinder_size: s.cylinder?.size ?? null,
        cylinder_psi: s.cylinder?.psi ?? null,
        flow_lpm: s.cylinder?.flow ?? null,
      })
    })
  }

  const members: Member[] = MEMBERS.map((m) => {
    const hp = m.household ? exact.get(m.household)! : null
    return {
      ...row(idFor(`member:${m.key}`)),
      group_id: g,
      display_name: m.name,
      role: m.role,
      verified: m.verified,
      opted_in_wellness: m.optedIn,
      skills: m.skills,
      coarse_lat: hp ? coarsen(hp.lat) : null,
      coarse_lng: hp ? coarsen(hp.lng) : null,
      household_id: m.household ? idFor(`household:${m.household}`) : null,
    }
  })

  const contacts: Contact[] = [
    { ...row(idFor('contact:walt:maria')), group_id: g, household_id: DEMO_IDS.waltHousehold, name: 'Maria', relation: 'Daughter', role: 'caregiver', priority_order: 1, phone: '(231) 555-0101' },
    { ...row(idFor('contact:walt:jordan')), group_id: g, household_id: DEMO_IDS.waltHousehold, name: 'Jordan R.', relation: 'Neighbor', role: 'other', priority_order: 2, phone: '(989) 555-0102' },
  ]

  const places: Place[] = PLACES.map((pl) => {
    const p = offset(DEMO_CENTER.lat, DEMO_CENTER.lng, pl.km, pl.bearing)
    return { ...row(idFor(`place:${pl.key}`)), group_id: g, name: pl.name, type: pl.type, lat: p.lat, lng: p.lng, hours: pl.hours, notes: pl.notes, is_sample: true }
  })

  const post = (key: string, author: string, kind: Post['kind'], category: PostCategory, text: string, minutesAgo: number): Post => {
    const m = members.find((x) => x.id === idFor(`member:${author}`))!
    return {
      ...row(idFor(`post:${key}`), start - minutesAgo * MIN),
      group_id: g,
      author_id: m.id,
      kind,
      category,
      text,
      coarse_lat: m.coarse_lat ?? coarsen(DEMO_CENTER.lat),
      coarse_lng: m.coarse_lng ?? coarsen(DEMO_CENTER.lng),
      status: 'open',
      claimed_by: null,
    }
  }
  const posts: Post[] = [
    post('jordan-gen', 'jordan', 'offer', 'power', 'Generator with 2 free outlets. Can charge phones, oxygen batteries, or run a small fridge.', 95),
    post('paula-warm', 'paula', 'offer', 'warmth', 'Wood stove and room for 2 people overnight if your house gets too cold.', 70),
    post('linh-bottles', 'linh', 'need', 'food_water', 'Baby bottles: anyone with a gas stove who could warm a few if the power goes out?', 40),
    post('luis-ice', 'luis', 'need', 'medical', 'Need ice or a freezer spot for insulin cooler packs if this lasts more than a day.', 25),
    post('ahmed-cpr', 'ahmed', 'offer', 'medical', 'CPR and first-aid trained. Happy to do wellness checks on Birch Hollow.', 15),
    // Winter-specific examples (all fictional).
    post('maria-path', 'maria', 'need', 'transport', "Dad's driveway drifted shut. An ambulance or oxygen delivery couldn't reach his door tonight. Could someone help shovel a path?", 110),
    post('jordan-blower', 'jordan', 'offer', 'transport', 'Snowblower. I can clear driveways and front walks in the morning so emergency vehicles can get in.', 100),
    post('sam-4wd', 'sam', 'offer', 'transport', 'Pickup with 4WD and snow tires. Can drive people to the warming center or pick up prescriptions.', 85),
    post('luis-salt', 'luis', 'need', 'supplies', 'Front steps are a sheet of ice. Could anyone spare a bag of salt or sand?', 60),
    post('denise-co', 'denise', 'offer', 'supplies', 'New battery-powered carbon monoxide alarms (still boxed) for anyone running a generator or kerosene heater.', 50),
    post('paula-pipe', 'paula', 'need', 'other', "Pipe burst in the basement after the furnace quit. Can someone help me find and shut off the main water valve?", 35),
    post('ahmed-blankets', 'ahmed', 'offer', 'warmth', 'Spare sleeping bags and wool blankets. I can drop them off; just ask.', 10),
  ]

  return { group, households, privates, sources, contacts, members, posts, places, heartbeats, events: [] }
}
