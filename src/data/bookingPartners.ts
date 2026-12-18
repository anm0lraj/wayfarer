/**
 * Sites the traveller can book on (docs/BOOKING_PLAN.md Part 1). The app never books or takes payment: it opens the
 * partner's own search with what a search needs (places, dates, number of travellers), never names, emails or trip ids.
 *
 * Every `link` format was tried by hand on the real site (Dec 2026). A partner without `link` takes no search in its
 * address (Agoda ignores one, IRCTC has none, District picks the city from the visitor's location), so it opens its
 * home page and the sheet shows what to type. Affiliate ids are added on top by `withAffiliate` (`VITE_PARTNER_LINKS`).
 */
export type HandoffKind = 'hotel' | 'flight' | 'train' | 'bus' | 'activity'

export interface HandoffStop { code: string; city: string; name?: string }

export type HandoffQuery =
  | { kind: 'hotel'; place: string; checkIn: string; checkOut: string; guests: number }
  | { kind: 'flight'; from: HandoffStop; to: HandoffStop; date: string; travellers: number }
  | { kind: 'train'; from: HandoffStop; to: HandoffStop; date: string; travellers: number; train?: string }
  | { kind: 'bus'; from: HandoffStop; to: HandoffStop; date: string; travellers: number }
  | { kind: 'activity'; city: string; what?: string }

export interface BookingPartner {
  id: string
  name: string
  kinds: HandoffKind[]
  /** Opened when there is no search link for this query. */
  home: string
  link?: (q: HandoffQuery) => string | undefined
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const parts = (iso: string) => ({ y: iso.slice(0, 4), m: iso.slice(5, 7), d: iso.slice(8, 10) })
/** 2026-12-28 → 28122026 (ixigo) */
const ddmmyyyy = (iso: string) => { const { y, m, d } = parts(iso); return `${d}${m}${y}` }
/** 2026-12-28 → 28/12/2026 (MakeMyTrip) */
const slashed = (iso: string) => { const { y, m, d } = parts(iso); return `${d}/${m}/${y}` }
/** 2026-12-28 → 28-Dec-2026 (redBus) */
const dashedMonth = (iso: string) => { const { y, m, d } = parts(iso); return `${d}-${MONTHS[Number(m) - 1]}-${y}` }

/** City words as these sites spell them in their addresses ("mumbai-to-goa", "activities-goa"). */
export const citySlug = (city: string) => city.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** redBus uses the older English names for a few cities. */
const REDBUS_NAMES: Record<string, string> = { bengaluru: 'bangalore', mysuru: 'mysore', puducherry: 'pondicherry', tiruchirappalli: 'trichy' }
const redbusCity = (city: string) => { const s = citySlug(city); return REDBUS_NAMES[s] ?? s }

export const BOOKING_PARTNERS: BookingPartner[] = [
  {
    id: 'booking', name: 'Booking.com', kinds: ['hotel'], home: 'https://www.booking.com/',
    link: (q) => q.kind === 'hotel'
      ? `https://www.booking.com/searchresults.html?${new URLSearchParams({ ss: q.place, checkin: q.checkIn, checkout: q.checkOut, group_adults: String(q.guests), no_rooms: '1', group_children: '0' })}`
      : undefined,
  },
  { id: 'agoda', name: 'Agoda', kinds: ['hotel'], home: 'https://www.agoda.com/' },
  {
    id: 'makemytrip', name: 'MakeMyTrip', kinds: ['flight'], home: 'https://www.makemytrip.com/flights/',
    link: (q) => q.kind === 'flight'
      ? `https://www.makemytrip.com/flight/search?itinerary=${q.from.code}-${q.to.code}-${slashed(q.date)}&tripType=O&paxType=A-${q.travellers}_C-0_I-0&intl=false&cabinClass=E`
      : undefined,
  },
  {
    id: 'ixigo', name: 'ixigo', kinds: ['flight', 'train'], home: 'https://www.ixigo.com/',
    link: (q) => {
      if (q.kind === 'flight') return `https://www.ixigo.com/search/result/flight?${new URLSearchParams({ from: q.from.code, to: q.to.code, date: ddmmyyyy(q.date), adults: String(q.travellers), children: '0', infants: '0', class: 'e' })}`
      if (q.kind === 'train') return `https://www.ixigo.com/search/result/train/${encodeURIComponent(q.from.code)}/${encodeURIComponent(q.to.code)}/${ddmmyyyy(q.date)}//1/0/0/0/ALL`
      return undefined
    },
  },
  { id: 'irctc', name: 'IRCTC', kinds: ['train'], home: 'https://www.irctc.co.in/nget/train-search' },
  {
    id: 'redbus', name: 'redBus', kinds: ['bus'], home: 'https://www.redbus.in/',
    link: (q) => q.kind === 'bus' ? `https://www.redbus.in/bus-tickets/${redbusCity(q.from.city)}-to-${redbusCity(q.to.city)}?doj=${dashedMonth(q.date)}` : undefined,
  },
  {
    id: 'bookmyshow', name: 'BookMyShow', kinds: ['activity'], home: 'https://in.bookmyshow.com/',
    link: (q) => q.kind === 'activity' ? `https://in.bookmyshow.com/explore/activities-${citySlug(q.city)}` : undefined,
  },
  { id: 'district', name: 'District', kinds: ['activity'], home: 'https://www.district.in/activities/' },
]

/**
 * Wraps a partner address in the affiliate template from `VITE_PARTNER_LINKS`, if one is set for that partner:
 * `{url}` is the address as is (e.g. `{url}&aid=123`), `{encodedUrl}` the encoded address for a network's redirect
 * (e.g. `https://linksredirect.com/?cid=1&url={encodedUrl}`).
 */
export function withAffiliate(url: string, template?: string): string {
  if (!template) return url
  return template.replace('{encodedUrl}', encodeURIComponent(url)).replace('{url}', url)
}
