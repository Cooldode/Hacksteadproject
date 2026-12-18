import { useContext } from 'react'
import { AppCtx, type AppState } from './appContext'

export function useApp(): AppState {
  const v = useContext(AppCtx)
  if (!v) throw new Error('useApp must be used inside AppProvider')
  return v
}
