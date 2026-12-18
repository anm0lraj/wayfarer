import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseEnv } from '@/config/env'
import { DEMO_USER_ID, setActorId } from '@/data/actor'
import { citySlug, withAffiliate, type HandoffQuery } from '@/data/bookingPartners'
import { db } from '@/data/db'
import { bookingRepo } from '@/data/repositories'
import { resetDemoData } from '@/data/seed'
import { installMockApi } from '@/mocks/install'
import { renderApp } from '@/test/renderApp'
import { addDetailsPath, bookingHandoff, handoffDetails, handoffOptions, useHandoffs, type HandoffOption } from './handoff'

const urls = (q: HandoffQuery, templates: Record<string, string> = {}) => Object.fromEntries(handoffOptions(q, templates).map((o) => [o.id, o])) as Record<'booking' | 'agoda' | 'makemytrip' | 'ixigo' | 'irctc' | 'redbus' | 'bookmyshow' | 'district', HandoffOption>

describe('partner links (formats checked by hand on each site, Dec 2026)', () => {
  it('fills in a stay search on Booking.com; Agoda opens its home page', () => {
    const o = urls({ kind: 'hotel', place: 'Candolim, Goa', checkIn: '2026-10-12', checkOut: '2026-10-16', guests: 2 })
    expect(o.booking.url).toBe('https://www.booking.com/searchresults.html?ss=Candolim%2C+Goa&checkin=2026-10-12&checkout=2026-10-16&group_adults=2&no_rooms=1&group_children=0')
    expect(o.agoda).toMatchObject({ url: 'https://www.agoda.com/', prefilled: false })
  })

  it('fills in flights on MakeMyTrip and ixigo', () => {
    const o = urls({ kind: 'flight', from: { code: 'BOM', city: 'Mumbai' }, to: { code: 'GOI', city: 'Goa' }, date: '2026-10-12', travellers: 2 })
    expect(o.makemytrip.url).toBe('https://www.makemytrip.com/flight/search?itinerary=BOM-GOI-12/10/2026&tripType=O&paxType=A-2_C-0_I-0&intl=false&cabinClass=E')
    expect(o.ixigo.url).toBe('https://www.ixigo.com/search/result/flight?from=BOM&to=GOI&date=12102026&adults=2&children=0&infants=0&class=e')
    expect(Object.keys(o)).toEqual(['makemytrip', 'ixigo'])
  })

  it('fills in trains on ixigo by station code; IRCTC opens its search page', () => {
    const o = urls({ kind: 'train', from: { code: 'NDLS', city: 'Delhi' }, to: { code: 'JP', city: 'Jaipur' }, date: '2026-10-12', travellers: 2, train: '12015 Ajmer Shatabdi' })
    expect(o.ixigo.url).toBe('https://www.ixigo.com/search/result/train/NDLS/JP/12102026//1/0/0/0/ALL')
    expect(o.irctc).toMatchObject({ url: 'https://www.irctc.co.in/nget/train-search', prefilled: false })
  })

  it('fills in buses on redBus by city, with its older spellings', () => {
    expect(urls({ kind: 'bus', from: { code: 'x', city: 'Mumbai' }, to: { code: 'y', city: 'Goa' }, date: '2026-10-12', travellers: 2 }).redbus.url)
      .toBe('https://www.redbus.in/bus-tickets/mumbai-to-goa?doj=12-Oct-2026')
    expect(urls({ kind: 'bus', from: { code: 'x', city: 'Bengaluru' }, to: { code: 'y', city: 'Mysuru' }, date: '2026-01-05', travellers: 1 }).redbus.url)
      .toBe('https://www.redbus.in/bus-tickets/bangalore-to-mysore?doj=05-Jan-2026')
  })

  it('opens activities in the city on BookMyShow; District picks the city itself', () => {
    const o = urls({ kind: 'activity', city: 'Goa', what: 'Dudhsagar Falls' })
    expect(o.bookmyshow.url).toBe('https://in.bookmyshow.com/explore/activities-goa')
    expect(o.district).toMatchObject({ url: 'https://www.district.in/activities/', prefilled: false })
    expect(citySlug('Navi Mumbai')).toBe('navi-mumbai')
  })

  it('never puts anything but the search in a link', () => {
    const all = handoffOptions({ kind: 'hotel', place: 'Goa', checkIn: '2026-10-12', checkOut: '2026-10-16', guests: 2 }, {}).map((o) => o.url).join(' ')
    expect(all).not.toMatch(/trip|user|mail|name=/i)
  })
})

