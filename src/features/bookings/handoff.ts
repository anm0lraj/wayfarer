import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { env } from '@/config/env'
import { BOOKING_PARTNERS, withAffiliate, type HandoffQuery } from '@/data/bookingPartners'
import type { Booking, TransitService } from '@/types'

export interface HandoffOption {
  id: string
  name: string
  url: string
  /** The search arrives filled in; otherwise the partner's home page opens and the traveller types the details. */
  prefilled: boolean
  /** An affiliate id is set for this partner, so we may earn a commission. */
  affiliate: boolean
}

/** The partners for this kind of booking, each with the address to open. */
export function handoffOptions(q: HandoffQuery, templates: Record<string, string> = env.partnerLinks): HandoffOption[] {
  return BOOKING_PARTNERS.filter((p) => p.kinds.includes(q.kind)).map((p) => {
    const link = p.link?.(q)
    return { id: p.id, name: p.name, url: withAffiliate(link ?? p.home, templates[p.id]), prefilled: !!link, affiliate: !!templates[p.id] }
  })
}

/** 2026-12-28 → "Mon, 28 Dec 2026" (a calendar date, so no timezone). */
const formatDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
const people = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const stop = (s: { code: string; city: string; name?: string }) => `${s.name ?? s.city} (${s.code})`

/** What to type on a site that isn't filled in, and what to check on one that is. */
export function handoffDetails(q: HandoffQuery): Array<{ label: string; value: string }> {
  switch (q.kind) {
    case 'hotel':
      return [{ label: 'Where', value: q.place }, { label: 'Check-in', value: formatDate(q.checkIn) }, { label: 'Check-out', value: formatDate(q.checkOut) }, { label: 'Guests', value: people(q.guests, 'adult') }]
    case 'flight':
    case 'bus':
      return [{ label: 'From', value: q.kind === 'bus' ? q.from.city : stop(q.from) }, { label: 'To', value: q.kind === 'bus' ? q.to.city : stop(q.to) }, { label: 'Date', value: formatDate(q.date) }, { label: 'Travellers', value: people(q.travellers, 'adult') }]
    case 'train':
      return [
        ...(q.train ? [{ label: 'Train', value: q.train }] : []),
        { label: 'From', value: stop(q.from) }, { label: 'To', value: stop(q.to) }, { label: 'Date', value: formatDate(q.date) }, { label: 'Travellers', value: people(q.travellers, 'adult') },
      ]
    case 'activity':
      return [...(q.what ? [{ label: 'What', value: q.what }] : []), { label: 'City', value: q.city }]
  }
}

/** A train or bus result → its search. */
export function transitHandoff(s: TransitService, travellers: number): HandoffQuery {
  const date = s.departAt.slice(0, 10)
  return s.mode === 'train'
    ? { kind: 'train', from: s.from, to: s.to, date, travellers, train: `${s.number} ${s.name}` }
    : { kind: 'bus', from: s.from, to: s.to, date, travellers }
}

type Place = { code: string; city: string; name?: string }
const isPlace = (v: unknown): v is Place => !!v && typeof (v as Place).code === 'string' && typeof (v as Place).city === 'string'

/**
 * A saved item → the search that would find it for real. `place` is the trip's destination ("Goa"), used for stays
 * and activities (the demo hotels are fictional, so we search the area, never the name). Undefined when we don't know
 * enough to search (a local transfer, an own booking).
 */
export function bookingHandoff(b: Booking, place: string, fallbackTravellers: number): HandoffQuery | undefined {
  if (b.mode !== 'demo') return undefined
  const d = b.details as Record<string, unknown>
  const travellers = typeof d.travellers === 'number' ? d.travellers : fallbackTravellers
  // flights, trains and buses carry the stop's own offset: the date is the string's own
  const wallDate = b.startAt.slice(0, 10)
  switch (b.type) {
    case 'hotel':
      return typeof d.checkIn === 'string' && typeof d.checkOut === 'string'
        ? { kind: 'hotel', place, checkIn: d.checkIn, checkOut: d.checkOut, guests: typeof d.guests === 'number' ? d.guests : fallbackTravellers }
        : undefined
    case 'flight':
      return isPlace(d.from) && isPlace(d.to) ? { kind: 'flight', from: d.from, to: d.to, date: wallDate, travellers } : undefined
    case 'train':
      return isPlace(d.from) && isPlace(d.to) ? { kind: 'train', from: d.from, to: d.to, date: wallDate, travellers, train: typeof d.number === 'string' ? `${d.number} ${String(d.operator ?? '')}`.trim() : undefined } : undefined
    case 'bus':
      return isPlace(d.from) && isPlace(d.to) ? { kind: 'bus', from: d.from, to: d.to, date: wallDate, travellers } : undefined
    case 'activity':
      return { kind: 'activity', city: place, what: b.title }
    default:
      return undefined
  }
}

/** A partner the traveller opened for an item, remembered on this device only, so the app can ask "Did you book it?". */
export interface OpenedHandoff {
  tripId: string
  partner: string
  title: string
  type: Booking['type']
  date?: string
  /** The saved item it was opened from, if any (then "Add details" marks that item as booked). */
  bookingId?: string
  at: string
}

interface HandoffState {
  opened: Record<string, OpenedHandoff>
  remember: (h: OpenedHandoff) => void
  forget: (tripId: string) => void
}

export const useHandoffs = create<HandoffState>()(
  persist(
    (set) => ({
      opened: {},
      remember: (h) => set((s) => ({ opened: { ...s.opened, [h.tripId]: h } })),
      forget: (tripId) => set((s) => { const { [tripId]: _, ...rest } = s.opened; void _; return { opened: rest } }),
    }),
    { name: 'wayfarer-handoffs' },
  ),
)

/** Where "Add booking details" goes: mark the saved item, or add a new booking with what we know. */
export function addDetailsPath(h: OpenedHandoff): string {
  const base = `/trips/${h.tripId}/bookings`
  // Stays are searched by area (the demo hotels are fictional), so the traveller types the real hotel's name.
  const p = new URLSearchParams(h.bookingId ? { booked: h.bookingId } : { add: '1', kind: h.type })
  if (!h.bookingId && h.type !== 'hotel') p.set('title', h.title)
  p.set('with', h.partner)
  if (!h.bookingId && h.date) p.set('date', h.date)
  return `${base}?${p}`
}
