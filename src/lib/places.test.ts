import { describe, expect, it } from 'vitest'
import { placeName } from './places'

describe('placeName', () => {
  it('adds the country unless the place is the country', () => {
    expect(placeName({ name: 'Goa', country: 'India' })).toBe('Goa, India')
    expect(placeName({ name: 'Japan', country: 'Japan' })).toBe('Japan')
    expect(placeName({ name: 'Goa' })).toBe('Goa')
  })
})
