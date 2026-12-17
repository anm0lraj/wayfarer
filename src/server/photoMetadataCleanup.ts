import { getDocument, listGroupPaths, updateFields } from '../../api/_lib/admin/store'
import { readExif } from '../lib/media/exif'
import { photoMetadata, stripJpegMetadata } from '../lib/media/stripMetadata'

/**
 * One-off clean-up for photos stored before `compressImage` always re-encoded: some kept the camera original, with its
 * EXIF (often the GPS position). Goes through every `media` document, published pages (`publicTrips/{id}/media`,
 * readable by anyone) first, then trips (`trips/{id}/media`, members only). JPEGs are stripped losslessly in place;
 * other images with metadata can't be re-encoded here (no image library on the server), so they are only reported.
 * Idempotent: a clean photo is left alone, so it can be rerun. A photo changed since it was read is skipped (rerun).
 * Run it with `scripts/clean-photo-metadata.ts` (see CLAUDE.md); it uses the service account, which bypasses the rules.
 */
export interface CleanupCounts {
  scanned: number
  /** Not a photo (voice notes). */
  skipped: number
  clean: number
  /** Stripped, or with `dryRun` the number that would be. */
  stripped: number
  /** Of those, how many carried a GPS position. */
  withGps: number
  /** Changed by someone while being cleaned: rerun to pick them up. */
  changed: number
  /** Paths that need a person: another format with metadata, or a file that can't be read. */
  flagged: string[]
}

export interface CleanupReport { dryRun: boolean; published: CleanupCounts; trips: CleanupCounts }

const counts = (): CleanupCounts => ({ scanned: 0, skipped: 0, clean: 0, stripped: 0, withGps: 0, changed: 0, flagged: [] })

export async function cleanStoredPhotoMetadata({ dryRun = true, log = () => {} }: { dryRun?: boolean; log?: (line: string) => void } = {}): Promise<CleanupReport> {
  const paths = await listGroupPaths('media')
  const published = paths.filter((p) => p.startsWith('publicTrips/'))
  const trips = paths.filter((p) => p.startsWith('trips/'))
  const report: CleanupReport = { dryRun, published: counts(), trips: counts() }
  log(`${published.length} published and ${trips.length} trip media documents`)
  for (const path of published) await cleanOne(path, report.published, dryRun, log)
  for (const path of trips) await cleanOne(path, report.trips, dryRun, log)
  return report
}

async function cleanOne(path: string, c: CleanupCounts, dryRun: boolean, log: (line: string) => void): Promise<void> {
  const doc = await getDocument(path)
  if (!doc) return
  c.scanned++
  const mime = typeof doc.data.mime === 'string' ? doc.data.mime : ''
  const bytes = doc.data.data
  if (!mime.startsWith('image/')) { c.skipped++; return }
  if (!(bytes instanceof Uint8Array)) { c.flagged.push(path); log(`flagged (no data): ${path}`); return }
  const state = photoMetadata(bytes)
  if (state === 'clean') { c.clean++; return }
  if (state !== 'strippable') { c.flagged.push(path); log(`flagged (${state}, ${mime}): ${path}`); return }
  const gps = readExif(bytes.slice().buffer).point !== undefined
  const clean = stripJpegMetadata(bytes.slice().buffer)!
  if (!dryRun && !(await updateFields(path, { data: clean, size: clean.byteLength }, doc.updateTime))) {
    c.changed++
    log(`changed while cleaning, rerun: ${path}`)
    return
  }
  c.stripped++
  if (gps) c.withGps++
  log(`${dryRun ? 'would strip' : 'stripped'}${gps ? ' (had GPS)' : ''}: ${path}`)
}
