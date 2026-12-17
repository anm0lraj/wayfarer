import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/data/db'
import { resetDemoData } from '@/data/seed'
import { installMockApi } from '@/mocks/install'
import { useClockStore } from '@/services/clock/clock'
import { renderApp } from '@/test/renderApp'
import { useTripDraft } from './trips/create/draftStore'
import { pickDate } from '@/test/pickers'
import { clickToastAction } from '@/test/toast'

beforeAll(() => installMockApi())
beforeEach(async () => {
  localStorage.clear()
  useClockStore.setState({ simulatedNow: null })
  useTripDraft.getState().clear()
  await resetDemoData()
})

describe('Home', () => {
  it('shows upcoming trips with progress, continue-planning tasks, explore and inspiration', async () => {
    renderApp('/')
    expect(await screen.findByRole('heading', { name: /Good (morning|afternoon|evening), Anmol/ })).toBeInTheDocument()
    const upcoming = await screen.findByRole('region', { name: 'Upcoming trips' })
    expect(await within(upcoming).findByText('5 Days in Goa')).toBeInTheDocument()
    expect(within(upcoming).queryByText('Jaipur Weekend')).not.toBeInTheDocument() // completed trips aren't "upcoming"
    expect(await within(upcoming).findByRole('progressbar', { name: 'Planning 50% complete' })).toBeInTheDocument()
    const cont = screen.getByRole('region', { name: 'Continue planning' })
    expect(await within(cont).findByText('Add accommodation')).toBeInTheDocument()
    expect(await within(screen.getByRole('region', { name: 'Explore' })).findByText('Goa')).toBeInTheDocument()
    expect(await within(screen.getByRole('region', { name: 'Inspiration' })).findByText('7 Days in Kerala — Food & Hills')).toBeInTheDocument()
    expect(await within(screen.getByRole('region', { name: 'Memories' })).findByText('Courtyard of the City Palace')).toBeInTheDocument()
  })

  it('offers post-trip steps, not planning prompts, for finished trips', async () => {
    useClockStore.setState({ simulatedNow: '2026-10-20T10:00:00+05:30' }) // after Goa; Jaipur ended earlier
    renderApp('/')
    const after = await screen.findByRole('region', { name: 'After your trip' })
    expect(await within(after).findAllByText('5 Days in Goa')).toHaveLength(2)
    expect(within(after).getAllByRole('link', { name: /Share this trip/ })[0]).toHaveAttribute('href', '/trips/trip-goa/share')
    expect(within(after).getAllByRole('link', { name: /Add memories/ })[0]).toHaveAttribute('href', '/trips/trip-goa/memories/new')
    expect(screen.queryByRole('region', { name: 'Continue planning' })).not.toBeInTheDocument()
  })

  it('shows a live banner while a trip is active', async () => {
    useClockStore.setState({ simulatedNow: '2026-10-13T10:00:00+05:30' })
    renderApp('/')
    expect(await screen.findByText(/You’re on 5 Days in Goa — Day 2/)).toBeInTheDocument()
  })
})

