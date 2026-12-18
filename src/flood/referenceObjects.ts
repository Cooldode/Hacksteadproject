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
    measureHint: 'The sign face only, not the pole. Box the square sign face.',
    note: 'APPROXIMATE side length of a standard 30 in (76 cm) stop-sign face.',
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
