import { compressImage } from '@/lib/media/image'
import { stripJpegBlob } from '@/lib/media/stripMetadata'
import type { Memory } from '@/types'
import type { SharePlan, ShareEnv } from './platforms'

/** Types other apps accept as photos/videos/audio. The generated SVG illustrations are left out. */
const SHAREABLE = /^(image\/(jpeg|png|webp|gif|heic|heif)|video\/|audio\/)/
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3' }

/**
 * Photos leave the device without metadata, whatever was stored (photos saved before re-encoding was enforced may
 * still carry GPS): a JPEG is cleaned losslessly, other images are re-encoded, and one that can't be cleaned is left
 * out. Bundled catalogue photos (`seed:`) were made by us and have none. Videos and voice notes go as recorded.
 */
async function withoutLocation(blob: Blob, bundled: boolean): Promise<Blob | undefined> {
  if (bundled || !blob.type.startsWith('image/')) return blob
  if (blob.type === 'image/jpeg') return stripJpegBlob(blob)
  const out = await compressImage(blob)
  return out !== blob ? out : undefined
}

export interface PostFile {
  memoryId: string
  file: File
}

/** "5 Days in Goa!" → "5-days-in-goa" for file names. */
export const fileStem = (title: string) => title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'memory'

/**
 * Reads a post's media as files, from the device copy where there is one (works offline).
 * Media that can't be read (not cached while offline) or isn't a shareable type is counted in `missing`.
 */
export async function loadPostFiles(post: Memory[], getUrl: (key: string) => Promise<string | undefined>, stem: string): Promise<{ files: PostFile[]; missing: number }> {
  const withMedia = post.filter((m) => m.mediaKey && (m.kind === 'photo' || m.kind === 'video' || m.kind === 'voice'))
  const loaded = await Promise.all(withMedia.map(async (m) => {
    try {
      const url = await getUrl(m.mediaKey!)
      if (!url) return undefined
      const blob = await withoutLocation(await (await fetch(url)).blob(), m.mediaKey!.startsWith('seed:'))
      const type = blob?.type.split(';')[0] ?? ''
      return blob && SHAREABLE.test(type) ? { m, blob, type } : undefined
    } catch {
      return undefined
    }
  }))
  const ok = loaded.filter((x): x is NonNullable<typeof x> => !!x)
  const files = ok.map(({ m, blob, type }, i) => ({
    memoryId: m.id,
    file: new File([blob], `${stem}${ok.length > 1 ? `-${i + 1}` : ''}.${EXT[type] ?? type.split('/')[1]}`, { type, lastModified: Date.parse(m.capturedAt) || Date.now() }),
  }))
  return { files, missing: withMedia.length - files.length }
}

export function detectEnv(files: File[]): ShareEnv {
  const nav = typeof navigator === 'undefined' ? undefined : navigator
  const textShare = typeof nav?.share === 'function'
  let fileShare = false
  try { fileShare = files.length > 0 && typeof nav?.canShare === 'function' && nav.canShare({ files }) } catch { fileShare = false }
  const touch = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  return { fileShare, textShare, touch }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Saves each file through a temporary download link (no zip: no extra dependency). */
export function downloadFiles(files: File[]): void {
  for (const f of files) {
    const url = URL.createObjectURL(f)
    const a = document.createElement('a')
    a.href = url
    a.download = f.name
    a.rel = 'noopener'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}

export type ShareOutcome = 'done' | 'cancelled' | 'blocked' | 'failed'

/**
 * Carries out a plan. Must be called straight from the tap: the copy, the new tab and the share sheet are all
 * started before the first `await`, because browsers only allow them during the tap ("user activation").
 */
export async function runSharePlan(plan: SharePlan, files: File[], text: string, title: string): Promise<{ outcome: ShareOutcome; copied: boolean }> {
  const copying = plan.copy && text ? copyText(text) : Promise.resolve(false)
  if (plan.open) window.open(plan.open, '_blank', 'noopener')
  const sharing = plan.share === 'files' ? navigator.share({ files, text: text || undefined, title })
    : plan.share === 'text' ? navigator.share({ text, title }) : undefined
  if (plan.download && files.length) downloadFiles(files)
  const copied = await copying
  if (!sharing) return { outcome: 'done', copied }
  try {
    await sharing
    return { outcome: 'done', copied }
  } catch (e) {
    const name = e instanceof DOMException ? e.name : ''
    if (name === 'AbortError') return { outcome: 'cancelled', copied }
    if (name === 'NotAllowedError') return { outcome: 'blocked', copied }
    return { outcome: 'failed', copied }
  }
}
