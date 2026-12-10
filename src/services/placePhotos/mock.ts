import type { PlacePhotoQuery, PlacePhotoResult, PlacePhotoService } from './types'

/**
 * Words in a place's name → a photo already in the self-hosted catalogue. Covers the places the demo geocoder offers
 * (Fontainhas, Chapora, Gateway of India, Charminar…), so the demo shows a real photo for a custom stop.
 */
const KEYWORDS: Array<[string, string]> = [
  ['baga', 'g-baga'], ['fontainhas', 'g-fontainhas'], ['aguada', 'g-fort-aguada'], ['palolem', 'g-palolem'], ['chapora', 'p-chapora-fort'],
  ['bom jesus', 'p-bom-jesus'], ['candolim', 'p-candolim-beach'], ['mangueshi', 'p-mangueshi'], ['divar', 'p-divar'], ['sinquerim', 'p-sinquerim'],
  ['gateway of india', 'mumbai-gateway'], ['marine drive', 'mumbai-marine-drive'], ['hawa mahal', 'jaipur'], ['amer fort', 'jaipur-amber-fort'],
  ['amber fort', 'jaipur-amber-fort'], ['humayun', 'delhi-humayun'], ['charminar', 'hyderabad-charminar'], ['victoria memorial', 'kolkata-victoria'],
  ['marina beach', 'chennai-marina'], ['mysore palace', 'mysore-palace'], ['fort kochi', 'kochi-fishing-nets'], ['city palace udaipur', 'udaipur-city-palace'],
]

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** Whole words only, so "Bagan" doesn't match "baga". */
const has = (text: string, word: string) => new RegExp(`(^|[^a-z0-9])${word}($|[^a-z0-9])`).test(text)

/** The catalogue photo the demo uses for a place name, if any. */
export function mockPhotoId(query: PlacePhotoQuery): string | undefined {
  const name = fold(query.name)
  return KEYWORDS.find(([word]) => has(name, word))?.[1]
}

/** Demo adapter: deterministic and offline. A known place gets its catalogue photo (credited as on /credits); anything else none. */
export const mockPlacePhotos: PlacePhotoService = {
  async search(query, signal) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const id = mockPhotoId(query)
    if (!id) return null
    const [{ PHOTOS, commonsCredit }, { photoPath }] = await Promise.all([import('@/lib/photos'), import('@/lib/photos/responsive')])
    const p = PHOTOS[id]
    if (!p) return null
    const result: PlacePhotoResult = {
      url: photoPath(id), width: p.width, height: p.height, alt: p.title,
      credit: commonsCredit(p),
    }
    return result
  },
  async track() {},
}
