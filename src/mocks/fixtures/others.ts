import { DEMO_USER_ID } from '@/data/actor'
import { estimateTravelMinutes, haversineKm } from '@/lib/geo'
import { img as photo } from '@/lib/photos'
import { placeholderImage } from '@/lib/placeholder'
import { SEED_TS } from './goa'
import { indiaPlaces } from './india'
import type {
  ChecklistItem, ItemCategory, ItineraryDay, ItineraryItem, Memory, Money, Notification, Place, PublicTrip, Story, Trip, User,
} from '@/types'

const ts = { createdAt: SEED_TS, updatedAt: SEED_TS }
const inr = (amount: number) => ({ amount, currency: 'INR' })
// A Commons photo where one is curated (src/lib/photos), else the generated illustration.
const img = (id: string, _label: string) => photo(id)

export const demoUser: User = {
  id: DEMO_USER_ID, name: 'Anmol', email: 'demo@wayfarer.test', homeLocation: 'Mumbai, India', bio: 'Slow-travel enthusiast. Food first, photos second.',
  avatarUrl: placeholderImage('anmol', 'A', [1, 1]),
  preferences: { travelStyle: 'Relaxed', budgetRange: 'comfort', interests: ['food', 'beaches', 'photography'], preferredDestinations: ['Goa', 'Kerala', 'Udaipur'], typicalDurationDays: 5, accommodation: 'villa', companions: 'couple' },
  settings: { theme: 'system', notificationPrefs: { trip_countdown: true, checkin_reminder: true, weather_alert: true, next_activity: true, free_time: false, busy_day: true } },
  onboardingCompleted: true, ...ts,
}

/** Compact itinerary generator: each day lists place ids, scheduled at fixed slots. */
const SLOTS = ['10:00', '13:00', '16:00', '19:00']
function snapshot(prefix: string, tripId: string, dayPlans: Array<{ title: string; places: string[] }>, source: Place[]) {
  const byId = new Map(source.map((p) => [p.id, p]))
  const days: ItineraryDay[] = []
  const items: Omit<ItineraryItem, 'notes' | 'bookingId'>[] = []
  dayPlans.forEach((d, di) => {
    const dayId = `${prefix}-day-${di + 1}`
    days.push({ id: dayId, tripId, dayNumber: di + 1, date: `2026-01-${String(di + 1).padStart(2, '0')}`, title: d.title })
    let prev: Place | undefined
    d.places.forEach((pid, pi) => {
      const p = byId.get(pid)
      if (!p) throw new Error(`snapshot ${prefix}: unknown place ${pid}`)
      const km = prev ? Math.round(haversineKm(prev.location, p.location) * 10) / 10 : undefined
      prev = p
      const category: ItemCategory = p.kind === 'restaurant' ? 'food' : 'sightseeing'
      items.push({
        id: `${prefix}-item-${di + 1}-${pi + 1}`, tripId, dayId, position: pi, startTime: SLOTS[pi] ?? '19:00', durationMin: p.typicalDurationMin ?? 90, title: p.name,
        description: p.description, category, placeId: p.id, estimatedCost: p.costEstimate, distanceFromPrevKm: km,
        travelTimeFromPrevMin: km === undefined ? undefined : estimateTravelMinutes(km), image: p.images[0], status: 'upcoming', source: 'user', ...ts,
      })
    })
  })
  return { days, items, places: [...new Set(dayPlans.flatMap((d) => d.places))].map((id) => byId.get(id)!), memories: [] as PublicTrip['snapshot']['memories'] }
}

