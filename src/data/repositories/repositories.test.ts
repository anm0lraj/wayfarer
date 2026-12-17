import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db'
import { DEMO_USER_ID, setActorId } from '../actor'
import { resetDemoData, seedIfNeeded } from '../seed'
import { buildSeed } from '../seedData'
import { bookingRepo, checklistRepo, itineraryRepo, publicTripRepo, tripRepo, applyAIAction, catalogRepo, collaboratorRepo } from './index'
import { pendingCount } from '../syncQueue'
import { PermissionError } from '@/lib/permissions'
import { computeTripState } from '@/features/trips/tripState'

beforeEach(async () => {
  setActorId(DEMO_USER_ID)
  await resetDemoData()
})

describe('seed data', () => {
  it('validates against schemas and contains the Goa demo trip', async () => {
    const s = buildSeed()
    expect(s.trips.find((t) => t.id === 'trip-goa')).toMatchObject({ title: '5 Days in Goa', startDate: '2026-10-12', endDate: '2026-10-16', travellers: { count: 2 }, budget: { total: { amount: 60000 } } })
    expect(s.publicTrips.length).toBeGreaterThanOrEqual(3)
    expect(s.days.filter((d) => d.tripId === 'trip-goa')).toHaveLength(5)
  })
  it('is idempotent', async () => {
    expect(await seedIfNeeded()).toBe(false)
  })
  it('replaces an older seed cleanly: retired places go, the traveller’s own trips stay', async () => {
    const s = buildSeed()
    const goa = s.destinations.find((d) => d.id === 'goa')!
    const day = s.days.find((d) => d.tripId === 'trip-goa')!
    // What an older seed left behind: a destination since removed, a retired demo trip, a stale stop under a reused trip id.
    await db.destinations.put({ ...goa, id: 'bali', name: 'Bali' })
    await db.trips.put({ ...s.trips[0]!, id: 'trip-bali', title: '5 Days in Bali' })
    await db.items.put({ ...s.items[0]!, id: 'old-stop', tripId: 'trip-goa', dayId: day.id, title: 'Stale stop' })
    await db.trips.put({ ...s.trips[0]!, id: 'trip_mine', title: 'My own trip' })
    await db.publicTrips.put({ ...s.publicTrips[0]!, id: 'pub_mine', slug: 'my-page' })
    await db.meta.put({ key: 'seedVersion', value: 1 })

    expect(await seedIfNeeded()).toBe(true)
    expect(await db.destinations.get('bali')).toBeUndefined()
    expect(await db.trips.get('trip-bali')).toBeUndefined()
    expect(await db.items.get('old-stop')).toBeUndefined()
    expect(await db.trips.get('trip_mine')).toBeDefined()
    expect(await db.publicTrips.get('pub_mine')).toBeDefined()
    expect(await db.destinations.count()).toBe(s.destinations.length)
  })
})

describe('itinerary reorder is all-or-nothing', () => {
  const positions = async () => (await db.items.where('dayId').equals('day-1').toArray()).sort((a, b) => a.position - b.position).map((i) => `${i.id}:${i.position}`)

  it('applies the whole new order, with unique consecutive positions', async () => {
    const ids = (await itineraryRepo.listItems('trip-goa')).filter((i) => i.dayId === 'day-1').map((i) => i.id)
    await itineraryRepo.reorder('day-1', [ids[1]!, ids[2]!, ids[0]!, ...ids.slice(3)])
    expect(await positions()).toEqual([ids[1], ids[2], ids[0], ...ids.slice(3)].map((id, i) => `${id}:${i}`))
  })

  it('leaves the day exactly as it was if a write fails part-way (e.g. the page is closed mid-save)', async () => {
    const before = await positions()
    const ids = (await itineraryRepo.listItems('trip-goa')).filter((i) => i.dayId === 'day-1').map((i) => i.id)
    const realAdd = db.syncQueue.add.bind(db.syncQueue)
    let calls = 0
    const spy = vi.spyOn(db.syncQueue, 'add').mockImplementation(((...args: Parameters<typeof realAdd>) => {
      if (++calls === 3) return Promise.reject(new Error('interrupted'))
      return realAdd(...args)
    }) as typeof db.syncQueue.add)
    await expect(itineraryRepo.reorder('day-1', [...ids].reverse())).rejects.toThrow('interrupted')
    spy.mockRestore()
    expect(await positions()).toEqual(before) // nothing half-applied
  })
})

