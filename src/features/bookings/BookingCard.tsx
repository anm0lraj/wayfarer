import { Bed, Bus, Car, CheckCircle2, Copy, Pencil, Plane, Ticket, TrainFront, Trash2, type LucideIcon } from 'lucide-react'
import { toast } from '@/components/feedback/toast'
import { Badge } from '@/components/ui/Chip'
import { Button } from '@/components/ui/Button'
import { formatMoney } from '@/lib/money'
import type { Booking } from '@/types'
import type { HandoffQuery } from '@/data/bookingPartners'
import { BookElsewhereButton } from './BookElsewhere'
import { bookingWhen } from './bookingWhen'
import { bookingCost, referenceLabel } from './own'

const icons: Record<Booking['type'], LucideIcon> = { flight: Plane, hotel: Bed, activity: Ticket, transport: Car, train: TrainFront, bus: Bus }

/** The label every demo booking must carry (spec §15): it was saved to the trip, nothing was purchased. */
export function DemoBadge({ className }: { className?: string }) {
  return <Badge tone="warning" className={className}>Saved to trip — not booked</Badge>
}

/** A booking the traveller made and told us about: "Booked" (or "Pending"), never worded as if the app confirmed it. */
function OwnStatus({ booking }: { booking: Booking }) {
  const ref = booking.confirmationNumber
  const copy = () => void navigator.clipboard?.writeText(ref!).then(() => toast({ title: 'Copied', description: ref }), () => toast({ title: 'Couldn’t copy it' }))
  return (
    <div className="space-y-1.5">
      <p className="flex flex-wrap items-center gap-2">
        {booking.status === 'pending'
          ? <Badge tone="warning">Pending</Badge>
          : <Badge tone="success"><CheckCircle2 aria-hidden className="size-3.5" /> Booked</Badge>}
        <span className="text-sm text-fg-muted">{booking.bookedWith ? `with ${booking.bookedWith} · ` : ''}added by you</span>
      </p>
      {ref && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          <span className="text-fg-muted">{referenceLabel(booking.type)}</span>
          <span className="inline-flex items-center gap-1">
            <span className="rounded-sm bg-surface-2 px-2 py-0.5 font-mono font-semibold tracking-wide">{ref}</span>
            <Button variant="ghost" size="sm" aria-label={`Copy ${ref}`} onClick={copy}><Copy aria-hidden className="size-4" /></Button>
          </span>
        </p>
      )}
      {booking.bookingNote && <p className="text-sm">{booking.bookingNote}</p>}
    </div>
  )
}

export function BookingCard({ booking, tz, onRemove, removing, onMarkBooked, handoff }: {
  booking: Booking
  tz?: string
  onRemove?: (b: Booking) => void
  removing?: boolean
  /** "Mark as booked" on a saved item, "Edit" on one the traveller booked. */
  onMarkBooked?: (b: Booking) => void
  /** "Book on another site" for a saved item: the trip and the search that would find it for real. */
  handoff?: { tripId: string; query: (b: Booking) => HandoffQuery | undefined }
}) {
  const query = handoff?.query(booking)
  const Icon = icons[booking.type]
  const own = booking.mode === 'own'
  const cost = bookingCost(booking)
  return (
    <li className="flex gap-3 rounded-lg border border-border bg-surface p-3 sm:p-4">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><Icon className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <h3 className="font-semibold">{booking.title}</h3>
          {cost.amount > 0 && <p className="font-semibold">{formatMoney(cost)}{own && booking.pricePaid ? <span className="sr-only"> paid</span> : null}</p>}
        </div>
        <p className="text-sm text-fg-muted">{own ? bookingWhen(booking, tz) : `${booking.provider} · ${bookingWhen(booking, tz)}`}</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
          {own ? <OwnStatus booking={booking} /> : <DemoBadge />}
          <div className="flex flex-wrap gap-1">
            {handoff && query && <BookElsewhereButton tripId={handoff.tripId} query={query} title={booking.type === 'hotel' ? `Stays in ${query.kind === 'hotel' ? query.place : ''}` : booking.title} bookingId={booking.type === 'hotel' ? undefined : booking.id} label="Book" />}
            {onMarkBooked && booking.mode !== 'live' && (
              own
                ? <Button variant="ghost" size="sm" aria-label={`Edit booking details for ${booking.title}`} onClick={() => onMarkBooked(booking)}><Pencil aria-hidden className="size-4" /> Edit</Button>
                : <Button variant="secondary" size="sm" aria-label={`Mark ${booking.title} as booked`} onClick={() => onMarkBooked(booking)}><CheckCircle2 aria-hidden className="size-4" /> Mark as booked</Button>
            )}
            {onRemove && (
              <Button variant="ghost" size="sm" disabled={removing} aria-label={`Remove ${booking.title} from trip`} onClick={() => onRemove(booking)}>
                <Trash2 aria-hidden className="size-4" /> Remove
              </Button>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}
