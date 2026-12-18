import { useMemories } from '@/data/queries/memories'
import type { TripWithState } from '@/data/queries/trips'
import type { PublicTrip } from '@/types'
import { SharePostSheet } from '../memories/share/ShareMemorySheet'
import { pickTripPhotos } from './tripPhotos'

interface Props {
  trip: TripWithState
  page: PublicTrip
  /** Opened straight after publishing: "Published. Share it too?" */
  justPublished: boolean
  onClose: () => void
}

/** Hands a finished, published trip to Instagram, Facebook, X, WhatsApp or any app: its photos, a caption and the page link. */
export function ShareTripSheet({ trip, page, justPublished, onClose }: Props) {
  const memories = useMemories(trip.id)
  return (
    <SharePostSheet
      trip={trip} post={pickTripPhotos(memories.data ?? [])} justSaved={justPublished} onClose={onClose}
      title={justPublished ? 'Published. Share it too?' : 'Share your trip'}
      description="Pick an app. Nothing is posted until you finish there, and the link opens your public page."
      initialBody={`${page.title}\n${page.description}`}
    />
  )
}
