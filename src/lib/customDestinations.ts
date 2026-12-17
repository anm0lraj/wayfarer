import { placeholderImage } from '@/lib/placeholder'
import { CUSTOM_DESTINATION_PREFIX, isCustomDestinationId, type CustomDestination, type Destination, type GeoPoint } from '@/types'

/**
 * Cities outside the built-in guide. A trip keeps them in `trip.customDestinations`; these helpers let every screen treat
 * them like guide destinations, without the guide's extras (overview, tips, best time), which screens leave out when empty.
 */

const slug = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'place'

/**
 * The same city found twice gets the same id (name plus its position to about 1 km), so a photo or a lookup made for it
 * once is reused.
 */
export function customDestinationId(name: string, point: GeoPoint): string {
  const pos = `${Math.round(point.lat * 100)}_${Math.round(point.lng * 100)}`
  let h = 0
  for (const c of pos) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return `${CUSTOM_DESTINATION_PREFIX}${slug(name)}-${h.toString(36)}`
}

/** A timezone name the browser understands, or undefined. */
export function validTimezone(tz: string | undefined): string | undefined {
  if (!tz) return undefined
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz })
    return tz
  } catch {
    return undefined
  }
}

/**
 * When the timezone lookup can't be reached: India is one zone; elsewhere the hour band of the longitude (rough, so the
 * live lookup is always tried first).
 */
export function fallbackTimezone(country: string, point: GeoPoint): string {
  if (/^(india|bharat)$/i.test(country.trim())) return 'Asia/Kolkata'
  const hours = Math.max(-12, Math.min(14, Math.round(point.lng / 15)))
  return hours === 0 ? 'UTC' : `Etc/GMT${hours > 0 ? '-' : '+'}${Math.abs(hours)}` // Etc/GMT signs are inverted
}

/** A rough daily spend per person for budget suggestions, in rupees, where the guide has no figure. */
export const CUSTOM_DAILY_BUDGET_INR = 4000
const EPOCH = '2026-01-01T00:00:00.000Z'

/** The city as a `Destination`: its found photo when there is one, else an illustration drawn from its name. */
export function customToDestination(c: CustomDestination): Destination {
  return {
    id: c.id, name: c.name, country: c.country, region: c.region, location: c.location, timezone: c.timezone, currency: 'INR',
    heroImage: c.autoPhoto?.photo?.url ?? customIllustration(c),
    overview: '', bestTimeToVisit: '', estimatedDailyBudget: { amount: CUSTOM_DAILY_BUDGET_INR, currency: 'INR' }, tags: [], travelTips: [],
    createdAt: EPOCH, updatedAt: EPOCH,
  }
}

/** The illustration a custom city shows until (or unless) a photo is found. */
export const customIllustration = (c: Pick<CustomDestination, 'id'>) => placeholderImage(c.id, '', [16, 9]) // the id holds the name, which picks the scene

/** The trip's destinations in order, guide ones from `catalogue` and the others from the trip's own list. */
export function resolveDestinations(ids: string[], catalogue: Destination[] | undefined, customs: CustomDestination[] | undefined): Destination[] {
  return ids.flatMap((id) => {
    if (isCustomDestinationId(id)) {
      const c = customs?.find((x) => x.id === id)
      return c ? [customToDestination(c)] : []
    }
    const d = catalogue?.find((x) => x.id === id)
    return d ? [d] : []
  })
}
