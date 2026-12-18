// The virtual clock. ALL app logic reads time from now() here, never from
// Date.now() directly. In demo mode the clock can run at 60x or 300x, so a
// 2-hour check-in window passes in 2 minutes (or 24 seconds). In live mode it
// is locked to real time.
//
// Model: we remember one "anchor" pair (a real time and the virtual time at that
// moment) plus a speed. Virtual now = anchorVirtual + (realNow - anchorReal) * speed.
// Changing speed re-anchors at the current virtual time, so time never jumps.

export interface ClockState {
  anchorReal: number
  anchorVirtual: number
  speed: number
}

export function virtualTime(state: ClockState, realNow: number): number {
  return state.anchorVirtual + (realNow - state.anchorReal) * state.speed
}

/** Returns a new state with a different speed, continuous at realNow. */
export function withSpeed(state: ClockState, speed: number, realNow: number): ClockState {
  return { anchorReal: realNow, anchorVirtual: virtualTime(state, realNow), speed }
}

/** Returns a new state that jumps to `virtual` at realNow, keeping the speed. */
export function withJump(state: ClockState, virtual: number, realNow: number): ClockState {
  return { anchorReal: realNow, anchorVirtual: virtual, speed: state.speed }
}

// ---- module-level clock used by the app ----

type Listener = () => void
let realNowFn: () => number = () => Date.now()
let state: ClockState = { anchorReal: realNowFn(), anchorVirtual: realNowFn(), speed: 1 }
let persistKey: string | null = null
const listeners = new Set<Listener>()

function emit() {
  for (const l of listeners) l()
}

function persist() {
  if (!persistKey) return
  try {
    localStorage.setItem(persistKey, JSON.stringify(state))
  } catch {
    // Storage can be unavailable (private mode, quota). The clock still works in memory.
  }
}

export function now(): number {
  return virtualTime(state, realNowFn())
}

export function getSpeed(): number {
  return state.speed
}

export function setSpeed(speed: number) {
  state = withSpeed(state, speed, realNowFn())
  persist()
  emit()
}

export function jumpTo(virtual: number) {
  state = withJump(state, virtual, realNowFn())
  persist()
  emit()
}

/** Demo mode: restore a saved clock (or start at `startVirtual`) and save every change. */
export function startDemoClock(key: string, startVirtual: number) {
  persistKey = key
  let restored: ClockState | null = null
  try {
    const raw = localStorage.getItem(key)
    if (raw) restored = JSON.parse(raw) as ClockState
  } catch {
    restored = null
  }
  state = restored ?? { anchorReal: realNowFn(), anchorVirtual: startVirtual, speed: 1 }
  persist()
  emit()
}

/** Demo reset: start over at `startVirtual`, 1x. */
export function resetDemoClock(startVirtual: number) {
  state = { anchorReal: realNowFn(), anchorVirtual: startVirtual, speed: 1 }
  persist()
  emit()
}

/** Live mode: real time, 1x, nothing saved. */
export function startRealClock() {
  persistKey = null
  state = { anchorReal: realNowFn(), anchorVirtual: realNowFn(), speed: 1 }
  emit()
}

export function subscribeClock(fn: Listener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Tests only: replace the real-time source. */
export function __setRealNowForTests(fn: () => number) {
  realNowFn = fn
  state = { anchorReal: fn(), anchorVirtual: fn(), speed: 1 }
}
