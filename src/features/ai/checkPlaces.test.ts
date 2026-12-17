import { describe, expect, it, vi } from 'vitest'
import type { GeocodingService } from '@/services/geocoding/types'
import type { Destination, NewItemInput } from '@/types'
import { checkDraftPlaces } from './checkPlaces'

const city = { id: 'cd-hampi-1', name: 'Hampi', country: 'India', location: { lat: 15.335, lng: 76.46 } } as Destination
const item = (title: string, category: NewItemInput['category']): NewItemInput => ({ title, startTime: '10:00', durationMin: 60, category })

function geocoder(found: Record<string, { lat: number; lng: number }>): GeocodingService {
  return {
    attribution: '', reverse: vi.fn(), searchCities: vi.fn(), timezoneAt: vi.fn(),
    search: vi.fn(async (q: string) => {
      const name = q.split(',')[0]!
      return found[name] ? [{ id: name, name, address: `${name}, Hampi, India`, point: found[name]! }] : []
    }),
  }
}

describe('checkDraftPlaces', () => {
  it('pins places found near the city, drops invented or far-away ones, and leaves meals and free time alone', async () => {
    const geo = geocoder({ 'Virupaksha Temple': { lat: 15.335, lng: 76.459 }, 'Hampi Bazaar': { lat: 26.9, lng: 75.8 } }) // the bazaar "found" in Jaipur
    const progress: string[] = []
    const { days, dropped } = await checkDraftPlaces(
      [{ items: [item('Virupaksha Temple', 'sightseeing'), item('Lunch', 'food'), item('Glass Palace of Hampi', 'sightseeing')] }, { items: [item('Hampi Bazaar', 'shopping'), item('Free time', 'free_time')] }],
      city, geo, { onProgress: (n, of) => progress.push(`${n}/${of}`) },
    )
    expect(days[0]!.items.map((i) => i.title)).toEqual(['Virupaksha Temple', 'Lunch'])
    expect(days[0]!.items[0]!.customLocation).toEqual({ name: 'Virupaksha Temple', address: 'Virupaksha Temple, Hampi, India', point: { lat: 15.335, lng: 76.459 } })
    expect(days[1]!.items.map((i) => i.title)).toEqual(['Free time'])
    expect(dropped).toEqual(['Glass Palace of Hampi', 'Hampi Bazaar'])
    expect(progress).toEqual(['1/3', '2/3', '3/3'])
    expect(geo.search).toHaveBeenCalledWith('Virupaksha Temple, Hampi', city.location, undefined)
  })

  it('drops a place when the lookup fails, but stops on cancel', async () => {
    const failing = { ...geocoder({}), search: vi.fn(async () => { throw new Error('503') }) }
    expect((await checkDraftPlaces([{ items: [item('Stepped Tank', 'sightseeing')] }], city, failing)).days[0]!.items).toEqual([])
    const cancelled = { ...geocoder({}), search: vi.fn(async () => { throw new DOMException('Aborted', 'AbortError') }) }
    await expect(checkDraftPlaces([{ items: [item('Stepped Tank', 'sightseeing')] }], city, cancelled)).rejects.toThrow('Aborted')
  })
})
