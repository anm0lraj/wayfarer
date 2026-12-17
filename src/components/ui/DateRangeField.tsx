import { DateField } from './DateField'
import { addDays, tripLengthDays } from '@/lib/dates'

interface DateRangeFieldProps {
  start: string
  end: string
  onChange: (range: { start: string; end: string }) => void
  min?: string
  errors?: { start?: string; end?: string }
}

/**
 * Start/end date pair on the app's own calendar (`DateField`, keyboard-operable). The end calendar opens on the
 * start's month and can't go before it. Moving the start past the end pulls the end along; the duration is always shown.
 */
export function DateRangeField({ start, end, onChange, min, errors }: DateRangeFieldProps) {
  const days = start && end && end >= start ? tripLengthDays(start, end) : null
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <DateField
          label="Start date" value={start} min={min} error={errors?.start}
          onChange={(v) => onChange({ start: v, end: end && end < v ? v : end })}
        />
        <DateField label="End date" value={end} min={start || min} defaultMonth={start} error={errors?.end} onChange={(v) => onChange({ start, end: v })} />
      </div>
      <p aria-live="polite" className="text-sm font-medium text-primary">
        {days ? `${days} ${days === 1 ? 'day' : 'days'} · ${Math.max(days - 1, 0)} ${days === 2 ? 'night' : 'nights'}` : ' '}
      </p>
      <div className="flex flex-wrap gap-2 text-sm">
        {[3, 5, 7].map((n) => (
          <button
            key={n} type="button" disabled={!start}
            onClick={() => onChange({ start, end: addDays(start, n - 1) })}
            className="min-h-touch rounded-full border border-border-strong bg-surface px-4 font-semibold text-fg transition-colors duration-fast hover:border-primary hover:bg-primary/5 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {n} days
          </button>
        ))}
      </div>
    </div>
  )
}
