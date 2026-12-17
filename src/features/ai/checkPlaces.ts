import { haversineKm } from '@/lib/geo'
import type { GeocodingService } from '@/services/geocoding/types'
import type { Destination, NewDayInput, NewItemInput } from '@/types'

/** How far from the city centre a found place may be (day trips included). */
export const MAX_KM_FROM_CITY = 60

/** Stops that are not a named place: nothing to look up. */
const NOT_A_PLACE = new Set(['free_time', 'transport', 'lodging'])
const GENERIC_MEAL = /^(breakfast|brunch|lunch|dinner|snacks?|coffee|tea|drinks)$/i
export const needsCheck = (i: NewItemInput) => !i.placeId && !i.customLocation && !NOT_A_PLACE.has(i.category) && !GENERIC_MEAL.test(i.title.trim())

/**
 * For a city outside the guide the assistant names places itself, so each one is looked up on the map before the
 * traveller sees it: found near the city, it gets that pin (and later an automatic photo); not found, it is left out,
 * so an invented place never reaches a plan. Lookups go one at a time through the geocoder's own queue (the public
 * server allows one a second). `onProgress` reports "checked n of m".
 */
export async function checkDraftPlaces(
  days: NewDayInput[], city: Destination, geocoding: GeocodingService,
  opts: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<{ days: NewDayInput[]; dropped: string[] }> {
  const total = days.reduce((n, d) => n + d.items.filter(needsCheck).length, 0)
  const dropped: string[] = []
  let done = 0
  const out: NewDayInput[] = []
  for (const d of days) {
    const items: NewItemInput[] = []
    for (const item of d.items) {
      if (!needsCheck(item)) { items.push(item); continue }
      const results = await geocoding.search(`${item.title}, ${city.name}`, city.location, opts.signal).catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') throw e
        return []
      })
      opts.onProgress?.(++done, total)
      const hit = results.find((r) => haversineKm(r.point, city.location) <= MAX_KM_FROM_CITY)
      if (hit) items.push({ ...item, customLocation: { name: item.title, address: hit.address, point: hit.point } })
      else dropped.push(item.title)
    }
    out.push({ ...d, items })
  }
  return { days: out, dropped }
}
