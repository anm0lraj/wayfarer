import { env } from '@/config/env'
import { db } from '../db'
import { enqueue } from '../syncQueue'
import { del, newId, nowIso, put, requireActor, requireTripAccess } from './shared'
import { itineraryRepo } from './itineraryRepo'
import { tripRepo } from './tripRepo'
import { likedTripSchema, publicTripSchema, savedPlaceSchema, savedTripSchema } from '@/types'
import type { LikedTrip, PublicTrip, SavedPlace, SavedTrip, Trip } from '@/types'
import { tripLengthDays } from '@/lib/dates'

/** Four lowercase letters/digits for the end of a slug (the random id alphabet includes - and _, which look wrong in a URL). */
function slugSuffix(): string {
  let out = ''
  while (out.length < 4) out += newId('').replace(/[^a-z0-9]/gi, '').toLowerCase()
  return out.slice(0, 4)
}

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export const publicTripRepo = {
  /**
   * Cursor pagination, newest first, public itineraries only (link-only ones are reachable by URL but not listed).
   * `q` matches title, description and creator; `destinationId` narrows to one destination.
   */
  async listPage(cursor: string | null, limit = 12, filter: { q?: string; destinationId?: string } = {}): Promise<{ items: PublicTrip[]; nextCursor: string | null }> {
    const q = filter.q?.trim().toLowerCase()
    const all = (await db.publicTrips.toArray())
      .filter((t) => (t.visibility ?? 'public') === 'public')
      .filter((t) => !filter.destinationId || t.destinationIds.includes(filter.destinationId))
      .filter((t) => !q || [t.title, t.description, t.ownerName].some((x) => x.toLowerCase().includes(q)))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    const start = cursor ? all.findIndex((t) => t.id === cursor) + 1 : 0
    const items = all.slice(start, start + limit)
    return { items, nextCursor: start + limit < all.length ? items[items.length - 1]!.id : null }
  },

  get: (id: string): Promise<PublicTrip | undefined> => db.publicTrips.get(id),

  getBySlug: (slug: string): Promise<PublicTrip | undefined> => db.publicTrips.where('slug').equals(slug).first(),

  /**
   * Publishes a sanitised snapshot of the trip. Private notes, booking links and exact memory
   * locations never enter the snapshot. Visibility 'private' removes the public record.
   */
  async publish(tripId: string, opts: { description: string; visibility: 'link' | 'public'; tips?: string[]; includeMemories?: boolean }): Promise<PublicTrip> {
    await requireTripAccess(tripId, 'publish')
    const trip = (await db.trips.get(tripId))!
    const [days, items, memories] = await Promise.all([
      itineraryRepo.listDays(tripId), itineraryRepo.listItems(tripId), db.memories.where('tripId').equals(tripId).toArray(),
    ])
    const placeIds = [...new Set(items.map((i) => i.placeId).filter((x): x is string => !!x))]
    const places = (await db.places.bulkGet(placeIds)).filter((p) => !!p)
    const dayNumberById = new Map(days.map((d) => [d.id, d.dayNumber]))
    const user = await db.users.get(requireActor())
    const existing = trip.publicTripId ? await db.publicTrips.get(trip.publicTripId) : undefined
    const pubId = existing?.id ?? newId('pub')
    const slug = existing?.slug ?? `${slugify(trip.title)}-${slugSuffix()}`
    // On the real backend a page's photos are copies stored with the page (so anyone can see them); sync makes the copies.
    const photoKey = (m: { id: string; mediaKey?: string }) => (env.backend === 'firebase' ? `public/${pubId}/${m.id}` : m.mediaKey!)
    const total = trip.budget.total?.amount ?? 0
    const publicTrip = publicTripSchema.parse({
      id: pubId,
      slug,
      tripId, ownerId: trip.ownerId, ownerName: user?.name ?? 'Traveller',
      visibility: opts.visibility, title: trip.title, description: opts.description, coverImage: trip.coverImage ?? '',
      destinationIds: trip.destinationIds, durationDays: tripLengthDays(trip.startDate, trip.endDate),
      // A city's name, centre and timezone are public facts; its found photo carries its own credit.
      ...(trip.customDestinations?.length ? { customDestinations: trip.customDestinations } : {}),
      budgetRange: [{ amount: Math.round(total * 0.85), currency: trip.budget.total?.currency ?? 'INR' }, { amount: Math.round(total * 1.15), currency: trip.budget.total?.currency ?? 'INR' }],
      travelStyle: trip.budget.tier, tips: opts.tips ?? [],
      snapshot: {
        // Fields picked one by one, so a private field added to days later (like `notes` today) stays out unless chosen.
        days: days.map(({ id, tripId: t, dayNumber, date, title, destinationId }) => ({ id, tripId: t, dayNumber, date, title, destinationId })),
        items: items.map(({ notes: _n, bookingId: _b, ...rest }) => rest),
        places,
        memories: (opts.includeMemories === false ? [] : memories)
          .filter((m) => m.kind === 'photo' && m.mediaKey && m.uploadState === 'done')
          .map((m) => ({ id: m.id, caption: m.caption, mediaUrl: photoKey(m), dayNumber: m.dayId ? dayNumberById.get(m.dayId) : undefined })),
      },
      likeCount: existing?.likeCount ?? 0, saveCount: existing?.saveCount ?? 0, publishedAt: existing?.publishedAt ?? nowIso(),
    })
    await put('publicTrips', db.publicTrips, publicTrip)
    await enqueue('publicSlugs', slug, 'put', { publicTripId: publicTrip.id, ownerId: trip.ownerId })
    await tripRepo.update(tripId, { visibility: opts.visibility, publicTripId: publicTrip.id })
    return publicTrip
  },

  async unpublish(tripId: string): Promise<void> {
    await requireTripAccess(tripId, 'publish')
    const trip = (await db.trips.get(tripId))!
    const published = trip.publicTripId ? await db.publicTrips.get(trip.publicTripId) : undefined
    if (published) {
      await del('publicTrips', db.publicTrips, published.id) // queued, so the page really disappears for everyone
      await enqueue('publicSlugs', published.slug, 'delete')
    }
    await tripRepo.update(tripId, { visibility: 'private', publicTripId: undefined })
  },

  /** "Use This Itinerary": copies a public itinerary into a new trip owned by the signed-in user. Never edits the original. */
  async useItinerary(publicTripId: string, dates: { startDate: string; endDate: string }): Promise<Trip> {
    const pub = (await db.publicTrips.get(publicTripId)) ?? (env.backend === 'firebase' ? await (await import('../remote/publicTrips')).getPublicTrip(publicTripId) : undefined)
    if (!pub) throw new Error('Itinerary not found')
    const first = pub.destinationIds[0] ?? ''
    const timezone = (await db.destinations.get(first))?.timezone ?? pub.customDestinations?.find((c) => c.id === first)?.timezone ?? 'UTC'
    const trip = await tripRepo.create({
      title: `${pub.title} (copy)`, destinationIds: pub.destinationIds, ...dates, timezone,
      ...(pub.customDestinations?.length ? { customDestinations: pub.customDestinations } : {}),
      travellers: { group: 'couple', count: 2 }, budget: { tier: 'comfort' }, interests: [], planningStyle: 'hybrid',
      coverImage: pub.coverImage, copiedFromPublicTripId: pub.id,
    })
    const days = await itineraryRepo.listDays(trip.id)
    for (const src of pub.snapshot.days) {
      const target = days.find((d) => d.dayNumber === src.dayNumber)
      if (!target) continue
      await itineraryRepo.updateDay(target.id, { title: src.title })
      const items = pub.snapshot.items.filter((i) => i.dayId === src.id).sort((a, b) => a.position - b.position)
      for (const it of items) {
        await itineraryRepo.addItem(trip.id, target.id, {
          title: it.title, startTime: it.startTime, durationMin: it.durationMin, category: it.category, placeId: it.placeId,
          description: it.description, estimatedCost: it.estimatedCost, customLocation: it.customLocation, source: 'template', image: it.image, autoPhoto: it.autoPhoto,
        })
      }
    }
    return trip
  },
}

