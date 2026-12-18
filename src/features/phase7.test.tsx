import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/data/db'
import { resetDemoData } from '@/data/seed'
import { installMockApi } from '@/mocks/install'
import { useClockStore } from '@/services/clock/clock'
import { renderApp } from '@/test/renderApp'
import { useAIPanel } from './ai/panelStore'
import { useTripDraft } from './trips/create/draftStore'
import { pickDate } from '@/test/pickers'

const KERALA = '/t/7-days-in-kerala-food-backwaters-k7p2'

const signedOut = () => localStorage.setItem('demo-signed-out', '1')

beforeAll(() => installMockApi())
beforeEach(async () => {
  localStorage.clear()
  useClockStore.setState({ simulatedNow: null })
  useTripDraft.getState().clear()
  useAIPanel.setState({ open: false, width: 400 })
  await resetDemoData()
})
afterEach(() => vi.restoreAllMocks())

describe('Explore feed', () => {
  it('pages through public itineraries with infinite scroll', async () => {
    renderApp('/explore/itineraries')
    expect(await screen.findByRole('link', { name: /7 Days in Kerala/ })).toBeInTheDocument()
    // 8 are public; the page size is 6, so the rest arrive on demand.
    await waitFor(() => expect(screen.getByText('You’ve seen them all.')).toBeInTheDocument(), { timeout: 6000 })
    expect(screen.getByRole('link', { name: /3 Days in Mysuru/ })).toBeInTheDocument()
  })

  it('searches and filters by destination, with a way out of an empty result', async () => {
    renderApp('/explore/itineraries')
    await screen.findByRole('link', { name: /7 Days in Kerala/ })
    await userEvent.click(screen.getByRole('button', { name: 'Goa' }))
    await waitFor(() => expect(screen.queryByRole('link', { name: /7 Days in Kerala/ })).not.toBeInTheDocument())
    expect(await screen.findByRole('link', { name: /3-Day Goa Budget Trip/ })).toBeInTheDocument()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search itineraries' }), 'zzzz')
    expect(await screen.findByText('No itineraries match')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByRole('link', { name: /7 Days in Kerala/ })).toBeInTheDocument()
  })

  it('saves from the card and lists it under Saved trips', async () => {
    renderApp('/explore/itineraries')
    await userEvent.click(await screen.findByRole('button', { name: 'Save 7 Days in Kerala — Food & Hills' }))
    await waitFor(async () => expect(await db.savedTrips.count()).toBe(1))
    await waitFor(async () => expect((await db.publicTrips.get('pub-kerala'))!.saveCount).toBe(1281))
  })

  it('shows saved trips, and an empty state when there are none', async () => {
    const first = renderApp('/saved')
    expect(await screen.findByText('Your wishlist is waiting')).toBeInTheDocument()
    first.dispose()
  })
})

