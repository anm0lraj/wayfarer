import type { TravelDB } from './db'
import { db as defaultDb } from './db'

/** Bump when fixtures change so existing IndexedDB data reseeds. */
export const SEED_VERSION = 16

/** Seeded trips from earlier seed versions that no longer exist (the Bali demo was replaced by Goa in seed 15). */
const RETIRED_SEED_TRIPS = ['trip-bali']
const RETIRED_SEED_CONVERSATIONS = ['conv-bali']

type Seed = ReturnType<typeof import('./seedData')['buildSeed']>

/**
 * The catalogue (destinations, places, hotels, flights) is reference data that is never synced or edited, so a new seed
 * replaces it whole: a destination dropped from the fixtures must disappear, not linger from an older seed.
 */
async function replaceCatalogue(db: TravelDB, s: Seed) {
  await Promise.all([db.destinations.clear(), db.places.clear(), db.hotels.clear(), db.flights.clear()])
  await Promise.all([db.destinations.bulkPut(s.destinations), db.places.bulkPut(s.places), db.hotels.bulkPut(s.hotels), db.flights.bulkPut(s.flights)])
}

/**
 * Before writing the demo trips again, remove what older seeds left under the same trip ids (and retired ones), so old
 * days, stops or memories never attach themselves to a new trip that reuses an id. The traveller's own trips are untouched.
 */
async function clearSeededTrips(db: TravelDB, s: Seed) {
  const tripIds = [...s.trips.map((t) => t.id), ...RETIRED_SEED_TRIPS]
  const conversations = [...s.aiConversations.map((c) => c.id), ...RETIRED_SEED_CONVERSATIONS]
  await Promise.all([
    ...[db.days, db.items, db.bookings, db.memories, db.stories, db.checklist, db.collaborators].map((t) => t.where('tripId').anyOf(tripIds).delete()),
    db.trips.bulkDelete(tripIds),
    db.aiConversations.bulkDelete(conversations),
    db.aiMessages.where('conversationId').anyOf(conversations).delete(),
    // Seeded pages use `pub-…` ids; pages the traveller publishes use `pub_…` and stay.
    db.publicTrips.filter((p) => p.id.startsWith('pub-')).delete(),
  ])
}

async function write(db: TravelDB) {
  // The fixtures are large and only needed on first run (or after a reset), so they load on demand.
  const { buildSeed } = await import('./seedData')
  const s = buildSeed()
  await db.transaction('rw', db.tables, async () => {
    await replaceCatalogue(db, s)
    await clearSeededTrips(db, s)
    await Promise.all([
      db.users.bulkPut(s.users), db.trips.bulkPut(s.trips), db.days.bulkPut(s.days), db.items.bulkPut(s.items),
      db.checklist.bulkPut(s.checklist), db.bookings.bulkPut(s.bookings), db.memories.bulkPut(s.memories), db.stories.bulkPut(s.stories),
      db.publicTrips.bulkPut(s.publicTrips), db.notifications.bulkPut(s.notifications), db.collaborators.bulkPut(s.collaborators),
      db.aiConversations.bulkPut(s.aiConversations),
    ])
    await db.meta.put({ key: 'seedVersion', value: SEED_VERSION })
  })
}

/** Seeds the database on first run (or when the seed version changes). Returns true when it wrote data. */
export async function seedIfNeeded(db: TravelDB = defaultDb): Promise<boolean> {
  const current = await db.meta.get('seedVersion')
  if (current?.value === SEED_VERSION) return false
  await write(db)
  return true
}

/** Settings → "Reset demo data": wipes everything (including user-created data and queued writes) and re-seeds. */
export async function resetDemoData(db: TravelDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })
  await write(db)
}

/**
 * Real-account environments: only the shared catalogue (destinations, places, hotels, flights) is seeded. Nobody gets the
 * demo traveller's trips, memories or sign-in. Public trips will come from the server once it serves them.
 */
export async function seedReferenceData(db: TravelDB = defaultDb): Promise<boolean> {
  const current = await db.meta.get('referenceSeedVersion')
  if (current?.value === SEED_VERSION) return false
  const { buildSeed } = await import('./seedData')
  const s = buildSeed()
  await db.transaction('rw', db.tables, async () => {
    await replaceCatalogue(db, s)
    await db.meta.put({ key: 'referenceSeedVersion', value: SEED_VERSION })
  })
  return true
}