describe('affiliate links', () => {
  it('wraps addresses in the template, and only marks those partners', () => {
    expect(withAffiliate('https://a.test/x?y=1', '{url}&aid=9')).toBe('https://a.test/x?y=1&aid=9')
    expect(withAffiliate('https://a.test/x?y=1', 'https://net.test/?cid=4&url={encodedUrl}')).toBe('https://net.test/?cid=4&url=https%3A%2F%2Fa.test%2Fx%3Fy%3D1')
    const o = urls({ kind: 'hotel', place: 'Goa', checkIn: '2026-10-12', checkOut: '2026-10-16', guests: 2 }, { agoda: '{url}?cid=77' })
    expect(o.agoda).toMatchObject({ url: 'https://www.agoda.com/?cid=77', affiliate: true })
    expect(o.booking.affiliate).toBe(false)
  })

  it('reads VITE_PARTNER_LINKS as JSON and refuses anything that isn’t a link template', () => {
    expect(parseEnv({}).partnerLinks).toEqual({})
    expect(parseEnv({ VITE_PARTNER_LINKS: '{"booking":"{url}&aid=1"}' }).partnerLinks).toEqual({ booking: '{url}&aid=1' })
    expect(() => parseEnv({ VITE_PARTNER_LINKS: 'nope' })).toThrow(/must be JSON/)
    expect(() => parseEnv({ VITE_PARTNER_LINKS: '{"booking":"javascript:alert(1)"}' })).toThrow(/partner link/)
    expect(() => parseEnv({ VITE_PARTNER_LINKS: '{"booking":"https://x.test/"}' })).toThrow(/partner link/)
  })
})

describe('what a saved item searches for', () => {
  const base = { id: 'bk', tripId: 't', provider: 'Demo', price: { amount: 1, currency: 'INR' }, createdAt: '', updatedAt: '', mode: 'demo' as const, status: 'saved' as const }
  it('uses the stop codes and the wall-clock date for transport, and the area for stays', () => {
    expect(bookingHandoff({ ...base, type: 'flight', title: 'f', startAt: '2026-10-12T23:30:00+05:30', details: { from: { code: 'BOM', city: 'Mumbai', name: 'x' }, to: { code: 'GOI', city: 'Goa', name: 'y' }, travellers: 3 } }, 'Goa', 2))
      .toEqual({ kind: 'flight', from: { code: 'BOM', city: 'Mumbai', name: 'x' }, to: { code: 'GOI', city: 'Goa', name: 'y' }, date: '2026-10-12', travellers: 3 })
    expect(bookingHandoff({ ...base, type: 'hotel', title: 'Candolim Garden Villas', startAt: '2026-10-12T08:30:00Z', details: { checkIn: '2026-10-12', checkOut: '2026-10-16', guests: 2 } }, 'Goa', 2))
      .toEqual({ kind: 'hotel', place: 'Goa', checkIn: '2026-10-12', checkOut: '2026-10-16', guests: 2 })
    expect(bookingHandoff({ ...base, type: 'transport', title: 'Taxi', startAt: '2026-10-12T08:30:00Z', details: {} }, 'Goa', 2)).toBeUndefined()
    expect(bookingHandoff({ ...base, mode: 'own', status: 'confirmed', type: 'activity', title: 'x', startAt: '2026-10-12T08:30:00Z', details: {} }, 'Goa', 2)).toBeUndefined()
  })

  it('lists what to type, and asks for the real hotel’s name after a stay search', () => {
    expect(handoffDetails({ kind: 'train', from: { code: 'NDLS', city: 'Delhi', name: 'New Delhi' }, to: { code: 'JP', city: 'Jaipur', name: 'Jaipur Jn' }, date: '2026-10-12', travellers: 1, train: '12015 Ajmer Shatabdi' }))
      .toEqual([{ label: 'Train', value: '12015 Ajmer Shatabdi' }, { label: 'From', value: 'New Delhi (NDLS)' }, { label: 'To', value: 'Jaipur Jn (JP)' }, { label: 'Date', value: 'Mon, 12 Oct 2026' }, { label: 'Travellers', value: '1 adult' }])
    expect(addDetailsPath({ tripId: 't', partner: 'Booking.com', title: 'Stays in Goa', type: 'hotel', date: '2026-10-12', at: '' })).toBe('/trips/t/bookings?add=1&kind=hotel&with=Booking.com&date=2026-10-12')
    expect(addDetailsPath({ tripId: 't', partner: 'ixigo', title: 'IndiGo', type: 'flight', bookingId: 'bk1', at: '' })).toBe('/trips/t/bookings?booked=bk1&with=ixigo')
  })
})

