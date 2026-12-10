import { DEMO_USER_ID } from '@/data/actor'
import { estimateTravelMinutes, haversineKm } from '@/lib/geo'
import { img as photo } from '@/lib/photos'
import type { ChecklistItem, Destination, Flight, Hotel, ItemCategory, ItineraryDay, ItineraryItem, Place, Restaurant, Trip } from '@/types'

export const SEED_TS = '2026-09-20T10:00:00.000Z'
const ts = { createdAt: SEED_TS, updatedAt: SEED_TS }
const inr = (amount: number) => ({ amount, currency: 'INR' })
// A Commons photo where one is curated (src/lib/photos), else the generated illustration.
const img = (id: string, _label: string) => photo(id)

/** The primary demo trip: "5 Days in Goa", 12–16 Oct 2026, 2 travellers, ₹60,000, Food + Beaches + Photography. */
export const DEMO_TRIP_ID = 'trip-goa'

export const goa: Destination = {
  id: 'goa', name: 'Goa', country: 'India', region: 'Konkan coast', location: { lat: 15.2993, lng: 74.124 },
  timezone: 'Asia/Kolkata', currency: 'INR', heroImage: img('goa', 'Goa'),
  overview: 'Beaches, Portuguese-era churches and old quarters, spice farms and some of India’s best seafood. Stay in the north for sunsets and cafés; go south for quiet coves.',
  bestTimeToVisit: 'October to March (after the monsoon)', estimatedDailyBudget: inr(4500), tags: ['trending', 'weekend', 'beaches', 'food', 'budget'],
  travelTips: [
    'Rent a scooter only with a valid licence and a helmet; taxis are better for long day trips.',
    'Cover shoulders and knees for churches and temples.',
    'Carry some cash for shacks and markets; UPI works almost everywhere else.',
    'North Goa is lively; South Goa is quieter.',
  ],
  ...ts,
}

type P = Omit<Place, 'kind' | 'createdAt' | 'updatedAt' | 'destinationId' | 'images' | 'tags'> & { tags?: string[] }
const place = (kind: Exclude<Place['kind'], 'restaurant'>, p: P): Place => ({
  ...p, kind, destinationId: 'goa', tags: p.tags ?? [], images: [img(p.id, p.name)], ...ts,
}) as Place
const restaurant = (p: Omit<Restaurant, 'kind' | 'destinationId' | 'images' | 'createdAt' | 'updatedAt' | 'tags'> & { tags?: string[] }): Restaurant => ({
  ...p, kind: 'restaurant', destinationId: 'goa', tags: p.tags ?? [], images: [img(p.id, p.name)], ...ts,
})

