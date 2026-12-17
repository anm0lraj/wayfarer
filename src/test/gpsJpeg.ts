/** Test fixtures: a tiny JPEG whose EXIF holds a GPS position (15.5 N, 73.76 E), and PNGs with and without metadata. */
const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload]
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))

export function gpsJpeg(): Uint8Array {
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
    ...seg(0xdb, [0, 1, 2]),
    0xff, 0xda, 0, 2, 0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9,
  ])
}

const chunk = (type: string, data: number[]) => [0, 0, 0, data.length, ...ascii(type), ...data, 0, 0, 0, 0] // CRC not checked here
export function png(withText = false): Uint8Array {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]),
    ...(withText ? chunk('tEXt', ascii('GPS\0Candolim')) : []),
    ...chunk('IDAT', [1, 2, 3]),
    ...chunk('IEND', []),
  ])
}
