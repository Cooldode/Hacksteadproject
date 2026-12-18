// Hybrid on-device detection hook.
//
// No model is bundled by default (no new dependency). If the app registers an
// on-device detector later, it can propose reference-object boxes from the
// sanitized bitmap. The user still confirms the box and marks the waterline,
// and the pure estimateDepth math does the rest. Nothing leaves the device.
// If no detector is registered, or it fails, the UI falls back to manual
// placement without blocking anything.

import type { ReferenceObservation } from './estimateDepth.ts'

export interface DetectorCandidate extends ReferenceObservation {
  /** Optional 0..1 score from the detector. */
  score?: number
}

export type OnDeviceFloodDetector = (
  bitmap: ImageBitmap,
  imageWidth: number,
  imageHeight: number,
) => Promise<DetectorCandidate[]>

let registered: OnDeviceFloodDetector | null = null

export function registerOnDeviceFloodDetector(fn: OnDeviceFloodDetector | null): void {
  registered = fn
}

export function hasOnDeviceFloodDetector(): boolean {
  return registered != null
}

/** Never throws: a detector failure degrades silently to no suggestions. */
export async function detectReferenceObjects(
  bitmap: ImageBitmap,
  imageWidth: number,
  imageHeight: number,
): Promise<DetectorCandidate[]> {
  if (!registered) return []
  try {
    const out = await registered(bitmap, imageWidth, imageHeight)
    return Array.isArray(out) ? out : []
  } catch {
    return []
  }
}
