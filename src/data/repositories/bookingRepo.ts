import { db } from '../db'
import { del, newId, nowIso, put, requireTripAccess } from './shared'
import { bookingSchema } from '@/types'
import type { Booking } from '@/types'

export type NewBookingInput = Pick<Booking, 'tripId' | 'type' | 'provider' | 'title' | 'price' | 'startAt'> &
  Partial<Pick<Booking, 'refId' | 'endAt' | 'details'>>

/** What the traveller tells us about a booking they made elsewhere. */
export type OwnBookingDetails = Pick<Booking, 'bookedWith' | 'confirmationNumber' | 'pricePaid' | 'bookingNote'> & { status: 'confirmed' | 'pending' }

/** A booking made elsewhere, added without a search. */
export type NewOwnBookingInput = Pick<Booking, 'tripId' | 'type' | 'title' | 'startAt'> & Partial<Pick<Booking, 'endAt' | 'details'>> & OwnBookingDetails

const blank = (v?: string) => (v?.trim() ? v.trim() : undefined)
const tidy = (d: OwnBookingDetails) => ({
  status: d.status, bookedWith: blank(d.bookedWith), confirmationNumber: blank(d.confirmationNumber), bookingNote: blank(d.bookingNote),
  pricePaid: d.pricePaid && d.pricePaid.amount > 0 ? d.pricePaid : undefined,
})

export const bookingRepo = {
  async list(tripId: string): Promise<Booking[]> {
    await requireTripAccess(tripId, 'view')
    return (await db.bookings.where('tripId').equals(tripId).toArray()).sort((a, b) => a.startAt.localeCompare(b.startAt))
  },

  /**
   * Saves a booking to the trip. Always `status: 'saved'`, `mode: 'demo'` — no real booking API is connected,
   * so nothing here may claim a confirmation. A live provider adapter will add its own path later.
   */
  async saveDemo(input: NewBookingInput): Promise<Booking> {
    await requireTripAccess(input.tripId, 'edit')
    const now = nowIso()
    const booking = bookingSchema.parse({ ...input, id: newId('bk'), status: 'saved', mode: 'demo', details: input.details ?? {}, createdAt: now, updatedAt: now })
    await put('bookings', db.bookings, booking)
    return booking
  },

  /**
   * The traveller booked a saved item themselves (on another site) and says so: it becomes `own`, with their details.
   * Also edits an own booking's details. Never applies to a `live` booking, which belongs to its provider.
   */
  async markBooked(id: string, details: OwnBookingDetails): Promise<Booking> {
    const current = await db.bookings.get(id)
    if (!current) throw new Error('That booking is no longer on this trip')
    await requireTripAccess(current.tripId, 'edit')
    if (current.mode === 'live') throw new Error('This booking is managed by its provider')
    const next = bookingSchema.parse({ ...current, ...tidy(details), mode: 'own', updatedAt: nowIso() })
    await put('bookings', db.bookings, next)
    return next
  },

  /** Back to a plain saved item ("not booked after all"): the traveller's details are dropped. Only for items that came from a search. */
  async unmarkBooked(id: string): Promise<Booking> {
    const current = await db.bookings.get(id)
    if (!current) throw new Error('That booking is no longer on this trip')
    await requireTripAccess(current.tripId, 'edit')
    if (current.mode !== 'own') return current
    const { bookedWith: _w, confirmationNumber: _c, pricePaid: _p, bookingNote: _n, ...rest } = current
    const next = bookingSchema.parse({ ...rest, mode: 'demo', status: 'saved', updatedAt: nowIso() })
    await put('bookings', db.bookings, next)
    return next
  },

  /** A booking the traveller made anywhere, added by hand (no search, no sample price). */
  async addOwn(input: NewOwnBookingInput): Promise<Booking> {
    await requireTripAccess(input.tripId, 'edit')
    const now = nowIso()
    const { status, bookedWith, confirmationNumber, pricePaid, bookingNote, ...rest } = input
    const extra = tidy({ status, bookedWith, confirmationNumber, pricePaid, bookingNote })
    const booking = bookingSchema.parse({
      ...rest, ...extra, id: newId('bk'), mode: 'own', provider: extra.bookedWith ?? 'Booked by you',
      price: extra.pricePaid ?? { amount: 0, currency: 'INR' }, details: input.details ?? {}, createdAt: now, updatedAt: now,
    })
    await put('bookings', db.bookings, booking)
    return booking
  },

  /** Puts a removed booking back exactly as it was (Undo), own details included. */
  async restore(booking: Booking): Promise<Booking> {
    await requireTripAccess(booking.tripId, 'edit')
    const back = bookingSchema.parse({ ...booking, updatedAt: nowIso() })
    await put('bookings', db.bookings, back)
    return back
  },

  async remove(id: string): Promise<void> {
    const b = await db.bookings.get(id)
    if (!b) return
    await requireTripAccess(b.tripId, 'edit')
    await del('bookings', db.bookings, id)
  },
}
