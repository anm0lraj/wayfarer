import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { placeholderImage } from '@/lib/placeholder'
import { img, PHOTOS, photoCredit, photoSrc, type CommonsPhoto, type UnsplashPhoto } from '.'
import { installImageFallback, photoIdOf, responsiveImage, thumbnail, unsplashPhotoUrl } from './responsive'

const entries = Object.entries(PHOTOS)
const commons = entries.filter((e): e is [string, CommonsPhoto] => e[1].provider !== 'unsplash')
const unsplash = entries.filter((e): e is [string, UnsplashPhoto] => e[1].provider === 'unsplash')
const referral = (url: string) => expect(new URL(url).searchParams.get('utm_medium')).toBe('referral')

describe('stock photos (photos.json)', () => {
  it('has photos, and each Commons one credits its author, licence and Commons page', () => {
    expect(entries.length).toBeGreaterThan(50)
    for (const [id, p] of commons) {
      expect(id, id).toMatch(/^[a-z0-9-]+$/)
      expect(p.file, id).toMatch(/^File:/)
      expect(p.title.trim(), id).not.toBe('')
      expect(p.author.trim(), id).not.toBe('')
      expect(p.author, id).not.toMatch(/[<>]/) // plain text, HTML stripped
      expect(p.licence, id).toMatch(/^(CC0|Public domain|PD|CC BY(-SA)? \d)/i)
      expect(p.licence, id).not.toMatch(/\b(NC|ND)\b/)
      expect(p.licenceUrl, id).toMatch(/^https:\/\//)
      expect(p.source, id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
      expect(p.width, id).toBeGreaterThan(p.height)
    }
  })

  it('credits each Unsplash photo to its photographer, with Unsplash’s referral links, hotlinked from its CDN', () => {
    for (const [id, p] of unsplash) {
      expect(id, id).toMatch(/^[a-z0-9-]+$/)
      expect(p.url, id).toMatch(/^https:\/\/images\.unsplash\.com\/\S+$/)
      expect(p.source, id).toMatch(/^https:\/\/unsplash\.com\//)
      expect(p.authorUrl, id).toMatch(/^https:\/\/unsplash\.com\//)
      for (const link of [p.source, p.authorUrl, p.licenceUrl]) referral(link)
      expect(p.author.trim(), id).not.toBe('')
      expect(p.author, id).not.toMatch(/[<>]/)
      expect(p.licence, id).toBe('Unsplash License')
      expect(p.width, id).toBeGreaterThan(p.height)
      // hotlinked, never copied (Unsplash API guidelines)
      for (const w of [640, 1280]) expect(existsSync(join(process.cwd(), `public/photos/${id}-${w}.webp`)), `${id}-${w}`).toBe(false)
    }
  })

  it('never uses one photo for two places', () => {
    const files = entries.map(([, p]) => (p.provider === 'unsplash' ? p.unsplashId : p.file))
    const dupes = files.filter((f, i) => files.indexOf(f) !== i)
    expect(dupes).toEqual([])
  })

  it('ships both widths of every Commons photo', () => {
    const dir = join(process.cwd(), 'public/photos')
    for (const [id] of commons) for (const w of [640, 1280]) expect(existsSync(join(dir, `${id}-${w}.webp`)), `${id}-${w}`).toBe(true)
    const json = readFileSync(join(process.cwd(), 'src/lib/photos/photos.json'), 'utf8')
    expect(json).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i) // no email addresses in credits copied from Commons
  })
})

describe('img()', () => {
  it('uses the self-hosted photo when there is one, else the generated illustration', () => {
    const [id] = commons[0]!
    expect(img(id)).toBe(`/photos/${id}-1280.webp`)
    expect(img('no-such-place')).toBe(placeholderImage('no-such-place', '', [16, 9]))
  })
})

describe('responsive helpers', () => {
  it('offer both widths for a stock photo and pass anything else through', () => {
    expect(responsiveImage('/photos/bali-1280.webp', '50vw')).toEqual({
      src: '/photos/bali-1280.webp', srcSet: '/photos/bali-640.webp 640w, /photos/bali-1280.webp 1280w', sizes: '50vw',
    })
    expect(responsiveImage('data:image/jpeg;base64,AAAA', '50vw')).toEqual({ src: 'data:image/jpeg;base64,AAAA' })
    expect(thumbnail('/photos/goa-1280.webp')).toBe('/photos/goa-640.webp')
    expect(thumbnail('blob:x')).toBe('blob:x')
    expect(photoIdOf('https://wayfarer.example/photos/p-chapora-fort-640.webp')).toBe('p-chapora-fort')
    expect(photoIdOf('/photos/../x-1280.webp')).toBeUndefined()
  })

  it('size an Unsplash photo through its CDN, keeping Unsplash’s own parameters', () => {
    const src = 'https://images.unsplash.com/photo-1?ixid=abc&w=1280&fm=webp&q=60'
    expect(responsiveImage(src, '50vw')).toEqual({
      src,
      srcSet: 'https://images.unsplash.com/photo-1?ixid=abc&w=640&fm=webp&q=60 640w, https://images.unsplash.com/photo-1?ixid=abc&w=1280&fm=webp&q=60 1280w',
      sizes: '50vw',
    })
    expect(thumbnail(src)).toBe('https://images.unsplash.com/photo-1?ixid=abc&w=640&fm=webp&q=60')
    expect(thumbnail('https://images.unsplash.com/photo-2?ixid=x')).toBe('https://images.unsplash.com/photo-2?ixid=x&w=640&fm=webp')
  })
})

describe('catalogue photos from Unsplash', () => {
  const p: UnsplashPhoto = {
    provider: 'unsplash', unsplashId: 'abc', url: 'https://images.unsplash.com/photo-1?ixid=x', title: 'Fort', author: 'A. Person',
    authorUrl: 'https://unsplash.com/@a?utm_source=travel_planner_app&utm_medium=referral', source: 'https://unsplash.com/photos/abc?utm_source=travel_planner_app&utm_medium=referral',
    licence: 'Unsplash License', licenceUrl: 'https://unsplash.com/license?utm_source=travel_planner_app&utm_medium=referral', width: 1280, height: 853,
  }

  it('are hotlinked at 1280 px with the catalogue id in the fragment, which the responsive helpers keep', () => {
    const src = photoSrc('jaipur-1', p)
    expect(src).toBe(unsplashPhotoUrl(p.url, 'jaipur-1'))
    expect(src).toMatch(/^https:\/\/images\.unsplash\.com\/photo-1\?ixid=x&w=1280&fm=webp&q=60&fit=max#photo=jaipur-1$/)
    expect(photoIdOf(src)).toBe('jaipur-1')
    expect(photoIdOf(thumbnail(src))).toBe('jaipur-1')
    expect(responsiveImage(src, '50vw').srcSet).toContain('w=640')
    expect(photoIdOf('https://evil.example/x#photo=jaipur-1')).toBeUndefined()
  })

  it('credit the photographer and Unsplash', () => {
    expect(photoCredit(p)).toMatchObject({ name: 'A. Person', provider: 'Unsplash', profileUrl: p.authorUrl, photoUrl: p.source })
  })
})

describe('installImageFallback', () => {
  it('draws the illustration in place of a stock photo that fails to load', async () => {
    const el = document.createElement('img')
    el.setAttribute('src', '/photos/goa-1280.webp')
    el.setAttribute('srcset', '/photos/goa-640.webp 640w, /photos/goa-1280.webp 1280w')
    document.body.append(el)
    installImageFallback()
    el.dispatchEvent(new Event('error'))
    await vi.waitFor(() => expect(el.getAttribute('src')).toBe(placeholderImage('goa', '', [16, 9])))
    expect(el.hasAttribute('srcset')).toBe(false)
    el.remove()
  })
})

describe('seed images', () => {
  it('are all stock photos', async () => {
    const { buildSeed } = await import('@/data/seedData')
    const s = buildSeed()
    const urls = [
      ...s.destinations.map((d) => d.heroImage), ...s.places.flatMap((p) => p.images), ...s.hotels.flatMap((h) => h.images),
      ...s.trips.map((t) => t.coverImage ?? ''), ...s.publicTrips.map((p) => p.coverImage),
    ]
    const stock = (u: string) => !!photoIdOf(u)
    expect(s.places.filter((p) => !stock(p.images[0]!)).map((p) => p.id)).toEqual([])
    expect(urls.filter((u) => !stock(u))).toEqual([])
  })
})