export const goaPlaces: Place[] = [
  place('airport', { id: 'p-goi', name: 'Goa International Airport (Dabolim)', description: 'Goa’s older airport, about 45 minutes from Candolim by taxi.', location: { lat: 15.3808, lng: 73.8314 }, typicalDurationMin: 60 }),
  place('attraction', { id: 'p-candolim-village', name: 'Candolim Village Walk', description: 'Cafés, boutiques and old Portuguese houses along the Fort Aguada road.', location: { lat: 15.515, lng: 73.766 }, rating: 4.3, typicalDurationMin: 120, tags: ['photography', 'shopping'], costEstimate: inr(0) }),
  place('attraction', { id: 'p-candolim-beach', name: 'Candolim Beach', description: 'Long, wide beach with shacks and a reliable sunset over the Arabian Sea.', location: { lat: 15.516, lng: 73.759 }, rating: 4.5, typicalDurationMin: 150, tags: ['beaches', 'photography', 'sunset'], costEstimate: inr(0) }),
  place('attraction', { id: 'p-bom-jesus', name: 'Basilica of Bom Jesus', description: 'UNESCO-listed baroque basilica in Old Goa, home to the relics of St Francis Xavier.', location: { lat: 15.5009, lng: 73.9116 }, rating: 4.7, typicalDurationMin: 120, tags: ['culture', 'photography', 'history'], costEstimate: inr(0), openingHours: '09:00–18:30' }),
  place('attraction', { id: 'p-se-cathedral', name: 'Sé Cathedral', description: 'One of Asia’s largest churches, with its famous Golden Bell, across the square from Bom Jesus.', location: { lat: 15.504, lng: 73.912 }, rating: 4.6, typicalDurationMin: 90, tags: ['culture', 'history'], costEstimate: inr(0) }),
  place('activity', { id: 'p-mandovi-cruise', name: 'Mandovi River Sunset Cruise', description: 'An hour on the river at dusk from the Panjim jetty, with Goan folk dances on deck.', location: { lat: 15.5, lng: 73.829 }, rating: 4.3, typicalDurationMin: 75, tags: ['culture', 'sunset'], costEstimate: inr(500) }),
  place('attraction', { id: 'g-fontainhas', name: 'Fontainhas Latin Quarter', description: 'Painted Portuguese-era houses, chapels and quiet lanes in Panjim.', location: { lat: 15.4966, lng: 73.8301 }, rating: 4.6, typicalDurationMin: 150, tags: ['culture', 'photography', 'history'], costEstimate: inr(0) }),
  place('attraction', { id: 'p-mangueshi', name: 'Shri Mangueshi Temple', description: 'Hilltop temple in Ponda with a seven-storey lamp tower — go early for calm and soft light.', location: { lat: 15.4446, lng: 73.969 }, rating: 4.6, typicalDurationMin: 90, tags: ['culture', 'photography', 'history'], costEstimate: inr(0) }),
  place('activity', { id: 'p-spice-farm', name: 'Spice Plantation Tour', description: 'Guided walk through pepper, cardamom, vanilla and cashew, with a herbal welcome drink.', location: { lat: 15.4135, lng: 74.01 }, rating: 4.4, typicalDurationMin: 90, tags: ['nature', 'food', 'photography'], costEstimate: inr(500) }),
  place('attraction', { id: 'g-fort-aguada', name: 'Fort Aguada', description: 'Seventeenth-century Portuguese fort and lighthouse with wide sea views at golden hour.', location: { lat: 15.4929, lng: 73.7737 }, rating: 4.5, typicalDurationMin: 75, tags: ['history', 'photography', 'sunset'], costEstimate: inr(50) }),
  place('activity', { id: 'p-chapora-kayak', name: 'Kayaking on the Chapora River', description: 'A calm morning paddle through mangroves with a local guide — no experience needed.', location: { lat: 15.608, lng: 73.748 }, rating: 4.5, typicalDurationMin: 150, tags: ['adventure', 'nature'], costEstimate: inr(1500) }),
  place('viewpoint', { id: 'p-chapora-fort', name: 'Chapora Fort', description: 'Ruined hilltop fort above Vagator, with the river mouth and beaches below — a classic sunset stop.', location: { lat: 15.606, lng: 73.736 }, rating: 4.4, typicalDurationMin: 105, tags: ['photography', 'history', 'sunset'], costEstimate: inr(0) }),
  place('attraction', { id: 'p-sinquerim', name: 'Sinquerim Beach', description: 'Quiet, gently shelving beach under Fort Aguada — good for a slow last morning.', location: { lat: 15.499, lng: 73.766 }, rating: 4.4, typicalDurationMin: 120, tags: ['beaches'], costEstimate: inr(0) }),
  place('activity', { id: 'p-goa-spa', name: 'Ayurvedic Massage', description: 'A one-hour abhyanga massage at a well-reviewed local centre, hotel pickup available.', location: { lat: 15.512, lng: 73.766 }, rating: 4.6, typicalDurationMin: 90, tags: ['relaxation'], costEstimate: inr(1800) }),
  place('shop', { id: 'p-panjim-market', name: 'Panjim Market', description: 'Cashews, feni, spices, kokum and Goan sausages — bargain politely.', location: { lat: 15.497, lng: 73.829 }, rating: 4.1, typicalDurationMin: 90, tags: ['shopping', 'food'], costEstimate: inr(2000) }),
  place('shop', { id: 'p-mapusa-market', name: 'Mapusa Friday Market', description: 'North Goa’s busiest market day: fruit, pottery, spices and village produce.', location: { lat: 15.591, lng: 73.81 }, rating: 4.3, typicalDurationMin: 90, tags: ['shopping', 'photography'], costEstimate: inr(500) }),
  place('attraction', { id: 'g-baga', name: 'Baga Beach', description: 'Lively beach with water sports, shacks and nightlife.', location: { lat: 15.5553, lng: 73.7517 }, rating: 4.2, typicalDurationMin: 150, tags: ['beaches'], costEstimate: inr(500) }),
  place('attraction', { id: 'g-palolem', name: 'Palolem Beach', description: 'Crescent beach in South Goa, calm and scenic.', location: { lat: 15.01, lng: 74.0232 }, rating: 4.6, typicalDurationMin: 180, tags: ['beaches', 'photography'], costEstimate: inr(0) }),
  place('hidden_gem', { id: 'p-divar', name: 'Divar Island', description: 'Free ferry ride to a quiet island of paddy fields, old villages and hilltop church views.', location: { lat: 15.525, lng: 73.882 }, rating: 4.6, typicalDurationMin: 150, tags: ['nature', 'photography'], costEstimate: inr(0) }),
  place('hidden_gem', { id: 'p-cabo-de-rama', name: 'Cabo de Rama Fort', description: 'Clifftop fort ruins in the far south, with a small church and empty coves below.', location: { lat: 15.089, lng: 73.919 }, rating: 4.5, typicalDurationMin: 90, tags: ['history', 'photography'], costEstimate: inr(0) }),
  place('hidden_gem', { id: 'p-butterfly-beach', name: 'Butterfly Beach', description: 'Tiny cove reached by boat from Palolem, often with dolphins on the way.', location: { lat: 15.02, lng: 74.004 }, rating: 4.5, typicalDurationMin: 120, tags: ['beaches', 'nature'], costEstimate: inr(800) }),
  restaurant({ id: 'r-casa-xacuti', name: 'Casa Xacuti', description: 'Family-run Goan kitchen: chicken xacuti, prawn balchão and poi bread.', location: { lat: 15.517, lng: 73.765 }, rating: 4.5, priceLevel: 1, cuisines: ['Goan'], dietary: ['vegetarian'], typicalDurationMin: 75, costEstimate: inr(900) }),
  restaurant({ id: 'r-candolim-cafe', name: 'Candolim Bakery Café', description: 'Light, bright breakfast café: poi sandwiches, eggs, bebinca and strong coffee.', location: { lat: 15.514, lng: 73.768 }, rating: 4.4, priceLevel: 2, cuisines: ['Café'], dietary: ['vegetarian', 'vegan', 'gluten_free'], typicalDurationMin: 60, costEstimate: inr(800) }),
  restaurant({ id: 'r-riverside-thali', name: 'Riverside Fish Thali House', description: 'Fish curry rice, rava-fried kingfish and sol kadi by the Mandovi.', location: { lat: 15.499, lng: 73.827 }, rating: 4.3, priceLevel: 3, cuisines: ['Seafood', 'Goan'], dietary: [], typicalDurationMin: 90, costEstimate: inr(2200) }),
  restaurant({ id: 'r-lantern-house', name: 'Lantern House', description: 'Modern Goan small plates in a Portuguese-era courtyard.', location: { lat: 15.513, lng: 73.764 }, rating: 4.6, priceLevel: 3, cuisines: ['Goan', 'Modern'], dietary: ['vegetarian', 'vegan'], typicalDurationMin: 90, costEstimate: inr(2500) }),
  restaurant({ id: 'r-spice-kitchen', name: 'Ponda Spice Kitchen', description: 'Banana-leaf Goan Hindu thali on the plantation, cooked with its own spices.', location: { lat: 15.414, lng: 74.0095 }, rating: 4.5, priceLevel: 2, cuisines: ['Goan'], dietary: ['vegetarian', 'halal'], typicalDurationMin: 75, costEstimate: inr(1100) }),
  restaurant({ id: 'r-assagao-plant', name: 'Assagao Plant Kitchen', description: 'Plant-based tasting menus using local produce, in a garden villa.', location: { lat: 15.596, lng: 73.77 }, rating: 4.7, priceLevel: 3, cuisines: ['Vegan', 'Indian'], dietary: ['vegetarian', 'vegan', 'gluten_free'], typicalDurationMin: 90, costEstimate: inr(2400) }),
  restaurant({ id: 'r-anjuna-brunch', name: 'Anjuna Brunch Club', description: 'Big breakfasts and good coffee, a short walk from the cliffs.', location: { lat: 15.58, lng: 73.743 }, rating: 4.3, priceLevel: 2, cuisines: ['Café', 'Brunch'], dietary: ['vegetarian', 'vegan'], typicalDurationMin: 60, costEstimate: inr(850) }),
  restaurant({ id: 'r-sinquerim-shack', name: 'Sinquerim Beach Shack', description: 'Beachfront lunch spot with grilled fish and fresh lime soda.', location: { lat: 15.5, lng: 73.768 }, rating: 4.2, priceLevel: 1, cuisines: ['Goan', 'Seafood'], dietary: ['halal'], typicalDurationMin: 75, costEstimate: inr(1000) }),
  restaurant({ id: 'g-shack', name: 'Beach Shack Thalassa', description: 'Seafood thalis on the sand at Baga.', location: { lat: 15.556, lng: 73.752 }, rating: 4.3, priceLevel: 2, cuisines: ['Seafood'], dietary: [], typicalDurationMin: 90, costEstimate: inr(700) }),
]

