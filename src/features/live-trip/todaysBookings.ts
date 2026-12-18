import { dateInTimezone } from '@/lib/dates'
import { isRealBooking } from '@/features/bookings/own'
import type { Booking } from '@/types'

const WALL_CLOCK = new Set<Booking['type']>(['flight', 'train', 'bus'])

/** The local day a booking starts on: flights, trains and buses carry their own offset, so read it from the string. */
const startDay = (b: Booking, tz: string) => (WALL_CLOCK.has(b.type) ? b.startAt.slice(0, 10) : dateInTimezone(new Date(b.startAt), tz))

/**
 * Bookings the traveller really has for `today` (their own or a real provider's, never demo saves): anything starting
 * today, and a stay that covers tonight. Ordered by start, stays last.
 */
export function todaysBookings(bookings: Booking[], today: string, tz: string): Booking[] {
  return bookings
    .filter(isRealBooking)
    .filter((b) => {
      const d = b.details as { checkIn?: string; checkOut?: string }
      if (b.type === 'hotel' && d.checkIn && d.checkOut) return d.checkIn <= today && today < d.checkOut
      return startDay(b, tz) === today
    })
    .sort((a, b) => (a.type === 'hotel' ? 1 : 0) - (b.type === 'hotel' ? 1 : 0) || a.startAt.localeCompare(b.startAt))
}
