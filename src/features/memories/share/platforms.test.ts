import { describe, expect, it } from 'vitest'
import { composeCaption, hashtag, shareRoute, whatsappUrl, xIntentUrl, xLength, type ShareEnv } from './platforms'

const phone: ShareEnv = { fileShare: true, textShare: true, touch: true }
const windowsChrome: ShareEnv = { fileShare: true, textShare: true, touch: false }
const firefox: ShareEnv = { fileShare: false, textShare: false, touch: false }
const photos = { text: 'Sunset at Candolim', hasMedia: true }
const note = { text: 'Best fish thali yet', hasMedia: false }

describe('composeCaption', () => {
  it('puts the traveller’s words first, then place, hashtags and link on their own lines', () => {
    expect(composeCaption({ body: ' Sunset ', place: 'Candolim Beach', hashtags: ['Goa', 'McLeod Ganj', 'Goa'], link: 'https://x.test/t/goa' }))
      .toBe('Sunset\n\n📍 Candolim Beach\n\n#Goa #McLeodGanj\n\nhttps://x.test/t/goa')
  })
  it('leaves out what wasn’t chosen', () => {
    expect(composeCaption({ body: 'Sunset' })).toBe('Sunset')
    expect(composeCaption({ body: '', place: 'Fort Aguada' })).toBe('📍 Fort Aguada')
  })
})

describe('hashtag', () => {
  it('joins words and drops punctuation and accents', () => {
    expect(hashtag('Goa')).toBe('#Goa')
    expect(hashtag('old goa')).toBe('#OldGoa')
    expect(hashtag('Café-Mondegar')).toBe('#CafeMondegar')
    expect(hashtag(' — ')).toBeUndefined()
  })
})

describe('intent links', () => {
  it('encode the text', () => {
    expect(xIntentUrl('a & b #Goa')).toBe('https://x.com/intent/tweet?text=a%20%26%20b%20%23Goa')
    expect(whatsappUrl('hi\nthere')).toBe('https://wa.me/?text=hi%0Athere')
  })
  it('count a link as 23 characters for X', () => {
    expect(xLength(`ab https://example.com/${'x'.repeat(100)}`)).toBe(3 + 23)
  })
})

describe('shareRoute', () => {
  it('hands photos to the phone’s share sheet for Instagram and copies the caption, which Instagram ignores', () => {
    expect(shareRoute('instagram', phone, photos)).toMatchObject({ copy: true, share: 'files', download: false })
  })
  it('downloads photos and opens Instagram on a computer, even where the browser can share files', () => {
    expect(shareRoute('instagram', windowsChrome, photos)).toMatchObject({ copy: true, download: true, open: 'https://www.instagram.com/' })
    expect(shareRoute('instagram', firefox, photos)).toMatchObject({ download: true })
  })
  it('refuses Instagram without a photo', () => {
    expect(shareRoute('instagram', phone, note)).toEqual({ unavailable: 'Instagram needs a photo or video.' })
  })
  it('pre-fills X and WhatsApp on a computer and still downloads the photos', () => {
    expect(shareRoute('x', firefox, photos)).toMatchObject({ copy: false, download: true, open: xIntentUrl('Sunset at Candolim') })
    expect(shareRoute('whatsapp', firefox, note)).toMatchObject({ download: false, open: whatsappUrl('Best fish thali yet') })
  })
  it('uses Facebook’s link sharer only for a link without photos', () => {
    expect(shareRoute('facebook', firefox, { ...note, link: 'https://x.test/t/goa' })).toMatchObject({ open: 'https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fx.test%2Ft%2Fgoa' })
    expect(shareRoute('facebook', firefox, { ...photos, link: 'https://x.test/t/goa' })).toMatchObject({ open: 'https://www.facebook.com/', download: true })
  })
  it('“More apps” shares files where it can, text where it can’t, and otherwise copies', () => {
    expect(shareRoute('system', windowsChrome, photos)).toMatchObject({ share: 'files' })
    expect(shareRoute('system', { ...firefox, textShare: true }, photos)).toMatchObject({ share: 'text' })
    expect(shareRoute('system', firefox, photos)).toMatchObject({ copy: true, download: true })
  })
})