describe('moving an activity between days is all-or-nothing', () => {
  const snapshot = async () => (await db.items.where('tripId').equals('trip-goa').toArray())
    .map((i) => `${i.id}:${i.dayId}:${i.position}:${i.distanceFromPrevKm ?? '-'}`).sort()

  it('leaves both days and the sync queue exactly as they were if a write fails part-way', async () => {
    const before = await snapshot()
    const queued = await pendingCount()
    const realAdd = db.syncQueue.add.bind(db.syncQueue)
    let calls = 0
    const spy = vi.spyOn(db.syncQueue, 'add').mockImplementation(((...args: Parameters<typeof realAdd>) => {
      if (++calls === 3) return Promise.reject(new Error('interrupted'))
      return realAdd(...args)
    }) as typeof db.syncQueue.add)
    await expect(itineraryRepo.moveItem('item-d1-2', 'day-2', 1)).rejects.toThrow('interrupted')
    spy.mockRestore()
    expect(await snapshot()).toEqual(before) // not in both days, not in neither, no positions rewritten
    expect(await pendingCount()).toBe(queued) // and nothing half-queued for sync
  })

  it('moves it with consecutive positions in both days and refreshed travel legs', async () => {
    await itineraryRepo.moveItem('item-d1-2', 'day-2', 1)
    const items = await itineraryRepo.listItems('trip-goa')
    for (const day of ['day-1', 'day-2']) {
      const list = items.filter((i) => i.dayId === day)
      expect(list.map((i) => i.position)).toEqual(list.map((_, i) => i))
      expect(list[0]!.distanceFromPrevKm).toBeUndefined()
    }
    expect(items.find((i) => i.id === 'item-d1-2')).toMatchObject({ dayId: 'day-2', position: 1 })
  })
})

describe('itinerary repository', () => {
  it('reorders, moves between days, deletes with undo, duplicates', async () => {
    const day1 = (await itineraryRepo.listItems('trip-goa')).filter((i) => i.dayId === 'day-1')
    await itineraryRepo.moveItem(day1[0]!.id, 'day-2', 0)
    const afterMove = (await itineraryRepo.listItems('trip-goa')).filter((i) => i.dayId === 'day-2')
    expect(afterMove[0]!.id).toBe(day1[0]!.id)
    expect(afterMove.map((i) => i.position)).toEqual(afterMove.map((_, i) => i))

    const removed = await itineraryRepo.removeItem(afterMove[0]!.id)
    expect((await db.items.get(removed.id))).toBeUndefined()
    await itineraryRepo.restoreItem(removed)
    expect((await db.items.get(removed.id))?.position).toBe(0)

    const copy = await itineraryRepo.duplicateItem(removed.id)
    expect(copy.position).toBe(1)
  })
  it('re-timing a day that would run past midnight changes nothing and says why', async () => {
    const day = await db.items.where('dayId').equals('day-1').toArray()
    await db.items.update(day[0]!.id, { startTime: '22:30' }) // first stop starts late: the rest can't fit before midnight
    const before = await db.items.where('dayId').equals('day-1').toArray()
    await expect(itineraryRepo.retimeDay('day-1')).rejects.toThrow('would start after midnight')
    expect(await db.items.where('dayId').equals('day-1').toArray()).toEqual(before)
  })
  it('queues changes for sync', async () => {
    const before = await pendingCount()
    await itineraryRepo.updateItem('item-d1-1', { notes: 'Pre-arranged pickup' })
    expect(await pendingCount()).toBe(before + 1)
  })
})

describe('bookings stay demo', () => {
  it('saves as demo/saved and resolves checklist automatically', async () => {
    const b = await bookingRepo.saveDemo({ tripId: 'trip-goa', type: 'hotel', provider: 'Demo', title: 'Candolim Garden Villas', price: { amount: 26000, currency: 'INR' }, startAt: '2026-10-12T14:00:00+08:00' })
    expect(b).toMatchObject({ mode: 'demo', status: 'saved' })
    const hotel = (await checklistRepo.list('trip-goa')).find((c) => c.autoRule === 'hotel_booked')
    expect(hotel?.done).toBe(true)
  })
})

