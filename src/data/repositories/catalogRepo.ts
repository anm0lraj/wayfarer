import { db } from '../db'
import { isCustomDestinationId, type Destination, type Flight, type Hotel, type Place, type PlaceKind } from '@/types'

/** Read-only reference data (destinations, places, hotels, flights). Seeded locally; refreshed from the API later. */
export const catalogRepo = {
  listDestinations: (): Promise<Destination[]> => db.destinations.toArray(),
  /** A guide destination, or a city from outside the guide that a trip or published page on this device names. */
  async getDestination(id: string): Promise<Destination | undefined> {
    if (!isCustomDestinationId(id)) return db.destinations.get(id)
    const own = await db.trips.filter((t) => !!t.customDestinations?.some((c) => c.id === id)).first()
    const custom = own?.customDestinations?.find((c) => c.id === id)
      ?? (await db.publicTrips.filter((t) => !!t.customDestinations?.some((c) => c.id === id)).first())?.customDestinations?.find((c) => c.id === id)
    return custom ? (await import('@/lib/customDestinations')).customToDestination(custom) : undefined
  },

  async listPlaces(destinationId: string, kind?: PlaceKind): Promise<Place[]> {
    const all = await db.places.where('destinationId').equals(destinationId).toArray()
    return kind ? all.filter((p) => p.kind === kind) : all
  },
  getPlace: (id: string): Promise<Place | undefined> => db.places.get(id),
  async getPlaces(ids: string[]): Promise<Place[]> {
    return (await db.places.bulkGet(ids)).filter((p): p is Place => !!p)
  },

  listHotels: (destinationId: string): Promise<Hotel[]> => db.hotels.where('destinationId').equals(destinationId).toArray(),
  getHotel: (id: string): Promise<Hotel | undefined> => db.hotels.get(id),
  listFlights: (): Promise<Flight[]> => db.flights.toArray(),
  getFlight: (id: string): Promise<Flight | undefined> => db.flights.get(id),
}
