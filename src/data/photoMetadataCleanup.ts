import { compressToFit } from '@/lib/media/image'
import { bytesOf } from '@/lib/media/plainBlob'
import { photoMetadata, stripJpegMetadata } from '@/lib/media/stripMetadata'
import { FIRESTORE_MEDIA_LIMITS } from '@/services/storage/limits'
import { getBlob, putBlob } from './blobStore'
import { db } from './db'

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

let once: Promise<unknown> | undefined
/** The clean-up, started at most once per page load; never rejects (a failure leaves the marker unset, so the next load tries again). */
export const cleanLocalPhotoMetadataOnce = () => (once ??= cleanLocalPhotoMetadata().catch((e) => console.warn('Photo metadata clean-up failed', e)))