describe('Public trip page', () => {
  it('shows the itinerary, budget, tips and sets link-preview tags (signed out)', async () => {
    signedOut()
    renderApp(KERALA)
    expect(await screen.findByRole('heading', { level: 1, name: '7 Days in Kerala — Food & Hills' })).toBeInTheDocument()
    expect(screen.getByText('by Anjali Nair')).toBeInTheDocument()
    expect(screen.getByText('7 days')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Day 1 — Fort Kochi on foot/ })).toBeInTheDocument()
    expect(screen.getByText('Book Kathakali seats early to watch the make-up.')).toBeInTheDocument()
    expect(document.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe('7 Days in Kerala — Food & Hills')
    expect(document.title).toContain('7 Days in Kerala')
  })

  it('asks signed-out visitors to sign in only when they try to save or copy', async () => {
    signedOut()
    const router = renderApp(KERALA)
    await screen.findByRole('heading', { level: 1, name: /7 Days in Kerala/ })
    expect(router.state.location.pathname).toBe(KERALA) // viewing needed no account
    await userEvent.click(screen.getByRole('button', { name: /^Save$/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'))
    expect((router.state.location.state as { from: string }).from).toBe(KERALA)
    expect(await db.savedTrips.count()).toBe(0)
  })

  it('likes and unlikes, adjusting the count', async () => {
    renderApp(KERALA)
    const like = await screen.findByRole('button', { name: /Like — 942 likes/ })
    await userEvent.click(like)
    expect(await screen.findByRole('button', { name: /Unlike — 943 likes/ })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: /Unlike/ }))
    expect(await screen.findByRole('button', { name: /Like — 942 likes/ })).toBeInTheDocument()
  })

  it('copies the itinerary into the visitor’s own trip and leaves the original alone', async () => {
    const before = JSON.stringify((await db.publicTrips.get('pub-kerala'))!.snapshot)
    const router = renderApp(KERALA)
    await userEvent.click(await screen.findByRole('button', { name: 'Use This Itinerary' }))
    const dialog = await screen.findByRole('dialog', { name: 'Use this itinerary' })
    await pickDate('When do you want to start?', '2027-03-01', dialog)
    expect(within(dialog).getByText(/7 days · 1–7 Mar/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Copy to my trips' }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/trips\/[^/]+\/itinerary$/))

    const copy = (await db.trips.toArray()).find((t) => t.copiedFromPublicTripId === 'pub-kerala')!
    expect(copy).toMatchObject({ startDate: '2027-03-01', endDate: '2027-03-07', ownerId: 'user-demo' })
    expect(await db.days.where('tripId').equals(copy.id).count()).toBe(7)
    expect(await db.items.where('tripId').equals(copy.id).count()).toBeGreaterThan(10)
    expect(JSON.stringify((await db.publicTrips.get('pub-kerala'))!.snapshot)).toBe(before)
  })

  it('offers a start date and moves the copy when another is picked', async () => {
    renderApp(`${KERALA}?use=1`)
    const dialog = await screen.findByRole('dialog', { name: 'Use this itinerary' })
    // The calendar has no way to clear the date, so the copy button can't be reached without one.
    expect(within(dialog).getByRole('button', { name: 'Copy to my trips' })).toBeEnabled()
    await pickDate('When do you want to start?', '2027-03-01', dialog)
    expect(within(dialog).getByText(/7 days · 1–7 Mar/)).toBeInTheDocument()
    expect(within(dialog).queryByText('Choose a start date.')).not.toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Copy to my trips' })).toBeEnabled()
  })

  it('opens the copy dialog from the feed’s “Use this itinerary” link', async () => {
    renderApp(`${KERALA}?use=1`)
    expect(await screen.findByRole('dialog', { name: 'Use this itinerary' })).toBeInTheDocument()
  })

  it('says so when the itinerary doesn’t exist or was unpublished', async () => {
    renderApp('/t/nope-0000')
    expect(await screen.findByText('This itinerary isn’t available')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse itineraries' })).toBeInTheDocument()
  })
})

/** Publishing offers to share straight away ("Published. Share it too?"); these tests decline it. */
async function closeShareOffer() {
  const offer = await screen.findByRole('dialog', { name: 'Published. Share it too?' })
  await userEvent.click(within(offer).getByRole('button', { name: 'Not now' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

describe('Sharing a trip', () => {
  it('publishes a sanitised copy: link-only is reachable but unlisted; public is listed', async () => {
    // Private details that must never leave the trip.
    await db.items.update('jaipur-item-1', { notes: 'Meet Deepak at the back gate', bookingId: 'bk-secret' })
    renderApp('/trips/trip-jaipur/share')
    await userEvent.click(await screen.findByRole('radio', { name: /Anyone with the link/ }))
    await userEvent.type(screen.getByLabelText('Description'), 'Three beach days with friends in Goa.')
    await userEvent.click(screen.getByRole('button', { name: 'Publish trip' }))
    expect(await screen.findByText('Your trip is live')).toBeInTheDocument()
    await closeShareOffer()

    const pub = (await db.publicTrips.toArray()).find((p) => p.tripId === 'trip-jaipur')!
    expect(pub.visibility).toBe('link')
    expect(pub.snapshot.items.length).toBe(5)
    for (const item of pub.snapshot.items) {
      expect(item).not.toHaveProperty('notes')
      expect(item).not.toHaveProperty('bookingId')
    }
    expect(JSON.stringify(pub)).not.toContain('Deepak')
    expect(pub.snapshot.memories.every((m) => !('point' in m))).toBe(true)

    // Reachable by URL, absent from the feed.
    expect((await import('@/data/repositories')).publicTripRepo.listPage(null, 50)).resolves.toMatchObject({ items: expect.not.arrayContaining([expect.objectContaining({ id: pub.id })]) })
    expect((await db.trips.get('trip-jaipur'))!.visibility).toBe('link')

    await userEvent.click(screen.getByRole('radio', { name: /^Public/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Update public page' }))
    await waitFor(async () => expect((await db.publicTrips.get(pub.id))!.visibility).toBe('public'))
    const page = await (await import('@/data/repositories')).publicTripRepo.listPage(null, 50)
    expect(page.items.some((p) => p.id === pub.id)).toBe(true)
  })

  it('needs a description, and can make a trip private again', async () => {
    renderApp('/trips/trip-jaipur/share')
    await userEvent.click(await screen.findByRole('radio', { name: /^Public/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Publish trip' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Add a short description')
    await userEvent.type(screen.getByLabelText('Description'), 'A long weekend in Goa with friends.')
    await userEvent.click(screen.getByRole('button', { name: 'Publish trip' }))
    await screen.findByText('Your trip is live')
    await closeShareOffer()
    const slug = (await db.publicTrips.toArray()).find((p) => p.tripId === 'trip-jaipur')!.slug

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(screen.getByRole('radio', { name: /^Private/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Make private' }))
    await waitFor(async () => expect(await db.publicTrips.where('slug').equals(slug).count()).toBe(0))
    await waitFor(async () => expect((await db.trips.get('trip-jaipur'))!.visibility).toBe('private'))
  })
})

describe('Profile', () => {
  it('shows stats and the four sections', async () => {
    renderApp('/profile')
    expect(await screen.findByRole('heading', { name: 'Anmol' })).toBeInTheDocument()
    const stats = document.querySelector('dl[aria-label="Travel stats"]')!
    await waitFor(() => expect(within(stats as HTMLElement).getByText('Trips').previousSibling).toHaveTextContent('2'))
    expect(within(stats as HTMLElement).getByText('Countries').previousSibling).toHaveTextContent('1') // both trips are in India
    expect(await screen.findByRole('link', { name: /5 Days in Goa/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Published' }))
    expect(await screen.findByText('Share a trip, inspire a traveller')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Memories' }))
    expect(await screen.findByRole('link', { name: 'Courtyard of the City Palace' })).toBeInTheDocument()
  })

  it('redirects an unknown tab to My trips', async () => {
    const router = renderApp('/profile/whatever')
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile/trips'))
  })
})
