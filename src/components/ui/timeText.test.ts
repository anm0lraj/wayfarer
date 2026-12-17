import { describe, expect, it } from 'vitest'
import { parseTime, timeSlots } from './timeText'

describe('parseTime', () => {
  it.each([
    ['9', '09:00'], ['09:30', '09:30'], ['930', '09:30'], ['9.30', '09:30'], ['9 30', '09:30'], ['1830', '18:30'],
    ['6:30 pm', '18:30'], ['6.30p', '18:30'], ['6:30 p.m.', '18:30'], ['12am', '00:00'], ['12 pm', '12:00'], ['0:05', '00:05'], [' 23:59 ', '23:59'],
  ])('%s → %s', (raw, out) => expect(parseTime(raw)).toBe(out))

  it.each(['', 'noon', '24:00', '9:60', '13pm', '0am', '12345', '9:3'])('rejects %s', (raw) => expect(parseTime(raw)).toBeUndefined())
})

describe('timeSlots', () => {
  it('lists the day in steps', () => {
    expect(timeSlots(15)).toHaveLength(96)
    expect(timeSlots(30).slice(0, 3)).toEqual(['00:00', '00:30', '01:00'])
    expect(timeSlots(15).at(-1)).toBe('23:45')
  })
})