describe('permissions', () => {
  it('blocks viewers from editing and non-members from viewing', async () => {
    await db.users.put({ ...(await db.users.get(DEMO_USER_ID))!, id: 'user-viewer', name: 'Viewer' })
    await db.collaborators.put({ id: 'c-v', tripId: 'trip-goa', userId: 'user-viewer', role: 'viewer', status: 'accepted', invitedBy: DEMO_USER_ID, invitedAt: new Date().toISOString() })
    setActorId('user-viewer')
    await expect(tripRepo.get('trip-goa')).resolves.toBeDefined()
    await expect(itineraryRepo.updateItem('item-d1-1', { notes: 'x' })).rejects.toBeInstanceOf(PermissionError)
    setActorId('user-stranger')
    await expect(tripRepo.get('trip-goa')).rejects.toBeInstanceOf(PermissionError)
  })
  it('only owners can invite', async () => {
    const c = await collaboratorRepo.invite('trip-goa', 'user-friend', 'editor')
    expect(c.status).toBe('invited')
  })
})

describe('AI actions go through repositories', () => {
  it('validates, applies and undoes', async () => {
    const res = await applyAIAction('trip-goa', { type: 'ADD_ACTIVITY', dayNumber: 3, item: { title: 'Sunset viewpoint', startTime: '17:00', durationMin: 60, category: 'sunset' } })
    expect((await itineraryRepo.listItems('trip-goa')).some((i) => i.title === 'Sunset viewpoint' && i.source === 'ai')).toBe(true)
    await res.undo()
    expect((await itineraryRepo.listItems('trip-goa')).some((i) => i.title === 'Sunset viewpoint')).toBe(false)
  })
  it('rejects an action naming an activity from another trip, and applies nothing', async () => {
    const goaItem = (await db.items.where('tripId').equals('trip-jaipur').first())!
    const baliDay1 = (await db.items.where('dayId').equals('day-1').toArray()).map((i) => i.id)
    const before = await db.items.toArray()
    await expect(applyAIAction('trip-goa', { type: 'REMOVE_ACTIVITY', itemId: goaItem.id })).rejects.toThrow('not part of this trip')
    await expect(applyAIAction('trip-goa', { type: 'MOVE_ACTIVITY', itemId: goaItem.id, toDayNumber: 2, position: 0 })).rejects.toThrow('not part of this trip')
    await expect(applyAIAction('trip-goa', { type: 'MOVE_ACTIVITY', itemId: 'item-nope', toDayNumber: 2, position: 0 })).rejects.toThrow('not part of this trip')
    await expect(applyAIAction('trip-goa', { type: 'REORDER_ITINERARY', dayNumber: 1, itemIds: [goaItem.id, ...baliDay1] })).rejects.toThrow('not part of this trip')
    await expect(applyAIAction('trip-goa', { type: 'OPTIMIZE_ROUTE', dayNumber: 2, itemIds: baliDay1 })).rejects.toThrow('not on Day 2')
    expect(await db.items.toArray()).toEqual(before)
  })
  it('CREATE_ITINERARY counts only the days that fit the trip, and Undo restores the exact previous days and items', async () => {
    const plan = async () => {
      const strip = <T extends { updatedAt?: string }>(rows: T[]) => rows.map(({ updatedAt: _u, ...r }) => r)
      return { days: strip(await itineraryRepo.listDays('trip-goa')), items: strip(await itineraryRepo.listItems('trip-goa')) }
    }
    const before = await plan()
    const item = (n: number) => ({ title: `Rice terrace walk ${n}`, startTime: '16:00', durationMin: 60, category: 'sightseeing' as const })
    const days = Array.from({ length: 7 }, (_, i) => ({ title: `New day ${i + 1}`, items: [item(i + 1)] })) // the trip has 5 days
    const res = await applyAIAction('trip-goa', { type: 'CREATE_ITINERARY', days })
    expect(res.summary).toBe('Created a 5-day itinerary')
    const after = await plan()
    expect(after.days.map((d) => d.title)).toEqual(['New day 1', 'New day 2', 'New day 3', 'New day 4', 'New day 5'])
    expect(after.items).toHaveLength(before.items.length + 5)
    await res.undo()
    expect(await plan()).toEqual(before)
  })
  it('CREATE_ITINERARY never adds a place the trip already has, or the same place twice', async () => {
    const existing = (await itineraryRepo.listItems('trip-goa')).find((i) => i.placeId)!
    const stop = (title: string, placeId?: string) => ({ title, startTime: '10:00', durationMin: 60, category: 'sightseeing' as const, placeId })
    const days = [{ items: [stop('Again', existing.placeId), stop('Fort walk'), stop('Lunch')] }, { items: [stop('Fort walk'), stop('Lunch')] }]
    const count = async () => (await itineraryRepo.listItems('trip-goa')).length
    const before = await count()
    await applyAIAction('trip-goa', { type: 'CREATE_ITINERARY', days })
    expect(await count()).toBe(before + 3) // Fort walk once, Lunch (a plain meal) on both days
    await applyAIAction('trip-goa', { type: 'CREATE_ITINERARY', days }) // the same draft again
    expect(await count()).toBe(before + 5) // only the two plain lunches
  })
  it('rejects malformed model output', async () => {
    await expect(applyAIAction('trip-goa', { type: 'DROP_TABLE' })).rejects.toThrow()
    await expect(applyAIAction('trip-goa', { type: 'MOVE_ACTIVITY', itemId: 'x', toDayNumber: 0, position: 0 })).rejects.toThrow()
  })
})

