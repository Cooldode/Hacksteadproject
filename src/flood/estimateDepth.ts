// Pure flood-depth estimation from a reference object in a photo.
//
// Input: one or more reference observations. Each has an object type, a box
// around the object's FULL expected outline (including the part under water),
// and the waterline Y. All coordinates are fractions of the image (0 to 1),
// so the math does not depend on image size.
//
// Output: a conservative range in cm. Never a single number. If no usable
// object is found, or confidence is low, the result is "Unable to estimate"
// (null depths) instead of a guess.

import { REFERENCE_OBJECTS, type ReferenceObjectType } from './referenceObjects.ts'

export type Confidence = 'high' | 'medium' | 'low'

export interface Box {
  /** Left edge, as a fraction of image width (0 to 1). */
  x: number
  /** Top edge, as a fraction of image height (0 to 1). */
  y: number
  /** Width, as a fraction of image width (0 to 1). */
  width: number
  /** Height, as a fraction of image height (0 to 1). */
  height: number
}

export interface ReferenceObservation {
  type: ReferenceObjectType
  /** Full expected outline of the object, including the part under water. */
  boundingBox: Box
  /** Y position where the water meets the object, as a fraction of image height. */
  waterlineY: number
}

export interface DepthEstimate {
  depth_min_cm: number | null
  depth_max_cm: number | null
  confidence: Confidence
  reference_object: ReferenceObjectType | 'multiple' | null
  bounding_box: Box | null
  notes: string[]
}

export const SAFETY_WARNING = 'Do not drive or walk through floodwater. This estimate may be wrong.'
export const UNABLE_TO_ESTIMATE = 'Unable to estimate'

// Water must clearly cross the object: too little water or too little visible
// object means we cannot estimate honestly.
const HIGH_MIN = 0.2
const HIGH_MAX = 0.8
const MEDIUM_MIN = 0.1
const MEDIUM_MAX = 0.9

const CONFIDENCE_RANK: Record<Confidence, number> = { low: 0, medium: 1, high: 2 }

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n))
}

function isFiniteNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n)
}

function validBox(box: Box | undefined): box is Box {
  return (
    box != null &&
    isFiniteNumber(box.x) &&
    isFiniteNumber(box.y) &&
    isFiniteNumber(box.width) &&
    isFiniteNumber(box.height) &&
    box.width > 0 &&
    box.height > 0 &&
    box.x >= 0 &&
    box.y >= 0 &&
    box.x + box.width <= 1.0001 &&
    box.y + box.height <= 1.0001
  )
}

interface Contribution {
  type: ReferenceObjectType
  box: Box
  minCm: number
  maxCm: number
  confidence: Confidence
  submergedFraction: number
}

function confidenceFor(fraction: number): Confidence {
  if (fraction >= HIGH_MIN && fraction <= HIGH_MAX) return 'high'
  if (fraction >= MEDIUM_MIN && fraction <= MEDIUM_MAX) return 'medium'
  return 'low'
}

function evaluate(obs: ReferenceObservation): { contribution?: Contribution; problem?: string } {
  const spec = obs ? REFERENCE_OBJECTS[obs.type] : undefined
  if (!obs || !spec) return { problem: 'Unknown reference object.' }
  if (!validBox(obs.boundingBox)) return { problem: `${spec.label}: the box must be inside the photo.` }
  if (!isFiniteNumber(obs.waterlineY)) return { problem: `${spec.label}: the waterline is missing.` }

  const top = obs.boundingBox.y
  const bottom = obs.boundingBox.y + obs.boundingBox.height
  // The waterline must cross the object. At or outside the edges there is no
  // visible-versus-submerged measurement to use.
  if (obs.waterlineY <= top || obs.waterlineY >= bottom) {
    return { problem: `${spec.label}: the waterline does not cross the object.` }
  }

  const fraction = clamp01((bottom - obs.waterlineY) / obs.boundingBox.height)
  const fromFraction = confidenceFor(fraction)
  if (fromFraction === 'low') {
    return { problem: `${spec.label}: too little of the object is above or below water.` }
  }
  // A mounted object (a sign) starts above the road: add its mounting height.
  // Without this, water halfway up a stop sign read as ~38 cm instead of ~2.5 m.
  const cap = spec.maxConfidence ?? 'high'
  const confidence = CONFIDENCE_RANK[fromFraction] > CONFIDENCE_RANK[cap] ? cap : fromFraction
  return {
    contribution: {
      type: obs.type,
      box: obs.boundingBox,
      minCm: (spec.mountMinCm ?? 0) + spec.minCm * fraction,
      maxCm: (spec.mountMaxCm ?? 0) + spec.maxCm * fraction,
      confidence,
      submergedFraction: fraction,
    },
  }
}

