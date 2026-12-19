import { handleTabKeys } from './tabKeys'
// Small shared UI building blocks so every screen looks consistent.

import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { EscalationState } from '../lib/escalation'
import { STATE_LABELS } from '../lib/escalation'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-night-700 bg-night-900 p-4 ${className}`}>{children}</section>
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-night-400">{children}</h2>
}

type Variant = 'primary' | 'secondary' | 'danger' | 'ok' | 'ghost'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-porch-400 text-night-950 hover:bg-porch-300',
  secondary: 'bg-night-800 text-night-200 border border-night-600 hover:bg-night-700',
  danger: 'bg-red-600 text-white hover:bg-red-500',
  ok: 'bg-emerald-500 text-night-950 hover:bg-emerald-400',
  ghost: 'text-porch-300 underline-offset-2 hover:underline',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'xl' }) {
  const sizes = {
    sm: 'min-h-9 px-3 text-sm',
    md: 'min-h-11 px-4 text-base',
    // Resident screens: at least 64px tall, 22px+ text.
    xl: 'min-h-16 px-5 text-2xl',
  }
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${sizes[size]} ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}

const STATE_STYLE: Record<EscalationState, string> = {
  NO_OUTAGE: 'bg-night-700 text-night-200',
  OK: 'bg-emerald-900/70 text-emerald-200 border border-emerald-700',
  CHECK_IN_MISSED: 'bg-amber-900/70 text-amber-100 border border-amber-600',
  UNREACHABLE: 'bg-amber-900/70 text-amber-100 border border-amber-600',
  UNREACHABLE_AREA_OUTAGE: 'bg-sky-900/70 text-sky-100 border border-sky-600',
  CAREGIVER_HANDLING: 'bg-indigo-900/70 text-indigo-100 border border-indigo-600',
  NEIGHBORS_NOTIFIED: 'bg-red-900/70 text-red-100 border border-red-600',
  NEIGHBOR_EN_ROUTE: 'bg-violet-900/70 text-violet-100 border border-violet-600',
  NEEDS_SUPPLIES: 'bg-orange-900/70 text-orange-100 border border-orange-600',
  EMERGENCY_911: 'bg-red-600 text-white border border-red-400',
}

export function StateBadge({ state }: { state: EscalationState }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATE_STYLE[state]}`}>
      {STATE_LABELS[state]}
    </span>
  )
}

export function Banner({ tone, children }: { tone: 'info' | 'warn' | 'danger' | 'ok'; children: ReactNode }) {
  const tones = {
    info: 'border-sky-600 bg-sky-950 text-sky-100',
    warn: 'border-amber-500 bg-amber-950 text-amber-100',
    danger: 'border-red-500 bg-red-950 text-red-100',
    ok: 'border-emerald-600 bg-emerald-950 text-emerald-100',
  }
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`rounded-2xl border-2 p-4 ${tones[tone]}`}>
      {children}
    </div>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-night-600 p-4 text-center text-night-400">{children}</p>
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-night-400" role="status">
      <span className="mr-3 inline-block h-5 w-5 animate-spin rounded-full border-2 border-porch-400 border-t-transparent" />
      {label}
    </div>
  )
}

export function Tabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; dot?: boolean }[]
}) {
  return (
    <div className="flex gap-1 rounded-xl bg-night-900 p-1" role="tablist" onKeyDown={handleTabKeys}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          tabIndex={value === o.value ? 0 : -1}
          onClick={() => onChange(o.value)}
          className={`relative min-h-10 flex-1 rounded-lg px-2 text-sm font-semibold ${
            value === o.value ? 'bg-night-700 text-porch-200' : 'text-night-400 hover:text-night-200'
          }`}
        >
          {o.label}
          {o.dot && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" aria-label="needs attention" />}
        </button>
      ))}
    </div>
  )
}