export function buildPublicTrips(allPlaces: Place[]): PublicTrip[] {
  const kerala = snapshot('kl', 'pub-trip-kerala', [
    { title: 'Fort Kochi on foot', places: ['kochi-fishing-nets', 'kochi-jew-town', 'r-kochi-fish-curry'] },
    { title: 'Mattancherry & Kathakali', places: ['kochi-mattancherry', 'kochi-kathakali'] },
    { title: 'Up to Munnar', places: ['munnar-tea-museum', 'r-munnar-appam'] },
    { title: 'Munnar peaks', places: ['munnar-eravikulam', 'munnar-top-station'] },
    { title: 'Thekkady spices', places: ['thekkady-spice-garden', 'thekkady-kalari', 'r-thekkady-sadya'] },
    { title: 'Periyar at dawn', places: ['thekkady-periyar', 'thekkady-chellarkovil'] },
    { title: 'Varkala cliffs', places: ['varkala-cliff', 'varkala-papanasam', 'r-varkala-seafood'] },
  ], allPlaces)
  const udaipur = snapshot('ud', 'pub-trip-udaipur', [
    { title: 'Palace and the lake', places: ['udaipur-city-palace', 'udaipur-pichola-boat', 'r-udaipur-rooftop'] },
    { title: 'Old city evening', places: ['udaipur-bagore', 'r-udaipur-rooftop'] },
    { title: 'Monsoon Palace sunset', places: ['udaipur-sajjangarh'] },
    { title: 'Slow last day', places: ['udaipur-pichola-boat'] },
  ], allPlaces)
  const rajasthan = snapshot('rj', 'pub-trip-rajasthan', [
    { title: 'Jaipur forts', places: ['jaipur-amber-fort', 'r-jaipur-dal-baati', 'jaipur-nahargarh'] },
    { title: 'Jaipur old city', places: ['jaipur-city-palace', 'jaipur-jantar-mantar'] },
    { title: 'To Jodhpur', places: ['jodhpur-toorji', 'r-jodhpur-mirchi-vada'] },
    { title: 'Mehrangarh', places: ['jodhpur-mehrangarh', 'jodhpur-jaswant-thada'] },
    { title: 'Last morning', places: ['jodhpur-umaid-bhawan'] },
  ], allPlaces)
  const goa = snapshot('go', 'pub-trip-goa', [
    { title: 'North Goa beaches', places: ['g-baga', 'g-shack', 'g-fort-aguada'] },
    { title: 'Old Goa & Panjim', places: ['g-fontainhas'] },
    { title: 'South Goa', places: ['g-palolem'] },
  ], allPlaces)
  const varanasi = snapshot('vn', 'pub-trip-varanasi', [
    { title: 'Ghats and the aarti', places: ['r-varanasi-kachori', 'varanasi-dashashwamedh'] },
    { title: 'Sunrise on the river', places: ['varanasi-boat', 'varanasi-kashi-vishwanath'] },
    { title: 'Sarnath', places: ['varanasi-sarnath'] },
  ], allPlaces)
  const pondy = snapshot('pd', 'pub-trip-pondicherry', [
    { title: 'White Town', places: ['pondicherry-white-town', 'r-pondicherry-creole', 'pondicherry-promenade'] },
    { title: 'Auroville', places: ['pondicherry-auroville'] },
    { title: 'Beach day', places: ['pondicherry-paradise-beach'] },
  ], allPlaces)
  const mysore = snapshot('my', 'pub-trip-mysore', [
    { title: 'Palace and market', places: ['r-mysore-dosa', 'mysore-devaraja', 'mysore-palace'] },
    { title: 'Chamundi Hill', places: ['mysore-chamundi'] },
    { title: 'Brindavan Gardens', places: ['mysore-brindavan'] },
  ], allPlaces)
  const base = { visibility: 'public' as const, likeCount: 0, publishedAt: '2026-08-01T08:00:00.000Z' }
  return [
    { id: 'pub-kerala', slug: '7-days-in-kerala-food-backwaters-k7p2', ownerId: 'user-anjali', ownerName: 'Anjali Nair', title: '7 Days in Kerala — Food & Hills',
      description: 'Fort Kochi, the tea hills of Munnar, spice gardens in Thekkady and the Varkala cliffs, built around Kerala cooking.', coverImage: img('pub-kerala', '7 Days in Kerala'),
      destinationIds: ['kochi', 'munnar', 'thekkady', 'varkala'], durationDays: 7, budgetRange: [inr(45000), inr(60000)], travelStyle: 'Foodie',
      tips: ['Book Kathakali seats early to watch the make-up.', 'Take the first Periyar boat for the best wildlife chances.'],
      snapshot: kerala, saveCount: 1280, ...base, likeCount: 942 },
    { id: 'pub-udaipur', slug: '4-days-in-udaipur-couple-trip-m3x9', ownerId: 'user-rohan', ownerName: 'Rohan & Isha', title: '4 Days in Udaipur — Couple Trip',
      description: 'Palaces on the water, rooftop dinners and slow evenings by Lake Pichola.', coverImage: img('pub-udaipur', '4 Days in Udaipur'),
      destinationIds: ['udaipur'], durationDays: 4, budgetRange: [inr(35000), inr(50000)], travelStyle: 'Couple', tips: ['Book a lake-view rooftop for sunset.', 'Take the evening boat to Jag Mandir.'],
      snapshot: udaipur, saveCount: 864, ...base, likeCount: 610 },
    { id: 'pub-goa', slug: '3-day-goa-budget-trip-q8d4', ownerId: 'user-sara', ownerName: 'Sara Mathew', title: '3-Day Goa Budget Trip',
      description: 'Hostels, beach shacks and a scooter: Goa under ₹12,000.', coverImage: img('pub-goa', '3-Day Goa'),
      destinationIds: ['goa'], durationDays: 3, budgetRange: [inr(9000), inr(12000)], travelStyle: 'Budget', tips: ['Travel off-season (Sept–Oct) for lower prices.', 'Wear a helmet on scooters.'],
      snapshot: goa, saveCount: 502, ...base, likeCount: 377 },
    ...([
      ['pub-rajasthan-budget', '5-days-in-rajasthan-on-a-budget-t4w6', 'user-meera', 'Meera K.', '5 Days in Rajasthan on a Budget', 'Jaipur and Jodhpur by train, with dharamshalas, thalis and fort sunsets — under ₹20,000.', ['jaipur', 'jodhpur'], rajasthan, 5, [15000, 20000], 'Budget', ['Take the day train between Jaipur and Jodhpur.', 'Buy the composite monument ticket in Jaipur.'], 731, 498, '2026-07-20T08:00:00.000Z'],
      ['pub-varanasi-3', '3-days-in-varanasi-first-timers-p2n8', 'user-dev', 'Dev Malhotra', '3 Days in Varanasi — First Timers', 'The ghats, the evening aarti and Sarnath without the overwhelm.', ['varanasi'], varanasi, 3, [12000, 18000], 'First time', ['Take the sunrise boat from Assi Ghat.'], 655, 431, '2026-07-02T08:00:00.000Z'],
      ['pub-goa-food', 'goa-food-weekend-r6c1', 'user-neha', 'Neha & Karan', 'Goa Food Weekend', 'Fish thali, bebinca and the best sundowner shacks across two days.', ['goa'], goa, 2, [14000, 19000], 'Foodie', ['Lunch is early at shacks — go by 1pm.'], 318, 244, '2026-06-18T08:00:00.000Z'],
      ['pub-pondy-slow', 'slow-days-in-pondicherry-h9j3', 'user-ana', 'Ana D’Souza', 'Slow Days in Pondicherry', 'Cycling White Town, Auroville mornings and long lunches.', ['pondicherry'], pondy, 3, [14000, 22000], 'Slow travel', ['Rent a bicycle for the French quarter.'], 292, 201, '2026-06-01T08:00:00.000Z'],
      ['pub-mysore-3', '3-days-in-mysuru-palaces-v5b7', 'user-harish', 'Harish Rao', '3 Days in Mysuru — Palaces & Gardens', 'The palace lit up on Sunday, Chamundi at dawn and masala dosa every morning.', ['mysore'], mysore, 3, [10000, 15000], 'Culture', ['Plan for a Sunday evening to see the palace lights.'], 244, 187, '2026-05-14T08:00:00.000Z'],
    ] as const).map(([id, slug, ownerId, ownerName, title, description, dests, snap, durationDays, range, travelStyle, tips, saveCount, likeCount, publishedAt]) => ({
      id, slug, ownerId, ownerName, title, description, coverImage: img(id, title), destinationIds: [...dests], durationDays, budgetRange: [inr(range[0]), inr(range[1])] as [Money, Money],
      travelStyle, tips: [...tips], snapshot: snap, ...base, saveCount, likeCount, publishedAt,
    })),
  ]
}

