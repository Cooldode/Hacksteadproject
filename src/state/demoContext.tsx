import { createContext, useContext } from 'react'

/** True inside demo mode. Used to keep demo taps from dialing real phone numbers. */
export const DemoContext = createContext(false)

export function useIsDemo(): boolean {
  return useContext(DemoContext)
}
