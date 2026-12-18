import { compressToFit, coverFromFile } from '@/lib/media/image'
import { bytesOf } from '@/lib/media/plainBlob'
import { photoMetadata, stripJpegMetadata } from '@/lib/media/stripMetadata'
import { FIRESTORE_MEDIA_LIMITS } from '@/services/storage/limits'
import { getBlob, putBlob } from './blobStore'
import { getActorId } from './actor'
import { db } from './db'
import { put } from './repositories/shared'
import { tripRepo } from './repositories/tripRepo'

/** Set once every photo on this device has been checked, so the clean-up runs a single time per device. */
export const PHOTO_METADATA_MARKER = 'photoMetadataCleaned'

export interface LocalCleanup { stripped: number; reencoded: number; flagged: string[] }

/**
 * One-off: photos saved before `compressImage` always re-encoded may still carry EXIF (often the GPS position). Goes
 * through the device's `blobs` once: JPEGs are stripped losslessly, other images with metadata (or in a format that
 * can't be read) are re-encoded, small enough for any backend. A photo that still can't be cleaned is left as it is and
 * reported. Runs before the upload queue (`UploadRunner`), so nothing queued is sent with its metadata. Copies already
 * on the server are cleaned by `scripts/clean-photo-metadata.ts`.
 */
export async function cleanLocalPhotoMetadata(reencode = (b: Blob) => compressToFit(b, FIRESTORE_MEDIA_LIMITS.maxBytes)): Promise<LocalCleanup | undefined> {
  if (await db.meta.get(PHOTO_METADATA_MARKER)) return undefined
  const result: LocalCleanup = { stripped: 0, reencoded: 0, flagged: [] }
  for (const key of await db.blobs.toCollection().primaryKeys()) {
    const blob = await getBlob(key)
    if (!blob?.type.startsWith('image/')) continue
    const bytes = new Uint8Array(await bytesOf(blob))
    const state = photoMetadata(bytes)
    if (state === 'clean') continue
    if (state === 'strippable') {
      await putBlob(key, new Blob([stripJpegMetadata(bytes.buffer)!], { type: 'image/jpeg' }))
      result.stripped++
      continue
    }
    const clean = await reencode(blob).catch(() => undefined)
    if (clean && photoMetadata(new Uint8Array(await bytesOf(clean))) === 'clean') {
      await putBlob(key, clean)
      result.reencoded++
    } else {
      result.flagged.push(key)
    }
  }
  if (result.flagged.length) console.warn(`${result.flagged.length} photo(s) on this device may still hold metadata`, result.flagged)
  await db.meta.put({ key: PHOTO_METADATA_MARKER, value: Date.now() })
  return result
}

/** Set once every trip cover on this device has been checked (separate from the photos' marker, so devices that already
 * cleaned their photos still clean their covers). */
export const COVER_METADATA_MARKER = 'coverMetadataCleaned'

const fromDataUrl = (url: string) => {
  const m = /^data:(image\/[\w.+-]+);base64,(.*)$/s.exec(url)
  return m ? { type: m[1]!, bytes: Uint8Array.from(atob(m[2]!), (c) => c.charCodeAt(0)) } : undefined
}
const toDataUrl = (type: string, bytes: Uint8Array) => {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${type};base64,${btoa(bin)}`
}

/** The cleaned data URL, or undefined when it can't be made clean. */
async function cleanCover(url: string, reencode: (b: Blob) => Promise<string>): Promise<string | undefined> {
  const parsed = fromDataUrl(url)
  if (!parsed) return undefined
  const state = photoMetadata(parsed.bytes)
  if (state === 'strippable') return toDataUrl('image/jpeg', stripJpegMetadata(parsed.bytes.slice().buffer)!)
  const clean = await reencode(new Blob([parsed.bytes], { type: parsed.type })).catch(() => undefined)
  const out = clean && fromDataUrl(clean)
  return out && photoMetadata(out.bytes) === 'clean' ? clean : undefined
}

/**
 * One-off, like the photos above: a trip cover is a data URL on the trip (`coverFromFile`), and one saved before covers
 * were always re-encoded may still carry EXIF/GPS, which publishing copies onto the public page. Cleans each such cover
 * through `tripRepo.update`, so the server's copy is replaced when the change syncs, and the traveller's own published
 * page with it. A trip this device may not edit (a viewer's copy) is skipped: the owner's device cleans it.
 */
export async function cleanTripCoverMetadata(reencode: (b: Blob) => Promise<string> = coverFromFile): Promise<LocalCleanup | undefined> {
  if (!getActorId() || (await db.meta.get(COVER_METADATA_MARKER))) return undefined // signed out: try again next load
  const result: LocalCleanup = { stripped: 0, reencoded: 0, flagged: [] }
  for (const trip of await db.trips.toArray()) {
    const old = trip.coverImage
    if (!old?.startsWith('data:image/')) continue
    const bytes = fromDataUrl(old)?.bytes
    const state = bytes ? photoMetadata(bytes) : 'unknown'
    if (state === 'clean') continue
    const clean = await cleanCover(old, reencode)
    if (!clean) { result.flagged.push(trip.id); continue }
    try {
      await tripRepo.update(trip.id, { coverImage: clean })
    } catch {
      continue // not ours to change
    }
    result[state === 'strippable' ? 'stripped' : 'reencoded']++
    const page = trip.publicTripId ? await db.publicTrips.get(trip.publicTripId) : undefined
    if (page && page.coverImage === old) await put('publicTrips', db.publicTrips, { ...page, coverImage: clean })
  }
  if (result.flagged.length) console.warn(`${result.flagged.length} trip cover(s) on this device may still hold metadata`, result.flagged)
  await db.meta.put({ key: COVER_METADATA_MARKER, value: Date.now() })
  return result
}

let once: Promise<unknown> | undefined
/** Both clean-ups, started at most once per page load; never rejects (a failure leaves that marker unset, so the next load tries again). */
export const cleanLocalPhotoMetadataOnce = () => (once ??= Promise.all([
  cleanLocalPhotoMetadata().catch((e) => console.warn('Photo metadata clean-up failed', e)),
  cleanTripCoverMetadata().catch((e) => console.warn('Cover metadata clean-up failed', e)),
]))