describe('trips & public trips', () => {
  it('creates a trip with days and checklist; archive and restore follow the state machine', async () => {
    const t = await tripRepo.create({ title: 'Jaipur', destinationIds: ['jaipur'], startDate: '2026-12-01', endDate: '2026-12-03', timezone: 'Asia/Kolkata', travellers: { group: 'solo', count: 1 }, budget: { tier: 'economy' }, interests: ['culture'], planningStyle: 'manual' })
    expect(t.state).toBe('draft')
    expect(await itineraryRepo.listDays(t.id)).toHaveLength(3)
    await expect(tripRepo.transition(t.id, 'ready')).rejects.toThrow()
    await tripRepo.transition(t.id, 'archived')
    expect((await tripRepo.transition(t.id, 'planning')).state).toBe('planning')
  })
  it('a trip being planned can be marked ready, which makes it Upcoming near departure, and moved back', async () => {
    const t = await tripRepo.create({ title: 'Jaipur', destinationIds: ['jaipur'], startDate: '2026-12-01', endDate: '2026-12-03', timezone: 'Asia/Kolkata', travellers: { group: 'solo', count: 1 }, budget: { tier: 'economy' }, interests: ['culture'], planningStyle: 'manual' })
    const day = (await itineraryRepo.listDays(t.id))[0]!
    await itineraryRepo.addItem(t.id, day.id, { title: 'Amber Fort', startTime: '09:00', durationMin: 120, category: 'sightseeing' })
    expect((await tripRepo.get(t.id))!.state).toBe('planning')
    const weekBefore = new Date('2026-11-24T09:00:00+05:30')
    expect(computeTripState((await tripRepo.get(t.id))!, weekBefore)).toBe('planning') // planning never counts down

    await db.syncQueue.clear()
    const ready = await tripRepo.transition(t.id, 'ready')
    expect(ready.state).toBe('ready')
    expect(computeTripState(ready, weekBefore)).toBe('upcoming')
    expect(computeTripState(ready, new Date('2026-10-01T09:00:00+05:30'))).toBe('ready') // too far out yet
    expect(await db.syncQueue.where('entity').equals('trips').count()).toBe(1) // queued for sync like any edit

    const back = await tripRepo.transition(t.id, 'planning')
    expect(computeTripState(back, weekBefore)).toBe('planning')
  })
  it('publishes a sanitised snapshot and copies a public itinerary without touching the original', async () => {
    await itineraryRepo.updateItem('item-d1-1', { notes: 'PRIVATE: villa gate code 4821' })
    const pub = await publicTripRepo.publish('trip-goa', { description: 'Test', visibility: 'public' })
    expect(JSON.stringify(pub)).not.toContain('4821')
    const copy = await publicTripRepo.useItinerary(pub.id, { startDate: '2027-01-10', endDate: '2027-01-14' })
    expect(copy.copiedFromPublicTripId).toBe(pub.id)
    expect((await itineraryRepo.listItems(copy.id)).length).toBe(pub.snapshot.items.length)
    expect((await db.publicTrips.get(pub.id))?.title).toBe(pub.title)
  })
  it('carries a town from outside the guide onto the published page and into a copy', async () => {
    const hampi = { id: 'cd-hampi-1', name: 'Hampi', country: 'India', location: { lat: 15.335, lng: 76.46 }, timezone: 'Asia/Kolkata' }
    await tripRepo.update('trip-goa', { destinationIds: ['goa', hampi.id], customDestinations: [hampi] })
    const pub = await publicTripRepo.publish('trip-goa', { description: 'Test', visibility: 'public' })
    expect(pub.customDestinations).toEqual([hampi])
    expect((await catalogRepo.getDestination(hampi.id))?.name).toBe('Hampi')
    const copy = await publicTripRepo.useItinerary(pub.id, { startDate: '2027-01-10', endDate: '2027-01-14' })
    expect(copy.customDestinations).toEqual([hampi])
    expect(copy.destinationIds).toEqual(['goa', hampi.id])
  })
  it('never puts day notes (or any field not chosen for the page) into the published snapshot', async () => {
    await itineraryRepo.updateDay('day-2', { title: 'Temples', notes: 'PRIVATE: driver Wayan +62 812 5550 1234' })
    const pub = await publicTripRepo.publish('trip-goa', { description: 'Test', visibility: 'public' })
    expect(JSON.stringify(pub)).not.toContain('Wayan')
    expect(JSON.stringify((await db.syncQueue.toArray()).filter((o) => o.entity === 'publicTrips'))).not.toContain('Wayan') // nor in what is sent
    const day2 = pub.snapshot.days.find((d) => d.id === 'day-2')!
    expect(Object.keys(day2).sort()).toEqual(['date', 'dayNumber', 'destinationId', 'id', 'title', 'tripId'])
    expect(day2.title).toBe('Temples')
  })
  it('deleting a trip cascades', async () => {
    await tripRepo.remove('trip-jaipur')
    expect(await db.items.where('tripId').equals('trip-jaipur').count()).toBe(0)
    expect(await db.memories.where('tripId').equals('trip-jaipur').count()).toBe(0)
  })
  it('deleting a trip unpublishes its pages and short links, through the sync queue', async () => {
    const pub = await publicTripRepo.publish('trip-goa', { description: 'Test', visibility: 'link' })
    // An older page of the same trip that the trip no longer points to (e.g. left by an earlier publish) goes too.
    const stale = { ...pub, id: 'pub-stale', slug: 'old-bali-zz99', visibility: 'public' as const }
    await db.publicTrips.put(stale)
    const others = (await db.publicTrips.toArray()).filter((p) => p.tripId !== 'trip-goa').map((p) => p.id)
    await db.syncQueue.clear()

    await tripRepo.remove('trip-goa')

    expect(await db.publicTrips.filter((p) => p.tripId === 'trip-goa').count()).toBe(0)
    expect(await db.publicTrips.where('slug').anyOf(pub.slug, stale.slug).count()).toBe(0)
    expect((await db.publicTrips.toArray()).map((p) => p.id).sort()).toEqual(others.sort())
    const queued = (await db.syncQueue.toArray()).map(({ entity, entityId, op }) => ({ entity, entityId, op }))
    expect(queued).toEqual(expect.arrayContaining([
      { entity: 'publicTrips', entityId: pub.id, op: 'delete' },
      { entity: 'publicSlugs', entityId: pub.slug, op: 'delete' },
      { entity: 'publicTrips', entityId: stale.id, op: 'delete' },
      { entity: 'publicSlugs', entityId: stale.slug, op: 'delete' },
      { entity: 'trips', entityId: 'trip-goa', op: 'delete' },
    ]))
  })
  it('deleting a trip whose page is not cached on this device still queues the page delete', async () => {
    await db.trips.update('trip-jaipur', { publicTripId: 'pub-not-here' })
    await db.syncQueue.clear()
    await tripRepo.remove('trip-jaipur')
    expect((await db.syncQueue.toArray()).map(({ entity, entityId, op }) => ({ entity, entityId, op })))
      .toContainEqual({ entity: 'publicTrips', entityId: 'pub-not-here', op: 'delete' })
  })
})
