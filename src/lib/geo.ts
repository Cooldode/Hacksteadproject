// Geography helpers: distance, coarse locations for anything public, and a
// seeded random generator so the demo neighborhood is identical on every reset.

const EARTH_RADIUS_KM = 6371

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)))
}

/**
 * Round to `decimals` places. 3 decimals is about 110 m north-south and about
 * 80 m east-west at Michigan's latitude. Use this for anything another user can see.
 */
export function coarsen(value: number, decimals = 3): number {
  const f = 10 ** decimals
  return Math.round(value * f) / f
}

/** mulberry32: tiny, fast, deterministic PRNG. Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A random point within radiusKm of a center, uniform over the disc. */
export function randomPointAround(
  rng: () => number,
  lat: number,
  lng: number,
  radiusKm: number,
): { lat: number; lng: number } {
  const r = radiusKm * Math.sqrt(rng())
  const theta = rng() * 2 * Math.PI
  const dLat = (r / EARTH_RADIUS_KM) * (180 / Math.PI)
  const dLng = dLat / Math.cos((lat * Math.PI) / 180)
  return { lat: lat + dLat * Math.sin(theta), lng: lng + dLng * Math.cos(theta) }
}

/** Deterministic UUID-shaped id from a PRNG (for seed data only). */
export function seededUuid(rng: () => number): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(rng() * 16).toString(16))
  hex[12] = '4'
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  const s = hex.join('')
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`
  return `${km.toFixed(1)} km`
}
