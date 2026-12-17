import { describe, expect, it } from 'vitest'
import { customDestinationSchema, type CustomDestination, type Destination } from '@/types'
import { customDestinationId, customIllustration, customToDestination, fallbackTimezone, resolveDestinations, validTimezone } from './customDestinations'

const hampi: CustomDestination = { id: customDestinationId('Hampi', { lat: 15.335, lng: 76.46 }), name: 'Hampi', region: 'Karnataka', country: 'India', location: { lat: 15.335, lng: 76.46 }, timezone: 'Asia/Kolkata' }

describe('cities outside the guide', () => {
  it('get a stable id from name and position that the schema accepts', () => {
    expect(hampi.id).toMatch(/^cd-hampi-[a-z0-9]+$/)
    expect(customDestinationId('Hampi', { lat: 15.3351, lng: 76.4602 })).toBe(hampi.id) // same town, found again
    expect(customDestinationId('Hampi', { lat: 18, lng: 76 })).not.toBe(hampi.id)
    expect(customDestinationId('São Tomé', { lat: 0.33, lng: 6.73 })).toMatch(/^cd-sao-tome-/)
    expect(customDestinationSchema.safeParse(hampi).success).toBe(true)
    expect(customDestinationSchema.safeParse({ ...hampi, id: 'goa' }).success).toBe(false) // can't pose as a guide id
  })

  it('look like destinations, with the found photo or an illustration', () => {
    const d = customToDestination(hampi)
    expect(d).toMatchObject({ id: hampi.id, name: 'Hampi', country: 'India', timezone: 'Asia/Kolkata', overview: '', travelTips: [] })
    expect(d.heroImage).toBe(customIllustration(hampi))
    const photo = { url: 'https://images.unsplash.com/photo-9?w=1280', width: 1280, height: 853, alt: 'Ruins', credit: { name: 'A', provider: 'Unsplash', providerUrl: 'https://unsplash.com/', photoUrl: 'https://unsplash.com/photos/9' } }
    expect(customToDestination({ ...hampi, autoPhoto: { query: 'Hampi, India', photo } }).heroImage).toBe(photo.url)
  })

  it('resolve in route order with guide destinations', () => {
    const goa = { id: 'goa', name: 'Goa' } as Destination
    expect(resolveDestinations([hampi.id, 'goa', 'cd-missing-1'], [goa], [hampi]).map((d) => d.name)).toEqual(['Hampi', 'Goa'])
  })

  it('fall back to a sensible timezone when the lookup fails', () => {
    expect(fallbackTimezone('India', { lat: 15, lng: 76 })).toBe('Asia/Kolkata')
    expect(fallbackTimezone('Nepal', { lat: 27.7, lng: 85.3 })).toBe('Etc/GMT-6')
    expect(fallbackTimezone('Portugal', { lat: 38.7, lng: -9.1 })).toBe('Etc/GMT+1')
    expect(validTimezone('Asia/Kathmandu')).toBe('Asia/Kathmandu')
    expect(validTimezone('Mars/Olympus')).toBeUndefined()
  })
})
