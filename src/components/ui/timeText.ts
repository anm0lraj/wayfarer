/**
 * Reads a typed time the way people write it and returns 24-hour "HH:mm", or undefined if it isn't a time.
 * "9" → 09:00, "930" / "9.30" / "9 30" → 09:30, "1830" → 18:30, "6:30 pm" / "6.30p" → 18:30, "12am" → 00:00.
 */
export function parseTime(raw: string): string | undefined {
  const m = raw.trim().toLowerCase().replace(/\s+/g, ' ').match(/^(\d{1,4})(?:[:. ](\d{2}))?\s*(a|am|p|pm)?\.?m?\.?$/)
  if (!m) return undefined
  const ap = m[3]
  let a = m[1] ?? ''
  let b = m[2]
  if (!b && a.length > 2) { b = a.slice(-2); a = a.slice(0, -2) } // "930", "1830"
  if (a.length > 2) return undefined
  let h = Number(a)
  const min = b ? Number(b) : 0
  if (min > 59) return undefined
  if (ap) {
    if (h < 1 || h > 12) return undefined
    h = (h % 12) + (ap.startsWith('p') ? 12 : 0)
  }
  if (h > 23) return undefined
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

/** Every `step` minutes of a day, "00:00" … "23:45". */
export const timeSlots = (step = 15): string[] =>
  Array.from({ length: Math.floor(1440 / step) }, (_, i) => `${String(Math.floor((i * step) / 60)).padStart(2, '0')}:${String((i * step) % 60).padStart(2, '0')}`)