function floorTenth(n: number): number {
  return Math.floor(n * 10 + 1e-9) / 10
}

function ceilTenth(n: number): number {
  return Math.ceil(n * 10 - 1e-9) / 10
}

function unable(problems: string[], primary?: ReferenceObservation): DepthEstimate {
  return {
    depth_min_cm: null,
    depth_max_cm: null,
    confidence: 'low',
    reference_object: null,
    bounding_box: primary && validBox(primary.boundingBox) ? primary.boundingBox : null,
    notes: [
      UNABLE_TO_ESTIMATE,
      ...(problems.length ? problems : ['No usable reference object was found.']),
      SAFETY_WARNING,
    ],
  }
}

export function estimateDepth(observations: ReferenceObservation[]): DepthEstimate {
  if (!Array.isArray(observations) || observations.length === 0) {
    return unable(['No usable reference object was found.'])
  }

  const problems: string[] = []
  const contributions: Contribution[] = []
  for (const obs of observations) {
    const result = evaluate(obs)
    if (result.contribution) contributions.push(result.contribution)
    else if (result.problem) problems.push(result.problem)
  }

  if (contributions.length === 0) return unable(problems, observations[0])

  // Conservative combine: the widest range across all usable objects.
  const depthMin = Math.min(...contributions.map((c) => c.minCm))
  const depthMax = Math.max(...contributions.map((c) => c.maxCm))
  const confidence = contributions.reduce<Confidence>(
    (lowest, c) => (CONFIDENCE_RANK[c.confidence] < CONFIDENCE_RANK[lowest] ? c.confidence : lowest),
    'high',
  )

  const notes: string[] = []
  if (contributions.length > 1) {
    notes.push(`Combined ${contributions.length} reference objects conservatively. The range covers all of them.`)
  }

  // Report disagreement when two objects' ranges do not overlap.
  for (let i = 0; i < contributions.length; i++) {
    for (let j = i + 1; j < contributions.length; j++) {
      const a = contributions[i]
      const b = contributions[j]
      if (a.maxCm < b.minCm || b.maxCm < a.minCm) {
        notes.push(
          `Reference objects disagree: ${REFERENCE_OBJECTS[a.type].label} suggests ${floorTenth(a.minCm)}–${ceilTenth(a.maxCm)} cm, ` +
            `${REFERENCE_OBJECTS[b.type].label} suggests ${floorTenth(b.minCm)}–${ceilTenth(b.maxCm)} cm.`,
        )
      }
    }
  }

  for (const p of problems) notes.push(p)
  notes.push(SAFETY_WARNING)

  return {
    depth_min_cm: floorTenth(depthMin),
    depth_max_cm: ceilTenth(depthMax),
    confidence,
    reference_object: contributions.length > 1 ? 'multiple' : contributions[0].type,
    bounding_box: contributions[0].box,
    notes,
  }
}

export function cmToInches(cm: number): number {
  return cm / 2.54
}

/** Human-readable range. Always says "Unable to estimate" when there is no range. */
export function formatDepthRangeCm(estimate: DepthEstimate): string {
  if (estimate.depth_min_cm == null || estimate.depth_max_cm == null) return UNABLE_TO_ESTIMATE
  const cmMin = Math.round(estimate.depth_min_cm)
  const cmMax = Math.round(estimate.depth_max_cm)
  const inMin = Math.round(cmToInches(estimate.depth_min_cm))
  const inMax = Math.round(cmToInches(estimate.depth_max_cm))
  return `${cmMin} to ${cmMax} cm (${inMin} to ${inMax} in)`
}

/** Label for a result's reference object, for display. */
export function referenceObjectLabel(estimate: DepthEstimate): string {
  if (estimate.reference_object == null) return 'None'
  if (estimate.reference_object === 'multiple') return 'Multiple objects'
  return REFERENCE_OBJECTS[estimate.reference_object].label
}
