import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readExif } from '@/lib/media/exif'
import { bytesOf } from '@/lib/media/plainBlob'
import { stripJpegMetadata } from '@/lib/media/stripMetadata'
import { gpsJpeg, png } from '@/test/gpsJpeg'
import { getBlob, putBlob } from './blobStore'
import { db } from './db'
import { cleanLocalPhotoMetadata, cleanTripCoverMetadata, COVER_METADATA_MARKER, PHOTO_METADATA_MARKER } from './photoMetadataCleanup'
import { DEMO_USER_ID, setActorId } from './actor'
import { resetDemoData } from './seed'
import { settle } from '@/test/settle'

const bytes = async (key: string) => new Uint8Array(await bytesOf((await getBlob(key))!))

beforeEach(async () => {
  vi.restoreAllMocks()
  await db.blobs.clear()
  await db.meta.delete(PHOTO_METADATA_MARKER)
  // The fake IndexedDB used in tests can't clone a jsdom Blob, so store raw bytes (the blob store's WebKit fallback).
  const real = db.blobs.put.bind(db.blobs)
  vi.spyOn(db.blobs, 'put').mockImplementation(((rec: { blob?: Blob }) =>
    rec.blob ? Promise.reject(new DOMException('no blobs', 'DataCloneError')) : real(rec as never)) as never)
  await putBlob('trips/t1/memories/gps', new Blob([gpsJpeg()], { type: 'image/jpeg' }))
  await putBlob('trips/t1/memories/png', new Blob([png(true)], { type: 'image/png' }))
  await putBlob('trips/t1/memories/heic', new Blob([new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70])], { type: 'image/heic' }))
  await putBlob('trips/t1/memories/voice', new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' }))
})

describe('cleaning photos already on the device', () => {
  it('strips the GPS from a stored JPEG, re-encodes other images with metadata, and flags what it cannot clean', async () => {
    expect(readExif((await bytes('trips/t1/memories/gps')).buffer).point).toBeDefined()
    const reencode = vi.fn(async (b: Blob) => {
      if (b.type === 'image/heic') throw new Error('cannot decode')
      return new Blob([png()], { type: 'image/png' })
    })
    const result = await cleanLocalPhotoMetadata(reencode)

    expect(result).toEqual({ stripped: 1, reencoded: 1, flagged: ['trips/t1/memories/heic'] })
    const jpeg = await bytes('trips/t1/memories/gps')
    expect(readExif(jpeg.buffer).point).toBeUndefined()
    expect([...jpeg]).toEqual([...stripJpegMetadata(gpsJpeg().buffer)!])
    expect([...(await bytes('trips/t1/memories/png'))]).toEqual([...png()])
    expect([...(await bytes('trips/t1/memories/voice'))]).toEqual([1, 2, 3]) // voice notes are left alone
    expect(reencode).toHaveBeenCalledTimes(2)
  })

  it('runs once per device', async () => {
    await cleanLocalPhotoMetadata(async () => new Blob([png()], { type: 'image/png' }))
    expect(await db.meta.get(PHOTO_METADATA_MARKER)).toBeDefined()
    await putBlob('trips/t1/memories/later', new Blob([gpsJpeg()], { type: 'image/jpeg' })) // (new saves are already clean)
    expect(await cleanLocalPhotoMetadata()).toBeUndefined()
    expect(readExif((await bytes('trips/t1/memories/later')).buffer).point).toBeDefined()
  })
})

describe('photoMetadata', () => {
  it('tells clean files from ones with metadata', async () => {
    const { photoMetadata } = await import('@/lib/media/stripMetadata')
    expect(photoMetadata(gpsJpeg())).toBe('strippable')
    expect(photoMetadata(stripJpegMetadata(gpsJpeg().buffer)!)).toBe('clean')
    expect(photoMetadata(png(true))).toBe('metadata')
    expect(photoMetadata(png())).toBe('clean')
    const webp = (extra: number[]) => { const body = [...'WEBP'].map((c) => c.charCodeAt(0)).concat([0x56, 0x50, 0x38, 0x4c, 2, 0, 0, 0, 9, 9], extra)
      return new Uint8Array([0x52, 0x49, 0x46, 0x46, body.length, 0, 0, 0, ...body]) }
    expect(photoMetadata(webp([]))).toBe('clean')
    expect(photoMetadata(webp([0x45, 0x58, 0x49, 0x46, 1, 0, 0, 0, 7, 0]))).toBe('metadata') // EXIF chunk, padded
    expect(photoMetadata(new Uint8Array([1, 2, 3]))).toBe('unknown')
  })
})

