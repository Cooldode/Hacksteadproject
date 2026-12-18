// Alert text for the Flood situation. The alert uses the existing
// result_emergency_911 event, so caregiver/captain screens show the note
// together with the existing time line. No location is added because the
// existing emergency flow does not include one.

import {
  formatDepthRangeCm,
  referenceObjectLabel,
  SAFETY_WARNING,
  UNABLE_TO_ESTIMATE,
  type DepthEstimate,
} from './estimateDepth.ts'

export const FLOOD_ALERT_LINE = 'Flood emergency. Do not walk or drive through floodwater. Move to higher ground.'

export function floodAlertNote(demo: boolean): string {
  const demoNote = 'Demo: no real call was made'
  return demo ? `${FLOOD_ALERT_LINE} (${demoNote})` : FLOOD_ALERT_LINE
}

export function floodDepthNote(estimate: DepthEstimate): string {
  if (estimate.depth_min_cm == null || estimate.depth_max_cm == null) {
    return `Flood depth estimate: ${UNABLE_TO_ESTIMATE}. ${SAFETY_WARNING}`
  }
  return `Flood depth estimate: ${formatDepthRangeCm(estimate)}, confidence ${estimate.confidence}, reference ${referenceObjectLabel(estimate)}. ${SAFETY_WARNING}`
}
