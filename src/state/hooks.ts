import { useEffect, useState } from 'react'
import { now, subscribeClock } from '../lib/clock'

/** Re-renders every `intervalMs` (and whenever the clock speed/jump changes). */
export function useNow(intervalMs = 1000): number {
  const [t, setT] = useState(() => now())
  useEffect(() => {
    const id = setInterval(() => setT(now()), intervalMs)
    const unsub = subscribeClock(() => setT(now()))
    return () => {
      clearInterval(id)
      unsub()
    }
  }, [intervalMs])
  return t
}

/** navigator.onLine is only a hint (it can say "online" on a dead network). Good enough for the map fallback. */
export function useBrowserOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
