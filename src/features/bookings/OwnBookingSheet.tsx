import { useState } from 'react'
import { ResponsiveSheet } from '@/components/layout/ResponsiveSheet'
import { toast } from '@/components/feedback/toast'
import { Button } from '@/components/ui/Button'
import { DateField } from '@/components/ui/DateField'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { TimeField } from '@/components/ui/TimeField'
import { useOwnBookingActions } from '@/data/queries/bookings'
import type { TripWithState } from '@/data/queries/trips'
import { zonedIso, zonedOffsetIso } from '@/lib/dates'
import type { Booking } from '@/types'
import { OWN_KINDS, notePlaceholder, referenceLabel } from './own'

type Status = 'confirmed' | 'pending'

/** Kinds whose times are read as wall clock from the string (bookingWhen), so they are stored with the offset. */
const WALL_CLOCK = new Set<Booking['type']>(['flight', 'train', 'bus'])

interface Props {
  trip: TripWithState
  /** The saved item being marked as booked, or the own booking being edited. Absent: a new booking added by hand. */
  booking?: Booking
  /** Values we already know, e.g. after "Book on ixigo": the kind, name, date and the site it was opened on. */
  prefill?: { type?: Booking['type']; title?: string; date?: string; bookedWith?: string }
  onClose: () => void
}

/**
 * Records a booking the traveller made on another site: their words, their PNR, what they paid. The app never
 * confirms anything itself; this only notes what the traveller tells it (see docs/BOOKING_PLAN.md).
 */
export function OwnBookingSheet({ trip, booking, prefill, onClose }: Props) {
  const { mark, unmark, add } = useOwnBookingActions()
  const editing = booking?.mode === 'own'
  const [type, setType] = useState<Booking['type']>(booking?.type ?? prefill?.type ?? 'flight')
  const [title, setTitle] = useState(prefill?.title ?? '')
  const [date, setDate] = useState(prefill?.date ?? trip.startDate)
  const [time, setTime] = useState('')
  const [status, setStatus] = useState<Status>(booking?.status === 'pending' ? 'pending' : 'confirmed')
  const [bookedWith, setBookedWith] = useState(booking?.bookedWith ?? prefill?.bookedWith ?? '')
  const [reference, setReference] = useState(booking?.confirmationNumber ?? '')
  const [paid, setPaid] = useState(booking?.pricePaid ? String(booking.pricePaid.amount) : '')
  const [note, setNote] = useState(booking?.bookingNote ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const busy = mark.isPending || unmark.isPending || add.isPending

  const submit = async () => {
    const e: Record<string, string> = {}
    const amount = paid.trim() ? Number(paid.replace(/[,₹\s]/g, '')) : undefined
    if (amount !== undefined && !(amount >= 0)) e.paid = 'Enter the amount in rupees, like 4500'
    if (!booking && !title.trim()) e.title = 'Say what it is, like “IndiGo 6E 5312 Mumbai → Goa”'
    if (!booking && !date) e.date = 'Choose the date'
    setErrors(e)
    if (Object.keys(e).length) return
    const details = { status, bookedWith, confirmationNumber: reference, bookingNote: note, pricePaid: amount !== undefined ? { amount, currency: 'INR' } : undefined }
    try {
      if (booking) {
        await mark.mutateAsync({ id: booking.id, details })
        toast({ title: editing ? 'Booking updated' : 'Marked as booked', description: booking.title })
      } else {
        await add.mutateAsync({ tripId: trip.id, type, title: title.trim(), startAt: (WALL_CLOCK.has(type) ? zonedOffsetIso : zonedIso)(date, time || '00:00', trip.timezone), details: time ? {} : { timeUnknown: true }, ...details })
        toast({ title: 'Booking added', description: title.trim() })
      }
      onClose()
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Couldn’t save it. Try again.' })
    }
  }

  const notBooked = async () => {
    if (!booking) return
    await unmark.mutateAsync(booking.id)
    toast({ title: 'Back to saved, not booked', description: booking.title })
    onClose()
  }

  const kind = booking?.type ?? type
  return (
    <ResponsiveSheet open onOpenChange={(o) => { if (!o) onClose() }} wide="dialog"
      title={editing ? 'Edit booking' : booking ? 'Mark as booked' : 'Add a booking'}
      description={booking
        ? `${booking.title}. Add the details from your confirmation so they're with your trip, even offline.`
        : 'Something you booked yourself, on any site or at the counter. Add the details from your confirmation.'}>
      <form className="space-y-4" onSubmit={(ev) => { ev.preventDefault(); void submit() }} noValidate>
        {!booking && (
          <>
            <Select label="What is it?" value={type} onValueChange={(v) => setType(v as Booking['type'])} options={OWN_KINDS} />
            <Input label="Name" value={title} onChange={(ev) => setTitle(ev.target.value)} error={errors.title} placeholder="IndiGo 6E 5312 Mumbai → Goa" />
            <div className="grid gap-4 sm:grid-cols-2">
              <DateField label="Date" value={date} onChange={setDate} defaultMonth={trip.startDate} error={errors.date} />
              <TimeField label="Time (optional)" value={time} onChange={setTime} />
            </div>
          </>
        )}
        <Select label="Status" value={status} onValueChange={(v) => setStatus(v as Status)}
          options={[{ value: 'confirmed', label: 'Confirmed' }, { value: 'pending', label: 'Pending or waitlisted' }]} />
        <Input label="Booked with (optional)" value={bookedWith} onChange={(ev) => setBookedWith(ev.target.value)} maxLength={60} placeholder={kind === 'train' ? 'IRCTC' : 'The site, app or company'} />
        <Input label={`${referenceLabel(kind)} (optional)`} value={reference} onChange={(ev) => setReference(ev.target.value)} maxLength={40} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
        <Input label="Price paid, ₹ (optional)" inputMode="decimal" value={paid} onChange={(ev) => setPaid(ev.target.value)} error={errors.paid} hint="Your budget uses this instead of the sample price." />
        <Input label="Details (optional)" value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={200} placeholder={notePlaceholder[kind]} hint="Only you and people on this trip see these. Never on a shared page." />
        {errors.form && <p role="alert" className="text-error">{errors.form}</p>}
        <div className="flex flex-wrap justify-between gap-2">
          {editing && booking?.refId
            ? <Button type="button" variant="ghost" disabled={busy} onClick={() => void notBooked()}>Not booked after all</Button>
            : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{editing ? 'Save changes' : booking ? 'Mark as booked' : 'Add booking'}</Button>
          </div>
        </div>
      </form>
    </ResponsiveSheet>
  )
}
