import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetTokenCache } from '../../api/_lib/admin/google'
import { readExif } from '../lib/media/exif'
import { stripJpegMetadata } from '../lib/media/stripMetadata'
import { gpsJpeg, png } from '../test/gpsJpeg'
import { cleanStoredPhotoMetadata } from './photoMetadataCleanup'

/** The one-off photo metadata clean-up against the Firestore emulator, writing as an administrator like the script. */
const FS = 'http://127.0.0.1:8080/v1/projects/demo-wayfarer/databases/(default)/documents'
const ADMIN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64')

async function putMedia(path: string, mime: string, bytes: Uint8Array) {
  const fields = { mime: { stringValue: mime }, size: { integerValue: String(bytes.length) }, data: { bytesValue: b64(bytes) } }
  const r = await fetch(`${FS}/${path}`, { method: 'PATCH', headers: ADMIN, body: JSON.stringify({ fields }) })
  if (!r.ok) throw new Error(`put ${path} ${r.status}`)
}
async function readMedia(path: string) {
  const d = (await (await fetch(`${FS}/${path}`, { headers: ADMIN })).json()) as { updateTime: string; fields: { size: { integerValue: string }; data: { bytesValue: string } } }
  const bytes = new Uint8Array(Buffer.from(d.fields.data.bytesValue, 'base64'))
  return { bytes, size: Number(d.fields.size.integerValue), updateTime: d.updateTime }
}
const hasGps = (b: Uint8Array) => readExif(b.slice().buffer).point !== undefined

const cleanJpeg = stripJpegMetadata(gpsJpeg().buffer)!

beforeEach(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-wayfarer/databases/(default)/documents', { method: 'DELETE' })
  vi.stubEnv('FIRESTORE_REST_URL', FS)
  resetTokenCache()
  await putMedia('publicTrips/p1/media/m1', 'image/jpeg', gpsJpeg())
  await putMedia('trips/t1/media/m1', 'image/jpeg', gpsJpeg())
  await putMedia('trips/t1/media/m2', 'image/jpeg', cleanJpeg)
  await putMedia('trips/t1/media/m3', 'image/png', png(true))
  await putMedia('trips/t1/media/m4', 'image/png', png())
  await putMedia('trips/t1/media/v1', 'audio/webm', new Uint8Array([1, 2, 3]))
})
afterEach(() => { vi.unstubAllEnvs() })

describe('photo metadata clean-up (Firestore)', () => {
  it('dry run reports what it would do and writes nothing', async () => {
    const before = await readMedia('publicTrips/p1/media/m1')
    const report = await cleanStoredPhotoMetadata({ dryRun: true })
    expect(report.published).toMatchObject({ scanned: 1, stripped: 1, withGps: 1, clean: 0, flagged: [] })
    expect(report.trips).toMatchObject({ scanned: 5, stripped: 1, withGps: 1, clean: 2, skipped: 1, flagged: ['trips/t1/media/m3'] })
    const after = await readMedia('publicTrips/p1/media/m1')
    expect(after.updateTime).toBe(before.updateTime)
    expect(hasGps(after.bytes)).toBe(true)
  })

  it('strips the GPS from published and trip photos, published first, and leaves everything else alone', async () => {
    expect(hasGps((await readMedia('publicTrips/p1/media/m1')).bytes)).toBe(true)
    const untouched = await readMedia('trips/t1/media/m2')
    const lines: string[] = []
    await cleanStoredPhotoMetadata({ dryRun: false, log: (l) => lines.push(l) })

    for (const path of ['publicTrips/p1/media/m1', 'trips/t1/media/m1']) {
      const m = await readMedia(path)
      expect(hasGps(m.bytes)).toBe(false)
      expect([...m.bytes]).toEqual([...cleanJpeg])
      expect(m.size).toBe(cleanJpeg.length)
    }
    expect((await readMedia('trips/t1/media/m2')).updateTime).toBe(untouched.updateTime)
    expect([...(await readMedia('trips/t1/media/m3')).bytes]).toEqual([...png(true)]) // flagged, not changed
    const order = lines.filter((l) => l.startsWith('stripped'))
    expect(order).toEqual(['stripped (had GPS): publicTrips/p1/media/m1', 'stripped (had GPS): trips/t1/media/m1'])
  })

  it('is idempotent: a second run finds nothing to strip', async () => {
    await cleanStoredPhotoMetadata({ dryRun: false })
    const again = await cleanStoredPhotoMetadata({ dryRun: false })
    expect(again.published).toMatchObject({ stripped: 0, clean: 1 })
    expect(again.trips).toMatchObject({ stripped: 0, clean: 3, flagged: ['trips/t1/media/m3'] })
  })
})

describe('updateFields', () => {
  it('refuses to overwrite a document changed since it was read', async () => {
    const { updateFields } = await import('../../api/_lib/admin/store')
    const read = await readMedia('trips/t1/media/m1')
    await putMedia('trips/t1/media/m1', 'image/jpeg', cleanJpeg) // someone re-uploads meanwhile
    expect(await updateFields('trips/t1/media/m1', { size: 1 }, read.updateTime)).toBe(false)
    expect((await readMedia('trips/t1/media/m1')).size).toBe(cleanJpeg.length)
  })
})
