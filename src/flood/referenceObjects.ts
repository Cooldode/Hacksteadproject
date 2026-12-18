// APPROXIMATE reference-object dimensions for flood-depth estimates.
// Every number here is a rough, typical range, not an exact measurement.
// Real objects differ (tire brands, sign sizes, people, curbs), so the depth
// module always returns a range and never a single number.

export type ReferenceObjectType = 'car_tire' | 'stop_sign' | 'adult' | 'curb'

export interface ReferenceObjectSpec {
  id: ReferenceObjectType
  label: string
  /** APPROXIMATE smallest typical height/diameter, in cm. */
  minCm: number
  /** APPROXIMATE largest typical height/diameter, in cm. */
  maxCm: number
  /**
   * For objects mounted above the road (signs): APPROXIMATE height of the
   * object's bottom edge above the road, in cm. Water that reaches the object
   * is already at least this deep, so it is added to the depth. Omit for
   * objects that stand on the road (tires, people, curbs).
   */
  mountMinCm?: number
  mountMaxCm?: number
  /** Highest confidence this object can give (a wide mounting range caps it). */
  maxConfidence?: 'high' | 'medium'
  /** What to put the box around in the photo. */
  measureHint: string
  /** Plain reminder that this is an approximation. */
  note: string
}

export const REFERENCE_OBJECTS: Record<ReferenceObjectType, ReferenceObjectSpec> = {
  car_tire: {
    id: 'car_tire',
    label: 'Car tire',
    minCm: 60,
    maxCm: 75,
    measureHint: 'Passenger-car tire only. Box the whole wheel from top to where it should touch the road.',
    note: 'APPROXIMATE overall diameter of a typical passenger-car tire (wheel + tire).',
  },
  stop_sign: {
    id: 'stop_sign',
    label: 'Stop sign',
    minCm: 74,
    maxCm: 79,
    // US sign rules (MUTCD 2A.18): bottom of a roadside sign at least 5 ft
    // (152 cm) in rural areas and 7 ft (213 cm) where there are sidewalks or
    // parking; many agencies mount up to about 7.5 ft (229 cm).
    mountMinCm: 152,
    mountMaxCm: 229,
    maxConfidence: 'medium',
    measureHint: 'The sign face only, not the pole. Box the sign face. Water at a stop sign is already 5 feet deep or more.',
    note: 'APPROXIMATE: 30 in (76 cm) sign face, mounted with its bottom about 5 to 7.5 ft (152 to 229 cm) above the road.',
  },
  adult: {
    id: 'adult',
    label: 'Adult',
    minCm: 150,
    maxCm: 195,
    measureHint: 'A standing adult, top of head to feet (including the part under water).',
    note: 'APPROXIMATE height range of an average adult.',
  },
  curb: {
    id: 'curb',
    label: 'Curb',
    minCm: 10,
    maxCm: 20,
    measureHint: 'A street curb, from its top edge down to the road surface.',
    note: 'APPROXIMATE typical curb height.',
  },
}

export const REFERENCE_OBJECT_TYPES: ReferenceObjectType[] = ['car_tire', 'stop_sign', 'adult', 'curb']

/** Standing disclaimer shown with every estimate. */
export const APPROXIMATION_DISCLAIMER =
  'Reference-object sizes are approximate ranges. Depth estimates are rough and advisory only.'
