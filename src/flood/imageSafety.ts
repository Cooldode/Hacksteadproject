// Photo privacy helpers.
//
// Photos are used only for the on-device flood estimate. They are re-encoded
// through a canvas (which drops EXIF/GPS and other metadata) before preview or
// use, and they are never saved to the database or uploaded anywhere.
// stripJpegMetadata is a pure fallback and is unit-tested.

const SOI = 0xd8
const EOI = 0xd9
const SOS = 0xda
const APP1 = 0xe1
const APP15 = 0xef
const COM = 0xfe

function isStandalone(marker: number): boolean {
  return marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)
}

/**
 * Remove JPEG metadata segments (APP1..APP15, which include EXIF/GPS, and COM)
 * while keeping image data unchanged. Returns a copy for non-JPEG input.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) return bytes.slice()

  const chunks: Uint8Array[] = [bytes.slice(0, 2)]
  let i = 2
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) {
      // Not a well-formed marker: keep the rest unchanged rather than corrupt it.
      chunks.push(bytes.slice(i))
      break
    }
    const markerStart = i
    while (i < bytes.length && bytes[i] === 0xff) i++
    if (i >= bytes.length) {
      chunks.push(bytes.slice(markerStart))
      break
    }
    const marker = bytes[i]
    i++

    if (marker === EOI) {
      chunks.push(bytes.slice(markerStart, i))
      break
    }
    if (isStandalone(marker)) {
      chunks.push(bytes.slice(markerStart, i))
      continue
    }
    if (marker === SOS) {
      // Start of scan: keep everything from here to the end.
      chunks.push(bytes.slice(markerStart))
      break
    }
    if (i + 2 > bytes.length) {
      chunks.push(bytes.slice(markerStart))
      break
    }
    const len = (bytes[i] << 8) | bytes[i + 1]
    if (len < 2 || i + len > bytes.length) {
      chunks.push(bytes.slice(markerStart))
      break
    }
    const segmentEnd = i + len
    const isMetadata = (marker === APP1 || (marker >= APP1 && marker <= APP15)) || marker === COM
    if (!isMetadata) chunks.push(bytes.slice(markerStart, segmentEnd))
    i = segmentEnd
  }

  let total = 0
  for (const c of chunks) total += c.length
  const out = new Uint8Array(total)
  let off = 0
  for (const c of chunks) {
    out.set(c, off)
    off += c.length
  }
  return out
}

export const MAX_PHOTO_EDGE = 1280

export interface SanitizedPhoto {
  blob: Blob
  width: number
  height: number
  /** Object URL of the sanitized JPEG. Revoke it when done. */
  previewUrl: string
}

/**
 * Browser-only: read a camera/photo file and re-encode it as a JPEG on a
 * canvas. Re-encoding strips EXIF/GPS and other metadata. The photo stays in
 * memory; nothing is stored or uploaded.
 */
export async function sanitizePhoto(file: File): Promise<SanitizedPhoto> {
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose an image under 12 MB.')
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not available.')
    ctx.drawImage(bitmap, 0, 0, width, height)
    const encoded = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the photo.'))), 'image/jpeg', 0.85)
    })
    // WebKit can add new EXIF to canvas JPEGs. Strip it before exposing the preview.
    const bytes = stripJpegMetadata(new Uint8Array(await encoded.arrayBuffer()))
    const blob = new Blob([Uint8Array.from(bytes)], { type: 'image/jpeg' })
    return { blob, width, height, previewUrl: URL.createObjectURL(blob) }
  } finally {
    bitmap.close()
  }
}
