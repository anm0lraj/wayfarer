import type { DestinationCategory } from '@/types'

/** Explore chips. `international` stays in the schema for stored data, but the catalogue is India-only, so it has no chip. */
export const EXPLORE_CATEGORIES: Array<{ id: DestinationCategory; label: string }> = [
  { id: 'trending', label: 'Trending' }, { id: 'weekend', label: 'Weekend trips' }, { id: 'beaches', label: 'Beaches' },
  { id: 'mountains', label: 'Mountains' }, { id: 'food', label: 'Food' }, { id: 'adventure', label: 'Adventure' },
  { id: 'budget', label: 'Budget trips' },
]
