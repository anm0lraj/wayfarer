import type { Booking, Money } from '@/types'

/** What a booking costs the trip: what the traveller paid when they told us, else the saved (sample) price. */
export const bookingCost = (b: Booking): Money => b.pricePaid ?? b.price

/** Booked for real, by the traveller elsewhere (`own`) or by a real provider (`live`). */
export const isRealBooking = (b: Booking) => b.mode !== 'demo' && b.status !== 'cancelled'

/** The kinds a traveller can add by hand, in the order the form lists them. */
export const OWN_KINDS: Array<{ value: Booking['type']; label: string }> = [
  { value: 'flight', label: 'Flight' },
  { value: 'train', label: 'Train' },
  { value: 'bus', label: 'Bus' },
  { value: 'hotel', label: 'Stay' },
  { value: 'activity', label: 'Activity or tour' },
  { value: 'transport', label: 'Transfer or ride' },
]

/** "PNR" for transport tickets, "Confirmation number" for the rest. */
export const referenceLabel = (type: Booking['type']) =>
  type === 'flight' || type === 'train' || type === 'bus' ? 'PNR or booking reference' : 'Confirmation number'

/** Placeholder for the free-text details line, by kind. */
export const notePlaceholder: Record<Booking['type'], string> = {
  flight: 'Seat 14C, Terminal 1',
  train: 'Coach B2, berth 34 (lower)',
  bus: 'Seat 7, boards at Paltan Bazaar',
  hotel: 'Deluxe room, check-in from 14:00',
  activity: 'Meet at the jetty at 09:30',
  transport: 'Driver Ramesh, pickup at the hotel',
}
