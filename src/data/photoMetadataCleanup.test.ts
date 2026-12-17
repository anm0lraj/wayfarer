import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readExif } from '@/lib/media/exif'
import { bytesOf } from '@/lib/media/plainBlob'
import { stripJpegMetadata } from '@/lib/media/stripMetadata'
import { gpsJpeg, png } from '@/test/gpsJpeg'
import { getBlob, putBlob } from './blobStore'
import { db } from './db'
import { cleanLocalPhotoMetadata, PHOTO_METADATA_MARKER } from './photoMetadataCleanup'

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
