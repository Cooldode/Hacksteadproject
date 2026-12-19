// Create a neighborhood (you become its block captain) or join one with a code.
// No passwords: the device signs in anonymously. Demo-grade, see README.

import { useState } from 'react'
import { Button, Card, SectionTitle } from '../components/ui'
import { newId } from '../db/repo'
import { getDb } from '../db/schema'
import type { Group, Member, Role } from '../lib/types'
import { ensureSignedIn, supabase } from '../sync/client'
import { clearJoinCodeFromLocation, extractJoinCode, joinCodeFromLocation, normalizeJoinCode } from './joinCode'
import { saveSession, type LiveSession } from './session'

const input = 'w-full rounded-lg border border-night-600 bg-night-950 px-3 py-2 text-base'

function getPosition(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { timeout: 10_000 },
    )
  })
}

async function storeLocally(group: Group, member: Member) {
  const db = getDb('live')
  await db.groups.put({ ...group, sync_status: 'synced' })
  await db.members.put({ ...member, sync_status: 'synced' })
}

export function JoinScreen({ onJoined }: { onJoined: (s: LiveSession) => void }) {
  const [mode, setMode] = useState<'join' | 'create'>('join')
  const [name, setName] = useState('')
  // An invite link (?join=CODE) fills the code in, so nobody has to type it.
  const [code, setCode] = useState(() => joinCodeFromLocation() ?? '')
  const [role, setRole] = useState<Exclude<Role, 'captain'>>('neighbor')
  const [optIn, setOptIn] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setError(null)
    if (!name.trim()) return setError('Enter a fictional display name.')
    if (mode === 'join' && !code.trim()) return setError('Enter the join code.')
    if (mode === 'join' && normalizeJoinCode(extractJoinCode(code)).length < 12)
      return setError('That code looks incomplete. Codes have 12 letters and numbers, like K7QF-M2XA-9TPC.')
    setBusy(true)
    try {
      await ensureSignedIn()
      const memberId = newId()
      const pos = await getPosition()
      if (mode === 'create') {
        if (!pos) throw new Error('To start a live test neighborhood, allow location access. You can still join an existing test or open the demo.')
        const center = pos
        for (let attempt = 0; attempt < 3; attempt++) {
          const { data, error: e } = await supabase().rpc('create_group', {
            p_group_id: newId(),
            p_name: groupName.trim() || `${name.trim()}'s neighborhood`,
            p_join_code: '', // the server picks the code
            p_center_lat: center.lat,
            p_center_lng: center.lng,
            p_member_id: memberId,
            p_display_name: name.trim(),
          })
          if (e) {
            if (/duplicate|unique/i.test(e.message) && attempt < 2) continue
            throw e
          }
          const res = data as { group: Group; member: Member }
          await storeLocally(res.group, res.member)
          const s = { groupId: res.group.id, memberId: res.member.id }
          saveSession(s)
          clearJoinCodeFromLocation()
          onJoined(s)
          return
        }
      } else {
        if (!code.trim()) throw new Error('Enter the join code.')
        const { data, error: e } = await supabase().rpc('join_group', {
          p_join_code: extractJoinCode(code),
          p_member_id: memberId,
          p_display_name: name.trim(),
          p_role: role,
          p_coarse_lat: pos?.lat ?? null,
          p_coarse_lng: pos?.lng ?? null,
          p_opted_in: role === 'neighbor' && optIn,
        })
        if (e) throw e
        const res = data as { group: Group; member: Member }
        await storeLocally(res.group, res.member)
        const s = { groupId: res.group.id, memberId: res.member.id }
        saveSession(s)
        clearJoinCodeFromLocation()
        onJoined(s)
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)
      setError(
        /anonymous/i.test(msg)
          ? 'Anonymous sign-ins are turned off in Supabase. Turn them on in Authentication settings.'
          : /failed to fetch|load failed|network/i.test(msg)
            ? "Couldn't reach the server. Check your connection, then try again."
            : msg,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Live mode</h1>
      <p className="text-sm text-night-400">
        For testing sync across real phones. Use made-up names: this is a hackathon project with demo-grade security, not a place for real medical
        information.
      </p>
      <div className="flex gap-2">
        <Button variant={mode === 'join' ? 'primary' : 'secondary'} onClick={() => setMode('join')}>
          Join with a code
        </Button>
        <Button variant={mode === 'create' ? 'primary' : 'secondary'} onClick={() => setMode('create')}>
          Start a neighborhood
        </Button>
      </div>
      <Card>
        <SectionTitle>{mode === 'join' ? 'Join a neighborhood' : 'Start a neighborhood (you become block captain)'}</SectionTitle>
        <label className="block text-sm font-semibold">
          Your name (shown to the group)
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {mode === 'join' ? (
          <>
            <label className="mt-3 block text-sm font-semibold">
              Join code
              <input
                className={`${input} font-mono uppercase`}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="K7QF-M2XA-9TPC or paste the invite link"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <p className="mt-1 text-xs text-night-400">Opening an invite link fills this in for you.</p>
            <fieldset className="mt-3">
              <legend className="text-sm font-semibold">I am a…</legend>
              {(
                [
                  ['resident', 'Resident (I use a medical device)'],
                  ['caregiver', 'Caregiver (I set up for a family member)'],
                  ['neighbor', 'Neighbor (I can help)'],
                ] as const
              ).map(([v, l]) => (
                <label key={v} className="mt-1 flex items-center gap-2">
                  <input type="radio" name="role" checked={role === v} onChange={() => setRole(v)} /> {l}
                </label>
              ))}
            </fieldset>
            {role === 'neighbor' && (
              <label className="mt-3 flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
                <span>
                  I can receive nearby wellness requests. You only get them after the block captain verifies you, and you can turn this off
                  any time.
                </span>
              </label>
            )}
          </>
        ) : (
          <label className="mt-3 block text-sm font-semibold">
            Neighborhood name
            <input className={input} value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Lantern Way" />
          </label>
        )}
        <p className="mt-3 text-xs text-night-400">
          We ask for this phone's location once and store it rounded to about 100 m. Creating a test neighborhood needs a location. You can join without one and choose an approximate location later.
        </p>
        {error && <p className="mt-3 rounded-lg bg-red-950 p-2 text-sm text-red-100">{error}</p>}
        <Button variant="primary" className="mt-4 w-full" disabled={busy} onClick={submit}>
          {busy ? 'Working…' : mode === 'join' ? 'Join' : 'Create'}
        </Button>
      </Card>
    </div>
  )
}
