import { lazy, Suspense } from 'react'
import { Loading } from './components/ui'
import { DemoApp } from './demo/DemoApp'
import { Landing, LIVE_CONFIGURED } from './Landing'
import { AppProvider, useApp } from './state/app'

// Live mode (and with it supabase-js) is a separate chunk, only downloaded if
// someone opens live mode. The public link never loads it.
const LiveApp = lazy(() => import('./live/LiveApp'))

function Screens() {
  const { screen } = useApp()
  if (screen === 'demo') return <DemoApp />
  if (screen === 'live' && LIVE_CONFIGURED)
    return (
      <Suspense fallback={<Loading />}>
        <LiveApp />
      </Suspense>
    )
  return <Landing />
}

export default function App() {
  return (
    <AppProvider>
      <Screens />
    </AppProvider>
  )
}
