import * as Popover from '@radix-ui/react-popover'
import { Clock } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'
import { parseTime, timeSlots } from './timeText'

export interface TimeFieldProps {
  label: string
  /** 24-hour "HH:mm" ("" when empty). */
  value: string
  /** Called with "HH:mm" once the text reads as a time, otherwise with the text as typed (so validation can flag it). */
  onChange: (value: string) => void
  onBlur?: () => void
  hint?: string
  error?: string
  /** Minutes between the times in the list. */
  step?: number
  disabled?: boolean
  id?: string
  name?: string
}

/** The list of times: a listbox moved with the arrow keys, Home/End and Page Up/Down; Enter or Space picks. */
function TimeList({ value, step, label, onPick }: { value: string; step: number; label: string; onPick: (t: string) => void }) {
  const slots = timeSlots(step)
  const nearest = value ? slots.reduce((best, t) => (Math.abs(minutes(t) - minutes(value)) < Math.abs(minutes(best) - minutes(value)) ? t : best), slots[0]!) : '09:00'
  const [active, setActive] = useState(nearest)
  const list = useRef<HTMLUListElement>(null)
  const first = useRef(true)
  // Focus the active time and keep it in view inside the list (not by scrolling the page or sheet behind it). Waits a
  // frame: the popover is still being placed when the list mounts, and focusing it then does nothing.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const ul = list.current
      const el = ul?.querySelector<HTMLElement>(`[data-time="${active}"]`)
      if (!ul || !el) return
      el.focus({ preventScroll: true })
      if (first.current) ul.scrollTop = el.offsetTop - (ul.clientHeight - el.offsetHeight) / 2 // open centred on the current time
      else if (el.offsetTop < ul.scrollTop) ul.scrollTop = el.offsetTop
      else if (el.offsetTop + el.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = el.offsetTop + el.offsetHeight - ul.clientHeight
      first.current = false
    })
    return () => cancelAnimationFrame(frame)
  }, [active])

  const onKey = (e: KeyboardEvent) => {
    const i = slots.indexOf(active)
    const to: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, PageDown: i + 4, PageUp: i - 4, Home: 0, End: slots.length - 1 }
    if (e.key in to) {
      e.preventDefault()
      setActive(slots[Math.max(0, Math.min(slots.length - 1, to[e.key]!))]!)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onPick(active)
    }
  }
  return (
    <ul ref={list} role="listbox" aria-label={label} onKeyDown={onKey} className="relative max-h-72 w-40 overflow-y-auto p-1">
      {slots.map((t) => (
        <li
          key={t} role="option" data-time={t} aria-selected={t === value} tabIndex={t === active ? 0 : -1}
          onClick={() => onPick(t)}
          className={cn(
            'flex min-h-touch cursor-pointer items-center rounded-md px-3 text-base tabular-nums outline-none hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
            t === value && 'bg-primary/10 font-semibold text-primary',
          )}
        >
          {t}
        </li>
      ))}
    </ul>
  )
}

const minutes = (t: string) => {
  const [h = 0, m = 0] = t.split(':').map(Number)
  return h * 60 + m
}

/**
 * A labelled 24-hour time field in the app's style (the browser's time popup can't be styled). Type a time the way
 * you'd write it ("930", "6.30 pm") and it is tidied to "HH:mm" when you leave the field, or pick from the list.
 */
export function TimeField({ label, value, onChange, onBlur, hint, error, step = 15, disabled, id, name }: TimeFieldProps) {
  const auto = useId()
  const fieldId = id ?? auto
  const [text, setText] = useState(value ?? '')
  const [open, setOpen] = useState(false)
  const typing = useRef(false)
  useEffect(() => { if (!typing.current) setText(value ?? '') }, [value]) // follow outside changes, not our own keystrokes
  const describedBy = [`${fieldId}-format`, hint && !error && `${fieldId}-hint`, error && `${fieldId}-error`].filter(Boolean).join(' ')

  const pick = (t: string) => { setText(t); onChange(t); setOpen(false) }
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className="text-sm font-semibold">{label}</label>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Anchor asChild>
          <div className="relative">
            <input
              id={fieldId} name={name} type="text" inputMode="numeric" autoComplete="off" placeholder="HH:mm" disabled={disabled}
              value={text} aria-describedby={describedBy} aria-invalid={!!error}
              onFocus={() => { typing.current = true }}
              onChange={(e) => { setText(e.target.value); onChange(parseTime(e.target.value) ?? e.target.value) }}
              onBlur={() => { typing.current = false; const t = parseTime(text); if (t) { setText(t); if (t !== value) onChange(t) } onBlur?.() }}
              className={cn(
                'min-h-touch w-full rounded-md border bg-surface pl-3.5 pr-12 text-base tabular-nums text-fg shadow-sm transition-colors duration-fast placeholder:text-fg-muted hover:border-primary/70 focus-visible:border-primary disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-fg-muted',
                error ? 'border-error' : 'border-border-strong',
              )}
            />
            <Popover.Trigger asChild disabled={disabled}>
              <button type="button" aria-label={`Choose ${label.toLowerCase()} from a list`} className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-primary hover:bg-primary/10 disabled:text-fg-muted">
                <Clock aria-hidden className="size-5" />
              </button>
            </Popover.Trigger>
          </div>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content
            align="end" sideOffset={6} collisionPadding={16} aria-label={`Choose ${label.toLowerCase()}`}
            onOpenAutoFocus={(e) => e.preventDefault()} // the list focuses the current time itself
            className="z-[55] rounded-lg border border-border bg-surface text-fg shadow-lg"
          >
            <TimeList value={parseTime(text) ?? value} step={step} label={label} onPick={pick} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <span id={`${fieldId}-format`} className="sr-only">24-hour time, like 18:30</span>
      {hint && !error && <p id={`${fieldId}-hint`} className="text-sm text-fg-muted">{hint}</p>}
      {error && <p id={`${fieldId}-error`} className="text-sm text-error">{error}</p>}
    </div>
  )
}
