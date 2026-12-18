import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { DEMO_USER_ID, setActorId } from '@/data/actor'
import { resetDemoData } from '@/data/seed'
import { installMockApi } from '@/mocks/install'
import { renderApp } from '@/test/renderApp'

beforeAll(() => installMockApi())
beforeEach(async () => {
  localStorage.clear()
  await resetDemoData()
  setActorId(DEMO_USER_ID)
})

describe('searches open in a drawer over the Bookings list', () => {
  it.each([
    ['flights', 'Flights'],
    ['hotels', 'Stays'],
    ['trains', 'Trains'],
    ['buses', 'Buses'],
    ['local', 'Local options'],
  ])('%s keeps the list behind it, and closing returns to the list', async (path, title) => {
    const router = renderApp(`/trips/trip-goa/bookings/${path}`)
    const drawer = await screen.findByRole('dialog', { name: title })
    // the list is still rendered behind the drawer
    expect(await screen.findByRole('button', { name: 'Add a booking', hidden: true })).toBeInTheDocument()
    await userEvent.click(within(drawer).getByRole('button', { name: 'Close and go back to bookings' }))
    expect(router.state.location.pathname).toBe('/trips/trip-goa/bookings')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens from the list and closes with Escape', async () => {
    const router = renderApp('/trips/trip-goa/bookings')
    await userEvent.click(await screen.findByRole('link', { name: /Find flights/ }))
    expect(await screen.findByRole('dialog', { name: 'Flights' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/trips/trip-goa/bookings/flights')
    await userEvent.keyboard('{Escape}')
    expect(router.state.location.pathname).toBe('/trips/trip-goa/bookings')
  })

  it('hotel details open inside the drawer and go back to the stays', async () => {
    const router = renderApp('/trips/trip-goa/bookings/hotels/h-sunset-boutique')
    const drawer = await screen.findByRole('dialog', { name: 'Stays' })
    await userEvent.click(await within(drawer).findByRole('link', { name: 'All stays' }))
    expect(router.state.location.pathname).toBe('/trips/trip-goa/bookings/hotels')
  })

  it('a toast’s Undo works without closing the drawer', async () => {
    const router = renderApp('/trips/trip-goa/bookings/flights')
    const drawer = await screen.findByRole('dialog', { name: 'Flights' })
    await userEvent.click(await within(drawer).findByRole('button', { name: 'Add Air India AI 663 to trip' }))
    await within(drawer).findByText('Saved to trip', { selector: '[role="status"]' })
    // user-event refuses to click anything with pointer-events: none, so this proves the toast is clickable over the drawer
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await within(drawer).findByRole('button', { name: 'Add Air India AI 663 to trip' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/trips/trip-goa/bookings/flights')
  })
})
