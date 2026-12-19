import { useEffect, useState } from 'react'
import type { Mode } from '../db/schema'

interface NwsAlert {
  event: string
  headline: string | null
  expires: string | null
  severity?: string
}

const WINTER = /winter|ice|blizzard|freez|snow|wind chill|cold/i
const severityRank: Record<string, number> = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3 }

export function PrepBanner({ mode, lat, lng, inOutage }: { mode: Mode; lat: number; lng: number; inOutage: boolean }) {
  const sample = mode === 'demo'
  const url = sample
    ? '/sample/nws-alert-sample.json'
    : `https://api.weather.gov/alerts/active?point=${lat.toFixed(3)},${lng.toFixed(3)}`
  const [status, setStatus] = useState<{ url: string; checkedAt: number; alerts: NwsAlert[] | null }>()
  const [time, setTime] = useState(Date.now)

  useEffect(() => {
    const controller = new AbortController()
    let disposed = false
    let timeout: ReturnType<typeof setTimeout> | undefined
    const check = async () => {
      timeout = setTimeout(() => controller.abort(), 8000)
      try {
        const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/geo+json' } })
        if (!response.ok) throw new Error(String(response.status))
        const json = await response.json() as { features?: { properties?: NwsAlert }[] }
        if (!Array.isArray(json.features)) throw new Error('Invalid alert feed')
        const alerts = json.features.flatMap(({ properties }) =>
          properties && typeof properties.event === 'string' && WINTER.test(properties.event) ? [properties] : [])
        if (!disposed) setStatus({ url, checkedAt: Date.now(), alerts })
      } catch {
        if (!disposed) setStatus({ url, checkedAt: Date.now(), alerts: null })
      } finally {
        clearTimeout(timeout)
      }
    }
    void check()
    const ticker = sample ? undefined : setInterval(() => setTime(Date.now()), 30_000)
    return () => {
      disposed = true
      controller.abort()
      clearTimeout(timeout)
      clearInterval(ticker)
    }
  }, [url, sample])

  if (status?.url !== url) return <p role="status" className="text-sm text-night-400">Checking weather alerts…</p>
  if (status.alerts === null) return <p role="status" className="text-sm text-night-400">Couldn't check National Weather Service alerts right now.</p>
  const alerts = status.alerts.filter((item) => sample || (item.expires != null && Date.parse(item.expires) > Math.max(time, status.checkedAt)))
  alerts.sort((a, b) => (severityRank[a.severity ?? ''] ?? 4) - (severityRank[b.severity ?? ''] ?? 4))
  if (!alerts.length) {
    return <p className="text-sm text-night-400">
      {status.alerts.length ? 'The retrieved winter alerts have expired.' : 'No active winter alerts in the latest available feed.'}
    </p>
  }
  return (
    <div className="rounded-2xl border-2 border-sky-500 bg-sky-950 p-4 text-sky-100" role="status">
      <p className="text-xs font-semibold uppercase tracking-wide text-sky-300">
        {sample ? 'Sample alert (demo data)' : 'National Weather Service'}
      </p>
      {alerts.map((alert, index) => (
        <div key={`${alert.event}-${alert.expires}-${index}`} className="mt-2">
          <p className="text-xl font-bold">{alert.event}</p>
          {alert.headline && <p className="text-sm text-sky-200">{alert.headline}</p>}
          {!sample && alert.expires && (
            <p className="text-xs text-sky-200">Expires {new Date(alert.expires).toLocaleString()} · checked {new Date(status.checkedAt).toLocaleTimeString()}</p>
          )}
        </div>
      ))}
      {!inOutage && <p className="mt-1 text-lg">Charge backups, check cylinder levels, and confirm your plan.</p>}
    </div>
  )
}
