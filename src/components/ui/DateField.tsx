import * as Popover from '@radix-ui/react-popover'
import { addDays, addMonths, addYears, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, isValid, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/lib/cn'

const ISO = 'yyyy-MM-dd'
const WEEK = { weekStartsOn: 1 } as const // Monday, as in Indian calendars
const toIso = (d: Date) => format(d, ISO)
const fromIso = (s: string | undefined) => {
  const d = s ? parseISO(s) : undefined
  return d && isValid(d) ? d : undefined
}
/** "Mon, 12 Oct 2026": short enough for a field, unambiguous in every locale. */
const displayDate = (iso: string) => {
  const d = fromIso(iso)
  return d ? format(d, 'EEE, d MMM yyyy') : ''
}

interface CalendarProps {
  /** Selected date, ISO yyyy-mm-dd ("" for none). */
  value: string
  onSelect: (iso: string) => void
  min?: string
  max?: string
  /** Month to show when nothing is selected (defaults to `min`, then today). */
  defaultMonth?: string
}

function Calendar({ value, onSelect, min, max, defaultMonth }: CalendarProps) {
  const start = value || defaultMonth || min || toIso(new Date())
  const [focus, setFocus] = useState(start)
  const grid = useRef<HTMLTableElement>(null)
  const focusDate = fromIso(focus) ?? new Date()
  const month = startOfMonth(focusDate)
  const days = eachDayOfInterval({ start: startOfWeek(month, WEEK), end: endOfWeek(endOfMonth(month), WEEK) })
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7))
  const outOfRange = (iso: string) => (!!min && iso < min) || (!!max && iso > max)

  // Keep DOM focus on the focused day as it moves (including into another month).
  useEffect(() => { grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus() }, [focus])

  const move = (d: Date) => setFocus(toIso(d))
  const onKey = (e: KeyboardEvent) => {
    const keys: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focusDate, -1), ArrowRight: () => addDays(focusDate, 1),
      ArrowUp: () => addDays(focusDate, -7), ArrowDown: () => addDays(focusDate, 7),
      PageUp: () => (e.shiftKey ? addYears(focusDate, -1) : addMonths(focusDate, -1)),
      PageDown: () => (e.shiftKey ? addYears(focusDate, 1) : addMonths(focusDate, 1)),
      Home: () => startOfWeek(focusDate, WEEK), End: () => endOfWeek(focusDate, WEEK),
    }
    const next = keys[e.key]
    if (!next) return
    e.preventDefault()
    move(next())
  }
  const title = format(month, 'MMMM yyyy')

  return (
    <div className="w-[20rem] max-w-[calc(100vw-2rem)] p-3">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => move(addMonths(focusDate, -1))} className="grid size-11 place-items-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg">
          <ChevronLeft aria-hidden className="size-5" />
        </button>
        <p aria-live="polite" className="font-display text-base font-semibold">{title}</p>
        <button type="button" aria-label="Next month" onClick={() => move(addMonths(focusDate, 1))} className="grid size-11 place-items-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg">
          <ChevronRight aria-hidden className="size-5" />
        </button>
      </div>
      <table ref={grid} role="grid" aria-label={title} onKeyDown={onKey} className="w-full border-collapse text-center">
        <thead>
          <tr>
            {weeks[0]!.map((d) => (
              <th key={d.getDay()} scope="col" abbr={format(d, 'EEEE')} className="pb-1 text-xs font-semibold text-fg-muted">{format(d, 'EEEEEE')}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={toIso(week[0]!)}>
              {week.map((d) => {
                const iso = toIso(d)
                const selected = iso === value
                const off = outOfRange(iso)
                return (
                  <td key={iso} role="gridcell" aria-selected={selected} className="p-0">
                    <button
                      type="button" data-date={iso} tabIndex={iso === focus ? 0 : -1}
                      aria-label={format(d, 'EEEE, d MMMM yyyy')} aria-disabled={off || undefined}
                      onClick={() => { if (!off) onSelect(iso); else setFocus(iso) }}
                      className={cn(
                        'mx-auto grid size-11 place-items-center rounded-full text-sm tabular-nums transition-colors duration-fast',
                        !isSameMonth(d, month) && 'text-fg-muted',
                        off ? 'cursor-not-allowed text-fg-muted line-through opacity-50' : 'hover:bg-primary/10 hover:text-primary',
                        selected && 'bg-primary font-semibold text-primary-fg shadow-primary hover:bg-primary hover:text-primary-fg',
                      )}
                    >
                      {format(d, 'd')}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export interface DateFieldProps {
  label: string
  /** ISO yyyy-mm-dd, or "" when not chosen. */
  value: string
  onChange: (iso: string) => void
  min?: string
  max?: string
  /** Month the calendar opens on when nothing is chosen (e.g. the start date, for an end date). */
  defaultMonth?: string
  placeholder?: string
  hint?: string
  error?: string
  disabled?: boolean
  required?: boolean
  id?: string
}

/**
 * A labelled date field whose calendar is drawn by the app (the browser's own date popup can't be styled).
 * The calendar is fully keyboard-operable: arrows move a day/week, Page Up/Down a month (with Shift a year),
 * Home/End the week's ends, Enter or Space picks, Escape closes and returns to the field.
 */
export function DateField({ label, value, onChange, min, max, defaultMonth, placeholder = 'Choose a date', hint, error, disabled, required, id }: DateFieldProps) {
  const auto = useId()
  const fieldId = id ?? auto
  const [open, setOpen] = useState(false)
  const shown = displayDate(value)
  const describedBy = [hint && !error && `${fieldId}-hint`, error && `${fieldId}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className="flex flex-col gap-1.5">
      <label id={`${fieldId}-label`} htmlFor={fieldId} className="text-sm font-semibold">{label}</label>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild disabled={disabled}>
          <button
            id={fieldId} type="button" data-value={value}
            aria-labelledby={`${fieldId}-label ${fieldId}-value`} aria-describedby={describedBy} aria-invalid={!!error} aria-required={required || undefined}
            className={cn(
              'flex min-h-touch w-full items-center gap-2.5 rounded-md border bg-surface px-3.5 text-left text-base text-fg shadow-sm transition-colors duration-fast hover:border-primary/70 focus-visible:border-primary disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-fg-muted',
              error ? 'border-error' : 'border-border-strong',
            )}
          >
            <CalendarDays aria-hidden className="size-5 shrink-0 text-primary" />
            <span id={`${fieldId}-value`} className={cn('min-w-0 truncate', !shown && 'text-fg-muted')}>{shown || placeholder}</span>
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start" sideOffset={6} collisionPadding={16} aria-label={`Choose ${label.toLowerCase()}`}
            onOpenAutoFocus={(e) => e.preventDefault()} // the calendar focuses its own day
            className="z-[55] rounded-lg border border-border bg-surface text-fg shadow-lg"
          >
            <Calendar value={value} min={min} max={max} defaultMonth={defaultMonth} onSelect={(iso) => { onChange(iso); setOpen(false) }} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {hint && !error && <p id={`${fieldId}-hint`} className="text-sm text-fg-muted">{hint}</p>}
      {error && <p id={`${fieldId}-error`} className="text-sm text-error">{error}</p>}
    </div>
  )
}
