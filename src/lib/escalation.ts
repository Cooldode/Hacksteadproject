// Escalation: a PURE FUNCTION, no timers.
//
// Only human actions are stored (the events table). The escalation state is
// recomputed from those events plus the current time by whichever device is
// drawing the screen. Nothing has to "fire", so it works even when the
// resident's phone is dead, and demo time-speed just works.
//
// Changes from spec v2 (see README "Escalation design"):
//  * EPISODES. A new episode starts at the latest of: outage start, "I'm OK",
//    a neighbor's "Checked - OK" / "Needs supplies", or a case being closed.
//    Every rule only looks at events in the current episode. (v2's rule 1 stayed
//    RESOLVED forever, and rule 3 let a caregiver ack cancel a help request.)
//  * OVERDUE IS THE TRIGGER, SILENCE IS A LABEL. Web apps can't run in the
//    background, so in live mode "no recent sync" mostly means "app is closed".
//    A household is only flagged once its check-in is overdue; we then say
//    "unreachable" (no sync since the deadline) or "missed check-in" (phone is
//    online but nobody tapped). Both escalate to neighbors after the caregiver
//    timeout, unless it looks like an area-wide network outage.
//  * An "Emergency - calling 911" result stays until a caregiver or neighbor
//    closes the case. The resident's own "I'm OK" does not clear it.
//  * Emergencies don't need a power outage (the resident's Flood button works
//    with the power on). One reported with the power on stays open, and carries
//    into an outage that starts later. Power being restored ends it, as before.

import { MIN, type Config } from './config'
import { formatClock, formatDuration } from './time'
import type { EventRow } from './types'

export type EscalationState =
  | 'NO_OUTAGE'
  | 'OK'
  | 'CHECK_IN_MISSED'
  | 'UNREACHABLE'
  | 'UNREACHABLE_AREA_OUTAGE'
  | 'CAREGIVER_HANDLING'
  | 'NEIGHBORS_NOTIFIED'
  | 'NEIGHBOR_EN_ROUTE'
  | 'NEEDS_SUPPLIES'
  | 'EMERGENCY_911'

export interface GroupStats {
  /** Check-in households currently in an outage. */
  enrolledInOutage: number
  /** Of those, how many are overdue AND have not synced since their deadline. */
  silentOverdue: number
  areaOutage: boolean
}

export interface EscalationInput {
  household: { id: string; check_in_interval_min: number | null; caregiver_member_id?: string | null }
  events: EventRow[]
  /** Last successful sync from the resident's device (null = never). */
  lastSeenAt: number | null
  groupStats: GroupStats
  now: number
  config: Pick<
    Config,
    'caregiverTimeoutMin' | 'caregiverAckValidMin' | 'staleDeviceInfoMin'
  >
  /** member id -> display name, for readable reasons. */
  names?: Record<string, string>
}

export interface EscalationResult {
  state: EscalationState
  reasons: string[]
  outageStartedAt: number | null
  episodeStart: number | null
  deadline: number | null
  overdue: boolean
  silent: boolean
  /** Latest "I'm OK" or neighbor result in this outage, if any. */
  lastConfirmedAt: number | null
  /** Member who accepted the current wellness check, if any. */
  acceptedBy: string | null
  /** Who asked for help this episode: 'resident', 'caregiver', or null. */
  helpRequestedBy: 'resident' | 'caregiver' | null
  /** Member who reported the open emergency (state EMERGENCY_911), if any. */
  emergencyBy: string | null
  /** Device hasn't synced in a while (information only). */
  staleDevice: boolean
}

const EPISODE_RESET: ReadonlySet<string> = new Set([
  'check_in_ok',
  'result_ok',
  'result_needs_supplies',
  'case_closed',
])

/** Events sorted by time; ties broken by created_at then id so results are stable. */
export function sortEvents(events: EventRow[]): EventRow[] {
  return [...events].sort((a, b) => a.at - b.at || a.created_at - b.created_at || a.id.localeCompare(b.id))
}

