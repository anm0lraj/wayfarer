import type { NewDayInput } from '@/types'

/** Activities that may sensibly happen more than once in a trip: rest, travel, the hotel, and meals with no named place. */
const REPEATABLE = new Set(['free_time', 'transport', 'lodging'])
const GENERIC_MEAL = /^(breakfast|brunch|lunch|dinner|snacks?|coffee|tea|drinks)$/i
const titleKey = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * A drafted itinerary with nothing repeated: each place (or activity with the same title) once across all its days, and
 * not at all if the trip already has it (`planned`). Used where an AI draft is previewed and applied, so a second draft,
 * or one added on top of the traveller's own stops, never lists a place twice. The server's `groundedDays`
 * (`api/_lib/ai/tools.ts`) applies the same rule to the model's answer. What the traveller adds by hand is never filtered.
 */
export function withoutRepeats(days: NewDayInput[], planned: { title: string; placeId?: string }[] = []): NewDayInput[] {
  const places = new Set(planned.flatMap((p) => (p.placeId ? [p.placeId] : [])))
  const titles = new Set(planned.map((p) => titleKey(p.title)))
  return days.map((d) => ({
    ...d,
    items: d.items.filter((i) => {
      if (REPEATABLE.has(i.category) || (!i.placeId && GENERIC_MEAL.test(i.title.trim()))) return true
      const key = titleKey(i.title)
      if ((i.placeId && places.has(i.placeId)) || titles.has(key)) return false
      if (i.placeId) places.add(i.placeId)
      titles.add(key)
      return true
    }),
  }))
}
