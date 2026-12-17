import { placeholderImage } from '@/lib/placeholder'
import photos from './photos.json'
import { photoPath, unsplashPhotoUrl } from './responsive'

/**
 * Card photos for the catalogue, chosen by `scripts/curate-photos.mjs` (Wikimedia Commons, self-hosted in
 * `public/photos`) or `scripts/curate-unsplash.mjs` (Unsplash, hotlinked from its CDN as its API terms require).
 * `photos.json` maps a seed id to its picture and credit; every one is listed on /credits.
 */
export interface CommonsPhoto {
  provider?: undefined
  /** Commons file title, e.g. "File:Tanah Lot.jpg". */
  file: string
  title: string
  author: string
  licence: string
  licenceUrl: string
  /** The file's page on Commons. */
  source: string
  width: number
  height: number
}

export interface UnsplashPhoto {
  provider: 'unsplash'
  unsplashId: string
  /** The photo's `urls.raw` address on images.unsplash.com; sizes are added when it is shown. */
  url: string
  title: string
  author: string
  /** Links carry Unsplash's referral parameters. */
  authorUrl: string
  /** The photo's page on Unsplash. */
  source: string
  licence: string
  licenceUrl: string
  width: number
  height: number
}

export type PhotoCredit = CommonsPhoto | UnsplashPhoto

export const PHOTOS = photos as Record<string, PhotoCredit>

/** The 1280 px address of a catalogue photo. Unsplash ones carry the id after `#`, which never leaves the browser. */
export function photoSrc(id: string, p: PhotoCredit): string {
  return p.provider === 'unsplash' ? unsplashPhotoUrl(p.url, id) : photoPath(id)
}

/** The image for a seeded id: its photo, or the generated illustration when there is none, so a new fixture never breaks. */
export function img(id: string): string {
  const p = PHOTOS[id]
  return p ? photoSrc(id, p) : placeholderImage(id, '', [16, 9])
}

/** A catalogue photo's credit in the shape found photos use (`PlacePhotoCredit`), for showing it under the picture. */
export function photoCredit(p: PhotoCredit): { name: string; profileUrl?: string; provider: string; providerUrl: string; photoUrl: string; licence: string } {
  if (p.provider === 'unsplash') {
    return { name: p.author, profileUrl: p.authorUrl, provider: 'Unsplash', providerUrl: 'https://unsplash.com/?utm_source=travel_planner_app&utm_medium=referral', photoUrl: p.source, licence: p.licence }
  }
  return { name: p.author, provider: 'Wikimedia Commons', providerUrl: 'https://commons.wikimedia.org/', photoUrl: p.source, licence: p.licence }
}
