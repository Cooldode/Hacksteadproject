import type { KeyboardEvent } from 'react'

/** Keyboard navigation for both sets of role and view tabs. */
export function handleTabKeys(event: KeyboardEvent<HTMLElement>) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role=tab]'))
  const active = tabs.indexOf(event.target as HTMLButtonElement)
  if (active < 0) return
  const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1)
    : tabs[(active + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
  event.preventDefault()
  next?.focus()
  next?.click()
}