describe('cleaning trip covers already on the device', () => {
  const dataUrl = (type: string, bytes: Uint8Array) => `data:${type};base64,${btoa(String.fromCharCode(...bytes))}`
  const decoded = (url: string) => Uint8Array.from(atob(url.split(',')[1]!), (c) => c.charCodeAt(0))
  const gpsCover = dataUrl('image/jpeg', gpsJpeg())

  beforeEach(async () => {
    await resetDemoData()
    setActorId(DEMO_USER_ID)
    await db.meta.delete(COVER_METADATA_MARKER)
    const page = (await db.publicTrips.toArray())[0]!
    await db.publicTrips.put({ ...page, tripId: 'trip-goa', coverImage: gpsCover })
    await db.trips.update('trip-goa', { coverImage: gpsCover, publicTripId: page.id })
  })

  it('strips the GPS from a JPEG cover and from the traveller’s published page, through the repository', async () => {
    const clean = dataUrl('image/png', png())
    await db.trips.update('trip-jaipur', { coverImage: clean })
    const reencode = vi.fn(async () => clean)
    const result = await cleanTripCoverMetadata(reencode)

    expect(result).toEqual({ stripped: 1, reencoded: 0, flagged: [] })
    const trip = (await db.trips.get('trip-goa'))!
    expect(readExif(decoded(trip.coverImage!).buffer).point).toBeUndefined()
    expect([...decoded(trip.coverImage!)]).toEqual([...stripJpegMetadata(gpsJpeg().buffer)!])
    expect((await db.publicTrips.get(trip.publicTripId!))!.coverImage).toBe(trip.coverImage)
    expect((await db.trips.get('trip-jaipur'))!.coverImage).toBe(clean) // already clean: untouched
    expect(reencode).not.toHaveBeenCalled()
    // queued for sync, so the server's copies are replaced too
    expect(await db.syncQueue.filter((q) => q.entity === 'trips' && q.entityId === 'trip-goa').count()).toBeGreaterThan(0)
    expect(await db.syncQueue.filter((q) => q.entity === 'publicTrips').count()).toBeGreaterThan(0)
    await settle()
  })

  it('re-encodes other covers with metadata, and flags one it cannot clean', async () => {
    await db.trips.update('trip-goa', { coverImage: dataUrl('image/png', png(true)) })
    expect(await cleanTripCoverMetadata(async () => dataUrl('image/png', png()))).toEqual({ stripped: 0, reencoded: 1, flagged: [] })
    expect(decoded((await db.trips.get('trip-goa'))!.coverImage!)).toEqual(png())

    await db.meta.delete(COVER_METADATA_MARKER)
    await db.trips.update('trip-goa', { coverImage: dataUrl('image/png', png(true)) })
    expect(await cleanTripCoverMetadata(async () => { throw new Error('cannot decode') })).toEqual({ stripped: 0, reencoded: 0, flagged: ['trip-goa'] })
    await settle()
  })

  it('leaves a trip it may not edit to its owner’s device, and runs once', async () => {
    setActorId(null)
    expect(await cleanTripCoverMetadata()).toBeUndefined() // nobody signed in yet: nothing done, marker left unset
    expect(await db.meta.get(COVER_METADATA_MARKER)).toBeUndefined()
    setActorId('someone-else')
    expect(await cleanTripCoverMetadata()).toEqual({ stripped: 0, reencoded: 0, flagged: [] })
    expect((await db.trips.get('trip-goa'))!.coverImage).toBe(gpsCover)
    setActorId(DEMO_USER_ID)
    expect(await cleanTripCoverMetadata()).toBeUndefined() // marker set
    expect((await db.trips.get('trip-goa'))!.coverImage).toBe(gpsCover)
    await settle()
  })
})