export const goaHotels: Hotel[] = [
  hotel('h-candolim-garden', 'Candolim Garden Villas', 'Villa', 4.7, 412, 5200, 1.2, ['Pool', 'Breakfast', 'Wi-Fi', 'Airport transfer', 'Air conditioning'], { lat: 15.5145, lng: 73.7655 }),
  hotel('h-sunset-boutique', 'Sunset Boutique Hotel', 'Hotel', 4.4, 861, 3800, 0.6, ['Pool', 'Breakfast', 'Wi-Fi', 'Spa'], { lat: 15.517, lng: 73.761 }),
  hotel('h-casa-homestay', 'Casa Azul Homestay', 'Homestay', 4.5, 238, 2100, 1.8, ['Breakfast', 'Wi-Fi', 'Scooter rental'], { lat: 15.522, lng: 73.768 }),
  hotel('h-coral-resort', 'Coral Bay Resort', 'Resort', 4.8, 1204, 9400, 2.4, ['Pool', 'Beach access', 'Breakfast', 'Kids club', 'Spa', 'Gym'], { lat: 15.503, lng: 73.765 }),
]

function hotel(id: string, name: string, type: string, rating: number, reviews: number, price: number, km: number, amenities: string[], location: Hotel['location']): Hotel {
  return {
    id, destinationId: 'goa', name, location, address: 'Candolim, Bardez, North Goa', images: [img(id + '1', name), img(id + '2', 'Room'), img(id + '3', 'Pool')],
    rating, reviewCount: reviews, pricePerNight: inr(price), propertyType: type, amenities, distanceFromCenterKm: km,
    rooms: [
      { id: id + '-std', name: 'Standard room', sleeps: 2, pricePerNight: inr(price) },
      { id: id + '-dlx', name: 'Deluxe room', sleeps: 3, pricePerNight: inr(Math.round(price * 1.35)) },
    ],
    reviews: [
      { author: 'Meera K.', rating: 5, text: 'Quiet, spotless and the staff arranged our taxi for Old Goa.', date: '2026-08-14' },
      { author: 'Daniel R.', rating: 4, text: 'Great location. Breakfast was good; the road outside can be noisy in the evening.', date: '2026-07-02' },
    ],
    ...ts,
  }
}

