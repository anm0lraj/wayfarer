/**
 * Removes metadata from a JPEG without re-encoding it: EXIF and XMP (APP1, where the GPS position lives), IPTC (APP13),
 * comments and every other APP segment except JFIF (APP0), the colour profile (APP2 "ICC_PROFILE") and Adobe (APP14).
 * Picture data is copied byte for byte. Returns undefined for anything that isn't a well-formed JPEG.
 */
export function stripJpegMetadata(buffer: ArrayBuffer): Uint8Array | undefined {
  const b = new Uint8Array(buffer)
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return undefined
  const out: Uint8Array[] = [b.subarray(0, 2)]
  let off = 2
  while (off + 4 <= b.length) {
    if (b[off] !== 0xff) return undefined
    const marker = b[off + 1]!
    if (marker === 0xff) { off += 1; continue } // fill byte
    const len = (b[off + 2]! << 8) | b[off + 3]!
    if (len < 2 || off + 2 + len > b.length) return undefined
    const segment = b.subarray(off, off + 2 + len)
    if (marker === 0xda) { // start of scan: the rest is picture data
      out.push(b.subarray(off))
      return concat(out)
    }
    if (keep(marker, segment)) out.push(segment)
    off += 2 + len
  }
  return undefined
}

const ICC = [0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00] // "ICC_PROFILE\0"

function keep(marker: number, segment: Uint8Array): boolean {
  if (marker === 0xfe) return false // comment
  if (marker < 0xe0 || marker > 0xef) return true // tables, frame header: needed to draw the picture
  if (marker === 0xe0 || marker === 0xee) return true // JFIF, Adobe colour transform
  if (marker === 0xe2) return ICC.every((c, i) => segment[4 + i] === c) // keep the colour profile, drop MPF/FlashPix
  return false
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

/** A JPEG blob without its metadata, or undefined when it isn't a JPEG that can be cleaned this way. */
export async function stripJpegBlob(blob: Blob): Promise<Blob | undefined> {
  if (blob.type !== 'image/jpeg') return undefined
  try {
    const clean = stripJpegMetadata(await blob.arrayBuffer())
    return clean ? new Blob([clean], { type: 'image/jpeg' }) : undefined
  } catch {
    return undefined
  }
}

/**
 * What a stored photo carries, read from its bytes: `clean`; `strippable`, a JPEG that `stripJpegMetadata` can clean
 * without touching the picture; `metadata`, a PNG or WebP with EXIF, XMP or text chunks (needs re-encoding); or
 * `unknown`, a format or a damaged file this can't read.
 */
export type PhotoMetadata = 'clean' | 'strippable' | 'metadata' | 'unknown'

export function photoMetadata(bytes: Uint8Array): PhotoMetadata {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const clean = stripJpegMetadata(bytes.slice().buffer)
    return !clean ? 'unknown' : clean.length < bytes.length ? 'strippable' : 'clean'
  }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return pngMetadata(bytes)
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes.subarray(8), ascii('WEBP'))) return webpMetadata(bytes)
  return 'unknown'
}

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))
const startsWith = (b: Uint8Array, sig: number[]) => b.length >= sig.length && sig.every((c, i) => b[i] === c)
const fourcc = (b: Uint8Array, at: number) => String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!)

function pngMetadata(b: Uint8Array): PhotoMetadata {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  for (let off = 8; off + 12 <= b.length;) {
    const type = fourcc(b, off + 4)
    if (['eXIf', 'tEXt', 'iTXt', 'zTXt'].includes(type)) return 'metadata'
    if (type === 'IEND') return 'clean'
    off += 12 + v.getUint32(off)
  }
  return 'unknown'
}

function webpMetadata(b: Uint8Array): PhotoMetadata {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let off = 12
  for (; off + 8 <= b.length; off += 8 + v.getUint32(off + 4, true) + (v.getUint32(off + 4, true) & 1)) {
    if (['EXIF', 'XMP '].includes(fourcc(b, off))) return 'metadata'
  }
  return off === b.length ? 'clean' : 'unknown'
}
