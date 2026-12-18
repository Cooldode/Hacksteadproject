import { createContext } from 'react'
import type { Role } from '../lib/types'

export type Screen = 'landing' | 'demo' | 'live'

export interface AppState {
  screen: Screen
  setScreen: (s: Screen) => void
  role: Role
  setRole: (r: Role) => void
}

export const AppCtx = createContext<AppState | null>(null)
