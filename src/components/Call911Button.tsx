// Always one tap away on resident and neighbor screens. Porchlight NEVER calls
// 911 by itself: in live mode this is a plain tel: link, so a person decides.
//
// DEMO MODE DOES NOT DIAL. Judges tap around on their own phones, and an
// accidental 911 call ties up a real dispatcher. In demo mode the button shows
// what would happen instead.

import { useEffect, useState } from 'react'
import { EMERGENCY_CALL_TARGET } from '../lib/emergency'
import { useIsDemo } from '../state/demoContext'

export function Call911Button({ compact = false }: { compact?: boolean }) {
  const demo = useIsDemo()
  const [note, setNote] = useState(false)
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(false), 5000)
    return () => clearTimeout(t)
  }, [note])
  const cls = `flex w-full items-center justify-center rounded-xl bg-red-600 font-bold text-white hover:bg-red-500 ${
    compact ? 'min-h-11 px-4 text-base' : 'min-h-16 px-5 text-2xl'
  }`
  if (demo) {
    return (
      <div>
        <button type="button" className={cls} onClick={() => setNote(true)}>
          Call 911
        </button>
        {note && (
          <p role="status" className="mt-2 rounded-lg bg-night-800 p-2 text-center text-sm text-night-200">
            Demo: this would open your phone's dialer with 911. It never dials automatically. (Disabled in the demo so nobody calls 911 by accident.)
          </p>
        )}
      </div>
    )
  }
  return (
    <a href={EMERGENCY_CALL_TARGET} className={cls}>
      Call 911
    </a>
  )
}

/** Sticky bar so Call 911 is visible without scrolling. */
export function Call911Bar() {
  return (
    <div className="sticky bottom-0 z-[1000] -mx-4 mt-4 border-t border-night-700 bg-night-950/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
      <Call911Button />
    </div>
  )
}

/** A phone number. Dials in live mode; in demo mode (fictional numbers) it only shows the number. */
export function PhoneLink({ number, label, className = '' }: { number: string; label: string; className?: string }) {
  const demo = useIsDemo()
  const [shown, setShown] = useState(false)
  if (demo) {
    return (
      <button type="button" className={className} onClick={() => setShown(true)}>
        {shown ? `${label}: ${number} (demo, not dialed)` : label}
      </button>
    )
  }
  return (
    <a href={`tel:${number.replace(/[^\d+]/g, '')}`} className={className}>
      {label}
    </a>
  )
}
