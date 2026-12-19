// App-level UI state: which screen (landing / demo / live) and, in demo mode,
// which role the judge is looking through. The role switcher is just state;
// there is no router.

import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { Role } from '../lib/types'
import { joinCodeFromLocation } from '../live/joinCode'
import { AppCtx, type Screen } from './appContext'
import { LIVE_CONFIGURED } from './liveConfig'

const KEY = 'porchlight-ui'

function load(): { screen: Screen; role: Role } {
  let saved: { screen: Screen; role: Role } = { screen: 'landing', role: 'resident' }
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) saved = JSON.parse(raw)
  } catch {
    // ignore
  }
  // An invite link (?join=CODE) opens live mode's join screen directly, and the
  // app stays in live mode the next time it opens (the link is removed after joining).
  if (LIVE_CONFIGURED && joinCodeFromLocation()) {
    const live = { ...saved, screen: 'live' as Screen }
    try {
      localStorage.setItem(KEY, JSON.stringify(live))
    } catch {
      // ignore
    }
    return live
  }
  return saved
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