/** Start time of the current outage, or null if there isn't one. */
export function activeOutageStart(sorted: EventRow[]): number | null {
  let start: number | null = null
  for (const e of sorted) {
    if (e.type === 'outage_start') start = e.at
    else if (e.type === 'outage_end') start = null
  }
  return start
}

interface Snapshot {
  outageStartedAt: number | null
  inOutage: boolean
  enrolled: boolean
  episodeStart: number | null
  deadline: number | null
  overdue: boolean
  silent: boolean
  episodeEvents: EventRow[]
  outageEvents: EventRow[]
  /** Events since power was last restored (or ever). Open cases are found here. */
  caseEvents: EventRow[]
  lastConfirmedAt: number | null
}

/** Events after the most recent "power back on", without the outage markers. */
function eventsSinceRestore(sorted: EventRow[]): EventRow[] {
  let from = 0
  sorted.forEach((e, i) => {
    if (e.type === 'outage_end') from = i + 1
  })
  return sorted.slice(from).filter((e) => e.type !== 'outage_start' && e.type !== 'outage_end')
}

/** The facts escalation needs, before any decision. Also used for group stats. */
export function checkInSnapshot(
  household: { check_in_interval_min: number | null },
  events: EventRow[],
  lastSeenAt: number | null,
  now: number,
): Snapshot {
  const sorted = sortEvents(events.filter((e) => e.at <= now))
  const outageStartedAt = activeOutageStart(sorted)
  const caseEvents = eventsSinceRestore(sorted)
  if (outageStartedAt == null) {
    return {
      outageStartedAt: null,
      inOutage: false,
      enrolled: household.check_in_interval_min != null,
      episodeStart: null,
      deadline: null,
      overdue: false,
      silent: false,
      episodeEvents: [],
      outageEvents: [],
      caseEvents,
      lastConfirmedAt: null,
    }
  }
  const outageEvents = sorted.filter((e) => e.at >= outageStartedAt && e.type !== 'outage_start')
  let episodeStart = outageStartedAt
  let lastConfirmedAt: number | null = null
  for (const e of outageEvents) {
    if (EPISODE_RESET.has(e.type)) episodeStart = Math.max(episodeStart, e.at)
    if (e.type === 'check_in_ok' || e.type === 'result_ok' || e.type === 'result_needs_supplies') {
      lastConfirmedAt = e.at
    }
  }
  const episodeEvents = outageEvents.filter((e) => e.at > episodeStart)
  const interval = household.check_in_interval_min
  const deadline = interval == null ? null : episodeStart + interval * MIN
  const overdue = deadline != null && now > deadline
  const silent = deadline != null && (lastSeenAt == null || lastSeenAt < deadline)
  return {
    outageStartedAt,
    inOutage: true,
    enrolled: interval != null,
    episodeStart,
    deadline,
    overdue,
    silent: overdue && silent,
    episodeEvents,
    outageEvents,
    caseEvents,
    lastConfirmedAt,
  }
}

export function computeGroupStats(
  snapshots: Snapshot[],
  config: Pick<Config, 'areaOutageThreshold' | 'areaOutageMinHouseholds'>,
): GroupStats {
  const enrolled = snapshots.filter((s) => s.inOutage && s.enrolled)
  const silentOverdue = enrolled.filter((s) => s.overdue && s.silent).length
  const share = enrolled.length === 0 ? 0 : silentOverdue / enrolled.length
  return {
    enrolledInOutage: enrolled.length,
    silentOverdue,
    areaOutage: silentOverdue >= config.areaOutageMinHouseholds && share >= config.areaOutageThreshold,
  }
}

function last<T>(list: T[], pred: (t: T) => boolean): T | undefined {
  for (let i = list.length - 1; i >= 0; i--) if (pred(list[i])) return list[i]
  return undefined
}

