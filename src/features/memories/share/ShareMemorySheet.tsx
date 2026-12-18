import { useId, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Copy, Download } from 'lucide-react'
import { ResponsiveSheet } from '@/components/layout/ResponsiveSheet'
import { Button } from '@/components/ui/Button'
import { Skeleton, SkeletonGroup } from '@/components/ui/Skeleton'
import { useDestinations } from '@/data/queries/catalog'
import { resolveDestinations } from '@/lib/customDestinations'
import { usePublishedPage } from '@/data/queries/publicTrips'
import type { TripWithState } from '@/data/queries/trips'
import { useOnline } from '@/lib/hooks/useOnline'
import { useServices } from '@/services'
import type { Memory } from '@/types'
import { MemoryThumb } from '../components/MemoryThumb'
import { PlatformIcon } from './PlatformIcon'
import { PLATFORMS, X_LIMIT, composeCaption, hashtag, shareRoute, xLength, type Platform } from './platforms'
import { copyText, detectEnv, downloadFiles, fileStem, loadPostFiles, runSharePlan } from './shareFiles'

interface Props {
  trip: TripWithState
  /** The memory, or the photos added together, in order. */
  post: Memory[]
  /** Title of the activity it is attached to, offered as the place. */
  activity?: string
  /** Opened straight after saving: "Saved. Share it too?" */
  justSaved: boolean
  onClose: () => void
}

export interface SharePostProps {
  trip: TripWithState
  /** Memories whose photos, videos or voice notes are offered (the traveller can leave some out). */
  post: Memory[]
  title: string
  description: string
  /** The caption to start from. */
  initialBody: string
  /** Offered as "📍 place" when given; on by default only when `placeOn`. */
  place?: string
  placeOn?: boolean
  /** Opened straight after saving or publishing: the close button reads "Not now" until something is tried. */
  justSaved: boolean
  onClose: () => void
}

const field = 'w-full rounded-md border border-border-strong bg-surface px-3.5 py-2 text-base text-fg shadow-sm'
const isVisual = (f: File) => f.type.startsWith('image/') || f.type.startsWith('video/')

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-touch items-center gap-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-primary" />
      {children}
    </label>
  )
}

/**
 * Hands a memory to Instagram, Facebook, X, WhatsApp or any app on the device (spec: share memories).
 * The app never posts: it prepares the photos and caption, and the traveller finishes in the other app.
 */
export function ShareMemorySheet({ trip, post, activity, justSaved, onClose }: Props) {
  const first = post[0]!
  const place = activity ?? (first.kind === 'location' ? first.text : undefined)
  return (
    <SharePostSheet
      trip={trip} post={post} justSaved={justSaved} onClose={onClose}
      title={justSaved ? 'Saved. Share it too?' : 'Share this memory'}
      description="Pick an app. Nothing is posted until you finish there."
      initialBody={first.kind === 'text' ? (first.text ?? '') : (first.caption ?? '')}
      place={place} placeOn={!!place && !first.stripLocationOnPublic}
    />
  )
}

