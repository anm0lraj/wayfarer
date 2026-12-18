import { Copy, ExternalLink, Store } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from '@/components/feedback/toast'
import { ResponsiveSheet } from '@/components/layout/ResponsiveSheet'
import { Button } from '@/components/ui/Button'
import type { HandoffQuery } from '@/data/bookingPartners'
import { copyText } from '@/features/memories/share/shareFiles'
import type { Booking } from '@/types'
import { addDetailsPath, handoffDetails, handoffOptions, useHandoffs, type OpenedHandoff } from './handoff'

interface Props {
  tripId: string
  query: HandoffQuery
  /** What is being booked, as the traveller knows it ("IndiGo 6E 5312 · BOM → GOI", "Stays in Goa"). */
  title: string
  /** The saved item this was opened from, so "Add booking details" marks that item as booked. */
  bookingId?: string
  label?: string
  variant?: 'secondary' | 'ghost'
  size?: 'sm' | 'md'
  className?: string
}

/** "Book on another site": opens the partner list for one item (docs/BOOKING_PLAN.md Part 1). */
export function BookElsewhereButton({ label = 'Book on another site', variant = 'secondary', size = 'sm', className, ...sheet }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant={variant} size={size} className={className} aria-label={`${label}: ${sheet.title}`} onClick={() => setOpen(true)}>
        <Store aria-hidden className="size-4" /> {label}
      </Button>
      {open && <BookElsewhereSheet {...sheet} onClose={() => setOpen(false)} />}
    </>
  )
}

export function BookElsewhereSheet({ tripId, query, title, bookingId, onClose }: Omit<Props, 'label' | 'variant' | 'size' | 'className'> & { onClose: () => void }) {
  const options = handoffOptions(query)
  const details = handoffDetails(query)
  const remember = useHandoffs((s) => s.remember)
  const forget = useHandoffs((s) => s.forget)
  const [opened, setOpened] = useState<OpenedHandoff>()

  const onOpen = (partner: string) => {
    const h: OpenedHandoff = { tripId, partner, title, type: query.kind as Booking['type'], date: 'date' in query ? query.date : 'checkIn' in query ? query.checkIn : undefined, bookingId, at: new Date().toISOString() }
    remember(h)
    setOpened(h)
  }
  const copy = async () => {
    const ok = await copyText(details.map((d) => `${d.label}: ${d.value}`).join('\n'))
    toast({ title: ok ? 'Details copied' : 'Couldn’t copy. Select the text instead.' })
  }

  return (
    <ResponsiveSheet open onOpenChange={(o) => { if (!o) onClose() }} wide="dialog" title="Book on another site"
      description={`${title}. You’ll book and pay on the site you choose, under its terms. Prices in this app are samples; theirs are live.`}>
      <div className="space-y-5">
        <ul className="divide-y divide-border rounded-lg border border-border">
          {options.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div>
                <p className="font-semibold">{o.name}</p>
                <p className="text-sm text-fg-muted">{o.prefilled ? 'Opens with your search filled in' : 'Opens its home page: search with the details below'}</p>
              </div>
              <Button asChild variant="secondary" size="sm">
                <a href={o.url} target="_blank" rel="noopener noreferrer" onClick={() => onOpen(o.name)}>
                  Book on {o.name} <ExternalLink aria-hidden className="size-4" /><span className="sr-only"> (opens in a new tab)</span>
                </a>
              </Button>
            </li>
          ))}
        </ul>

        <section aria-labelledby="handoff-details" className="space-y-2 rounded-lg bg-surface-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 id="handoff-details" className="font-semibold">Details to search for</h3>
            <Button variant="ghost" size="sm" onClick={() => void copy()}><Copy aria-hidden className="size-4" /> Copy</Button>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {details.map((d) => (
              <div key={d.label} className="contents"><dt className="text-fg-muted">{d.label}</dt><dd className="font-medium">{d.value}</dd></div>
            ))}
          </dl>
        </section>

        {opened && (
          <div role="status" className="space-y-3 rounded-lg border border-success/50 bg-success/[0.08] p-4">
            <p>Booked it on {opened.partner}? Add your PNR or confirmation number, so it’s with your trip, even offline.</p>
            <Button asChild size="sm"><Link to={addDetailsPath(opened)} onClick={() => { forget(tripId); onClose() }}>Add booking details</Link></Button>
          </div>
        )}

        <p className="text-xs text-fg-muted">
          {options.some((o) => o.affiliate) ? 'We may earn a commission if you book through these links. It doesn’t change your price. ' : ''}
          We send these sites only the places, dates and number of travellers, never your name or trip.
        </p>
        <div className="flex justify-end"><Button variant="ghost" onClick={onClose}>Close</Button></div>
      </div>
    </ResponsiveSheet>
  )
}

/** Asks once, on the Bookings page, about the last site opened for this trip. */
export function HandoffPrompt({ tripId, bookings }: { tripId: string; bookings: Booking[] }) {
  const h = useHandoffs((s) => s.opened[tripId])
  const forget = useHandoffs((s) => s.forget)
  if (!h) return null
  // the item was removed or already marked as booked: nothing to ask
  if (h.bookingId && bookings.find((b) => b.id === h.bookingId)?.mode !== 'demo') return null
  return (
    <div role="region" aria-label="Did you book it?" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-strong bg-surface p-4">
      <p>Did you book <span className="font-semibold">{h.title}</span> on {h.partner}?</p>
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" onClick={() => forget(tripId)}>Not yet</Button>
        <Button asChild size="sm"><Link to={addDetailsPath(h)} onClick={() => forget(tripId)}>Add booking details</Link></Button>
      </div>
    </div>
  )
}
