// Acceptance test 5 at the logic level: phone A goes offline, checks in and posts a
// need, comes back online, and phone B receives both. Uses an in-memory fake of
// the small slice of supabase-js that sync.ts uses, and fake IndexedDB.

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Rec = Record<string, unknown>
const server: Record<string, Map<string, Rec>> = {}
let offline = false
let tick = 1_000_000

function tableStore(name: string) {
  return (server[name] ??= new Map())
}

const netErr = { message: 'TypeError: Failed to fetch' }

function query(name: string) {
  const filters: ((r: Rec) => boolean)[] = []
  const q = {
    select: () => q,
    or: (cursor: string) => {
      const match = /synced_at\.gt\.(\d+),and\(synced_at\.eq\.\d+,id\.gt\.([^)]+)\)/.exec(cursor)!
      filters.push((r) => Number(r.synced_at) > Number(match[1]) || (Number(r.synced_at) === Number(match[1]) && String(r.id) > match[2]))
      return q
    },
    abortSignal: () => q,
    eq: (col: string, v: unknown) => (filters.push((r) => r[col] === v), q),
    order: () => q,
    limit: () => q,
    then: (resolve: (x: { data: Rec[] | null; error: unknown }) => void) => {
      if (offline) return resolve({ data: null, error: netErr })
      const rows = [...tableStore(name).values()].filter((r) => filters.every((f) => f(r)))
      rows.sort((a, b) => (a.synced_at as number) - (b.synced_at as number))
      resolve({ data: rows, error: null })
    },
  }
  return q
}

const fake = {
  from: (name: string) => ({
    ...query(name),
    upsert: (rows: Rec | Rec[], opts?: { ignoreDuplicates?: boolean }) => ({ abortSignal: async () => {
      if (offline) return { error: netErr }
      for (const r of Array.isArray(rows) ? rows : [rows]) {
        const store = tableStore(name)
        if (store.has(r.id as string) && opts?.ignoreDuplicates) continue
        store.set(r.id as string, { ...r, synced_at: ++tick })
      }
      return { error: null }
    } }),
    update: (patch: Rec) => ({
      eq: (_col: string, id: string) => ({ abortSignal: async () => {
        if (offline) return { error: netErr }
        const cur = tableStore(name).get(id)
        if (cur) tableStore(name).set(id, { ...cur, ...patch, synced_at: ++tick })
        return { error: null }
      } }),
    }),
  }),
  rpc: (_fn: string, args: { p: Rec }) => ({ abortSignal: async () => {
    if (offline) return { error: netErr }
    tableStore('household_private').set(args.p.id as string, { ...args.p, synced_at: ++tick })
    return { error: null }
  } }),
  channel: () => {
    const ch = { on: () => ch, subscribe: () => ch }
    return ch
  },
  removeChannel: async () => {},
}

vi.mock('./client', () => ({ supabase: () => fake }))

const { startSync, countPending } = await import('./sync')
const { PorchlightDB } = await import('../db/schema')
const { addEvent, addPost } = await import('../db/repo')
const { getSyncStatus } = await import('./status')

const G = '11111111-1111-4111-8111-111111111111'
const H = '22222222-2222-4222-8222-222222222222'
const WALT = '33333333-3333-4333-8333-333333333333'

async function flushTimers() {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5))
}

