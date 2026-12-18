import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useRef } from 'react'
import { useMatch, useNavigate, useOutlet, useOutletContext, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import type { TripWithState } from '@/data/queries/trips'
import { useLayoutClass } from '@/lib/hooks/useLayoutClass'
import { cn } from '@/lib/cn'
import { BookingOverview } from './BookingOverviewRoute'

const TITLES: Record<string, string> = { hotels: 'Stays', flights: 'Flights', trains: 'Trains', buses: 'Buses', local: 'Local options' }

/** Clicks on a toast (Undo after saving) happen outside the drawer but must not close it. */
const inToast = (target: EventTarget | null) => target instanceof Element && !!target.closest('[data-toasts]')

/**
 * `/trips/:id/bookings/*` is one screen: the Bookings list stays where it is, and a search (flights, stays, trains,
 * buses, local options, a hotel's details) opens over it in a drawer: from the bottom on phones and tablets, from the
 * right on desktop. Closing it (X, Escape, the backdrop or the browser's Back) returns to the list exactly as it was. The
 * drawer's URLs are unchanged, so every search still has its own shareable address.
 */
export function BookingsLayout() {
  const trip = useOutletContext<TripWithState>()
  const outlet = useOutlet(trip)
  const navigate = useNavigate()
  const { tripId } = useParams()
  const section = useMatch('/trips/:tripId/bookings/:section/*')?.params.section ?? ''
  // The index route also yields an outlet element, so open only when a search is matched.
  const open = section !== ''
  const layout = useLayoutClass()
  // Phones and tablets: a tall sheet from the bottom. Desktop: a drawer from the right.
  const fromBottom = layout !== 'desktop'
  const list = `/trips/${tripId}/bookings`
  // Opened from a button on the list: give focus back to it. Opened from a shared link: start from the list.
  const opener = useRef<HTMLElement | null>(null)
  if (open && !opener.current && typeof document !== 'undefined') opener.current = document.activeElement as HTMLElement | null

  return (
    <>
      <BookingOverview />
      <Dialog.Root open={open} onOpenChange={(o) => { if (!o) navigate(list) }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
          <Dialog.Content
            aria-describedby={undefined}
            onInteractOutside={(e) => { if (inToast(e.target)) e.preventDefault() }}
            onCloseAutoFocus={(e) => {
              e.preventDefault()
              const t = opener.current
              if (t && t !== document.body && t.isConnected) t.focus()
              else document.getElementById('main')?.focus({ preventScroll: true })
              opener.current = null
            }}
            className={cn(
              'fixed z-50 flex flex-col bg-surface text-fg shadow-lg outline-none',
              fromBottom ? 'inset-x-0 bottom-0 h-[92dvh] rounded-t-xl pb-safe' : 'inset-y-0 right-0 w-[min(64rem,calc(100vw-3rem))] border-l border-border',
            )}
          >
            {fromBottom && <div aria-hidden className="mx-auto my-2 h-1.5 w-10 shrink-0 rounded-full bg-border" />}
            <header className={cn('flex items-center justify-between gap-3 border-b border-border bg-surface px-4 pb-2 sm:px-6', !fromBottom && 'pt-2')}>
              <Dialog.Title className="font-display text-lg font-semibold">{TITLES[section] ?? 'Bookings'}</Dialog.Title>
              <Dialog.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Close and go back to bookings"><X aria-hidden className="size-5" /></Button>
              </Dialog.Close>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto bg-bg px-4 py-5 sm:px-6">{open && outlet}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}
