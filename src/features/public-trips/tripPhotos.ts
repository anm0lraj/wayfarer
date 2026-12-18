import type { Memory } from '@/types'

/** The most photos one Instagram post takes (as `MAX_PHOTOS` for a memory). */
const INSTAGRAM_CAROUSEL = 10

/**
 * The trip's photos to offer, oldest first: all of them up to `max` (Instagram's carousel limit), otherwise `max`
 * spread evenly over the trip so the post isn't all day one.
 */
export function pickTripPhotos(memories: Memory[], max = INSTAGRAM_CAROUSEL): Memory[] {
  const photos = memories.filter((m) => m.kind === 'photo' && m.mediaKey).sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))
  if (photos.length <= max) return photos
  return Array.from({ length: max }, (_, i) => photos[Math.round((i * (photos.length - 1)) / (max - 1))]!)
}
