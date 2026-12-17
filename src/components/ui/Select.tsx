import * as RadixSelect from '@radix-ui/react-select'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import { useId } from 'react'
import { cn } from '@/lib/cn'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
  /** Options with the same group are listed under that heading (like <optgroup>). */
  group?: string
}

export interface SelectProps {
  label: string
  value: string
  onValueChange: (value: string) => void
  options: SelectOption[]
  /** Shown when `value` matches no option. */
  placeholder?: string
  hint?: string
  error?: string
  hideLabel?: boolean
  disabled?: boolean
  id?: string
  /** Submitted with a native form, like a <select>'s name. */
  name?: string
  /** Classes for the field's trigger (e.g. a width). */
  className?: string
  /** Label beside the field instead of above it, for compact toolbars ("Sort", "Add to"). */
  inline?: boolean
}

// Radix reserves "" for "nothing chosen" (it shows the placeholder), but our forms use "" for options such as
// "None", so it is swapped for a token. A value that matches no option is passed as "" so the placeholder shows.
const EMPTY = '__empty__'
const enc = (v: string) => (v === '' ? EMPTY : v)
const dec = (v: string) => (v === EMPTY ? '' : v)

/**
 * A labelled dropdown in the app's own style, replacing the native <select> whose option list the browser draws.
 * Built on Radix Select: arrow keys, typeahead, Home/End, Escape and focus return work as in a native select.
 */
function Item({ o }: { o: SelectOption }) {
  return (
    <RadixSelect.Item
      value={enc(o.value)} disabled={o.disabled}
      className="relative flex min-h-touch cursor-pointer select-none items-center rounded-md py-2 pl-9 pr-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary data-[disabled]:pointer-events-none data-[highlighted]:bg-surface-2 data-[state=checked]:font-semibold data-[state=checked]:text-primary data-[disabled]:opacity-40"
    >
      <RadixSelect.ItemIndicator className="absolute left-3 inline-flex"><Check aria-hidden className="size-4" /></RadixSelect.ItemIndicator>
      <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
    </RadixSelect.Item>
  )
}

/** Consecutive options of the same group, in order. */
function groupsOf(options: SelectOption[]): Array<{ group?: string; options: SelectOption[] }> {
  const out: Array<{ group?: string; options: SelectOption[] }> = []
  for (const o of options) {
    const last = out.at(-1)
    if (last && last.group === o.group) last.options.push(o)
    else out.push({ group: o.group, options: [o] })
  }
  return out
}

export function Select({ label, value, onValueChange, options, placeholder = 'Choose…', hint, error, hideLabel, disabled, id, name, className, inline }: SelectProps) {
  const auto = useId()
  const fieldId = id ?? auto
  const describedBy = [hint && !error && `${fieldId}-hint`, error && `${fieldId}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className={inline ? 'flex items-center gap-2' : 'flex flex-col gap-1.5'}>
      <label id={`${fieldId}-label`} htmlFor={fieldId} className={cn(inline ? 'shrink-0 text-sm text-fg-muted' : 'text-sm font-semibold', hideLabel && 'sr-only')}>{label}</label>
      <RadixSelect.Root value={options.some((o) => o.value === value) ? enc(value) : ''} onValueChange={(v) => onValueChange(dec(v))} disabled={disabled} name={name}>
        <RadixSelect.Trigger
          id={fieldId}
          aria-labelledby={`${fieldId}-label`}
          aria-describedby={describedBy}
          aria-invalid={!!error}
          className={cn(
            'flex min-h-touch items-center justify-between gap-2 rounded-md border bg-surface px-3.5 text-left text-base text-fg shadow-sm transition-colors duration-fast hover:border-primary/70 focus-visible:border-primary disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-fg-muted data-[placeholder]:text-fg-muted',
            error ? 'border-error' : 'border-border-strong',
            inline ? 'w-auto text-sm' : 'w-full',
            className,
          )}
        >
          <span className="min-w-0 truncate"><RadixSelect.Value placeholder={placeholder} /></span>
          <RadixSelect.Icon><ChevronDown aria-hidden className="size-4 shrink-0 text-fg-muted" /></RadixSelect.Icon>
        </RadixSelect.Trigger>
        <RadixSelect.Portal>
          <RadixSelect.Content
            position="popper" sideOffset={6}
            className="z-[55] max-h-[min(var(--radix-select-content-available-height),22rem)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-border bg-surface text-fg shadow-lg"
          >
            <RadixSelect.ScrollUpButton className="flex h-7 items-center justify-center text-fg-muted"><ChevronUp aria-hidden className="size-4" /></RadixSelect.ScrollUpButton>
            <RadixSelect.Viewport className="p-1">
              {groupsOf(options).map((g, i) => g.group ? (
                <RadixSelect.Group key={`${g.group}-${i}`}>
                  <RadixSelect.Label className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">{g.group}</RadixSelect.Label>
                  {g.options.map((o) => <Item key={o.value} o={o} />)}
                </RadixSelect.Group>
              ) : g.options.map((o) => <Item key={o.value} o={o} />))}
            </RadixSelect.Viewport>
            <RadixSelect.ScrollDownButton className="flex h-7 items-center justify-center text-fg-muted"><ChevronDown aria-hidden className="size-4" /></RadixSelect.ScrollDownButton>
          </RadixSelect.Content>
        </RadixSelect.Portal>
      </RadixSelect.Root>
      {hint && !error && <p id={`${fieldId}-hint`} className="text-sm text-fg-muted">{hint}</p>}
      {error && <p id={`${fieldId}-error`} className="text-sm text-error">{error}</p>}
    </div>
  )
}