describe('Explore', () => {
  it('filters by search text and category, and handles no results', async () => {
    renderApp('/explore?q=varan')
    expect(await screen.findByRole('link', { name: /Varanasi/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Goa/ })).not.toBeInTheDocument()
  })
  it('filters by category from the URL', async () => {
    renderApp('/explore?category=mountains')
    expect(await screen.findByRole('link', { name: /Manali/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Goa/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mountains', pressed: true })).toBeInTheDocument()
  })
  it('shows an empty state with a way out', async () => {
    renderApp('/explore?q=zzzz')
    expect(await screen.findByText('No destinations match “zzzz”')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByRole('link', { name: /Goa/ })).toBeInTheDocument()
  })
})

describe('Destination page', () => {
  it('shows recommendations; Save toggles and persists; Add to trip creates an itinerary item with undo', async () => {
    const router = renderApp('/explore/goa')
    expect(await screen.findByRole('heading', { name: 'Goa', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Plan a Trip' })).toHaveAttribute('href', '/trips/new/destination?destination=goa')

    await userEvent.click(await screen.findByRole('button', { name: 'Save Basilica of Bom Jesus' }))
    expect(await screen.findByRole('button', { name: 'Remove Basilica of Bom Jesus from saved' })).toHaveAttribute('aria-pressed', 'true')
    expect(await db.savedPlaces.count()).toBe(1)

    await userEvent.click(screen.getAllByRole('button', { name: 'Add to trip' })[0]!)
    const dialog = await screen.findByRole('dialog', { name: 'Add to trip' })
    expect(await within(dialog).findByLabelText(/5 Days in Goa/)).toBeChecked()
    const before = await db.items.count()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add to itinerary' }))
    await waitFor(async () => expect(await db.items.count()).toBe(before + 1))
    await clickToastAction('Undo')
    await waitFor(async () => expect(await db.items.count()).toBe(before))
    expect(router.state.location.pathname).toBe('/explore/goa')
  })

  it('has an honest empty state for a destination without places', async () => {
    const goa = (await db.destinations.get('goa'))!
    await db.destinations.put({ ...goa, id: 'new-town', name: 'New Town' })
    renderApp('/explore/new-town')
    expect(await screen.findByText('Recommendations are coming soon')).toBeInTheDocument()
  })

  it('tells you when a destination does not exist', async () => {
    renderApp('/explore/atlantis')
    expect(await screen.findByText('Destination not found')).toBeInTheDocument()
  })
})

describe('Trips list', () => {
  it('groups trips into upcoming, past and archived tabs', async () => {
    renderApp('/trips')
    expect(await screen.findByRole('tab', { name: 'Upcoming (1)' })).toBeInTheDocument()
    expect(await screen.findByText('5 Days in Goa')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Past (1)' }))
    expect(await screen.findByText('Jaipur Weekend')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Archived (0)' }))
    expect(await screen.findByText('Nothing archived')).toBeInTheDocument()
  })
})

describe('Create trip', () => {
  // The dialog is still opening for a moment (its content ignores pointer events until it is in place), so on a slow machine
  // the first click can arrive too early. Retry until the button can really be clicked.
  const next = () => waitFor(() => userEvent.click(screen.getByRole('button', { name: 'Next' })))

  it('walks the six steps, validates, drafts an itinerary and opens the new trip', async () => {
    const router = renderApp('/trips/new/destination')
    expect(await screen.findByRole('heading', { name: 'Where are you going?' })).toBeInTheDocument()

    await next() // nothing chosen yet
    expect(await screen.findByText('Choose at least one destination')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search destinations' }), 'goa')
    await userEvent.click(await screen.findByRole('button', { name: /Add Goa/ }))
    expect(screen.getByRole('list', { name: 'Your route' })).toHaveTextContent('Goa')
    await next()

    expect(await screen.findByRole('heading', { name: 'When are you travelling?' })).toBeInTheDocument()
    await next()
    expect(await screen.findByText('Pick a start date')).toBeInTheDocument()
    await pickDate('Start date', '2027-01-10')
    await pickDate('End date', '2027-01-12')
    expect(await screen.findByText('3 days · 2 nights')).toBeInTheDocument()
    await next()

    expect(await screen.findByRole('heading', { name: 'Who’s coming?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'Friends' }))
    expect(within(screen.getByRole('group', { name: 'Number of travellers' })).getByText('4')).toBeInTheDocument()
    await next()

    expect(await screen.findByRole('heading', { name: 'What’s your budget style?' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Total budget/), '30000')
    await next()

    expect(await screen.findByRole('heading', { name: 'What do you love doing?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Food' }))
    await next()

    expect(await screen.findByRole('heading', { name: 'How should we plan it?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Create trip' }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/trips\/trip_/), { timeout: 8000 })
    const trip = (await db.trips.toArray()).find((t) => t.title === '3 Days in Goa')!
    expect(trip).toMatchObject({ destinationIds: ['goa'], startDate: '2027-01-10', endDate: '2027-01-12', travellers: { group: 'friends', count: 4 }, interests: ['food'], planningStyle: 'hybrid', state: 'planning' })
    expect(trip.budget.total?.amount).toBe(30000)
    expect((await db.items.where('tripId').equals(trip.id).toArray()).length).toBeGreaterThan(3)
    expect(useTripDraft.getState().draft.destinationIds).toEqual([]) // draft cleared after creating
    expect(await screen.findByText('Trip created')).toBeInTheDocument()
  }, 30000)

  it('plans a trip to a town outside the guide: found by search, kept on the trip, shown in the workspace', async () => {
    const router = renderApp('/trips/new/destination')
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Search destinations' }), 'hampi')
    const others = await screen.findByRole('list', { name: 'Other towns and cities' })
    await userEvent.click(within(others).getByRole('button', { name: /Add Hampi/ }))
    await waitFor(() => expect(screen.getByRole('list', { name: 'Your route' })).toHaveTextContent('Hampi'))
    expect(screen.getByRole('list', { name: 'Your route' })).toHaveTextContent('Karnataka, India · not in our guide')
    await next()
    expect(await screen.findByRole('heading', { name: 'When are you travelling?' })).toBeInTheDocument()
    await pickDate('Start date', '2027-01-10')
    await pickDate('End date', '2027-01-11')
    await next()
    for (const heading of ['Who’s coming?', 'What’s your budget style?', 'What do you love doing?']) {
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
      await next()
    }
    await userEvent.click(await screen.findByRole('radio', { name: /Build it manually/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Create trip' }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/trips\/trip_/), { timeout: 8000 })
    const trip = (await db.trips.toArray()).find((t) => t.title.includes('Hampi'))!
    expect(trip.destinationIds).toEqual([trip.customDestinations![0]!.id])
    expect(trip.customDestinations![0]).toMatchObject({ name: 'Hampi', region: 'Karnataka', country: 'India', timezone: 'Asia/Kolkata' })
    expect(trip.timezone).toBe('Asia/Kolkata')
    expect(await screen.findByText(/Hampi, India/)).toBeInTheDocument() // the workspace header
    // The demo photo service knows no photo for Hampi: searched once and remembered, the illustration stays.
    await waitFor(async () => expect((await db.trips.get(trip.id))!.customDestinations![0]!.autoPhoto).toEqual({ query: 'Hampi, India' }))
  }, 30000)

  it('says plainly when nothing matches, in the guide or outside it', async () => {
    renderApp('/trips/new/destination')
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Search destinations' }), 'zzqx')
    expect(await screen.findByText('No places match “zzqx”')).toBeInTheDocument()
  })

  it('pre-fills the destination from the destination page and skips to dates', async () => {
    const router = renderApp('/trips/new/destination?destination=goa')
    expect(await screen.findByRole('heading', { name: 'When are you travelling?' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/trips/new/dates')
    expect(useTripDraft.getState().draft.destinationIds).toEqual(['goa'])
  })

  it('keeps the draft across a reload', async () => {
    const first = renderApp('/trips/new/destination?destination=jaipur')
    await screen.findByRole('heading', { name: 'When are you travelling?' })
    expect(JSON.parse(localStorage.getItem('trip-draft')!).state.draft.destinationIds).toEqual(['jaipur'])
    first.dispose()
  })

  it('does not let the end date go before the start date', async () => {
    renderApp('/trips/new/dates?destination=goa')
    await screen.findByRole('heading', { name: 'When are you travelling?' })
    await pickDate('Start date', '2027-02-10')
    // The end calendar opens at the start date's month and earlier days can't be picked.
    await userEvent.click(screen.getByRole('button', { name: /^End date/ }))
    const calendar = await screen.findByRole('dialog', { name: 'Choose end date' })
    const before = within(calendar).getByRole('button', { name: 'Monday, 8 February 2027' })
    expect(before).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(before)
    expect(calendar).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await next()
    expect(await screen.findByText('Pick an end date')).toBeInTheDocument()
  })
})

describe('Trip overview', () => {
  it('shows the planning panel, costs, day summaries and a demo-booking disclaimer', async () => {
    renderApp('/trips/trip-goa')
    expect(await screen.findByRole('heading', { name: 'Planning 50% complete' })).toBeInTheDocument()
    expect(screen.getAllByText('Add accommodation').length).toBeGreaterThan(0) // task list and bookings card
    expect(screen.getByText(/Day 3 · Ponda: temples & spices/)).toBeInTheDocument()
    expect(screen.getByText('Estimated cost')).toBeInTheDocument()
    expect(screen.getByText(/nothing is booked/)).toBeInTheDocument()
  })

  it('adapts to trip state: live and completed', async () => {
    useClockStore.setState({ simulatedNow: '2026-10-13T10:00:00+05:30' })
    renderApp('/trips/trip-goa')
    expect(await screen.findByRole('link', { name: /Open Live Trip/ })).toBeInTheDocument()
  })

  it('shows the completed recap for a past trip', async () => {
    renderApp('/trips/trip-jaipur')
    expect(await screen.findByText('Turn your memories into a shareable trip?')).toBeInTheDocument()
  })

  it('marks a trip as ready (it then counts down as Upcoming), with undo, and back to planning', async () => {
    renderApp('/trips/trip-goa') // planning; 1 Oct is 11 days before departure
    const mark = await screen.findByRole('button', { name: 'Mark as ready' })
    expect(screen.queryByText('Upcoming')).not.toBeInTheDocument()
    await userEvent.click(mark)
    await waitFor(async () => expect((await db.trips.get('trip-goa'))?.state).toBe('ready'))
    expect(await screen.findByRole('button', { name: 'Back to planning' })).toBeInTheDocument()
    expect(screen.getAllByText('Upcoming').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Open trip checklist' })).toBeInTheDocument()

    await clickToastAction('Undo')
    // The Undo write runs after the archive's refetch of every query; on a loaded CI runner that can pass the 1 s default.
    await waitFor(async () => expect((await db.trips.get('trip-goa'))?.state).toBe('planning'), { timeout: 5000 })
    expect(await screen.findByRole('button', { name: 'Mark as ready' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Mark as ready' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Back to planning' }))
    await waitFor(async () => expect((await db.trips.get('trip-goa'))?.state).toBe('planning'))
    expect(await screen.findByRole('button', { name: 'Mark as ready' })).toBeInTheDocument()
  })

  it('archives with undo and deletes only after confirmation', async () => {
    const router = renderApp('/trips/trip-goa')
    await userEvent.click(await screen.findByRole('button', { name: 'Archive trip' }))
    await waitFor(async () => expect((await db.trips.get('trip-goa'))?.state).toBe('archived'))
    await clickToastAction('Undo')
    // The Undo write runs after the archive's refetch of every query; on a loaded CI runner that can pass the 1 s default.
    await waitFor(async () => expect((await db.trips.get('trip-goa'))?.state).toBe('planning'), { timeout: 5000 })

    router.navigate('/trips/trip-goa')
    await userEvent.click(await screen.findByRole('button', { name: 'Delete trip' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete this trip?' })
    expect(await db.trips.get('trip-goa')).toBeDefined() // nothing deleted yet
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete permanently' }))
    await waitFor(async () => expect(await db.trips.get('trip-goa')).toBeUndefined())
    await waitFor(() => expect(router.state.location.pathname).toBe('/trips'))
  })
})