/** The share sheet itself, for a memory or a whole trip: photos to include, caption, extras, then the app to hand it to. */
export function SharePostSheet({ trip, post, title, description, initialBody, place, placeOn = false, justSaved, onClose }: SharePostProps) {
  const { storage } = useServices()
  const online = useOnline()
  const destinations = useDestinations()
  const page = usePublishedPage(trip)
  const captionId = useId()

  const media = useQuery({
    queryKey: ['share-files', post.map((m) => `${m.id}:${m.uploadState}`)],
    queryFn: () => loadPostFiles(post, (k) => storage.getUrl(k), fileStem(trip.title)),
    gcTime: 0,
  })

  const [body, setBody] = useState(initialBody)
  const [withPlace, setWithPlace] = useState(placeOn)
  const [withTags, setWithTags] = useState(false)
  const [withLink, setWithLink] = useState(true)
  const [left, setLeft] = useState<Set<string>>(new Set())
  const [status, setStatus] = useState('')
  const [tried, setTried] = useState(false)

  const link = page.data ? `${window.location.origin}/t/${page.data.slug}` : undefined
  const names = resolveDestinations(trip.destinationIds, destinations.data, trip.customDestinations).map((d) => d.name)
  const text = composeCaption({ body, place: withPlace ? place : undefined, hashtags: withTags ? names : [], link: withLink ? link : undefined })

  const all = useMemo(() => media.data?.files ?? [], [media.data])
  const files = useMemo(() => all.filter((f) => !left.has(f.memoryId)).map((f) => f.file), [all, left])
  const visual = files.filter(isVisual)
  const ready = !media.isPending

  const toggleFile = (id: string, on: boolean) => {
    const next = new Set(left)
    if (on) next.delete(id)
    else if (all.length - next.size > 1) next.add(id) // keep at least one
    setLeft(next)
  }

  const share = async (platform: Platform) => {
    const chosen = platform === 'system' ? files : visual
    const route = shareRoute(platform, detectEnv(chosen), { text, hasMedia: chosen.length > 0, count: chosen.length, link: withLink ? link : undefined })
    if ('unavailable' in route) return setStatus(route.unavailable)
    setTried(true)
    const { outcome, copied } = await runSharePlan(route, chosen, text, trip.title)
    if (outcome === 'cancelled') return setStatus('')
    if (outcome === 'blocked') return setStatus('Your browser didn’t open the share menu. Try again.')
    if (outcome === 'failed') return setStatus('Couldn’t open the share menu. Use Download photos and Copy caption instead.')
    const copyFailed = route.copy && text && !copied ? ' The caption couldn’t be copied: select it above and copy it yourself.' : ''
    setStatus(`${route.note}${copyFailed}`.trim())
  }

  const missing = media.data?.missing ?? 0
  const platforms = PLATFORMS.filter((p) => !p.needsMedia || !ready || visual.length > 0)
  const canSystem = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  return (
    <ResponsiveSheet open onOpenChange={(o) => { if (!o) onClose() }} wide="dialog"
      title={title} description={description}>
      <div className="space-y-5">
        {post.some((m) => m.mediaKey) && (
          !ready ? <SkeletonGroup label="Preparing photos"><Skeleton className="h-20 w-full" /></SkeletonGroup> : all.length > 1 ? (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Photos to share ({files.length} of {all.length})</legend>
              <ul className="flex gap-2 overflow-x-auto pb-1">
                {all.map((f, i) => {
                  const m = post.find((x) => x.id === f.memoryId)!
                  return (
                    <li key={f.memoryId} className="shrink-0">
                      <label className="relative block w-20 cursor-pointer">
                        <MemoryThumb memory={m} className="w-20 rounded-md" />
                        <input type="checkbox" checked={!left.has(f.memoryId)} onChange={(e) => toggleFile(f.memoryId, e.target.checked)} aria-label={`Include photo ${i + 1}`} className="absolute right-1 top-1 size-5 accent-primary" />
                      </label>
                    </li>
                  )
                })}
              </ul>
            </fieldset>
          ) : null
        )}
        {missing > 0 && (
          <p className="text-sm text-fg-muted">
            {missing === 1 ? '1 item isn’t' : `${missing} items aren’t`} on this device{online ? ' or can’t be shared' : ' yet'}, so {missing === 1 ? 'it’s' : 'they’re'} left out.{online ? '' : ' Connect to the internet to include them.'}
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={captionId} className="text-sm font-semibold">Caption</label>
          <textarea id={captionId} value={body} onChange={(e) => setBody(e.target.value)} rows={3} className={field} placeholder="Say something about it" />
          <div>
            {place && <Toggle checked={withPlace} onChange={setWithPlace}>Add the place ({place})</Toggle>}
            {names.length > 0 && <Toggle checked={withTags} onChange={setWithTags}>Add hashtags ({names.slice(0, 3).map(hashtag).join(' ')})</Toggle>}
            {link && <Toggle checked={withLink} onChange={setWithLink}>Add a link to the trip’s public page</Toggle>}
          </div>
          {text && text !== body.trim() && (
            <div className="rounded-md bg-surface-2 px-3.5 py-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">Shared as</p>
              <p className="whitespace-pre-wrap text-sm">{text}</p>
            </div>
          )}
          {xLength(text) > X_LIMIT && <p className="text-sm text-fg-muted">For X, keep it under {X_LIMIT} characters (now about {xLength(text)}).</p>}
        </div>

        <div className="space-y-2">
          <p className="text-sm font-semibold">Share to</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {platforms.map((p) => (
              <Button key={p.id} variant="secondary" disabled={!ready} onClick={() => void share(p.id)} className="justify-start">
                <PlatformIcon platform={p.id} /> {p.name}
              </Button>
            ))}
          </div>
          {ready && visual.length === 0 && <p className="text-sm text-fg-muted">Instagram needs a photo or video, so it isn’t offered for this one.</p>}
          <div className="flex flex-wrap gap-2">
            {canSystem && <Button variant="ghost" disabled={!ready} onClick={() => void share('system')}><PlatformIcon platform="system" className="size-4" /> More apps…</Button>}
            {files.length > 0 && <Button variant="ghost" onClick={() => { downloadFiles(files); setStatus(files.length > 1 ? `${files.length} files downloaded.` : 'Downloaded.') }}><Download aria-hidden className="size-4" /> {files.length > 1 ? 'Download photos' : 'Download'}</Button>}
            {text && <Button variant="ghost" onClick={() => void copyText(text).then((ok) => setStatus(ok ? 'Caption copied.' : 'Couldn’t copy. Select the caption above and copy it yourself.'))}><Copy aria-hidden className="size-4" /> Copy caption</Button>}
          </div>
        </div>

        <p role="status" className="min-h-6 text-sm">{status}</p>

        <div className="flex justify-end">
          <Button variant={justSaved ? 'ghost' : 'secondary'} onClick={onClose}>{justSaved && !tried ? 'Not now' : 'Done'}</Button>
        </div>
      </div>
    </ResponsiveSheet>
  )
}
