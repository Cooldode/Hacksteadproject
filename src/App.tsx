import { Component, lazy, Suspense, type ReactNode } from 'react'
import { Loading } from './components/ui'
import { DemoApp } from './demo/DemoApp'
import { Landing } from './Landing'
import { LIVE_CONFIGURED } from './state/liveConfig'
import { AppProvider } from './state/app'
import { useApp } from './state/useApp'

// Live mode executes only when configured and selected. Workbox may precache its chunk.
const LiveApp = lazy(() => import('./live/LiveApp'))

class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="mx-auto max-w-xl space-y-4 p-5">
        <h1 className="text-xl font-bold">Porchlight couldn't open this screen</h1>
        <button type="button" className="underline" onClick={() => location.reload()}>Reload Porchlight</button>
      </main>
    )
  }
}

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
      <AppErrorBoundary><Screens /></AppErrorBoundary>
    </AppProvider>
  )
}
