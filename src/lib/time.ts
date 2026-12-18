// Formatting helpers for durations and clock times.

import { HOUR, MIN } from './config'

/** "2h 10m", "45m", "under 1m". Negative durations are treated as 0. */
export function formatDuration(ms: number): string {
  const safe = Math.max(0, ms)
  if (safe < MIN) return 'under 1m'
  const totalMin = Math.floor(safe / MIN)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

/** "4:00pm" in the device's local time zone. */
export function formatClock(ms: number): string {
  const d = new Date(ms)
  let h = d.getHours()
  const m = d.getMinutes()
  const suffix = h >= 12 ? 'pm' : 'am'
  h = h % 12
  if (h === 0) h = 12
  return `${h}:${m.toString().padStart(2, '0')}${suffix}`
}

export function formatAgo(ms: number, now: number): string {
  const d = now - ms
  if (d < MIN) return 'just now'
  return `${formatDuration(d)} ago`
}

export function hoursToMs(h: number): number {
  return h * HOUR
}
