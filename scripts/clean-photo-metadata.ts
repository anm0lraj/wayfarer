/**
 * One-off: strips location metadata from photos stored in Firestore before compressImage always re-encoded
 * (`src/server/photoMetadataCleanup.ts`). Dry run unless `--apply`.
 *
 *   FIREBASE_SERVICE_ACCOUNT=<json or base64> npx vite-node scripts/clean-photo-metadata.ts -- --project <firebase id> [--apply]
 *
 * `--project` must match the service account's project, so the wrong database can't be cleaned by accident.
 * FIRESTORE_REST_URL points it at the emulator instead (then the project check is skipped).
 */
import { serviceAccount } from '../api/_lib/admin/google'
import { cleanStoredPhotoMetadata } from '../src/server/photoMetadataCleanup'

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const project = args[args.indexOf('--project') + 1]

if (!process.env.FIRESTORE_REST_URL) {
  const sa = serviceAccount()
  if (!sa) throw new Error('Set FIREBASE_SERVICE_ACCOUNT (the service-account JSON, or base64 of it).')
  if (!args.includes('--project') || !project || project !== sa.project_id) {
    throw new Error(`Pass --project ${sa.project_id ?? '<id>'} to confirm which project to ${apply ? 'clean' : 'scan'}.`)
  }
  process.env.FIREBASE_PROJECT_ID = project
  delete process.env.VITE_FIREBASE_PROJECT_ID // .env files must not redirect the run to another project
}

const report = await cleanStoredPhotoMetadata({ dryRun: !apply, log: (line) => console.log(line) })
const line = (name: string, c: typeof report.published) =>
  `${name}: ${c.scanned} scanned, ${c.clean} clean, ${c.stripped} ${apply ? 'stripped' : 'to strip'} (${c.withGps} with GPS), ${c.skipped} not photos, ${c.changed} changed meanwhile, ${c.flagged.length} flagged`
console.log(`\n${apply ? 'Applied' : 'Dry run (nothing written; add --apply)'}`)
console.log(line('Published pages', report.published))
console.log(line('Trips', report.trips))
for (const p of [...report.published.flagged, ...report.trips.flagged]) console.log(`  flagged: ${p}`)
