import type { ReactNode } from 'react'
import type { Mode } from '../db/schema'
import { DemoContext } from '../state/demoContext'
import { Disclaimer } from './Disclaimer'
import { SyncChip } from './SyncChip'

export function Shell({ mode, top, children, onExit }: { mode: Mode; top?: ReactNode; children: ReactNode; onExit?: () => void }) {
  return (
    <DemoContext.Provider value={mode === 'demo'}>
    <div className="mx-auto flex min-h-screen max-w-xl flex-col bg-night-950">
      <header className="flex items-center gap-2 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <img src="/favicon.svg" alt="" className="h-8 w-8" />
        <span className="text-lg font-extrabold text-porch-200">Porchlight</span>
        <span className="ml-auto">
          <SyncChip mode={mode} />
        </span>
        {onExit && (
          <button type="button" onClick={onExit} className="min-h-9 px-2 text-xs text-night-400 underline">
            Exit
          </button>
        )}
      </header>
      {top}
      <main className="flex-1 px-4 pt-4">{children}</main>
      <footer>
        <Disclaimer />
        {mode === 'demo' && <p className="pb-4 text-center text-[11px] text-night-600">All people, places, and data in the demo are fictional.</p>}
      </footer>
    </div>
    </DemoContext.Provider>
  )
}
