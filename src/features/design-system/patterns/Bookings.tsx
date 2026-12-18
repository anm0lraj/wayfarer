import { DemoBadge } from '@/features/bookings/BookingCard'
import { CheckCircle2 } from 'lucide-react'
import { Badge } from '@/components/ui/Chip'
import { Cell } from '../Cell'
import type { Example } from '../doc'
import { Block, Code, DoDont, Live, Rules } from '../ui'

export const examples: Example[] = [
  {
    id: 'booking-labels',
    title: 'Labels',
    render: () => (
      <>
        <Cell label="every saved booking"><DemoBadge /></Cell>
        <Cell label="sample timetable"><p className="max-w-xs text-sm text-fg-muted">Sample timetable for the demo. Times and fares are not live.</p></Cell>
        <Cell label="local transport estimate"><Badge>Estimate</Badge></Cell>
        <Cell label="booked by the traveller elsewhere"><Badge tone="success"><CheckCircle2 aria-hidden className="size-3.5" /> Booked</Badge></Cell>
        <Cell label="their pending or waitlisted booking"><Badge tone="warning">Pending</Badge></Cell>
      </>
    ),
  },
]

export function BookingsPage() {
  return (
    <div className="space-y-12">
      <Block title="Demo bookings are labelled, always" id="booking-rules">
        <Rules items={[
          <>No real booking API is connected. Saving a flight, hotel, train, bus or activity stores a <Code>mode: &apos;demo&apos;</Code>, <Code>status: &apos;saved&apos;</Code> record; the schema rejects a confirmed demo booking.</>,
          <>Every booking card and panel shows <Code>DemoBadge</Code>: “Saved to trip — not booked”, exactly, in the warning tone.</>,
          'Buttons say what happens: “Add hotel to trip”, “Save flight to trip”, never “Book now” or “Pay”.',
          <>Real booking happens on the partner’s site: “Book on another site” opens <Code>BookElsewhereSheet</Code>, whose links read “Book on ixigo” and open in a new tab. Say where the traveller will pay, and say “We may earn a commission” whenever an affiliate id is set.</>,
          'Local transport prices are ranges and estimates, never quotes, and can’t be booked.',
          <>A booking the traveller made elsewhere is <Code>mode: &apos;own&apos;</Code>: they mark it as booked and add its PNR or confirmation number. Only then does a card say “Booked”, always with “added by you”, because the app didn’t confirm it.</>,
        ]} />
        <Live id="booking-labels" />
      </Block>
      <DoDont dos={['“Saved to trip — not booked”.', '“Add hotel to trip”.']} donts={['“Booked”, “Confirmed”, “Reservation complete” on anything the traveller didn’t mark as booked.', 'A confirmation number on a demo booking.']} />
    </div>
  )
}
