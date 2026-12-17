import { AlertCircle, Clock, MoreVertical, RefreshCw, Share2, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/Chip'
import { Button } from '@/components/ui/Button'
import { Menu, MenuItem } from '@/components/ui/Menu'
import type { Memory } from '@/types'
import { postUploadState } from '../posts'
import { MemoryMedia } from './MemoryMedia'
import { timeLabel } from './timeLabel'

interface Props {
  /** One post: a single memory, or the photos that were added together (same `groupId`), in order. */
  memories: Memory[]
  timeZone: string
  /** Title of the activity it was attached to. */
  activity?: string
  canEdit: boolean
  /** Shown for the traveller's own memories only. */
  canShare: boolean
  onDelete: (post: Memory[]) => void
  onShare: (post: Memory[]) => void
  onRetry: () => void
}

function UploadBadge({ state, onRetry }: { state: Memory['uploadState']; onRetry: () => void }) {
  if (state === 'done') return null
  if (state === 'failed') {
    return (
      <span className="flex items-center gap-2">
        <Badge tone="error"><AlertCircle aria-hidden className="size-3.5" /> Upload failed</Badge>
        <Button size="sm" variant="ghost" onClick={onRetry}><RefreshCw aria-hidden className="size-4" /> Retry</Button>
      </span>
    )
  }
  return <Badge tone="warning"><Clock aria-hidden className="size-3.5" />{state === 'uploading' ? 'Uploading…' : 'Waiting to upload'}</Badge>
}

/** Several photos: a two-column grid, the first one full width when the count is odd. */
function PhotoGrid({ post }: { post: Memory[] }) {
  const n = post.length
  return (
    <ul aria-label={`${n} photos`} className="grid grid-cols-2 gap-0.5">
      {post.map((m, i) => (
        <li key={m.id} className={n % 2 === 1 && i === 0 ? 'col-span-2' : undefined}>
          <MemoryMedia memory={m} square={!(n % 2 === 1 && i === 0)} label={`Photo ${i + 1} of ${n}${m.caption ? `: ${m.caption}` : ''}`} />
        </li>
      ))}
    </ul>
  )
}

/** One post in the timeline: its media, caption, when and where, and upload status. */
export function MemoryCard({ memories, timeZone, activity, canEdit, canShare, onDelete, onShare, onRetry }: Props) {
  const first = memories[0]
  if (!first) return null
  const many = memories.length > 1
  const name = first.caption ?? (many ? `${memories.length} photos` : 'memory')
  return (
    <article className="mb-4 break-inside-avoid overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
      {many ? <PhotoGrid post={memories} /> : <MemoryMedia memory={first} />}
      <div className="space-y-1.5 p-3">
        {first.caption && first.kind !== 'text' && <p className="font-medium">{first.caption}</p>}
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm text-fg-muted">
            {timeLabel(first.capturedAt, timeZone)}{activity ? ` · ${activity}` : ''}
          </p>
          {(canEdit || canShare) && (
            <Menu trigger={<Button variant="ghost" size="icon" className="-mr-2 -mt-2" aria-label={`Options for ${name}`}><MoreVertical aria-hidden className="size-5" /></Button>}>
              {canShare && <MenuItem icon={<Share2 className="size-4" />} onSelect={() => onShare(memories)}>Share…</MenuItem>}
              {canEdit && <MenuItem danger icon={<Trash2 className="size-4" />} onSelect={() => onDelete(memories)}>Delete</MenuItem>}
            </Menu>
          )}
        </div>
        <UploadBadge state={postUploadState(memories)} onRetry={onRetry} />
      </div>
    </article>
  )
}