describe('Book on another site', () => {
  beforeAll(() => installMockApi())
  beforeEach(async () => {
    localStorage.clear()
    useHandoffs.setState({ opened: {} })
    await resetDemoData()
    setActorId(DEMO_USER_ID)
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('opens the partner in a new tab from a saved flight, then marks it booked with that site filled in', async () => {
    const saved = await bookingRepo.saveDemo({ tripId: 'trip-goa', type: 'flight', refId: 'fl-x', provider: 'Demo Air', title: 'Air India AI 663 · BOM → GOI', price: { amount: 10800, currency: 'INR' }, startAt: '2026-10-12T06:00:00+05:30', details: { from: { code: 'BOM', city: 'Mumbai', name: 'Mumbai' }, to: { code: 'GOI', city: 'Goa', name: 'Goa' }, travellers: 2 } })
    renderApp('/trips/trip-goa/bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Book: Air India AI 663 · BOM → GOI' }))
    const sheet = await screen.findByRole('dialog', { name: 'Book on another site' })
    const ixigo = within(sheet).getByRole('link', { name: /Book on ixigo/ })
    expect(ixigo).toHaveAttribute('href', 'https://www.ixigo.com/search/result/flight?from=BOM&to=GOI&date=12102026&adults=2&children=0&infants=0&class=e')
    expect(ixigo).toHaveAttribute('target', '_blank')
    expect(ixigo).toHaveAttribute('rel', expect.stringContaining('noopener'))
    expect(within(sheet).queryByText(/earn a commission/)).not.toBeInTheDocument() // no affiliate ids set

    ixigo.addEventListener('click', (e) => e.preventDefault()) // jsdom can't open tabs
    await userEvent.click(ixigo)
    await userEvent.click(within(sheet).getByRole('link', { name: 'Add booking details' }))
    const mark = await screen.findByRole('dialog', { name: 'Mark as booked' })
    expect(within(mark).getByLabelText('Booked with (optional)')).toHaveValue('ixigo')
    await userEvent.type(within(mark).getByLabelText('PNR or booking reference (optional)'), 'K4TZ9Q')
    await userEvent.click(within(mark).getByRole('button', { name: 'Mark as booked' }))
    await waitFor(async () => expect(await db.bookings.get(saved.id)).toMatchObject({ mode: 'own', bookedWith: 'ixigo', confirmationNumber: 'K4TZ9Q' }))
    expect(useHandoffs.getState().opened['trip-goa']).toBeUndefined()
  })

  it('asks on the Bookings page about a site opened earlier, and adds a real stay by name', async () => {
    useHandoffs.getState().remember({ tripId: 'trip-goa', partner: 'Booking.com', title: 'Stays in Goa', type: 'hotel', date: '2026-10-12', at: '2026-01-01T00:00:00Z' })
    renderApp('/trips/trip-goa/bookings')
    const ask = await screen.findByRole('region', { name: 'Did you book it?' })
    expect(ask).toHaveTextContent('Did you book Stays in Goa on Booking.com?')
    await userEvent.click(within(ask).getByRole('link', { name: 'Add booking details' }))
    const add = await screen.findByRole('dialog', { name: 'Add a booking' })
    expect(within(add).getByLabelText('Name')).toHaveValue('')
    expect(within(add).getByLabelText('Booked with (optional)')).toHaveValue('Booking.com')
    expect(screen.queryByRole('region', { name: 'Did you book it?' })).not.toBeInTheDocument()
  })

  it('offers real stays from the hotel search, with the dates and guests filled in', async () => {
    renderApp('/trips/trip-goa/bookings/hotels')
    await userEvent.click(await screen.findByRole('button', { name: 'Check real prices: Stays in Goa' }))
    const sheet = await screen.findByRole('dialog', { name: 'Book on another site' })
    expect(within(sheet).getByRole('link', { name: /Book on Booking.com/ })).toHaveAttribute('href', expect.stringContaining('ss=Goa&checkin=2026-10-12&checkout=2026-10-16&group_adults=2'))
    expect(within(sheet).getByText('Opens its home page: search with the details below')).toBeInTheDocument() // Agoda
  })
})
