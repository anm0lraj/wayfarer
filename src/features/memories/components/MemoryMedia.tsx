import { MapPin, Mic } from 'lucide-react'
import { useMediaUrl } from '@/data/queries/media'
import { Skeleton } from '@/components/ui/Skeleton'
import { useServices } from '@/services'
import type { Memory } from '@/types'
import { CARD_SIZES, responsiveImage } from '@/lib/photos/responsive'

interface Props {
  memory: Memory
  className?: string
  /** Square crop, for the photo grid of a post with several photos. */
  square?: boolean
  /** Alt text for a photo; defaults to its caption. */
  label?: string
}

/** The content of one memory. Fixed aspect ratios for photos/video so the timeline doesn't jump as media loads. */
export function MemoryMedia({ memory, className = '', square = false, label = memory.caption ?? 'Photo' }: Props) {
  const url = useMediaUrl(memory.mediaKey)
  const { maps } = useServices()
  const ratio = square ? 'aspect-square' : 'aspect-[4/3]'

  switch (memory.kind) {
    case 'photo':
      return url ? <img {...responsiveImage(url, CARD_SIZES)} alt={label} loading="lazy" className={`${ratio} w-full object-cover ${className}`} /> : <Skeleton className={`${ratio} w-full ${className}`} />
    case 'video':
      return url ? <video src={url} controls preload="metadata" aria-label={memory.caption ?? 'Video'} className={`aspect-video w-full bg-black ${className}`} /> : <Skeleton className={`aspect-video w-full ${className}`} />
    case 'voice':
      return (
        <div className={`flex items-center gap-3 bg-surface-2 p-4 ${className}`}>
          <Mic aria-hidden className="size-6 shrink-0 text-fg-muted" />
          {url ? <audio src={url} controls preload="metadata" aria-label={memory.caption ?? 'Voice note'} className="w-full" /> : <Skeleton className="h-10 w-full" />}
        </div>
      )
    case 'text':
      return <blockquote className={`bg-surface-2 p-5 text-lg leading-relaxed ${className}`}>{memory.text}</blockquote>
    case 'location':
      return (
        <div className={`flex items-center gap-3 bg-surface-2 p-4 ${className}`}>
          <MapPin aria-hidden className="size-6 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="font-medium">{memory.text || 'A place I want to remember'}</p>
            {memory.point && (
              <a className="text-sm text-primary underline" href={maps.links.deepLink(memory.point, 'view', memory.text)} target="_blank" rel="noopener noreferrer">
                {memory.point.lat.toFixed(4)}, {memory.point.lng.toFixed(4)} — open in maps
              </a>
            )}
          </div>
        </div>
      )
  }
}
