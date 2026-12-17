import { newDayInputSchema, type Destination, type Interest, type NewDayInput } from '@/types'
import { splitDays } from '@/features/trips/create/helpers'
import type { AIService } from '@/services/ai/types'
import type { GeocodingService } from '@/services/geocoding/types'
import { isCustomDestinationId } from '@/types'
import { checkDraftPlaces, needsCheck } from './checkPlaces'

export interface GeneratedDays {
  days: NewDayInput[]
  /** Destination id for each generated day (same length as `days`), for multi-city trips. */
  dayDestinations: string[]
}

/**
 * Asks the assistant for a draft itinerary, one request per destination with the trip's days split between
 * them. The response is untrusted input: every day is validated before it is returned.
 */
export async function generateDays(
  ai: AIService,
  destinations: Destination[],
  opts: {
    totalDays: number; interests: Interest[]; budgetTotal?: number; prompt?: string
    /** Needed for cities outside the guide: their suggested places are looked up on the map (`checkDraftPlaces`). */
    geocoding?: GeocodingService
    onProgress?: (message: string) => void
  },
  signal?: AbortSignal,
): Promise<GeneratedDays> {
  const lengths = splitDays(opts.totalDays, destinations.length)
  const days: NewDayInput[] = []
  const dayDestinations: string[] = []
  for (const [i, d] of destinations.entries()) {
    const destinationName = [d.name, d.region, d.country].filter(Boolean).join(', ')
    const preview = await ai.generateItinerary({ destinationId: d.id, destinationName, days: lengths[i]!, interests: opts.interests, budgetTotal: opts.budgetTotal, prompt: opts.prompt }, signal)
    let drafted = preview.days.map((day) => newDayInputSchema.parse(day))
    if (isCustomDestinationId(d.id)) {
      // No guide places here: keep only suggestions that really exist near the city, with their pin.
      if (!opts.geocoding) drafted = drafted.map((day) => ({ ...day, items: day.items.filter((it) => !needsCheck(it)) }))
      else drafted = (await checkDraftPlaces(drafted, d, opts.geocoding, { signal, onProgress: (n, of) => opts.onProgress?.(`Checking places in ${d.name} on the map (${n} of ${of})…`) })).days
    }
    for (const day of drafted) {
      days.push(day)
      dayDestinations.push(d.id)
    }
  }
  return { days, dayDestinations }
}
