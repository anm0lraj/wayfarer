import { haversineKm } from '@/lib/geo'
import type { GeocodingService } from '@/services/geocoding/types'
import type { Destination, NewDayInput, NewItemInput } from '@/types'

/** How far from the city centre a found place may be (day trips included). */
export const MAX_KM_FROM_CITY = 60

/** Stops that are not a named place: nothing to look up. */
const NOT_A_PLACE = new Set(['free_time', 'transport', 'lodging'])
const GENERIC_MEAL = /^(breakfast|brunch|lunch|dinner|snacks?|coffee|tea|drinks)$/i
export const needsCheck = (i: NewItemInput) => !i.placeId && !i.customLocation && !NOT_A_PLACE.has(i.category) && !GENERIC_MEAL.test(i.title.trim())

/** Where a title names an activity at a place ("Sunset at Hemakuta Hill", "Coracle ride on the Tungabhadra"), the place part. */
const AT_PLACE = /\b(?:at|on|near|through|around|along|to|from|inside|across)\s+(?:the\s+)?(.{3,})$/i
const LEADING_VERB = /^(?:visit|explore|see|tour|discover|walk|hike|climb|trek)\s+(?:to\s+|the\s+)?(.{3,})$/i
const MEAL_START = /^(breakfast|brunch|lunch|dinner)\b/i

/** What to look up for a stop, most specific first: the whole title, then the place inside it. */
export function placeQueries(title: string): string[] {
  const t = title.trim()
  const part = AT_PLACE.exec(t)?.[1] ?? LEADING_VERB.exec(t)?.[1]
  return part && part.toLowerCase() !== t.toLowerCase() ? [t, part.trim()] : [t]
}

/**
 * For a city outside the guide the assistant names places itself, so each one is looked up on the map before the
 * traveller sees it: found near the city, it gets that pin (and later an automatic photo); not found, it is left out,
 * so an invented place never reaches a plan. A title that describes an activity is tried again by its place part
 * ("Sunset at Hemakuta Hill" → "Hemakuta Hill"); a meal at a restaurant the map doesn't know stays as the plain meal
 * ("Lunch"), unpinned, so the day keeps its shape. Lookups go one at a time through the geocoder's own queue (the
 * public server allows one a second). `onProgress` reports "checked n of m".
 */
export async function checkDraftPlaces(
  days: NewDayInput[], city: Destination, geocoding: GeocodingService,
  opts: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<{ days: NewDayInput[]; dropped: string[] }> {
  const total = days.reduce((n, d) => n + d.items.filter(needsCheck).length, 0)
  const dropped: string[] = []
  let done = 0
  const lookup = async (q: string) => {
    const query = q.toLowerCase().includes(city.name.toLowerCase()) ? q : `${q}, ${city.name}`
    const results = await geocoding.search(query, city.location, opts.signal).catch((e: unknown) => {
      if (e instanceof DOMException && e.name === 'AbortError') throw e
      return []
    })
    return results.find((r) => haversineKm(r.point, city.location) <= MAX_KM_FROM_CITY)
  }
  const out: NewDayInput[] = []
  for (const d of days) {
    const items: NewItemInput[] = []
    for (const item of d.items) {
      if (!needsCheck(item)) { items.push(item); continue }
      let found: { name: string; hit: NonNullable<Awaited<ReturnType<typeof lookup>>> } | undefined
      for (const q of placeQueries(item.title)) {
        const hit = await lookup(q)
        if (hit) { found = { name: q, hit }; break }
      }
      opts.onProgress?.(++done, total)
      const meal = MEAL_START.exec(item.title.trim())?.[1]
      if (found) items.push({ ...item, customLocation: { name: found.name, address: found.hit.address, point: found.hit.point } })
      else if (meal && item.category === 'food') items.push({ ...item, title: meal[0]!.toUpperCase() + meal.slice(1).toLowerCase() })
      else dropped.push(item.title)
    }
    out.push({ ...d, items })
  }
  return { days: out, dropped }
}
