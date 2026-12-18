// App-level UI state: which screen (landing / demo / live) and, in demo mode,
// which role the judge is looking through. The role switcher is just state;
// there is no router.

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Role } from '../lib/types'

export type Screen = 'landing' | 'demo' | 'live'

interface AppState {
  screen: Screen
  setScreen: (s: Screen) => void
  role: Role
  setRole: (r: Role) => void
}

const KEY = 'porchlight-ui'
const Ctx = createContext<AppState | null>(null)

function load(): { screen: Screen; role: Role } {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // ignore
  }
  return { screen: 'landing', role: 'resident' }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(load, [])
  const [screen, setScreenState] = useState<Screen>(initial.screen)
  const [role, setRoleState] = useState<Role>(initial.role)

  const save = (s: Screen, r: Role) => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ screen: s, role: r }))
    } catch {
      // ignore
    }
  }
  const setScreen = useCallback(
    (s: Screen) => {
      setScreenState(s)
      save(s, role)
      window.scrollTo(0, 0)
    },
    [role],
  )
  const setRole = useCallback(
    (r: Role) => {
      setRoleState(r)
      save(screen, r)
      window.scrollTo(0, 0)
    },
    [screen],
  )
  const value = useMemo(() => ({ screen, setScreen, role, setRole }), [screen, setScreen, role, setRole])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp(): AppState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp must be used inside AppProvider')
  return v
}