const bom = { code: 'BOM', city: 'Mumbai', name: 'Chhatrapati Shivaji Maharaj Intl' }
const goi = { code: 'GOI', city: 'Goa', name: 'Goa International (Dabolim)' }
export const goaFlights: Flight[] = [
  { id: 'f-out-1', airline: 'Air India', flightNumber: 'AI 663', from: bom, to: goi, departAt: '2026-10-12T06:00:00+05:30', arriveAt: '2026-10-12T07:15:00+05:30', durationMin: 75, stops: 0, price: inr(5400), cabin: 'economy' },
  { id: 'f-out-2', airline: 'Akasa Air', flightNumber: 'QP 1321', from: bom, to: goi, departAt: '2026-10-12T07:00:00+05:30', arriveAt: '2026-10-12T08:10:00+05:30', durationMin: 70, stops: 0, price: inr(3900), cabin: 'economy' },
  { id: 'f-out-3', airline: 'IndiGo', flightNumber: '6E 5389', from: bom, to: goi, departAt: '2026-10-12T07:55:00+05:30', arriveAt: '2026-10-12T09:10:00+05:30', durationMin: 75, stops: 0, price: inr(4300), cabin: 'economy' },
  { id: 'f-ret-1', airline: 'Air India', flightNumber: 'AI 664', from: goi, to: bom, departAt: '2026-10-16T20:30:00+05:30', arriveAt: '2026-10-16T21:45:00+05:30', durationMin: 75, stops: 0, price: inr(5600), cabin: 'economy' },
  { id: 'f-ret-2', airline: 'IndiGo', flightNumber: '6E 5390', from: goi, to: bom, departAt: '2026-10-16T21:10:00+05:30', arriveAt: '2026-10-16T22:20:00+05:30', durationMin: 70, stops: 0, price: inr(4100), cabin: 'economy' },
]

