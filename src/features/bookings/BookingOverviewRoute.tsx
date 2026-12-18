import { Bed, Bus, Car, ClipboardCheck, MapPinned, Plane, Plus, Ticket, TrainFront } from 'lucide-react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { toast } from '@/components/feedback/toast'
import { ErrorState } from '@/components/feedback/States'
import { Section } from '@/components/layout/Section'
import { Button } from '@/components/ui/Button'
import { Skeleton, SkeletonGroup } from '@/components/ui/Skeleton'
import { useOwnBookingActions, useRemoveBooking, useSaveBooking } from '@/data/queries/bookings'
import { useDestination } from '@/data/queries/catalog'
import { useTripPlan } from '@/data/queries/plan'
import type { TripWithState } from '@/data/queries/trips'
import { zonedIso } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { BookingCard, DemoBadge } from './BookingCard'
import { bookableItems } from './bookable'
import { bookingCost, isRealBooking } from './own'
import { OwnBookingSheet } from './OwnBookingSheet'
import { HandoffPrompt } from './BookElsewhere'
import { bookingHandoff } from './handoff'
import { OWN_KINDS } from './own'
import type { Booking, ItineraryDay, ItineraryItem } from '@/types'


function Empty({ icon: Icon, text, action }: { icon: typeof Plane; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border p-4">
      <p className="flex items-center gap-2 text-fg-muted"><Icon aria-hidden className="size-5" /> {text}</p>
      {action}
    </div>
  )
}

/** One booking type: what is saved, or a compact empty row with its search link beside it. */
function Saved({ title, description, bookings, icon, empty, find, ...card }: {
  title: string
  description?: string
  bookings: Booking[]
  icon: typeof Plane
  empty: string
  find: React.ReactNode
  tz: string
  onRemove: (b: Booking) => void
  removing: boolean
  onMarkBooked: (b: Booking) => void
  handoff?: React.ComponentProps<typeof BookingCard>['handoff']
}) {
  const link = <Button asChild variant="secondary" size="sm">{find}</Button>
  return (
    <Section title={title} description={description}>
      {bookings.length ? (
        <>
          <ul className="space-y-2">{bookings.map((b) => <BookingCard key={b.id} booking={b} {...card} />)}</ul>
          {link}
        </>
      ) : <Empty icon={icon} text={empty} action={link} />}
    </Section>
  )
}

