// F1: household setup. Devices and backup sources (with the oxygen cylinder
// helper), contacts, check-in interval, location (exact kept private), and
// access notes (only revealed to a neighbor who accepts a wellness check).

import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Button, Card, SectionTitle } from '../../components/ui'
import { insertRow, newId, softDelete, updateRow } from '../../db/repo'
import { HOUR } from '../../lib/config'
import { cylinderHours, SAFE_RESIDUAL_PSI } from '../../lib/cylinder'
import { coarsen } from '../../lib/geo'
import { NEED_LABELS } from '../../lib/runtime'
import { formatDuration } from '../../lib/time'
import type {
  BackupSource,
  Contact,
  CylinderSize,
  DeviceType,
  Household,
  HouseholdPrivate,
  Member,
  Need,
  SourceKind,
} from '../../lib/types'
import type { ViewCtx } from '../../state/viewContext'
import { useBrowserOnline } from '../../state/hooks'

const LocationPicker = lazy(() => import('../../components/LocationPicker'))

const DEVICES: Record<DeviceType, { name: string; need: Need; kind: SourceKind; lifeCritical: boolean }> = {
  poc: { name: 'Portable oxygen concentrator (battery)', need: 'oxygen', kind: 'battery', lifeCritical: true },
  oxygen_cylinder: { name: 'Oxygen cylinder', need: 'oxygen', kind: 'cylinder', lifeCritical: true },
  home_concentrator: { name: 'Home oxygen concentrator (no battery)', need: 'oxygen', kind: 'other', lifeCritical: true },
  cpap_bipap: { name: 'CPAP / BiPAP (battery)', need: 'breathing_assist', kind: 'battery', lifeCritical: true },
  ventilator: { name: 'Ventilator (battery)', need: 'breathing_assist', kind: 'battery', lifeCritical: true },
  power_wheelchair: { name: 'Powered wheelchair (battery)', need: 'mobility', kind: 'battery', lifeCritical: false },
  insulin_cooler: { name: 'Insulin needing refrigeration (cooler)', need: 'refrigeration', kind: 'cooler', lifeCritical: false },
  other: { name: 'Other', need: 'other', kind: 'other', lifeCritical: false },
}

const NEEDS: Need[] = ['oxygen', 'breathing_assist', 'refrigeration', 'mobility', 'other']
const SIZES: CylinderSize[] = ['D', 'E', 'G', 'M', 'H/K']

interface SourceDraft {
  id: string
  isNew: boolean
  device_type: DeviceType
  need: Need
  life_critical: boolean
  label: string
  kind: SourceKind
  flowMode: 'continuous' | 'pulse'
  runtime_hours: string
  cylinder_size: CylinderSize
  cylinder_psi: string
  flow_lpm: string
}

interface ContactDraft {
  id: string
  isNew: boolean
  name: string
  relation: string
  phone: string
  role: 'caregiver' | 'other'
}

const input = 'w-full rounded-lg border border-night-600 bg-night-950 px-3 py-2 text-base text-night-200'
const labelCls = 'block text-sm font-semibold text-night-200'

function draftFrom(s: BackupSource): SourceDraft {
  return {
    id: s.id,
    isNew: false,
    device_type: s.device_type,
    need: s.need,
    life_critical: s.life_critical,
    label: s.label,
    kind: s.kind,
    flowMode: s.cylinder_psi != null ? 'continuous' : 'pulse',
    runtime_hours: String(Math.round(s.runtime_hours * 100) / 100),
    cylinder_size: s.cylinder_size ?? 'E',
    cylinder_psi: s.cylinder_psi != null ? String(s.cylinder_psi) : '2000',
    flow_lpm: s.flow_lpm != null ? String(s.flow_lpm) : '2',
  }
}

/** Runtime in hours for a draft, or null if the numbers aren't valid yet. */
function draftHours(d: SourceDraft): number | null {
  if (d.kind === 'cylinder' && d.flowMode === 'continuous') {
    const psi = Number(d.cylinder_psi)
    const flow = Number(d.flow_lpm)
    if (!d.cylinder_psi.trim() || !Number.isFinite(flow) || flow <= 0 || !Number.isFinite(psi) || psi < 0) return null
    return cylinderHours(d.cylinder_size, psi, flow)
  }
  const h = Number(d.runtime_hours)
  return d.runtime_hours.trim() && Number.isFinite(h) && h >= 0 ? h : null
}

