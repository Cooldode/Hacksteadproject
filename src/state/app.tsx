// App-level UI state: which screen (landing / demo / live) and, in demo mode,
// which role the judge is looking through. The role switcher is just state;
// there is no router.

import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { Role } from '../lib/types'
import { AppCtx, type Screen } from './appContext'

const KEY = 'porchlight-ui'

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
  const initial = useMemo(() => load(), [])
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
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}
