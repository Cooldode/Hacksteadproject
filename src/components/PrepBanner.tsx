// Prep mode: National Weather Service active alerts for the household location.
// Demo mode ALWAYS uses a cached sample alert (there may be no real storm when
// judges look). Live mode asks api.weather.gov; if that fails we say so rather
// than inventing an alert.

import { useEffect, useState } from 'react'
import type { Mode } from '../db/schema'

interface NwsFeature {
  properties: { event: string; headline: string | null; areaDesc: string; expires: string | null; senderName?: string }
}

const WINTER = /winter|ice|blizzard|freez|snow|wind chill|cold/i

type State =
  | { kind: 'loading' }
  | { kind: 'alerts'; items: NwsFeature['properties'][]; sample: boolean }
  | { kind: 'none' }
  | { kind: 'error' }

export function PrepBanner({ mode, lat, lng, inOutage }: { mode: Mode; lat: number; lng: number; inOutage: boolean }) {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    const url =
      mode === 'demo'
        ? '/sample/nws-alert-sample.json'
        : `https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lng.toFixed(4)}`
    fetch(url, { headers: { Accept: 'application/geo+json' } })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.json()
      })
      .then((json: { features?: NwsFeature[] }) => {
        if (cancelled) return
        const items = (json.features ?? []).map((f) => f.properties).filter((p) => WINTER.test(p.event))
        setState(items.length ? { kind: 'alerts', items, sample: mode === 'demo' } : { kind: 'none' })
      })
      .catch(() => !cancelled && setState({ kind: 'error' }))
    return () => {
      cancelled = true
    }
  }, [mode, lat, lng])

  if (state.kind === 'loading') return <p className="text-sm text-night-400">Checking weather alerts…</p>
  if (state.kind === 'none') return null
  if (state.kind === 'error')
    return <p className="text-sm text-night-400">Couldn't check National Weather Service alerts right now.</p>

  const first = state.items[0]
  return (
    <div className="rounded-2xl border-2 border-sky-500 bg-sky-950 p-4 text-sky-100" role="status">
      <p className="text-xs font-semibold uppercase tracking-wide text-sky-300">
        {state.sample ? 'Sample alert (demo data)' : 'National Weather Service'}
      </p>
      <p className="mt-1 text-xl font-bold">{first.event}</p>
      {!inOutage && <p className="mt-1 text-lg">Storm expected. Charge backups, check cylinder levels, confirm your plan.</p>}
      {first.headline && <p className="mt-2 text-sm text-sky-200">{first.headline}</p>}
    </div>
  )
}