export function SetupForm({
  ctx,
  household,
  onDone,
  onCancel,
}: {
  ctx: ViewCtx
  household?: Household
  onDone: () => void
  onCancel?: () => void
}) {
  const { db, me, data } = ctx
  const online = useBrowserOnline()
  const center = { lat: data.group.center_lat, lng: data.group.center_lng }

  const [name, setName] = useState(household?.resident_name ?? '')
  const [alone, setAlone] = useState(household?.lives_alone ?? true)
  const [residentMember, setResidentMember] = useState<string>(household?.resident_member_id ?? '')
  const linkedElsewhere = new Set(data.households.filter((x) => x.id !== household?.id && x.resident_member_id).map((x) => x.resident_member_id))
  const residentOptions = data.members.filter((x) => x.role === 'resident' && !linkedElsewhere.has(x.id))
  const [interval, setCheckInterval] = useState<string>(household ? String(household.check_in_interval_min ?? 'off') : '120')
  const [buffer, setBuffer] = useState(String(household?.safety_buffer_min ?? ctx.config.safetyBufferMin))
  const [loc, setLoc] = useState<{ lat: number; lng: number }>(household ? { lat: household.coarse_lat, lng: household.coarse_lng } : center)
  const householdId = household?.id
  const [privateReady, setPrivateReady] = useState(!householdId)
  const [priv, setPriv] = useState<HouseholdPrivate | null>(null)
  const [address, setAddress] = useState('')
  const [access, setAccess] = useState('')
  const [landline, setLandline] = useState('')
  const [sources, setSources] = useState<SourceDraft[]>(() =>
    household
      ? data.sources
          .filter((s) => s.household_id === household.id)
          .sort((a, b) => NEEDS.indexOf(a.need) - NEEDS.indexOf(b.need) || a.order_in_need - b.order_in_need)
          .map(draftFrom)
      : [],
  )
  const [contacts, setContacts] = useState<ContactDraft[]>(() =>
    household
      ? data.contacts
          .filter((c) => c.household_id === household.id)
          .sort((a, b) => a.priority_order - b.priority_order)
          .map((c) => ({ id: c.id, isNew: false, name: c.name, relation: c.relation, phone: c.phone, role: c.role }))
      : [{ id: newId(), isNew: true, name: me.display_name, relation: '', phone: '', role: 'caregiver' }],
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!householdId) return
    let alive = true
    ctx.privateData.get(householdId).then((p) => {
      if (!alive) return
      setPrivateReady(true)
      if (!p) return
      setPriv(p)
      setLoc({ lat: p.exact_lat, lng: p.exact_lng })
      setAddress(p.address_label)
      setAccess(p.access_notes)
      setLandline(p.landline)
    }).catch(() => {
      if (alive) setError('Could not load private details. Reopen Setup when connected.')
    })
    return () => {
      alive = false
    }
  }, [ctx.privateData, householdId])

  const totals = useMemo(() => {
    const t = new Map<Need, number>()
    for (const s of sources) t.set(s.need, (t.get(s.need) ?? 0) + (draftHours(s) ?? 0))
    return t
  }, [sources])

  const patchSource = (id: string, patch: Partial<SourceDraft>) => setSources((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  const addSource = (type: DeviceType) => {
    const d = DEVICES[type]
    setSources((list) => [
      ...list,
      {
        id: newId(),
        isNew: true,
        device_type: type,
        need: d.need,
        life_critical: d.lifeCritical,
        label: d.name,
        kind: d.kind,
        flowMode: 'continuous',
        runtime_hours: type === 'home_concentrator' ? '0' : '',
        cylinder_size: 'E',
        cylinder_psi: '2000',
        flow_lpm: '2',
      },
    ])
  }
  const move = (id: string, dir: -1 | 1) =>
    setSources((list) => {
      const i = list.findIndex((s) => s.id === id)
      const j = i + dir
      if (j < 0 || j >= list.length) return list
      const next = [...list]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  const useMyLocation = () => {
    if (!navigator.geolocation) return setError("This browser can't share location. Tap the map instead.")
    navigator.geolocation.getCurrentPosition(
      (p) => setLoc({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError("Couldn't get location. Tap the map instead."),
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  const save = async () => {
    setError(null)
    if (!name.trim()) return setError("Enter the resident's name.")
    for (const s of sources) if (draftHours(s) == null) return setError(`Check the runtime for "${s.label}".`)
    const bufferMinutes = Number(buffer)
    if (!buffer.trim() || !Number.isInteger(bufferMinutes) || bufferMinutes < 0 || bufferMinutes > 1440) {
      return setError('Enter a safety buffer from 0 to 1440 whole minutes.')
    }
    setSaving(true)
    try {
      await db.transaction('rw', db.households, db.members, db.household_private, db.backup_sources, db.contacts, async () => {
        const intervalMin = interval === 'off' ? null : Number(interval)
        const core = {
          resident_name: name.trim(),
          lives_alone: alone,
          coarse_lat: coarsen(loc.lat),
          coarse_lng: coarsen(loc.lng),
          check_in_interval_min: intervalMin,
          safety_buffer_min: bufferMinutes,
          ...(me.role === 'caregiver' ? { resident_member_id: residentMember || null } : {}),
        }
        let hid = household?.id
        if (household) {
          await updateRow<Household>(db, 'households', household.id, core)
        } else {
          const created = await insertRow<Household>(db, 'households', {
            ...core,
            group_id: data.group.id,
            resident_member_id: me.role === 'resident' ? me.id : residentMember || null,
            caregiver_member_id: me.role === 'caregiver' ? me.id : null,
            checklist_done: [],
          })
          hid = created.id
          if (me.role === 'resident') await updateRow<Member>(db, 'members', me.id, { household_id: created.id })
        }
        const privCore = { exact_lat: loc.lat, exact_lng: loc.lng, address_label: address.trim(), access_notes: access.trim(), landline: landline.trim() }
        if (priv) await updateRow<HouseholdPrivate>(db, 'household_private', priv.id, privCore)
        else
          await insertRow<HouseholdPrivate>(db, 'household_private', { id: hid!, group_id: data.group.id, household_id: hid!, ...privCore })

        // Sources: order_in_need = position among sources with the same need.
        const keep = new Set(sources.map((s) => s.id))
        for (const old of data.sources.filter((s) => s.household_id === hid && !keep.has(s.id))) await softDelete(db, 'backup_sources', old.id)
        const counters = new Map<Need, number>()
        for (const s of sources) {
          const order = (counters.get(s.need) ?? 0) + 1
          counters.set(s.need, order)
          const continuous = s.kind === 'cylinder' && s.flowMode === 'continuous'
          const row = {
            device_type: s.device_type,
            need: s.need,
            life_critical: s.life_critical,
            label: s.label.trim() || DEVICES[s.device_type].name,
            kind: s.kind,
            order_in_need: order,
            runtime_hours: draftHours(s)!,
            cylinder_size: s.kind === 'cylinder' ? s.cylinder_size : null,
            cylinder_psi: continuous ? Number(s.cylinder_psi) : null,
            flow_lpm: continuous ? Number(s.flow_lpm) : null,
          }
          if (s.isNew) await insertRow<BackupSource>(db, 'backup_sources', { id: s.id, group_id: data.group.id, household_id: hid!, ...row })
          else await updateRow<BackupSource>(db, 'backup_sources', s.id, row)
        }

        const keepC = new Set(contacts.map((c) => c.id))
        for (const old of data.contacts.filter((c) => c.household_id === hid && !keepC.has(c.id))) await softDelete(db, 'contacts', old.id)
        let order = 0
        for (const c of contacts) {
          if (!c.name.trim()) continue
          const row = { name: c.name.trim(), relation: c.relation.trim(), phone: c.phone.trim(), role: c.role, priority_order: ++order }
          if (c.isNew) await insertRow<Contact>(db, 'contacts', { id: c.id, group_id: data.group.id, household_id: hid!, ...row })
          else await updateRow<Contact>(db, 'contacts', c.id, row)
        }
      })
      setSaved(true)
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle>Resident</SectionTitle>
        <label className={labelCls}>
          Name
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Walt H." />
        </label>
        <label className="mt-3 flex items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-amber-400" checked={alone} onChange={(e) => setAlone(e.target.checked)} />
          Lives alone
        </label>
        {me.role === 'caregiver' && (
          <label className={`${labelCls} mt-3`}>
            Resident's phone (they join with the code as "Resident", then you link them here)
            <select className={input} value={residentMember} onChange={(e) => setResidentMember(e.target.value)}>
              <option value="">Not linked yet</option>
              {residentOptions.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.display_name}
                </option>
              ))}
            </select>
          </label>
        )}
      </Card>

      <Card>
        <SectionTitle>Location (kept private)</SectionTitle>
        <p className="mb-2 text-sm text-night-400">
          Others only ever see a rounded location (about 100 m). The exact spot and address are shown only to a verified neighbor who accepts a wellness check, and to you.
        </p>
        {online ? (
          <Suspense fallback={<div className="h-56 rounded-xl bg-night-800" />}>
            <LocationPicker lat={loc.lat} lng={loc.lng} onPick={(lat, lng) => setLoc({ lat, lng })} />
          </Suspense>
        ) : (
          <p className="rounded-xl bg-night-800 p-3 text-sm">Map unavailable offline. Use this phone's location instead.</p>
        )}
        <div className="mt-2 flex items-center justify-between gap-2 text-sm text-night-400">
          <span className="tabular-nums">
            {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}
          </span>
          <Button size="sm" onClick={useMyLocation}>
            Use this phone's location
          </Button>
        </div>
        <label className={`${labelCls} mt-3`}>
          Address (for the neighbor who comes to check)
          <input className={input} value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <label className={`${labelCls} mt-3`}>
          Access notes
          <textarea className={input} rows={2} value={access} onChange={(e) => setAccess(e.target.value)} placeholder="Which door, where the key is, pets…" />
        </label>
        <label className={`${labelCls} mt-3`}>
          Landline (works when cell service is down, if it's a copper line)
          <input className={input} value={landline} onChange={(e) => setLandline(e.target.value)} inputMode="tel" />
        </label>
      </Card>

      <Card>
        <SectionTitle>Medical devices and backup power</SectionTitle>
        <p className="mb-3 text-sm text-night-400">
          Backups for the same need are used one after another, top to bottom (for example: concentrator battery, then cylinder #1, then cylinder #2). Use the numbers from the doctor or supplier.
        </p>
        <div className="space-y-3">
          {sources.map((s, i) => {
            const hours = draftHours(s)
            return (
              <div key={s.id} className="rounded-xl border border-night-700 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-porch-200">{NEED_LABELS[s.need]}</span>
                  <div className="flex gap-1">
                    <Button size="sm" aria-label="Move up" disabled={i === 0} onClick={() => move(s.id, -1)}>
                      ↑
                    </Button>
                    <Button size="sm" aria-label="Move down" disabled={i === sources.length - 1} onClick={() => move(s.id, 1)}>
                      ↓
                    </Button>
                    <Button size="sm" onClick={() => setSources((l) => l.filter((x) => x.id !== s.id))}>
                      Remove
                    </Button>
                  </div>
                </div>
                <label className={`${labelCls} mt-2`}>
                  Label
                  <input className={input} value={s.label} onChange={(e) => patchSource(s.id, { label: e.target.value })} />
                </label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className={labelCls}>
                    Need it serves
                    <select className={input} value={s.need} onChange={(e) => patchSource(s.id, { need: e.target.value as Need })}>
                      {NEEDS.map((n) => (
                        <option key={n} value={n}>
                          {NEED_LABELS[n]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-end gap-2 pb-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-amber-400"
                      checked={s.life_critical}
                      onChange={(e) => patchSource(s.id, { life_critical: e.target.checked })}
                    />
                    Life-critical
                  </label>
                </div>
                {s.need === 'refrigeration' && (
                  <p className="mt-1 text-xs text-night-400">Ask your pharmacist or check the medicine's label to decide whether this is life-critical for you.</p>
                )}
                {s.kind === 'cylinder' ? (
                  <div className="mt-2 space-y-2">
                    <div className="flex gap-2 text-sm">
                      {(['continuous', 'pulse'] as const).map((mode) => (
                        <label key={mode} className="flex items-center gap-1">
                          <input type="radio" name={`flow-${s.id}`} checked={s.flowMode === mode} onChange={() => patchSource(s.id, { flowMode: mode })} />
                          {mode === 'continuous' ? 'Continuous flow' : 'Pulse dose (conserver)'}
                        </label>
                      ))}
                    </div>
                    {s.flowMode === 'continuous' ? (
                      <>
                        <div className="grid grid-cols-3 gap-2">
                          <label className={labelCls}>
                            Size
                            <select className={input} value={s.cylinder_size} onChange={(e) => patchSource(s.id, { cylinder_size: e.target.value as CylinderSize })}>
                              {SIZES.map((z) => (
                                <option key={z}>{z}</option>
                              ))}
                            </select>
                          </label>
                          <label className={labelCls}>
                            Gauge psi
                            <input className={input} inputMode="numeric" value={s.cylinder_psi} onChange={(e) => patchSource(s.id, { cylinder_psi: e.target.value })} />
                          </label>
                          <label className={labelCls}>
                            L/min
                            <input className={input} inputMode="decimal" value={s.flow_lpm} onChange={(e) => patchSource(s.id, { flow_lpm: e.target.value })} />
                          </label>
                        </div>
                        <p className="text-sm text-night-200">
                          Estimated: <span className="font-bold">{hours != null ? formatDuration(hours * HOUR) : '…'}</span>{' '}
                          <span className="text-night-400">
                            (continuous flow only; keeps {SAFE_RESIDUAL_PSI} psi in reserve)
                          </span>
                        </p>
                      </>
                    ) : (
                      <label className={labelCls}>
                        Runtime in hours (from your supplier; pulse-dose devices vary a lot)
                        <input className={input} inputMode="decimal" value={s.runtime_hours} onChange={(e) => patchSource(s.id, { runtime_hours: e.target.value })} />
                      </label>
                    )}
                  </div>
                ) : (
                  <label className={`${labelCls} mt-2`}>
                    Backup runtime in hours
                    <input className={input} inputMode="decimal" value={s.runtime_hours} onChange={(e) => patchSource(s.id, { runtime_hours: e.target.value })} />
                  </label>
                )}
              </div>
            )
          })}
        </div>
        <label className={`${labelCls} mt-3`}>
          Add a device or backup
          <select
            className={input}
            value=""
            onChange={(e) => {
              if (e.target.value) addSource(e.target.value as DeviceType)
            }}
          >
            <option value="">Choose…</option>
            {(Object.keys(DEVICES) as DeviceType[]).map((t) => (
              <option key={t} value={t}>
                {DEVICES[t].name}
              </option>
            ))}
          </select>
        </label>
        {totals.size > 0 && (
          <ul className="mt-3 text-sm text-night-200">
            {[...totals.entries()].map(([need, h]) => (
              <li key={need}>
                {NEED_LABELS[need]} total: <span className="font-semibold">{formatDuration(h * HOUR)}</span> (estimate)
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <SectionTitle>Check-ins during an outage</SectionTitle>
        <div className="grid grid-cols-2 gap-2">
          <label className={labelCls}>
            Check-in every
            <select className={input} value={interval} onChange={(e) => setCheckInterval(e.target.value)}>
              <option value="off">Off</option>
              <option value="60">1 hour</option>
              <option value="120">2 hours</option>
              <option value="180">3 hours</option>
              <option value="240">4 hours</option>
            </select>
          </label>
          <label className={labelCls}>
            Safety buffer (min)
            <input className={input} inputMode="numeric" value={buffer} onChange={(e) => setBuffer(e.target.value)} />
          </label>
        </div>
        <p className="mt-2 text-xs text-night-400">
          If a check-in is missed, you're alerted first. If you don't respond in {ctx.config.caregiverTimeoutMin} minutes, verified neighbors within{' '}
          {ctx.config.neighborRadiusM} m are asked to check. Porchlight never calls 911 by itself.
        </p>
      </Card>

      <Card>
        <SectionTitle>Emergency contacts</SectionTitle>
        <div className="space-y-2">
          {contacts.map((c, i) => (
            <div key={c.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <label className="text-xs text-night-400">
                {i === 0 ? 'Caregiver (first)' : 'Name'}
                <input className={input} value={c.name} onChange={(e) => setContacts((l) => l.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))} />
              </label>
              <label className="text-xs text-night-400">
                Phone
                <input className={input} inputMode="tel" value={c.phone} onChange={(e) => setContacts((l) => l.map((x) => (x.id === c.id ? { ...x, phone: e.target.value } : x)))} />
              </label>
              <Button size="sm" onClick={() => setContacts((l) => l.filter((x) => x.id !== c.id))} aria-label={`Remove ${c.name}`}>
                ✕
              </Button>
            </div>
          ))}
        </div>
        <Button
          size="sm"
          className="mt-2"
          onClick={() => setContacts((l) => [...l, { id: newId(), isNew: true, name: '', relation: '', phone: '', role: l.length ? 'other' : 'caregiver' }])}
        >
          + Add contact
        </Button>
      </Card>

      <Card>
        <SectionTitle>Neighborhood</SectionTitle>
        <p className="text-sm text-night-200">
          {data.group.name}. Join code: <span className="font-mono font-bold text-porch-200">{data.group.join_code}</span>
        </p>
      </Card>

      {error && <p className="rounded-xl bg-red-950 p-3 text-red-100">{error}</p>}
      {saved && !error && <p className="text-sm text-emerald-300">Saved.</p>}
      <div className="flex gap-2">
        <Button variant="primary" className="flex-1" disabled={saving || !privateReady} onClick={save}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
      </div>
    </div>
  )
}
