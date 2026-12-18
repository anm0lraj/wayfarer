import { nearestAirport } from '@/data/airports'
import { transitCity } from '@/data/transitCities'
import type { Trip } from '@/types'

export type FlightLeg = 'outbound' | 'return'

/** Home airport for the demo traveller (Delhi when the trip itself is near Mumbai). Only Mumbai ⇄ Goa has demo flights. */
const HOME = 'BOM'
const OTHER_HOME = 'DEL'

/** Sensible first search: from home to the airport nearest the trip's first stop (a guide destination or a town outside
 * the guide); outbound arrives by day 1, return leaves on the last day. */
export function flightDefaults(trip: Pick<Trip, 'destinationIds' | 'startDate' | 'endDate' | 'customDestinations'>, leg: FlightLeg) {
  const first = trip.destinationIds[0]
  const point = transitCity(first)?.centre ?? trip.customDestinations?.find((d) => d.id === first)?.location
  const away = point ? nearestAirport(point).code : 'GOI'
  const home = away === HOME ? OTHER_HOME : HOME
  return leg === 'outbound' ? { from: home, to: away, date: trip.startDate } : { from: away, to: home, date: trip.endDate }
}

/** Wall-clock parts straight from the ISO string, which carries the stop's own offset (airport, station or bus stand) — so no timezone maths. */
export const wall = (iso: string) => ({ date: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)), time: iso.slice(11, 16) })
export const duration = (min: number) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`