// ── A past, completed trip so Memories, Completed state and Publish flow have data. ──
export const PAST_TRIP_ID = 'trip-jaipur'
export const pastTrip: Trip = {
  id: PAST_TRIP_ID, ownerId: DEMO_USER_ID, title: 'Jaipur Weekend', destinationIds: ['jaipur'], startDate: '2026-03-06', endDate: '2026-03-08', timezone: 'Asia/Kolkata',
  travellers: { group: 'friends', count: 4 }, budget: { tier: 'economy', total: inr(24000) }, interests: ['history', 'food'], planningStyle: 'manual', state: 'ready',
  coverImage: img('jaipur-cover', 'Jaipur Weekend'), visibility: 'private', offlineAvailable: false, ...ts,
}
export const pastDays: ItineraryDay[] = [1, 2, 3].map((n) => ({ id: `jaipur-day-${n}`, tripId: PAST_TRIP_ID, dayNumber: n, date: `2026-03-0${5 + n}`, destinationId: 'jaipur' }))
const pastPlan: Array<[number, string, string, string]> = [
  [1, '15:00', 'jaipur-city-palace', 'City Palace'], [1, '19:30', 'r-jaipur-dal-baati', 'Dinner: dal baati churma'], [2, '10:00', 'jaipur-amber-fort', 'Amber Fort'],
  [2, '17:00', 'jaipur-nahargarh', 'Sunset at Nahargarh'], [3, '10:00', 'jaipur-jantar-mantar', 'Jantar Mantar'],
]
export const pastItems: ItineraryItem[] = pastPlan.map(([d, time, pid, title], i) => {
  const p = indiaPlaces.find((x) => x.id === pid)!
  return { id: `jaipur-item-${i + 1}`, tripId: PAST_TRIP_ID, dayId: `jaipur-day-${d}`, position: pastPlan.slice(0, i).filter((x) => x[0] === d).length, startTime: time, durationMin: 120, title, category: pid.startsWith('r-') ? 'food' : 'sightseeing', placeId: pid, image: p.images[0], status: 'completed', source: 'user', ...ts }
})
export const pastChecklist: ChecklistItem[] = ['Train tickets', 'Hotel booked', 'Packing list'].map((label, i) => ({ id: `chk-jaipur-${i}`, tripId: PAST_TRIP_ID, label, type: 'custom', done: true }))
export const pastMemories: Memory[] = [
  ['Courtyard of the City Palace', '2026-03-06T16:10:00+05:30', 'jaipur-day-1', 'jaipur-item-1'],
  ['Dal baati churma for dinner', '2026-03-06T20:05:00+05:30', 'jaipur-day-1', 'jaipur-item-2'],
  ['Amber Fort ramparts', '2026-03-07T11:15:00+05:30', 'jaipur-day-2', 'jaipur-item-3'],
  ['Sunset from Nahargarh', '2026-03-07T18:20:00+05:30', 'jaipur-day-2', 'jaipur-item-4'],
].map(([caption, at, dayId, itemId], i) => ({
  id: `mem-jaipur-${i + 1}`, tripId: PAST_TRIP_ID, authorId: DEMO_USER_ID, kind: 'photo', caption, mediaKey: `seed:jaipur-${i + 1}:${caption}`, capturedAt: new Date(at!).toISOString(),
  dayId, itemId, uploadState: 'done', stripLocationOnPublic: true, ...ts,
}))

