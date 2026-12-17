import { useState } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { ArrowDown, ArrowUp, MapPin, Minus, Plus, X } from 'lucide-react'
import { Bot, Hand, Sparkles } from 'lucide-react'
import { EmptyState } from '@/components/feedback/States'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { DateRangeField } from '@/components/ui/DateRangeField'
import { Input, SearchField } from '@/components/ui/Input'
import { OptionCard } from '@/components/ui/OptionCard'
import { Skeleton } from '@/components/ui/Skeleton'
import { useDestinations } from '@/data/queries/catalog'
import { dateInTimezone } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { clock } from '@/services/clock/clock'
import { interestSchema, isCustomDestinationId, type BudgetTier, type CustomDestination, type TravelerGroup } from '@/types'
import { INTEREST_LABELS } from './interestLabels'
import { GROUP_DEFAULT_COUNT, MAX_TRAVELLERS, suggestBudget, type TripDraft } from './schema'
import { thumbnail } from '@/lib/photos/responsive'
import { customDestinationId, fallbackTimezone, resolveDestinations, validTimezone } from '@/lib/customDestinations'
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue'
import { useOnline } from '@/lib/hooks/useOnline'
import { SEARCH_DEBOUNCE_MS, useCitySearch } from '@/features/map/useGeocode'
import { useServices } from '@/services'
import type { CityResult } from '@/services/geocoding/types'

const useDraftForm = () => useFormContext<TripDraft>()

function StepHeading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {hint && <p className="text-fg-muted">{hint}</p>}
    </div>
  )
}

function FieldError({ message }: { message?: string }) {
  return message ? <p role="alert" className="mt-2 text-sm text-error">{message}</p> : null
}

