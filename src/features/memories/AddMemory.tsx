import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { Camera, FileText, ImagePlus, LocateFixed, MapPin, Mic, Square, Video, X } from 'lucide-react'
import { toast } from '@/components/feedback/toast'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Input } from '@/components/ui/Input'
import { useMemoryRefresh } from '@/data/queries/memories'
import { useTripPlan } from '@/data/queries/plan'
import type { TripWithState } from '@/data/queries/trips'
import { memoryRepo } from '@/data/repositories'
import { newId } from '@/data/repositories/shared'
import { processMemoryUploads } from '@/data/uploadQueue'
import { readExif } from '@/lib/media/exif'
import { compressToFit } from '@/lib/media/image'
import { useOnline } from '@/lib/hooks/useOnline'
import { useServices } from '@/services'
import { clock } from '@/services/clock/clock'
import type { GeoPoint, Memory } from '@/types'
import { attachToPlan, capturedIso } from './attach'
import { useVoiceRecorder } from './useVoiceRecorder'
import { Select } from '@/components/ui/Select'

type Kind = Memory['kind']
const KINDS: Array<{ kind: Kind; label: string; icon: typeof Camera }> = [
  { kind: 'photo', label: 'Photo', icon: Camera }, { kind: 'video', label: 'Video', icon: Video }, { kind: 'text', label: 'Note', icon: FileText },
  { kind: 'voice', label: 'Voice note', icon: Mic }, { kind: 'location', label: 'Place', icon: MapPin },
]
/** Instagram's carousel limit, so a post can be shared as it is. */
export const MAX_PHOTOS = 10
const field = 'min-h-touch w-full rounded-md border border-border-strong bg-surface px-3 text-base'

/** EXIF is a bonus: if the file can't be read for any reason we carry on without it. */
async function readBuffer(f: Blob): Promise<ArrayBuffer> {
  try { return await f.arrayBuffer() } catch { return new ArrayBuffer(0) }
}

function LocationPicker({ point, required, onChange }: { point?: GeoPoint; required: boolean; onChange: (p?: GeoPoint) => void }) {
  const { geolocation } = useServices()
  const [state, setState] = useState<'idle' | 'locating' | 'denied' | 'error'>('idle')
  const find = async () => {
    setState('locating')
    try { onChange(await geolocation.getPosition()); setState('idle') } catch (e) { setState((e as { code?: number }).code === 1 ? 'denied' : 'error') }
  }
  if (!geolocation.isSupported()) return required ? <p className="text-fg-muted">This browser can’t share your location, so a place can’t be added.</p> : null
  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <p className="font-medium">{required ? 'Where are you?' : 'Add where you are (optional)'}</p>
      {point ? (
        <p className="flex flex-wrap items-center gap-3 text-fg-muted">
          <span>{point.lat.toFixed(4)}, {point.lng.toFixed(4)}</span>
          <Button size="sm" variant="ghost" onClick={() => onChange(undefined)}>Remove</Button>
        </p>
      ) : (
        <>
          <p className="text-sm text-fg-muted">We’ll ask your browser for your location once, right now. It isn’t tracked, and it’s hidden on public pages unless you choose otherwise.</p>
          <Button variant="secondary" onClick={() => void find()} disabled={state === 'locating'}><LocateFixed aria-hidden className="size-4" /> {state === 'locating' ? 'Finding you…' : 'Use my current location'}</Button>
        </>
      )}
      {state === 'denied' && <p role="alert" className="text-sm text-error">Location is blocked for this site. Allow it in your browser’s site settings, or skip it.</p>}
      {state === 'error' && <p role="alert" className="text-sm text-error">We couldn’t find your location. Try again, or skip it.</p>}
    </div>
  )
}