export const pastStories: Story[] = [
  {
    id: 'story-jaipur-1', tripId: PAST_TRIP_ID, authorId: DEMO_USER_ID, title: 'Day 1 — Jaipur', dayId: 'jaipur-day-1', visibility: 'private', ...ts,
    slides: [
      { id: 'sl-1', memoryId: 'mem-jaipur-1', text: 'We made it.', sticker: '🏰', location: 'City Palace' },
      { id: 'sl-2', memoryId: 'mem-jaipur-2', text: 'Best dal baati. Ever.', sticker: '🍛', itemId: 'jaipur-item-2' },
    ],
  },
]

export const demoNotifications: Notification[] = [
  { id: 'ntf-1', userId: DEMO_USER_ID, type: 'trip_countdown', tripId: 'trip-goa', title: 'Your Goa trip starts soon', body: 'Finish your plan: add a hotel and flights.', deepLink: '/trips/trip-goa', scheduledFor: '2026-10-01T09:00:00.000Z' },
  { id: 'ntf-2', userId: DEMO_USER_ID, type: 'busy_day', tripId: 'trip-goa', title: 'Day 3 may be too busy', body: 'Six stops and over two hours of driving. Want to trim it?', deepLink: '/trips/trip-goa/itinerary/day/3', scheduledFor: '2026-09-30T09:00:00.000Z' },
]
