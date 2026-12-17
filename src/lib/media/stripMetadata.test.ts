import { describe, expect, it } from 'vitest'
import { readExif } from './exif'
import { stripJpegMetadata } from './stripMetadata'

const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload]
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))

/** A JPEG with EXIF (GPS), XMP, a comment, MPF, an ICC profile and some picture data. */
function jpeg(): Uint8Array {
  // Minimal big-endian TIFF with an IFD0 pointing at a GPS IFD (lat 15.5, lng 73.76).
  const tiff = [0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8,
    0, 1, 0x88, 0x25, 0, 4, 0, 0, 0, 1, 0, 0, 0, 26, 0, 0, 0, 0,
    0, 4,
    0, 1, 0, 2, 0, 0, 0, 2, ascii('N')[0]!, 0, 0, 0,
    0, 2, 0, 5, 0, 0, 0, 3, 0, 0, 0, 80,
    0, 3, 0, 2, 0, 0, 0, 2, ascii('E')[0]!, 0, 0, 0,
    0, 4, 0, 5, 0, 0, 0, 3, 0, 0, 0, 104,
    0, 0, 0, 0,
    0, 0, 0, 15, 0, 0, 0, 1, 0, 0, 0, 30, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1,
    0, 0, 0, 73, 0, 0, 0, 1, 0, 0, 0, 45, 0, 0, 0, 1, 0, 0, 0, 36, 0, 0, 0, 1]
  return new Uint8Array([
    0xff, 0xd8,
    ...seg(0xe0, ascii('JFIF\0')),
    ...seg(0xe1, [...ascii('Exif\0\0'), ...tiff]),
    ...seg(0xe1, ascii('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>')),
    ...seg(0xe2, ascii('MPF\0secret')),
    ...seg(0xe2, [...ascii('ICC_PROFILE\0'), 1, 1, 9, 9]),
    ...seg(0xfe, ascii('taken at home')),
    ...seg(0xdb, [0, 1, 2]),
    0xff, 0xda, 0, 2, 0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9,
  ])
}

describe('stripJpegMetadata', () => {
  it('removes EXIF/GPS, XMP, MPF and comments, keeps JFIF, the colour profile and the picture', () => {
    const src = jpeg()
    expect(readExif(src.buffer).point).toBeDefined() // the fixture really has a position
    const out = stripJpegMetadata(src.buffer)!
    expect(readExif(out.buffer).point).toBeUndefined()
    const text = new TextDecoder('latin1').decode(out)
    expect(text).not.toMatch(/Exif|xmpmeta|MPF|taken at home/)
    expect(text).toMatch(/JFIF/)
    expect(text).toMatch(/ICC_PROFILE/)
    expect([...out.slice(-11)]).toEqual([...src.slice(-11)]) // the scan, byte for byte
  })

  it('returns nothing for a file that isn’t a well-formed JPEG', () => {
    expect(stripJpegMetadata(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBeUndefined()
    expect(stripJpegMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]).buffer)).toBeUndefined()
  })
})
