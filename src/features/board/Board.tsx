// F4: neighbor board. Needs and offers, coarse locations only.

import { useState } from 'react'
import { Button, Card, EmptyState, Tabs } from '../../components/ui'
import { addPost, updateRow } from '../../db/repo'
import { formatDistance, haversineKm } from '../../lib/geo'
import { formatAgo } from '../../lib/time'
import type { Post, PostCategory, PostKind } from '../../lib/types'
import type { ViewCtx } from '../../state/viewContext'

const CATEGORIES: Record<PostCategory, string> = {
  power: 'Power / charging',
  warmth: 'Warmth / shelter',
  medical: 'Medical / first aid',
  supplies: 'Supplies',
  food_water: 'Food & water',
  transport: 'Transport',
  other: 'Other',
}

/** Shown on generator offers. Wording follows CDC guidance; see SOURCES.md. */
export const GENERATOR_TIP =
  'Generator safety (CDC): run it outside only, more than 20 feet from windows, doors, and vents. Never in a home or garage, even with doors open. Use a battery-powered CO alarm.'

function mentionsGenerator(p: { category: PostCategory; text: string }) {
  return p.category === 'power' && /generator/i.test(p.text)
}

type Filter = 'all' | 'need' | 'offer'

export function Board({ ctx }: { ctx: ViewCtx }) {
  const { data, me, db, now } = ctx
  const [filter, setFilter] = useState<Filter>('all')
  const [composing, setComposing] = useState(false)
  const [writeError, setWriteError] = useState(false)
  const updatePost = async (id: string, patch: Partial<Post>) => {
    setWriteError(false)
    try {
      await updateRow<Post>(db, 'posts', id, patch)
    } catch {
      setWriteError(true)
    }
  }
  const names = Object.fromEntries(data.members.map((m) => [m.id, m.display_name.split(' (')[0]]))
  const posts = [...data.posts]
    .filter((p) => p.created_at <= now && (filter === 'all' || p.kind === filter))
    .sort((a, b) => (a.status === 'resolved' ? 1 : 0) - (b.status === 'resolved' ? 1 : 0) || b.created_at - a.created_at)

  const myLat = me.coarse_lat ?? data.group.center_lat
  const myLng = me.coarse_lng ?? data.group.center_lng

  return (
    <div className="space-y-3">
      <Tabs<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All' },
          { value: 'need', label: 'Needs' },
          { value: 'offer', label: 'Offers' },
        ]}
      />
      {composing ? (
        <Composer ctx={ctx} onClose={() => setComposing(false)} />
      ) : (
        <Button variant="primary" className="w-full" onClick={() => setComposing(true)}>
          Post a need or offer
        </Button>
      )}
      {writeError && <p role="alert">Could not save the change. Please try again.</p>}
      {posts.length === 0 && <EmptyState>Nothing posted yet.</EmptyState>}
      {posts.map((p) => {
        const km = haversineKm(myLat, myLng, p.coarse_lat, p.coarse_lng)
        const mine = p.author_id === me.id
        const claimedByMe = p.claimed_by === me.id
        const canUpdate = ctx.mode === 'demo' || p.sync_status === 'synced'
        return (
          <Card key={p.id} className={p.status === 'resolved' ? 'opacity-60' : ''}>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className={`rounded-full px-2 py-0.5 font-bold ${p.kind === 'need' ? 'bg-amber-900 text-amber-100' : 'bg-emerald-900 text-emerald-100'}`}>
                {p.kind === 'need' ? 'NEED' : 'OFFER'} · {CATEGORIES[p.category]}
              </span>
              <span className="text-night-400">{formatAgo(p.created_at, now)}</span>
            </div>
            <p className="mt-2 text-night-200">{p.text}</p>
            <p className="mt-1 text-xs text-night-400">
              {names[p.author_id] ?? 'Neighbor'} · about {formatDistance(km)} away
              {p.status === 'claimed' && p.claimed_by && (
                ctx.mode === 'live' && p.sync_status !== 'synced'
                  ? p.sync_status === 'rejected' ? ' · claim was declined' : ' · claim awaiting sync'
                  : ` · ${names[p.claimed_by] ?? 'Someone'} is helping`
              )}
              {p.status === 'resolved' && ' · resolved'}
            </p>
            {mentionsGenerator(p) && p.kind === 'offer' && <p className="mt-2 rounded-lg bg-night-800 p-2 text-xs text-porch-100">{GENERATOR_TIP}</p>}
            {canUpdate && p.status !== 'resolved' && (
              <div className="mt-3 flex flex-wrap gap-2">
                {p.kind === 'need' && p.status === 'open' && !mine && (
                  <Button size="sm" variant="primary" onClick={() => void updatePost(p.id, { status: 'claimed', claimed_by: me.id })}>
                    I can help
                  </Button>
                )}
                {(mine || claimedByMe) && (
                  <Button size="sm" onClick={() => void updatePost(p.id, { status: 'resolved' })}>
                    Mark resolved
                  </Button>
                )}
              </div>
            )}
          </Card>
        )
      })}
    </div>
  )
}

function Composer({ ctx, onClose }: { ctx: ViewCtx; onClose: () => void }) {
  const [kind, setKind] = useState<PostKind>('need')
  const [category, setCategory] = useState<PostCategory>('power')
  const [text, setText] = useState('')
  const [saveError, setSaveError] = useState(false)
  const [saving, setSaving] = useState(false)
  const submit = async () => {
    if (!text.trim()) return
    setSaving(true)
    setSaveError(false)
    try {
      await addPost(ctx.db, {
        group_id: ctx.data.group.id,
        author_id: ctx.me.id,
        kind,
        category,
        text: text.trim().slice(0, 280),
        // Coarse location only (already rounded on the member record).
        coarse_lat: ctx.me.coarse_lat ?? ctx.data.group.center_lat,
        coarse_lng: ctx.me.coarse_lng ?? ctx.data.group.center_lng,
        status: 'open',
        claimed_by: null,
      })
      onClose()
    } catch {
      setSaveError(true)
    } finally {
      setSaving(false)
    }
  }
  return (
    <Card>
      <div className="flex gap-2">
        {(['need', 'offer'] as const).map((k) => (
          <Button key={k} size="sm" variant={kind === k ? 'primary' : 'secondary'} onClick={() => setKind(k)}>
            {k === 'need' ? 'I need…' : 'I can offer…'}
          </Button>
        ))}
      </div>
      <select
        className="mt-3 w-full rounded-lg border border-night-600 bg-night-950 p-2"
        value={category}
        onChange={(e) => setCategory(e.target.value as PostCategory)}
        aria-label="Category"
      >
        {Object.entries(CATEGORIES).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <textarea
        className="mt-3 w-full rounded-lg border border-night-600 bg-night-950 p-2"
        rows={3}
        maxLength={280}
        placeholder={kind === 'need' ? 'e.g. Need to charge an insulin cooler' : 'e.g. Generator, 2 free outlets'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Post text"
      />
      {kind === 'offer' && mentionsGenerator({ category, text }) && <p className="mt-2 rounded-lg bg-night-800 p-2 text-xs text-porch-100">{GENERATOR_TIP}</p>}
      {saveError && <p role="alert">Could not save this post. Please try again.</p>}
      <p className="mt-2 text-xs text-night-400">Shows your approximate location. Keep names, addresses, phone numbers and medical details out of posts.</p>
      <div className="mt-3 flex gap-2">
        <Button variant="primary" className="flex-1" disabled={!text.trim() || saving} onClick={submit}>
          Post
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Card>
  )
}