export const goaTrip: Trip = {
  id: DEMO_TRIP_ID, ownerId: DEMO_USER_ID, title: '5 Days in Goa', destinationIds: ['goa'], startDate: '2026-10-12', endDate: '2026-10-16',
  timezone: 'Asia/Kolkata', travellers: { group: 'couple', count: 2 }, budget: { tier: 'comfort', total: inr(60000) },
  interests: ['food', 'beaches', 'photography'], planningStyle: 'hybrid', state: 'planning', coverImage: img('goa-cover', '5 Days in Goa'),
  visibility: 'private', offlineAvailable: false, ...ts,
}

export const goaDays: ItineraryDay[] = [
  [1, '2026-10-12', 'Arrival & Candolim'],
  [2, '2026-10-13', 'Old Goa & Panjim'],
  [3, '2026-10-14', 'Ponda: temples & spices'],
  [4, '2026-10-15', 'Chapora river & fort sunset'],
  [5, '2026-10-16', 'Slow morning & departure'],
].map(([n, date, title]) => ({ id: `day-${n}`, tripId: DEMO_TRIP_ID, dayNumber: n as number, date: date as string, title: title as string, destinationId: 'goa' }))

type Slot = [day: number, time: string, dur: number, title: string, cat: ItemCategory, placeId: string, cost: number]
const plan: Slot[] = [
  [1, '09:30', 45, 'Arrive at Goa Airport', 'transport', 'p-goi', 0],
  [1, '11:00', 60, 'Hotel check-in, Candolim', 'lodging', 'p-candolim-village', 0],
  [1, '13:00', 75, 'Lunch at Casa Xacuti', 'food', 'r-casa-xacuti', 900],
  [1, '15:00', 120, 'Candolim village walk', 'sightseeing', 'p-candolim-village', 0],
  [1, '18:30', 90, 'Sunset at Candolim Beach', 'sunset', 'p-candolim-beach', 0],
  [1, '20:30', 90, 'Dinner at Lantern House', 'food', 'r-lantern-house', 2500],
  [2, '08:00', 60, 'Breakfast at Candolim Bakery Café', 'food', 'r-candolim-cafe', 800], // early: Old Goa is ~45 min away
  [2, '10:00', 120, 'Basilica of Bom Jesus', 'sightseeing', 'p-bom-jesus', 0],
  [2, '13:00', 90, 'Fish thali at Riverside Fish Thali House', 'food', 'r-riverside-thali', 2200],
  [2, '15:00', 150, 'Fontainhas Latin Quarter walk', 'sightseeing', 'g-fontainhas', 0],
  [2, '18:30', 75, 'Mandovi river sunset cruise', 'activity', 'p-mandovi-cruise', 500],
  [3, '08:30', 90, 'Shri Mangueshi Temple', 'sightseeing', 'p-mangueshi', 0],
  [3, '10:30', 90, 'Spice plantation tour', 'sightseeing', 'p-spice-farm', 500],
  [3, '13:00', 75, 'Lunch at Ponda Spice Kitchen', 'food', 'r-spice-kitchen', 1100],
  [3, '15:00', 90, 'Sé Cathedral', 'sightseeing', 'p-se-cathedral', 0],
  [3, '17:30', 75, 'Fort Aguada at golden hour', 'sunset', 'g-fort-aguada', 50],
  [3, '19:30', 90, 'Dinner at Assagao Plant Kitchen', 'food', 'r-assagao-plant', 2400],
  [4, '09:00', 60, 'Brunch at Anjuna Brunch Club', 'food', 'r-anjuna-brunch', 850],
  [4, '10:30', 150, 'Kayaking on the Chapora River', 'activity', 'p-chapora-kayak', 1500],
  [4, '13:30', 90, 'Lunch near the beach', 'food', 'r-anjuna-brunch', 900],
  [4, '16:30', 105, 'Sunset at Chapora Fort', 'sunset', 'p-chapora-fort', 0],
  [5, '09:00', 120, 'Slow morning on Sinquerim Beach', 'beach', 'p-sinquerim', 0],
  [5, '11:30', 90, 'Ayurvedic massage', 'activity', 'p-goa-spa', 1800],
  [5, '13:30', 75, 'Lunch at Sinquerim Beach Shack', 'food', 'r-sinquerim-shack', 1000],
  [5, '15:30', 90, 'Souvenir shopping', 'shopping', 'p-panjim-market', 2000],
  [5, '18:00', 60, 'Transfer to airport', 'transport', 'p-goi', 700],
]