function VoiceSection({ onBlob, maxSeconds }: { onBlob: (b: Blob | undefined) => void; maxSeconds: number }) {
  const { state, start, stop, reset } = useVoiceRecorder(maxSeconds)
  useEffect(() => { onBlob(state.kind === 'recorded' ? state.blob : undefined) }, [state, onBlob])
  switch (state.kind) {
    case 'unsupported': return <p className="text-fg-muted">This browser can’t record audio. You can add a note instead.</p>
    case 'denied': return <p role="alert" className="text-error">Microphone access is blocked for this site. Allow it in your browser’s site settings to record, or add a note instead.</p>
    case 'error': return <div className="space-y-2"><p role="alert" className="text-error">{state.message}</p><Button variant="secondary" onClick={() => void start()}>Try again</Button></div>
    case 'recording': return <div className="space-y-3"><p role="status" className="flex items-center gap-2 font-medium"><span aria-hidden className="size-3 rounded-full bg-error motion-safe:animate-pulse" /> Recording…</p><Button variant="danger" onClick={stop}><Square aria-hidden className="size-4" /> Stop</Button></div>
    case 'recorded': return <div className="space-y-3"><audio src={state.url} controls aria-label="Your recording" className="w-full" /><Button variant="secondary" onClick={reset}>Record again</Button></div>
    default: return <div className="space-y-2"><p className="text-sm text-fg-muted">Your browser will ask to use the microphone. It’s only on while you record. Voice notes can be up to {maxSeconds >= 120 ? `${Math.round(maxSeconds / 60)} minutes` : `${maxSeconds} seconds`}.</p><Button variant="secondary" onClick={() => void start()}><Mic aria-hidden className="size-4" /> Start recording</Button></div>
  }
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="secondary" size="icon" aria-label={label} onClick={onClick} className="absolute right-1.5 top-1.5 shadow-md">
      <X aria-hidden className="size-4" />
    </Button>
  )
}

