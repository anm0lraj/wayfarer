import { img } from '@/lib/photos'
import type { Destination, PublicTrip, Trip } from '@/types'

/** Realistic, typed sample records for the library's domain-card examples (the demo Goa trip and friends). */

const stamp = { createdAt: '2026-08-01T10:00:00.000Z', updatedAt: '2026-08-01T10:00:00.000Z' }

export const demoTrip: Trip = {
  id: 'ds-trip-goa',
  ownerId: 'ds-user',
  title: '5 Days in Goa',
  destinationIds: ['goa'],
  startDate: '2026-10-12',
  endDate: '2026-10-17',
  timezone: 'Asia/Kolkata',
  travellers: { group: 'couple', count: 2 },
  budget: { tier: 'comfort', total: { amount: 60000, currency: 'INR' } },
  interests: ['food', 'beaches', 'photography'],
  planningStyle: 'hybrid',
  state: 'planning',
  coverImage: img('goa-cover'),
  visibility: 'private',
  offlineAvailable: false,
  ...stamp,
}

export const demoGoaTrip: Trip = { ...demoTrip, id: 'ds-trip-jaipur', title: 'Jaipur Long Weekend', destinationIds: ['jaipur'], startDate: '2026-11-20', endDate: '2026-11-23', coverImage: img('jaipur-cover'), timezone: 'Asia/Kolkata', state: 'ready' }

export const demoDestination: Destination = {
  id: 'goa',
  name: 'Goa',
  country: 'India',
  region: 'Konkan coast',
  location: { lat: 15.2993, lng: 74.124 },
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  heroImage: img('goa'),
  overview: 'Beaches, Portuguese-era churches and seafood.',
  bestTimeToVisit: 'October to March',
  estimatedDailyBudget: { amount: 4500, currency: 'INR' },
  tags: ['beaches', 'food'],
  travelTips: [],
  ...stamp,
}

export const demoPublicTrip: PublicTrip = {
  id: 'ds-pub-kerala',
  slug: '7-days-in-kerala-ds01',
  ownerId: 'ds-other',
  ownerName: 'Anjali',
  visibility: 'public',
  title: '7 Days in Kerala — Food & Hills',
  description: 'Kochi to Varkala by way of the tea hills, eating all the way.',
  coverImage: img('pub-kerala'),
  destinationIds: ['kochi'],
  durationDays: 7,
  budgetRange: [{ amount: 45000, currency: 'INR' }, { amount: 60000, currency: 'INR' }],
  travelStyle: 'Food & culture',
  tips: [],
  snapshot: { days: [], items: [], places: [], memories: [] },
  likeCount: 214,
  saveCount: 1280,
  publishedAt: '2026-06-01T10:00:00.000Z',
}
