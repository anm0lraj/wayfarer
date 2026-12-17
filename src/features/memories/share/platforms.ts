/**
 * Pure rules for sharing a memory to other apps. What each platform accepts decides the route:
 * - Instagram ignores text sent by other apps and Facebook's policy forbids pre-filled post text,
 *   so their caption is copied for the traveller to paste.
 * - X, WhatsApp and the system share sheet take the text as it is.
 * - Instagram and Facebook on the web can't be handed photos, so on a computer the photos are downloaded instead.
 * Nothing here posts anything: the traveller finishes in the other app.
 */

export type Platform = 'instagram' | 'facebook' | 'x' | 'whatsapp' | 'system'

export interface PlatformInfo {
  id: Platform
  name: string
  /** Needs at least one photo or video (Instagram has no text-only post). */
  needsMedia: boolean
}

export const PLATFORMS: PlatformInfo[] = [
  { id: 'instagram', name: 'Instagram', needsMedia: true },
  { id: 'facebook', name: 'Facebook', needsMedia: false },
  { id: 'x', name: 'X', needsMedia: false },
  { id: 'whatsapp', name: 'WhatsApp', needsMedia: false },
]

/** X's limit. Links count as 23 characters whatever their length. */
export const X_LIMIT = 280
const X_LINK_LENGTH = 23

export const WEB_HOME: Record<'instagram' | 'facebook', string> = {
  instagram: 'https://www.instagram.com/',
  facebook: 'https://www.facebook.com/',
}

export const xIntentUrl = (text: string) => `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`
export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`
export const facebookSharerUrl = (link: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`

/** Roughly how X counts a post: characters, with every link as 23. */
export function xLength(text: string): number {
  return [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(X_LINK_LENGTH))].length
}

/** "McLeod Ganj" → "#McLeodGanj". Letters and digits only, so the tag isn't cut short. */
export function hashtag(name: string): string | undefined {
  const words = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return words.length ? `#${words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join('')}` : undefined
}

export interface CaptionParts {
  /** What the traveller wrote. */
  body: string
  /** Activity or place name; added only when the traveller chooses. */
  place?: string
  hashtags?: string[]
  /** The trip's public page, when it is published and the traveller chooses. */
  link?: string
}

/** The text that is shared: the traveller's words, then "📍 place", hashtags and link, each on its own line. */
export function composeCaption({ body, place, hashtags = [], link }: CaptionParts): string {
  const tags = [...new Set(hashtags.map(hashtag).filter((t): t is string => !!t))].join(' ')
  return [body.trim(), place?.trim() && `📍 ${place.trim()}`, tags, link].filter(Boolean).join('\n\n')
}

export interface ShareEnv {
  /** `navigator.canShare({ files })` said yes for these files. */
  fileShare: boolean
  /** `navigator.share` exists (text and links). */
  textShare: boolean
  /** A touch screen: the system share sheet lists installed apps such as Instagram. A computer's doesn't. */
  touch: boolean
}

export interface SharePlan {
  /** Put the caption on the clipboard first (the app won't take it). */
  copy: boolean
  /** Open the system share sheet with the files (and the text), or the text alone. */
  share?: 'files' | 'text'
  /** Open this address in a new tab. */
  open?: string
  /** Save the photos to the device. */
  download: boolean
  /** One plain line saying what happens next. */
  note: string
}

export type ShareRoute = SharePlan | { unavailable: string }

/** Decides how to share to a platform from what the browser can do. Pure, so every route is tested. */
export function shareRoute(platform: Platform, env: ShareEnv, post: { text: string; hasMedia: boolean; link?: string; count?: number }): ShareRoute {
  const { text, hasMedia, link, count = 1 } = post
  const photos = count > 1 ? 'Photos' : 'Photo'
  const them = count > 1 ? 'them' : 'it'
  const phoneFiles = env.fileShare && env.touch && hasMedia
  switch (platform) {
    case 'system':
      if (env.fileShare && hasMedia) return { copy: true, share: 'files', download: false, note: 'Caption copied too, in case the app you pick leaves it out.' }
      if (env.textShare) return { copy: false, share: 'text', download: false, note: '' }
      return { copy: true, download: hasMedia, note: hasMedia ? `${photos} downloaded and caption copied.` : 'Caption copied.' }
    case 'instagram':
      if (!hasMedia) return { unavailable: 'Instagram needs a photo or video.' }
      if (phoneFiles) return { copy: true, share: 'files', download: false, note: 'Caption copied. Pick Instagram, then paste the caption into your post.' }
      return { copy: true, download: true, open: WEB_HOME.instagram, note: `${photos} downloaded and caption copied. Start a new post on Instagram, add ${them} and paste the caption.` }
    case 'facebook':
      if (phoneFiles) return { copy: true, share: 'files', download: false, note: 'Caption copied. Pick Facebook, then paste the caption into your post.' }
      if (link && !hasMedia) return { copy: true, download: false, open: facebookSharerUrl(link), note: 'Caption copied. Paste it into your Facebook post.' }
      return { copy: true, download: hasMedia, open: WEB_HOME.facebook, note: hasMedia ? `${photos} downloaded and caption copied. Create a post on Facebook, add ${them} and paste the caption.` : 'Caption copied. Paste it into a new Facebook post.' }
    case 'x':
      if (phoneFiles) return { copy: true, share: 'files', download: false, note: 'Pick X. The caption is copied too, in case it doesn’t come through.' }
      return { copy: false, download: hasMedia, open: xIntentUrl(text), note: hasMedia ? `Your post is ready on X. ${photos} downloaded: add ${them} to the post.` : '' }
    case 'whatsapp':
      if (phoneFiles) return { copy: true, share: 'files', download: false, note: 'Pick WhatsApp. The caption is copied too, in case it doesn’t come through.' }
      return { copy: false, download: hasMedia, open: whatsappUrl(text), note: hasMedia ? `Your message is ready in WhatsApp. ${photos} downloaded: attach ${them} to it.` : '' }
  }
}
