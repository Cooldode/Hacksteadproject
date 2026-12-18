// Landing page. The "Try the demo" button works on the first tap, with no signup
// and no network calls to our backend.

import { Disclaimer } from './components/Disclaimer'
import { useApp } from './state/app'

export const LIVE_CONFIGURED = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)

export function Landing() {
  const { setScreen, setRole } = useApp()
  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-3">
        <img src="/favicon.svg" alt="" className="h-14 w-14" />
        <h1 className="text-4xl font-extrabold text-porch-200">Porchlight</h1>
      </div>
      <p className="mt-6 text-xl leading-snug text-night-200">
        Watches over people who live alone with medical devices during winter power outages. It counts down their backup power, checks they're OK on a timer, and if they stop
        responding it alerts family, then nearby verified neighbors, <em>before</em> it becomes a 911 call.
      </p>
      <button
        type="button"
        onClick={() => {
          setRole('resident')
          setScreen('demo')
        }}
        className="mt-8 min-h-16 rounded-2xl bg-porch-400 px-6 text-2xl font-extrabold text-night-950 shadow-[0_0_40px_rgba(251,191,36,0.35)] hover:bg-porch-300"
      >
        Try the demo
      </button>
      <p className="mt-2 text-center text-sm text-night-400">No signup. A fictional neighborhood in northern Michigan. Runs entirely on this device.</p>

      <ul className="mt-8 space-y-3 text-night-200">
        <li>
          <strong className="text-porch-200">Does not replace 911.</strong> It covers the hours before you'd need to call. Call 911 is one tap away on every screen, and Porchlight never
          calls 911 by itself.
        </li>
        <li>
          <strong className="text-porch-200">Built for patchy connections.</strong> The countdown, leave-by time, and plan work with no signal. Alerts go out when any signal returns,
          and if someone can't be reached, it says "unreachable" instead of guessing.
        </li>
        <li>
          <strong className="text-porch-200">Private by design.</strong> Others see a rounded location. An address is revealed only to a verified neighbor who accepts a wellness
          check.
        </li>
      </ul>

      {LIVE_CONFIGURED && (
        <button type="button" onClick={() => setScreen('live')} className="mt-8 min-h-11 text-sm text-night-400 underline">
          Live mode (for testing sync across real phones)
        </button>
      )}
      <div className="mt-auto pt-8">
        <Disclaimer />
      </div>
    </div>
  )
}
