import { describe, expect, it } from 'vitest'
import { stripJpegMetadata } from './imageSafety'

function segment(marker: number, payload: number[]): number[] {
  const len = payload.length + 2
  return [0xff, marker, (len >> 8) & 0xff, len & 0xff, ...payload]
}

function ascii(text: string): number[] {
  return [...text].map((c) => c.charCodeAt(0))
}

describe('stripJpegMetadata', () => {
  it('removes EXIF/GPS (APP1) and comment segments but keeps image data', () => {
    const jpeg = new Uint8Array([
      0xff, 0xd8, // SOI
      ...segment(0xe0, ascii('JFIF-APP0-KEEP')),
      ...segment(0xe1, [...ascii('Exif'), 0x00, 0x00, ...ascii('GPS-LAT-43.0')]),
      ...segment(0xed, ascii('XMP-METADATA-REMOVE')),
      ...segment(0xfe, ascii('A COMMENT TO REMOVE')),
      ...segment(0xdb, ascii('QUANT-TABLE-KEEP')),
      0xff, 0xda, 0x00, 0x02, ...ascii('IMAGE-SCAN-DATA'), 0xff, 0xd9, // SOS + data + EOI
    ])
    const out = stripJpegMetadata(jpeg)
    const text = [...out].map((b) => String.fromCharCode(b)).join('')
    expect(out[0]).toBe(0xff)
    expect(out[1]).toBe(0xd8)
    expect(text).toContain('JFIF-APP0-KEEP')
    expect(text).toContain('QUANT-TABLE-KEEP')
    expect(text).toContain('IMAGE-SCAN-DATA')
    expect(text).not.toContain('Exif')
    expect(text).not.toContain('GPS-LAT')
    expect(text).not.toContain('XMP-METADATA')
    expect(text).not.toContain('A COMMENT TO REMOVE')
    expect(out.length).toBeLessThan(jpeg.length)
    expect(out[out.length - 2]).toBe(0xff)
    expect(out[out.length - 1]).toBe(0xd9)
  })

  it('returns a copy for non-JPEG bytes', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
    const out = stripJpegMetadata(png)
    expect(out).toEqual(png)
    expect(out).not.toBe(png)
  })

  it('returns a copy for a truncated or malformed JPEG', () => {
    const bad = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00])
    expect(() => stripJpegMetadata(bad)).not.toThrow()
    expect(stripJpegMetadata(bad)).toEqual(bad)
  })
})