export function deriveEscalation(input: EscalationInput): EscalationResult {
  const { household, events, lastSeenAt, groupStats, now, config } = input
  const names = input.names ?? {}
  const who = (id: string | null | undefined) => (id && names[id]) || 'A neighbor'
  const snap = checkInSnapshot(household, events, lastSeenAt, now)
  const staleDevice = lastSeenAt != null && now - lastSeenAt > config.staleDeviceInfoMin * MIN
  const base: Omit<EscalationResult, 'state' | 'reasons'> = {
    outageStartedAt: snap.outageStartedAt,
    episodeStart: snap.episodeStart,
    deadline: snap.deadline,
    overdue: snap.overdue,
    silent: snap.silent,
    lastConfirmedAt: snap.lastConfirmedAt,
    acceptedBy: null,
    helpRequestedBy: null,
    emergencyBy: null,
    staleDevice,
  }

  const reasons: string[] = []
  // "Last known: OK at 3:10pm", or nothing if there's been no check-in this outage.
  const lastKnown = (): string[] =>
    snap.lastConfirmedAt != null ? [`Last known: OK at ${formatClock(snap.lastConfirmedAt)}`] : []

  // 1. An open serious result (emergency / needs supplies) that nobody has closed.
  //    "Checked - OK" or "case closed" closes it. "I'm OK" from the resident does not.
  //    Checked before the power state: an emergency counts with the power on too.
  let openCase: EventRow | null = null
  for (const e of snap.caseEvents) {
    if (e.type === 'result_emergency_911' || e.type === 'result_needs_supplies') openCase = e
    else if (e.type === 'result_ok' || e.type === 'case_closed') openCase = null
  }
  if (openCase?.type === 'result_emergency_911') {
    reasons.push(`${who(openCase.actor_member_id)} reported an emergency and is calling 911 (${formatClock(openCase.at)})`)
    if (openCase.note) reasons.push(openCase.note)
    return { ...base, state: 'EMERGENCY_911', reasons, emergencyBy: openCase.actor_member_id ?? null }
  }
  if (!snap.inOutage) return { ...base, state: 'NO_OUTAGE', reasons: ['Power is on'] }

  // The current episode decides everything else.
  const E = snap.episodeEvents
  const accept = last(E, (e) => e.type === 'neighbor_accept')
  const help = E.find((e) => e.type === 'need_help')
  const helpBy: EscalationResult['helpRequestedBy'] = help
    ? help.actor_member_id != null && help.actor_member_id === household.caregiver_member_id
      ? 'caregiver'
      : 'resident'
    : null

  const withSupplies = (state: EscalationState, rs: string[]): EscalationResult => {
    const out = { ...base, helpRequestedBy: helpBy, acceptedBy: accept?.actor_member_id ?? null }
    if (openCase && state === 'OK') {
      return {
        ...out,
        state: 'NEEDS_SUPPLIES',
        reasons: [
          `${who(openCase.actor_member_id)}: needs supplies or help (${formatClock(openCase.at)})`,
          ...(openCase.note ? [openCase.note] : []),
          ...rs,
        ],
      }
    }
    if (openCase) rs.push(`Open request: needs supplies (${formatClock(openCase.at)})`)
    return { ...out, state, reasons: rs }
  }

  // 2. A neighbor accepted a wellness check this episode.
  if (accept) {
    reasons.push(`${who(accept.actor_member_id)} is on the way (accepted ${formatClock(accept.at)})`)
    if (help) reasons.push(helpReason(help, helpBy))
    else reasons.push(...lastKnown())
    return withSupplies('NEIGHBOR_EN_ROUTE', reasons)
  }

  // 3. Someone asked for help this episode. A later caregiver ack does NOT cancel it.
  if (help) {
    reasons.push(helpReason(help, helpBy))
    return withSupplies('NEIGHBORS_NOTIFIED', reasons)
  }

  // 4. Not enrolled in check-ins: nothing to be overdue.
  if (snap.deadline == null) {
    reasons.push('Check-ins are not turned on')
    return withSupplies('OK', reasons)
  }

  // 5. Not overdue yet.
  if (!snap.overdue) {
    if (snap.lastConfirmedAt != null) {
      const ok = last(snap.outageEvents, (e) => e.at === snap.lastConfirmedAt)
      if (ok && ok.type === 'result_ok') reasons.push(`Checked by ${who(ok.actor_member_id)} at ${formatClock(ok.at)}: OK`)
      else reasons.push(`Checked in at ${formatClock(snap.lastConfirmedAt)}`)
    } else {
      reasons.push(`Outage began at ${formatClock(snap.outageStartedAt as number)}`)
    }
    reasons.push(`Next check-in by ${formatClock(snap.deadline)}`)
    if (staleDevice && lastSeenAt != null) reasons.push(`Phone last synced ${formatDuration(now - lastSeenAt)} ago`)
    return withSupplies('OK', reasons)
  }

  // 6. Overdue.
  const deadline = snap.deadline
  const sinceConfirm = now - (snap.lastConfirmedAt ?? (snap.outageStartedAt as number))
  const missed = `Missed the ${formatClock(deadline)} check-in`
  const noCheckIn = `No check-in for ${formatDuration(sinceConfirm)}`
  const silenceLine = snap.silent
    ? lastSeenAt == null
      ? 'Phone has not synced'
      : `Phone unreachable, last synced ${formatClock(lastSeenAt)}`
    : 'Phone is online but no one tapped "I\'m OK"'

  const ack = last(E, (e) => e.type === 'caregiver_ack')
  const ackValidUntil = ack ? ack.at + config.caregiverAckValidMin * MIN : null
  if (ack && ackValidUntil != null && now <= ackValidUntil) {
    return withSupplies('CAREGIVER_HANDLING', [
      `${who(ack.actor_member_id)} is handling it (since ${formatClock(ack.at)})`,
      missed,
      silenceLine,
    ])
  }

  if (snap.silent && groupStats.areaOutage) {
    return withSupplies('UNREACHABLE_AREA_OUTAGE', [
      `Likely area network outage: ${groupStats.silentOverdue} of ${groupStats.enrolledInOutage} check-in households unreachable`,
      ...lastKnown(),
      noCheckIn,
    ])
  }

  const timeoutAt = deadline + config.caregiverTimeoutMin * MIN
  if (ack && ackValidUntil != null && now > ackValidUntil) {
    return withSupplies('NEIGHBORS_NOTIFIED', [
      `${who(ack.actor_member_id)}'s "handling it" expired at ${formatClock(ackValidUntil)}`,
      noCheckIn,
      silenceLine,
    ])
  }
  if (now > timeoutAt) {
    return withSupplies('NEIGHBORS_NOTIFIED', [
      `Caregiver didn't respond within ${config.caregiverTimeoutMin}m`,
      noCheckIn,
      silenceLine,
      ...lastKnown(),
    ])
  }
  return withSupplies(snap.silent ? 'UNREACHABLE' : 'CHECK_IN_MISSED', [missed, noCheckIn, silenceLine, ...lastKnown()])
}

function helpReason(help: EventRow, by: EscalationResult['helpRequestedBy']): string {
  if (by === 'caregiver') return `Caregiver asked a neighbor to check (${formatClock(help.at)})`
  return `Asked for help at ${formatClock(help.at)}`
}

export const STATE_LABELS: Record<EscalationState, string> = {
  NO_OUTAGE: 'Power on',
  OK: 'OK',
  CHECK_IN_MISSED: 'Missed check-in',
  UNREACHABLE: 'Unreachable',
  UNREACHABLE_AREA_OUTAGE: 'Unreachable (area outage)',
  CAREGIVER_HANDLING: 'Caregiver handling',
  NEIGHBORS_NOTIFIED: 'Neighbors asked to check',
  NEIGHBOR_EN_ROUTE: 'Neighbor on the way',
  NEEDS_SUPPLIES: 'Needs supplies',
  EMERGENCY_911: 'Emergency: 911',
}

/** True while the household's power is out. Use this, not the state, to pick power-on vs outage screens. */
export function powerIsOut(esc: Pick<EscalationResult, 'outageStartedAt'>): boolean {
  return esc.outageStartedAt != null
}

export function needsAttention(state: EscalationState): boolean {
  return !(state === 'OK' || state === 'NO_OUTAGE')
}