/** `/trips/:id/bookings` — everything saved to the trip, by type. All of it is demo: nothing here is purchased. */
export function BookingOverview() {
  const trip = useOutletContext<TripWithState>()
  const destinationName = useDestination(trip.destinationIds[0] ?? '').data?.name ?? trip.title
  const plan = useTripPlan(trip.id)
  const save = useSaveBooking()
  const remove = useRemoveBooking()
  const { restore } = useOwnBookingActions()
  const [params, setParams] = useSearchParams()
  const base = `/trips/${trip.id}`
  const openSheet = (p: Record<string, string>) => setParams(p, { replace: false })
  const closeSheet = () => setParams({}, { replace: true })

  if (plan.isPending) return <SkeletonGroup label="Loading bookings" className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></SkeletonGroup>
  if (plan.isError) return <ErrorState title="Couldn’t load bookings" onRetry={() => void plan.refetch()} />

  const { bookings, items, days } = plan.data
  const active = bookings.filter((b) => b.status !== 'cancelled')
  const ofType = (t: Booking['type']) => active.filter((b) => b.type === t)
  const total = active.reduce((s, b) => s + bookingCost(b).amount, 0)
  const booked = active.filter(isRealBooking).length
  const budget = trip.budget.total
  const currency = active[0]?.price.currency ?? budget?.currency ?? 'INR'
  const dayOf = (i: ItineraryItem): ItineraryDay | undefined => days.find((d) => d.id === i.dayId)

  const onRemove = (b: Booking) =>
    remove.mutate(b.id, {
      onSuccess: () =>
        toast({
          title: 'Removed from trip', description: b.title,
          action: { label: 'Undo', onClick: () => restore.mutate(b) },
        }),
    })

  const saveItem = (i: ItineraryItem) => {
    const day = dayOf(i)
    if (!day) return
    save.mutate(
      { tripId: trip.id, type: i.category === 'transport' ? 'transport' : 'activity', refId: i.id, title: i.title, price: i.estimatedCost ?? { amount: 0, currency }, startAt: zonedIso(day.date, i.startTime, trip.timezone), details: { itemId: i.id, dayNumber: day.dayNumber } },
      { onSuccess: () => toast({ title: 'Saved to trip', description: `${i.title} — not booked` }) },
    )
  }

  const suggestions = bookableItems(items, bookings)
  const cardProps = {
    tz: trip.timezone, onRemove, removing: remove.isPending, onMarkBooked: (b: Booking) => openSheet({ booked: b.id }),
    handoff: { tripId: trip.id, query: (b: Booking) => bookingHandoff(b, destinationName, trip.travellers.count) },
  }
  const prefill = {
    type: OWN_KINDS.some((k) => k.value === params.get('kind')) ? (params.get('kind') as Booking['type']) : undefined,
    title: params.get('title')?.slice(0, 120) || undefined,
    date: /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date')! : undefined,
    bookedWith: params.get('with')?.slice(0, 60) || undefined,
  }
  const marking = params.get('booked') ? bookings.find((b) => b.id === params.get('booked')) : undefined

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-2 p-4">
        <div>
          <p className="text-sm text-fg-muted">Saved to this trip</p>
          <p className="text-2xl font-bold">{formatMoney({ amount: total, currency })}</p>
          {budget ? <p className="text-sm text-fg-muted">of {formatMoney(budget)} budget, before food and activities</p> : null}
        </div>
        <div className="max-w-sm text-sm text-fg-muted">
          <DemoBadge />
          <p className="mt-1.5">
            {booked > 0
              ? `${booked} marked as booked by you. Everything else is a plan entry: nothing is purchased or reserved through this app.`
              : 'These are plan entries. Nothing here has been purchased or reserved with a provider.'}
          </p>
        </div>
      </div>

      <HandoffPrompt tripId={trip.id} bookings={bookings} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
        <p className="max-w-prose text-sm text-fg-muted">Booked something yourself, on another site or at the counter? Add it with its PNR or confirmation number, and it stays with your trip offline.</p>
        <Button variant="secondary" onClick={() => openSheet({ add: '1' })}><ClipboardCheck aria-hidden className="size-4" /> Add a booking</Button>
      </div>

      {/* Desktop: two columns, so four short lists don't stretch into one long page. Flights and stays come first. */}
      <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
        <Saved title="Flights" bookings={ofType('flight')} icon={Plane} empty="No flights saved yet." find={<Link to={`${base}/bookings/flights`}><Plus aria-hidden className="size-4" /> Find flights</Link>} {...cardProps} />
        <Saved title="Hotels" bookings={ofType('hotel')} icon={Bed} empty="No stay saved yet." find={<Link to={`${base}/bookings/hotels`}><Plus aria-hidden className="size-4" /> Find a hotel</Link>} {...cardProps} />
        <Saved title="Trains" description="Direct trains from a sample timetable" bookings={ofType('train')} icon={TrainFront} empty="No trains saved yet." find={<Link to={`${base}/bookings/trains`}><Plus aria-hidden className="size-4" /> Find trains</Link>} {...cardProps} />
        <Saved title="Buses" description="Direct buses from a sample timetable" bookings={ofType('bus')} icon={Bus} empty="No buses saved yet." find={<Link to={`${base}/bookings/buses`}><Plus aria-hidden className="size-4" /> Find buses</Link>} {...cardProps} />

        <Section title="Activities" description="Experiences from your itinerary you may want to reserve">
          {ofType('activity').length > 0 && <ul className="space-y-2">{ofType('activity').map((b) => <BookingCard key={b.id} booking={b} {...cardProps} />)}</ul>}
          <Suggestions label="Activities from your itinerary" items={suggestions.filter((i) => i.category === 'activity')} dayOf={dayOf} onSave={saveItem} busy={save.isPending} empty={ofType('activity').length === 0 ? { icon: Ticket, text: 'No bookable activities in your itinerary yet.' } : undefined} />
        </Section>

        <Section title="Transport" description="Transfers and rides from your itinerary">
          <Button asChild variant="secondary" size="sm"><Link to={`${base}/bookings/local`}><MapPinned aria-hidden className="size-4" /> Local options between stops</Link></Button>
          {ofType('transport').length > 0 && <ul className="space-y-2">{ofType('transport').map((b) => <BookingCard key={b.id} booking={b} {...cardProps} />)}</ul>}
          <Suggestions label="Transport from your itinerary" items={suggestions.filter((i) => i.category === 'transport')} dayOf={dayOf} onSave={saveItem} busy={save.isPending} empty={ofType('transport').length === 0 ? { icon: Car, text: 'No paid transport in your itinerary yet.' } : undefined} />
        </Section>
      </div>

      {params.get('add') === '1' && <OwnBookingSheet trip={trip} prefill={prefill} onClose={closeSheet} />}
      {marking && <OwnBookingSheet key={marking.id} trip={trip} booking={marking} prefill={prefill} onClose={closeSheet} />}
    </div>
  )
}

function Suggestions({ label, items, dayOf, onSave, busy, empty }: {
  label: string
  items: ItineraryItem[]
  dayOf: (i: ItineraryItem) => ItineraryDay | undefined
  onSave: (i: ItineraryItem) => void
  busy: boolean
  empty?: { icon: typeof Plane; text: string }
}) {
  if (!items.length) return empty ? <Empty icon={empty.icon} text={empty.text} /> : null
  return (
    <ul aria-label={label} className="divide-y divide-border rounded-lg border border-border bg-surface">
      {items.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="min-w-0">
            <p className="font-medium">{i.title}</p>
            <p className="text-sm text-fg-muted">Day {dayOf(i)?.dayNumber} · {i.startTime}{i.estimatedCost ? ` · ${formatMoney(i.estimatedCost)}` : ''}</p>
          </div>
          <Button variant="secondary" size="sm" disabled={busy} aria-label={`Save ${i.title} to trip`} onClick={() => onSave(i)}>Save to trip</Button>
        </li>
      ))}
    </ul>
  )
}