/** `/trips/:id/memories/new` — capture a photo, video, note, voice note or place (spec §21). */
export function AddMemory() {
  const trip = useOutletContext<TripWithState>()
  const plan = useTripPlan(trip.id)
  const { storage } = useServices()
  const navigate = useNavigate()
  const refresh = useMemoryRefresh()
  const online = useOnline()
  const [params] = useSearchParams()

  const [kind, setKind] = useState<Kind>('photo')
  const [files, setFiles] = useState<File[]>([])
  const [voice, setVoice] = useState<Blob>()
  const [caption, setCaption] = useState('')
  const [text, setText] = useState('')
  const [placeName, setPlaceName] = useState('')
  const [point, setPoint] = useState<GeoPoint>()
  const [taken, setTaken] = useState<string>()
  const [itemChoice, setItemChoice] = useState(params.get('item') ?? 'auto')
  const [keepPrivate, setKeepPrivate] = useState(true)
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const nowRef = useRef(clock.now().toISOString())

  const capturedAt = taken ?? nowRef.current
  const auto = useMemo(() => (plan.data ? attachToPlan(capturedAt, trip.timezone, plan.data.days, plan.data.items) : {}), [plan.data, capturedAt, trip.timezone])
  const chosen = itemChoice === 'auto' ? auto.itemId : itemChoice === 'none' ? undefined : itemChoice
  const chosenItem = plan.data?.items.find((i) => i.id === chosen)
  const dayId = chosenItem?.dayId ?? auto.dayId
  const dayItems = plan.data?.items.filter((i) => i.dayId === (auto.dayId ?? chosenItem?.dayId)) ?? []
  const autoTitle = plan.data?.items.find((i) => i.id === auto.itemId)?.title

  // Preview addresses are made and revoked in one effect, so React's dev double-mount can't leave revoked ones on screen.
  const [previews, setPreviews] = useState<string[]>([])
  useEffect(() => {
    const urls = kind === 'photo' ? files.map((f) => URL.createObjectURL(f)) : []
    setPreviews(urls)
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [files, kind])

  const switchKind = (k: Kind) => { setKind(k); setFiles([]); setError(undefined); setTaken(undefined); if (k !== 'location') setPoint(undefined) }

  /** Photos add to the post (up to MAX_PHOTOS); a video replaces the one chosen. Time and place come from the first photo. */
  const onFiles = async (picked: FileList | null | undefined) => {
    setError(undefined)
    const list = [...(picked ?? [])]
    if (!list.length) return
    if (kind === 'video') {
      const f = list[0]!
      if (f.size > storage.limits.maxBytes) return setError(`That video is over ${Math.round(storage.limits.maxBytes / 1024 / 1024)} MB. Try a shorter clip.`)
      return setFiles([f])
    }
    const images = list.filter((f) => f.type.startsWith('image/'))
    if (!images.length) return setError('Please choose an image.')
    const room = MAX_PHOTOS - files.length
    if (room <= 0) return setError(`A memory can hold up to ${MAX_PHOTOS} photos.`)
    if (images.length > room) setError(`A memory can hold up to ${MAX_PHOTOS} photos, so only the first ${room} were added.`)
    else if (images.length < list.length) setError('Some of those files weren’t images, so they were left out.')
    const first = files.length === 0 ? images[0] : undefined
    setFiles([...files, ...images.slice(0, room)])
    if (first) {
      const exif = readExif(await readBuffer(first))
      setTaken(exif.takenAt ? capturedIso(exif.takenAt, trip.timezone) : undefined)
      if (exif.point) setPoint(exif.point)
    }
  }

  const removeFile = (i: number) => {
    setFiles(files.filter((_, j) => j !== i))
    if (i === 0) setTaken(undefined) // the time came from that photo
  }

  const save = async () => {
    setError(undefined)
    if ((kind === 'photo' || kind === 'video') && !files.length) return setError(kind === 'photo' ? 'Choose or take a photo first.' : 'Choose or record a video first.')
    if (kind === 'voice' && !voice) return setError('Record a voice note first.')
    if (kind === 'text' && !text.trim()) return setError('Write something first.')
    if (kind === 'location' && !point) return setError('Add your location first.')
    setSaving(true)
    const stored: string[] = []
    try {
      // Every file is compressed and stored on the device first, so a failure part-way leaves no half-saved post.
      const blobs = kind === 'photo' ? await Promise.all(files.map((f) => compressToFit(f, storage.limits.maxBytes))) : kind === 'video' ? files : kind === 'voice' && voice ? [voice] : []
      if (blobs.some((b) => b.size > storage.limits.maxBytes)) throw new Error(kind === 'voice' ? 'That recording is too long to save. Record a shorter one.' : 'That file is too large to save.')
      for (const b of blobs) stored.push((await storage.upload(b, { path: `trips/${trip.id}/memories` })).key)
      const groupId = stored.length > 1 ? newId('grp') : undefined
      const base = {
        tripId: trip.id, kind, caption: caption.trim() || undefined, text: kind === 'text' ? text.trim() : kind === 'location' ? placeName.trim() || undefined : undefined,
        point, dayId, itemId: chosen, stripLocationOnPublic: keepPrivate, groupId,
      }
      // Photos of one post share the moment; a millisecond apart keeps them in the order they were picked.
      const at = (i: number) => (i === 0 ? capturedAt : new Date(Date.parse(capturedAt) + i).toISOString())
      const saved = stored.length
        ? await Promise.all(stored.map((mediaKey, i) => memoryRepo.add({ ...base, mediaKey, capturedAt: at(i), uploadState: 'queued' })))
        : [await memoryRepo.add({ ...base, capturedAt, uploadState: 'done' })]
      await refresh(trip.id)
      if (stored.length) void processMemoryUploads(storage).then(() => refresh(trip.id)) // no-op while offline
      toast({ title: 'Memory saved', description: stored.length ? (online ? 'Uploading in the background.' : 'Saved on this device — it will upload when you’re back online.') : undefined })
      // Photos and videos open the share sheet next ("Saved. Share it too?"); it is a fresh tap, which sharing needs.
      const offerShare = kind === 'photo' || kind === 'video'
      navigate(`/trips/${trip.id}/memories${offerShare ? `?share=${saved[0]!.id}&new=1` : ''}`)
    } catch (e) {
      await Promise.all(stored.map((k) => storage.remove(k).catch(() => undefined)))
      setError(e instanceof Error ? e.message : 'Couldn’t save that memory.')
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Add a memory</h2>
        <p className="text-fg-muted">It’s filed under the right day and activity automatically.</p>
      </div>

      <div role="group" aria-label="Type of memory" className="flex flex-wrap gap-2">
        {KINDS.filter((k) => k.kind !== 'video' || storage.limits.video).map((k) => <Chip key={k.kind} selected={kind === k.kind} onClick={() => switchKind(k.kind)}><k.icon aria-hidden className="size-4" /> {k.label}</Chip>)}
      </div>

      {(kind === 'photo' || kind === 'video') && (
        <div className="space-y-3">
          {previews.length === 1 && (
            <div className="relative">
              <img src={previews[0]} alt="Preview of your photo" className="aspect-[4/3] w-full rounded-lg object-cover" />
              <RemoveButton label="Remove this photo" onClick={() => removeFile(0)} />
            </div>
          )}
          {previews.length > 1 && (
            <ul aria-label={`${previews.length} photos`} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {previews.map((u, i) => (
                <li key={u} className="relative">
                  <img src={u} alt={`Photo ${i + 1} of ${previews.length}`} className="aspect-square w-full rounded-md object-cover" />
                  <RemoveButton label={`Remove photo ${i + 1}`} onClick={() => removeFile(i)} />
                </li>
              ))}
            </ul>
          )}
          {kind === 'photo' && files.length > 0 && <p className="text-sm text-fg-muted">{files.length} of {MAX_PHOTOS} photos · they’ll be saved and shared together.</p>}
          {files[0] && kind === 'video' && <p className="rounded-md bg-surface-2 px-3 py-2">{files[0].name} · {(files[0].size / 1024 / 1024).toFixed(1)} MB</p>}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <label className="cursor-pointer">
                {kind === 'photo' ? <Camera aria-hidden className="size-4" /> : <Video aria-hidden className="size-4" />} {kind === 'photo' ? 'Take a photo' : 'Record a video'}
                <input type="file" className="sr-only" accept={kind === 'photo' ? 'image/*' : 'video/*'} capture="environment" onChange={(e) => { void onFiles(e.target.files); e.target.value = '' }} />
              </label>
            </Button>
            <Button asChild variant="secondary">
              <label className="cursor-pointer">
                <ImagePlus aria-hidden className="size-4" /> {kind === 'photo' ? (files.length ? 'Add more photos' : 'Choose photos') : 'Choose a video'}
                <input type="file" className="sr-only" accept={kind === 'photo' ? 'image/*' : 'video/*'} multiple={kind === 'photo'} onChange={(e) => { void onFiles(e.target.files); e.target.value = '' }} />
              </label>
            </Button>
          </div>
          {taken && <p className="text-sm text-fg-muted">Using the time the photo was taken.</p>}
        </div>
      )}

      {kind === 'text' && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="mem-text" className="text-sm font-medium">Your note</label>
          <textarea id="mem-text" value={text} onChange={(e) => setText(e.target.value)} rows={5} className={`${field} py-2`} placeholder="What do you want to remember?" />
        </div>
      )}
      {kind === 'voice' && <VoiceSection onBlob={setVoice} maxSeconds={storage.limits.voiceSeconds} />}
      {kind === 'location' && <Input label="Name of the place (optional)" value={placeName} onChange={(e) => setPlaceName(e.target.value)} />}

      {(kind === 'location' || kind === 'photo' || kind === 'video' || kind === 'text') && <LocationPicker point={point} required={kind === 'location'} onChange={setPoint} />}
      {point && (
        <label className="flex min-h-touch items-center gap-3">
          <input type="checkbox" checked={keepPrivate} onChange={(e) => setKeepPrivate(e.target.checked)} className="size-5 accent-primary" />
          Hide this location if I share the trip publicly
        </label>
      )}

      {kind !== 'text' && <Input label="Caption (optional)" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Sunset at Candolim Beach" />}

      <Select
        id="mem-item" label="Activity" value={itemChoice} onValueChange={setItemChoice}
        options={[{ value: 'auto', label: autoTitle ? `Automatic — ${autoTitle}` : 'Automatic' }, { value: 'none', label: 'None' }, ...dayItems.map((i) => ({ value: i.id, label: `${i.startTime} ${i.title}` }))]}
      />

      {error && <p role="alert" className="text-error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save memory'}</Button>
        <Button asChild variant="ghost"><Link to={`/trips/${trip.id}/memories`}>Cancel</Link></Button>
      </div>
    </div>
  )
}