const placeById = new Map(goaPlaces.map((p) => [p.id, p]))
export const goaItems: ItineraryItem[] = (() => {
  const counters: Record<number, number> = {}
  const last: Record<number, Place | undefined> = {}
  return plan.map(([day, time, dur, title, category, placeId, cost]) => {
    const position = (counters[day] = (counters[day] ?? -1) + 1)
    const p = placeById.get(placeId)!
    const prev = last[day]
    const km = prev ? Math.round(haversineKm(prev.location, p.location) * 10) / 10 : undefined
    last[day] = p
    return {
      id: `item-d${day}-${position + 1}`, tripId: DEMO_TRIP_ID, dayId: `day-${day}`, position, startTime: time, durationMin: dur, title,
      description: p.description, category, placeId, estimatedCost: cost ? inr(cost) : undefined, distanceFromPrevKm: km,
      travelTimeFromPrevMin: km === undefined ? undefined : estimateTravelMinutes(km), image: p.images[0], status: 'upcoming', source: 'template', ...ts,
    } satisfies ItineraryItem
  })
})()

export const goaChecklist: ChecklistItem[] = [
  ['Flight booked', 'flight_booked'], ['Hotel booked', 'hotel_booked'], ['Activities booked', 'activities_booked'],
  ['Photo ID for the flight (Aadhaar or passport)'], ['Driving licence for a scooter'], ['Travel insurance'], ['Cash and UPI'], ['Packing list'],
].map(([label, autoRule], i) => ({
  id: `chk-goa-${i + 1}`, tripId: DEMO_TRIP_ID, label: label as string, type: autoRule ? 'auto' : 'custom', autoRule: autoRule as ChecklistItem['autoRule'], done: false,
}))
