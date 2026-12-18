import { afterEach, describe, expect, it } from 'vitest'
import { detectReferenceObjects, hasOnDeviceFloodDetector, registerOnDeviceFloodDetector, type DetectorCandidate } from './detector'

const fakeBitmap = {} as ImageBitmap

describe('on-device flood detector adapter', () => {
  afterEach(() => registerOnDeviceFloodDetector(null))

  it('returns no suggestions when no detector is registered', async () => {
    registerOnDeviceFloodDetector(null)
    expect(hasOnDeviceFloodDetector()).toBe(false)
    expect(await detectReferenceObjects(fakeBitmap, 100, 100)).toEqual([])
  })

  it('returns detector suggestions when a detector is registered', async () => {
    const candidate: DetectorCandidate = {
      type: 'curb',
      boundingBox: { x: 0.1, y: 0.6, width: 0.5, height: 0.2 },
      waterlineY: 0.7,
      score: 0.8,
    }
    registerOnDeviceFloodDetector(async () => [candidate])
    expect(hasOnDeviceFloodDetector()).toBe(true)
    expect(await detectReferenceObjects(fakeBitmap, 100, 100)).toEqual([candidate])
  })

  it('degrades silently to no suggestions when the detector throws (for example, it needs a connection)', async () => {
    registerOnDeviceFloodDetector(async () => {
      throw new Error('offline')
    })
    await expect(detectReferenceObjects(fakeBitmap, 100, 100)).resolves.toEqual([])
  })
})
