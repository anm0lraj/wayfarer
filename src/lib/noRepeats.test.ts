import { describe, expect, it } from 'vitest'
import type { NewItemInput } from '@/types'
import { withoutRepeats } from './noRepeats'

const item = (title: string, category: NewItemInput['category'], placeId?: string): NewItemInput => ({ title, startTime: '10:00', durationMin: 60, category, placeId })

describe('withoutRepeats', () => {
  it('keeps each place once across the days and skips places the trip already has', () => {
    const days = withoutRepeats([
      { items: [item('Amber Fort', 'sightseeing', 'p-amber'), item('Dinner', 'food'), item('Hawa Mahal', 'sightseeing', 'p-hawa')] },
      { items: [item('Amber Fort', 'sightseeing', 'p-amber'), item('Dinner', 'food'), item('Stay', 'lodging'), item('Stay', 'lodging')] },
    ], [{ title: 'Hawa Mahal photo stop', placeId: 'p-hawa' }])
    expect(days[0]!.items.map((i) => i.title)).toEqual(['Amber Fort', 'Dinner'])
    expect(days[1]!.items.map((i) => i.title)).toEqual(['Dinner', 'Stay', 'Stay'])
  })

  it('treats the same named activity without a place as a repeat', () => {
    const [day] = withoutRepeats([{ items: [item('Dinner at Chokhi Dhani', 'food')] }], [{ title: 'dinner at chokhi dhani' }])
    expect(day!.items).toEqual([])
  })
})
