import { DEMO_USER_ID } from './actor'
import {
  DEMO_TRIP_ID, goa, goaChecklist, goaDays, goaFlights, goaHotels, goaItems, goaPlaces, goaTrip,
} from '@/mocks/fixtures/goa'
import { indiaDestinations, indiaPlaces } from '@/mocks/fixtures/india'
import {
  buildPublicTrips, demoNotifications, demoUser, pastChecklist, pastDays, pastItems, pastMemories, pastStories, pastTrip, PAST_TRIP_ID,
} from '@/mocks/fixtures/others'
import {
  aiConversationSchema, bookingSchema, checklistItemSchema, destinationSchema, flightSchema, hotelSchema, itineraryDaySchema,
  itineraryItemSchema, memorySchema, notificationSchema, placeSchema, publicTripSchema, storySchema, tripSchema, userSchema,
} from '@/types'


/** All demo data, validated against the Zod schemas so bad fixtures fail loudly. */
export function buildSeed() {
  const places = [...goaPlaces, ...indiaPlaces].map((p) => placeSchema.parse(p))
  const ownerLink = (tripId: string) => ({
    id: `collab-${tripId}-owner`, tripId, userId: DEMO_USER_ID, role: 'owner' as const, status: 'accepted' as const, invitedBy: DEMO_USER_ID, invitedAt: goaTrip.createdAt,
  })
  return {
    users: [userSchema.parse(demoUser)],
    destinations: [goa, ...indiaDestinations].map((d) => destinationSchema.parse(d)),
    places,
    hotels: goaHotels.map((h) => hotelSchema.parse(h)),
    flights: goaFlights.map((f) => flightSchema.parse(f)),
    trips: [tripSchema.parse(goaTrip), tripSchema.parse(pastTrip)],
    days: [...goaDays, ...pastDays].map((d) => itineraryDaySchema.parse(d)),
    items: [...goaItems, ...pastItems].map((i) => itineraryItemSchema.parse(i)),
    checklist: [...goaChecklist, ...pastChecklist].map((c) => checklistItemSchema.parse(c)),
    bookings: [] as ReturnType<typeof bookingSchema.parse>[], // none: the demo journey adds a hotel and flight itself
    memories: pastMemories.map((m) => memorySchema.parse(m)),
    stories: pastStories.map((st) => storySchema.parse(st)),
    publicTrips: buildPublicTrips(places).map((p) => publicTripSchema.parse(p)),
    notifications: demoNotifications.map((n) => notificationSchema.parse(n)),
    collaborators: [ownerLink(DEMO_TRIP_ID), ownerLink(PAST_TRIP_ID)],
    aiConversations: [aiConversationSchema.parse({ id: 'conv-goa', userId: DEMO_USER_ID, tripId: DEMO_TRIP_ID, title: 'Goa trip ideas', createdAt: goaTrip.createdAt })],
  }
}