export function DestinationStep() {
  const { control, formState, watch, setValue } = useDraftForm()
  const { data, isPending } = useDestinations()
  const customs = watch('customDestinations') ?? []
  const [term, setTerm] = useState('')
  return (
    <Controller
      control={control}
      name="destinationIds"
      render={({ field: { value, onChange } }) => {
        const chosen = resolveDestinations(value, data, customs)
        const t = term.trim().toLowerCase()
        const matches = (data ?? []).filter((d) => !value.includes(d.id) && (!t || [d.name, d.country, d.region ?? ''].some((s) => s.toLowerCase().includes(t))))
        const move = (i: number, by: number) => {
          const next = [...value]
          ;[next[i], next[i + by]] = [next[i + by]!, next[i]!]
          onChange(next)
        }
        const remove = (id: string) => {
          onChange(value.filter((x) => x !== id))
          if (isCustomDestinationId(id)) setValue('customDestinations', customs.filter((c) => c.id !== id), { shouldDirty: true })
        }
        const addCustom = (c: CustomDestination) => {
          if (value.includes(c.id)) return setTerm('')
          setValue('customDestinations', [...customs.filter((x) => x.id !== c.id), c], { shouldDirty: true })
          onChange([...value, c.id])
          setTerm('')
        }
        return (
          <div>
            <StepHeading title="Where are you going?" hint="Add one place, or several to build a route like Delhi → Jaipur → Udaipur. Any town or city works." />
            {chosen.length > 0 && (
              <ol aria-label="Your route" className="mb-4 space-y-2">
                {chosen.map((d, i) => (
                  <li key={d.id} className="flex items-center gap-2 rounded-lg border border-border bg-surface p-2 pl-3">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-fg">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{d.name}</span>
                      <span className="block text-sm text-fg-muted">{isCustomDestinationId(d.id) ? `${d.region ? `${d.region}, ` : ''}${d.country} · not in our guide` : d.country}</span>
                    </span>
                    <Button size="icon" variant="ghost" aria-label={`Move ${d.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp aria-hidden className="size-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label={`Move ${d.name} down`} disabled={i === chosen.length - 1} onClick={() => move(i, 1)}><ArrowDown aria-hidden className="size-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label={`Remove ${d.name}`} onClick={() => remove(d.id)}><X aria-hidden className="size-4" /></Button>
                  </li>
                ))}
              </ol>
            )}
            <SearchField label="Search destinations" placeholder="Goa, Hampi, Gangtok, any town…" value={term} onChange={(e) => setTerm(e.target.value)} />
            <div className="mt-3 space-y-4">
              {isPending ? (
                <div className="space-y-2"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
              ) : matches.length > 0 ? (
                <ul aria-label="In our guide" className="grid gap-2 sm:grid-cols-2">
                  {matches.map((d) => (
                    <li key={d.id}>
                      <button type="button" onClick={() => { onChange([...value, d.id]); setTerm('') }} className="flex min-h-touch w-full items-center gap-3 rounded-lg border border-border bg-surface p-2 text-left hover:bg-surface-2">
                        <img src={thumbnail(d.heroImage)} alt="" className="size-12 shrink-0 rounded-md object-cover" />
                        <span className="min-w-0 flex-1"><span className="block font-medium">{d.name}</span><span className="block truncate text-sm text-fg-muted">{d.region ?? d.country}</span></span>
                        <Plus aria-hidden className="size-4 text-fg-muted" /><span className="sr-only">Add {d.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : !t ? (
                <EmptyState title="All destinations added" className="py-6" />
              ) : null}
              {t.length >= 2 && (
                <OtherCities term={term} exclude={[...(data ?? []).map((d) => d.name), ...chosen.map((d) => d.name)]} onAdd={addCustom} guideMatches={matches.length} />
              )}
            </div>
            <FieldError message={formState.errors.destinationIds?.message as string | undefined} />
          </div>
        )
      }}
    />
  )
}

/** Towns and cities outside the guide, found by place search. Choosing one looks up its timezone (the trip's clock). */
function OtherCities({ term, exclude, onAdd, guideMatches }: { term: string; exclude: string[]; onAdd: (c: CustomDestination) => void; guideMatches: number }) {
  const { geocoding } = useServices()
  const online = useOnline()
  const query = useDebouncedValue(term.trim(), SEARCH_DEBOUNCE_MS)
  const search = useCitySearch(query, online)
  const [adding, setAdding] = useState<string>()
  const known = new Set(exclude.map((n) => n.toLowerCase()))
  const results = (search.data ?? []).filter((c) => !known.has(c.name.toLowerCase()))
  const settled = query === term.trim() && !search.isFetching

  const add = async (c: CityResult) => {
    setAdding(c.id)
    try {
      const tz = validTimezone(await geocoding.timezoneAt(c.point).catch(() => undefined)) ?? fallbackTimezone(c.country, c.point)
      onAdd({ id: customDestinationId(c.name, c.point), name: c.name, region: c.region, country: c.country, location: c.point, timezone: tz })
    } finally {
      setAdding(undefined)
    }
  }

  return (
    <section aria-labelledby="other-cities-h" className="space-y-2">
      <h3 id="other-cities-h" className="text-sm font-semibold text-fg-muted">Other towns and cities</h3>
      {!online ? (
        <p className="text-sm text-fg-muted">Connect to the internet to search places outside our guide.</p>
      ) : search.isError ? (
        <p className="text-sm text-fg-muted">Couldn’t search other places right now. Try again in a moment.</p>
      ) : !settled && results.length === 0 ? (
        <div className="space-y-2" aria-busy="true" aria-label="Searching other places"><Skeleton className="h-12" /></div>
      ) : results.length === 0 ? (
        guideMatches === 0
          ? <EmptyState title={`No places match “${term.trim()}”`} description="Try a different spelling, or the nearest town." className="py-6" />
          : <p className="text-sm text-fg-muted">No other towns match.</p>
      ) : (
        <>
          <ul aria-label="Other towns and cities" className="grid gap-2 sm:grid-cols-2">
            {results.map((c) => (
              <li key={c.id}>
                <button
                  type="button" disabled={!!adding} onClick={() => void add(c)}
                  className="flex min-h-touch w-full items-center gap-3 rounded-lg border border-border bg-surface p-2 text-left hover:bg-surface-2 disabled:opacity-60"
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-md bg-surface-2"><MapPin aria-hidden className="size-5 text-primary" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{c.name}</span>
                    <span className="block truncate text-sm text-fg-muted">{[c.region, c.country].filter(Boolean).join(', ')}</span>
                  </span>
                  {adding === c.id ? <span className="text-sm text-fg-muted">Adding…</span> : <Plus aria-hidden className="size-4 text-fg-muted" />}
                  <span className="sr-only">Add {c.name}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-fg-muted">Not in our guide yet: you’ll get the map, weather and AI planning, but no hotel or transport listings.</p>
          <p className="text-xs text-fg-muted">{geocoding.attribution}</p>
        </>
      )}
    </section>
  )
}

export function DatesStep() {
  const { control, formState } = useDraftForm()
  const today = dateInTimezone(clock.now(), 'UTC')
  return (
    <div>
      <StepHeading title="When are you travelling?" hint="Pick the first and last day. We’ll work out the length." />
      <Controller
        control={control}
        name="start"
        render={({ field: start }) => (
          <Controller
            control={control}
            name="end"
            render={({ field: end }) => (
              <DateRangeField
                start={start.value} end={end.value} min={today}
                onChange={(r) => { start.onChange(r.start); end.onChange(r.end) }}
                errors={{ start: formState.errors.start?.message, end: formState.errors.end?.message }}
              />
            )}
          />
        )}
      />
    </div>
  )
}

const GROUPS: Array<{ id: TravelerGroup; label: string; fixed?: number }> = [
  { id: 'solo', label: 'Solo', fixed: 1 }, { id: 'couple', label: 'Couple', fixed: 2 }, { id: 'friends', label: 'Friends' }, { id: 'family', label: 'Family' }, { id: 'custom', label: 'Custom' },
]

export function TravellersStep() {
  const { control, setValue, watch, formState } = useDraftForm()
  const group = watch('group')
  const count = watch('count')
  const fixed = GROUPS.find((g) => g.id === group)?.fixed
  return (
    <div>
      <StepHeading title="Who’s coming?" />
      <div role="radiogroup" aria-label="Travel group" className="flex flex-wrap gap-2">
        {GROUPS.map((g) => (
          <Chip key={g.id} role="radio" aria-checked={group === g.id} selected={group === g.id} onClick={() => { setValue('group', g.id, { shouldDirty: true }); setValue('count', g.fixed ?? GROUP_DEFAULT_COUNT[g.id], { shouldValidate: true }) }}>{g.label}</Chip>
        ))}
      </div>
      <div className="mt-6">
        <p id="count-label" className="mb-2 text-sm font-medium">Number of travellers</p>
        <Controller
          control={control}
          name="count"
          render={({ field }) => (
            <div role="group" aria-labelledby="count-label" className="inline-flex items-center gap-3">
              <Button variant="secondary" size="icon" aria-label="Fewer travellers" disabled={fixed !== undefined || count <= 1} onClick={() => field.onChange(Math.max(1, count - 1))}><Minus aria-hidden className="size-4" /></Button>
              <span aria-live="polite" className="min-w-8 text-center text-xl font-semibold">{count}</span>
              <Button variant="secondary" size="icon" aria-label="More travellers" disabled={fixed !== undefined || count >= MAX_TRAVELLERS} onClick={() => field.onChange(Math.min(MAX_TRAVELLERS, count + 1))}><Plus aria-hidden className="size-4" /></Button>
            </div>
          )}
        />
        {fixed !== undefined && <p className="mt-2 text-sm text-fg-muted">Choose Friends, Family or Custom to change the number.</p>}
        <FieldError message={formState.errors.count?.message} />
      </div>
    </div>
  )
}

const TIERS: Array<{ id: BudgetTier; title: string; hint: string }> = [
  { id: 'economy', title: 'Economy', hint: 'Hostels, local food, public transport' },
  { id: 'comfort', title: 'Comfort', hint: 'Good 3–4★ stays, a mix of restaurants' },
  { id: 'premium', title: 'Premium', hint: 'Boutique stays, private transfers, nicer dining' },
  { id: 'luxury', title: 'Luxury', hint: 'Top resorts and experiences' },
]

export function BudgetStep() {
  const { control, register, watch, formState } = useDraftForm()
  const { data: destinations } = useDestinations()
  const [ids, tier, count, start, end, customs] = watch(['destinationIds', 'tier', 'count', 'start', 'end', 'customDestinations'])
  const first = resolveDestinations(ids.slice(0, 1), destinations, customs)[0]
  const suggestion = first ? suggestBudget(first.estimatedDailyBudget.amount, count, start, end, tier) : null
  return (
    <div>
      <StepHeading title="What’s your budget style?" hint="This shapes the places and stays we suggest." />
      <Controller
        control={control}
        name="tier"
        render={({ field }) => (
          <div role="radiogroup" aria-label="Budget style" className="grid gap-2 sm:grid-cols-2">
            {TIERS.map((t) => <OptionCard key={t.id} selected={field.value === t.id} onSelect={() => field.onChange(t.id)} title={t.title} description={t.hint} />)}
          </div>
        )}
      />
      <div className="mt-6 max-w-sm">
        <Input
          label="Total budget (₹), optional" inputMode="numeric" placeholder={suggestion ? `e.g. ${suggestion}` : 'e.g. 60000'}
          hint={suggestion ? `Typical for ${count} ${count === 1 ? 'traveller' : 'travellers'}: about ${formatMoney({ amount: suggestion, currency: 'INR' })}` : 'Leave blank to decide later.'}
          error={formState.errors.customBudget?.message} {...register('customBudget')}
        />
      </div>
    </div>
  )
}

export function InterestsStep() {
  const { control } = useDraftForm()
  return (
    <Controller
      control={control}
      name="interests"
      render={({ field: { value, onChange } }) => (
        <div>
          <StepHeading title="What do you love doing?" hint="Pick a few. You can skip this and add them later." />
          <div role="group" aria-label="Interests" className="flex flex-wrap gap-2">
            {interestSchema.options.map((i) => (
              <Chip key={i} selected={value.includes(i)} onClick={() => onChange(value.includes(i) ? value.filter((x) => x !== i) : [...value, i])}>{INTEREST_LABELS[i]}</Chip>
            ))}
          </div>
        </div>
      )}
    />
  )
}

export function StyleStep() {
  const { control } = useDraftForm()
  return (
    <Controller
      control={control}
      name="style"
      render={({ field }) => (
        <div>
          <StepHeading title="How should we plan it?" hint="You can always change things later." />
          <div role="radiogroup" aria-label="Planning style" className="space-y-2">
            <OptionCard selected={field.value === 'hybrid'} onSelect={() => field.onChange('hybrid')} icon={<Sparkles className="size-5" />} title="AI + manual (recommended)" description="We draft a day-by-day plan, you refine every detail." />
            <OptionCard selected={field.value === 'ai'} onSelect={() => field.onChange('ai')} icon={<Bot className="size-5" />} title="Let AI plan it" description="A complete itinerary from your answers. You can still edit it." />
            <OptionCard selected={field.value === 'manual'} onSelect={() => field.onChange('manual')} icon={<Hand className="size-5" />} title="Build it manually" description="Start with empty days and add places yourself." />
          </div>
        </div>
      )}
    />
  )
}