describe('sync: offline outbox, then delivery to another phone', () => {
  let a: InstanceType<typeof PorchlightDB>
  let b: InstanceType<typeof PorchlightDB>
  const stops: (() => void)[] = []

  beforeEach(async () => {
    for (const k of Object.keys(server)) delete server[k]
    offline = false
    a = new PorchlightDB(`phone-a-${Math.random()}`)
    b = new PorchlightDB(`phone-b-${Math.random()}`)
    // Minimal browser globals the sync module listens to.
    const target = new EventTarget()
    vi.stubGlobal('window', { addEventListener: target.addEventListener.bind(target), removeEventListener: target.removeEventListener.bind(target), dispatchEvent: target.dispatchEvent.bind(target) })
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} })
  })

  afterEach(() => {
    stops.splice(0).forEach((s) => s())
    vi.unstubAllGlobals()
  })

  it('queues writes while offline and delivers them when the connection returns', async () => {
    stops.push(startSync({ db: a, groupId: G, heartbeatHouseholdId: H }))
    await flushTimers()

    offline = true // airplane mode on
    await addEvent(a, { group_id: G, household_id: H, actor_member_id: WALT, type: 'check_in_ok' })
    await addPost(a, { group_id: G, author_id: WALT, kind: 'need', category: 'power', text: 'Need to charge a battery', coarse_lat: 45, coarse_lng: -84, status: 'open', claimed_by: null })
    await flushTimers()
    await new Promise((r) => setTimeout(r, 400))
    await flushTimers()
    expect(await countPending(a)).toBe(2)
    expect(getSyncStatus().state).toBe('offline')
    expect(getSyncStatus().pending).toBe(2)

    offline = false // airplane mode off
    window.dispatchEvent(new Event('online'))
    await new Promise((r) => setTimeout(r, 400))
    await flushTimers()
    expect(await countPending(a)).toBe(0)
    expect(getSyncStatus().state).toBe('online')

    // Phone B pulls and sees both.
    stops.push(startSync({ db: b, groupId: G, heartbeatHouseholdId: null }))
    await flushTimers()
    expect(await b.events.count()).toBe(1)
    expect((await b.posts.toArray())[0].text).toBe('Need to charge a battery')
    // Phone A also reported "last seen" for its household.
    expect(tableStore('device_heartbeats').get(H)?.last_seen_at).toBeGreaterThan(0)
  })

  it('does not overwrite a newer local edit that is still waiting to upload', async () => {
    const { mergeRemote } = await import('./sync')
    await a.posts.put({ id: 'p1', created_at: 1, updated_at: 200, group_id: G, author_id: WALT, kind: 'need', category: 'power', text: 'local newer', coarse_lat: 0, coarse_lng: 0, status: 'open', claimed_by: null, sync_status: 'pending' })
    await mergeRemote(a, 'posts', [{ id: 'p1', created_at: 1, updated_at: 100, group_id: G, author_id: WALT, kind: 'need', category: 'power', text: 'server older', coarse_lat: 0, coarse_lng: 0, status: 'open', claimed_by: null, synced_at: 5 }])
    expect((await a.posts.get('p1'))!.text).toBe('local newer')
    await mergeRemote(a, 'posts', [{ id: 'p1', created_at: 1, updated_at: 300, group_id: G, author_id: WALT, kind: 'need', category: 'power', text: 'server newest', coarse_lat: 0, coarse_lng: 0, status: 'resolved', claimed_by: null, synced_at: 6 }])
    expect((await a.posts.get('p1'))!.text).toBe('server newest')
    expect((await a.posts.get('p1'))!.sync_status).toBe('synced')
  })
  it('does not replace a confirmed row with an older server version', async () => {
    const { mergeRemote } = await import('./sync')
    const row = { id: 'post', group_id: G, author_id: WALT, kind: 'need', status: 'resolved', updated_at: 20 }
    await mergeRemote(a, 'posts', [{ ...row, synced_at: 50 }])
    await mergeRemote(a, 'posts', [{ ...row, status: 'open', updated_at: 10, synced_at: 40 }])
    expect((await a.posts.get('post'))?.status).toBe('resolved')
  })

})

describe('member uploads (Dec 18 fix)', () => {
  it("sends only a member's own profile fields, never 'verified'", async () => {
    const { memberUpload } = await import('./sync')
    const row = { id: 'me', display_name: 'Jordan', opted_in_wellness: true, skills: [], coarse_lat: 45, coarse_lng: -84, household_id: null, verified: false, role: 'neighbor', updated_at: 5 }
    const up = memberUpload(row, 'me')
    expect(up.kind).toBe('profile')
    if (up.kind === 'profile') {
      expect(up.fields).not.toHaveProperty('verified')
      expect(up.fields).not.toHaveProperty('role')
      expect(up.fields.opted_in_wellness).toBe(true)
    }
  })
  it("sends only the captain's verification for someone else's row", async () => {
    const { memberUpload } = await import('./sync')
    expect(memberUpload({ id: 'jordan', verified: true, opted_in_wellness: false }, 'denise')).toEqual({ kind: 'verify', memberId: 'jordan', verified: true })
  })
})

describe('incomplete realtime records (Dec 18 fix)', () => {
  it('skips an incomplete new row and layers an incomplete update onto the existing row', async () => {
    const { mergeRemote } = await import('./sync')
    const { PorchlightDB } = await import('../db/schema')
    const db = new PorchlightDB(`partial-${Math.random()}`)
    // A member record that arrived without its name: not written.
    await mergeRemote(db, 'members', [{ id: 'm1', group_id: 'g', role: 'neighbor', updated_at: 1, synced_at: 10 }])
    expect(await db.members.get('m1')).toBeUndefined()
    // The full row (as the next pull returns it) is written.
    await mergeRemote(db, 'members', [{ id: 'm1', group_id: 'g', role: 'neighbor', display_name: 'Jordan', verified: false, opted_in_wellness: false, updated_at: 1, synced_at: 10 }])
    // A later incomplete update keeps the fields it didn't carry.
    await mergeRemote(db, 'members', [{ id: 'm1', verified: true, updated_at: 1, synced_at: 11 }])
    expect(await db.members.get('m1')).toMatchObject({ display_name: 'Jordan', role: 'neighbor', verified: true })
  })
})
