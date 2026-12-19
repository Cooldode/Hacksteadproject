// Landing page. The "Try the demo" button works on the first tap, with no signup
// and no network calls to our backend.

import { Disclaimer } from './components/Disclaimer'
import { useApp } from './state/useApp'
import { LIVE_CONFIGURED } from './state/liveConfig'


export function Landing() {
  const { setScreen, setRole } = useApp()
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-3">
        <img src="/favicon.svg" alt="" className="h-14 w-14" />
        <h1 className="text-4xl font-extrabold text-porch-200">Porchlight</h1>
      </div>
      <p className="mt-6 text-xl leading-snug text-night-200">
        Watches over people who live alone with medical devices during winter power outages. It counts down their backup power, checks they're OK on a timer, and if they stop
        responding it shows a missed check-in to family, then opens a request for nearby verified neighbors.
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
          <strong className="text-porch-200">Does not replace 911.</strong> Call 911 on your phone when you need emergency help. Porchlight shows simulated emergency actions in the public demo.
        </li>
        <li>
          <strong className="text-porch-200">Built for patchy connections.</strong> The countdown, leave-by time, and plan work with no signal. In live testing, updates appear in Porchlight after sync. A silent phone is marked unreachable when a check-in is overdue.
        </li>
        <li>
          <strong className="text-porch-200">Fictional test data.</strong> The demo uses made-up addresses. Live testing is for private groups using fictional data in the U.S.
        </li>
      </ul>

      {LIVE_CONFIGURED && (
        <button type="button" onClick={() => setScreen('live')} className="mt-8 min-h-11 text-sm text-night-400 underline">
          Live mode (for testing sync across real phones)
        </button>
      )}
      <footer className="mt-auto pt-8">
        <Disclaimer />
        {import.meta.env.PROD && <a href="/third-party-notices.txt" className="text-sm text-night-300 underline">Third-party notices</a>}
      </footer>
    </main>
  )
}