export const savedPlaceRepo = {
  async list(): Promise<SavedPlace[]> {
    return db.savedPlaces.where('userId').equals(requireActor()).toArray()
  },
  /** Toggles the bookmark; returns whether the place is saved afterwards. */
  async toggle(placeId: string): Promise<boolean> {
    const userId = requireActor()
    const id = `sp_${userId}_${placeId}`
    if (await db.savedPlaces.get(id)) {
      await del('savedPlaces', db.savedPlaces, id)
      return false
    }
    await put('savedPlaces', db.savedPlaces, savedPlaceSchema.parse({ id, userId, placeId, savedAt: nowIso() }))
    return true
  },
}

export const savedRepo = {
  async list(): Promise<SavedTrip[]> {
    return db.savedTrips.where('userId').equals(requireActor()).toArray()
  },
  async save(publicTripId: string): Promise<SavedTrip> {
    const userId = requireActor()
    const existing = (await db.savedTrips.where('userId').equals(userId).toArray()).find((s) => s.publicTripId === publicTripId)
    if (existing) return existing
    // The id is predictable on purpose: the security rules tie a save to its counter by it.
    const saved = savedTripSchema.parse({ id: `sv_${userId}_${publicTripId}`, userId, publicTripId, savedAt: nowIso() })
    await put('savedTrips', db.savedTrips, saved)
    const pub = await db.publicTrips.get(publicTripId)
    if (pub) await db.publicTrips.update(pub.id, { saveCount: pub.saveCount + 1 })
    return saved
  },
  async unsave(publicTripId: string): Promise<void> {
    const existing = (await savedRepo.list()).find((s) => s.publicTripId === publicTripId)
    if (!existing) return
    await del('savedTrips', db.savedTrips, existing.id) // queued, or the removal never reaches the server
    const pub = await db.publicTrips.get(publicTripId)
    if (pub) await db.publicTrips.update(pub.id, { saveCount: Math.max(0, pub.saveCount - 1) })
  },
}

export const likeRepo = {
  async list(): Promise<LikedTrip[]> {
    return db.likedTrips.where('userId').equals(requireActor()).toArray()
  },
  /** Toggles the like; returns whether the itinerary is liked afterwards. */
  async toggle(publicTripId: string): Promise<boolean> {
    const userId = requireActor()
    const id = `lk_${userId}_${publicTripId}`
    const pub = await db.publicTrips.get(publicTripId)
    if (await db.likedTrips.get(id)) {
      await del('likedTrips', db.likedTrips, id) // queued, or the removal never reaches the server
      if (pub) await db.publicTrips.update(pub.id, { likeCount: Math.max(0, pub.likeCount - 1) })
      return false
    }
    await put('likedTrips', db.likedTrips, likedTripSchema.parse({ id, userId, publicTripId, likedAt: nowIso() }))
    if (pub) await db.publicTrips.update(pub.id, { likeCount: pub.likeCount + 1 })
    return true
  },
}
