import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_USER_ID, setActorId } from '@/data/actor'
import { db } from '@/data/db'
import { bookingRepo, checklistRepo, publicTripRepo } from '@/data/repositories'
import { resetDemoData } from '@/data/seed'
import { todaysBookings } from '@/features/live-trip/todaysBookings'
import { zonedOffsetIso } from '@/lib/dates'
import { installMockApi } from '@/mocks/install'
import { renderApp } from '@/test/renderApp'
import { chooseOption, pickDate } from '@/test/pickers'
import { clickToastAction } from '@/test/toast'
import { bookingSchema, type Booking } from '@/types'
import { bookingWhen } from './bookingWhen'

const goaFlight = { tripId: 'trip-goa', type: 'flight' as const, refId: 'fl-6e-5312', provider: 'Demo Air', title: 'IndiGo 6E 5312 · BOM → GOI', price: { amount: 9000, currency: 'INR' }, startAt: '2026-10-12T07:10:00+05:30' }

beforeAll(() => installMockApi())
beforeEach(async () => {
  localStorage.clear()
  await resetDemoData()
  setActorId(DEMO_USER_ID)
})
afterEach(() => { vi.restoreAllMocks() })

describe('the booking model', () => {
  const base = { id: 'bk-1', ...goaFlight, details: {}, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }
  it('lets a booking the traveller made be confirmed, but never a demo one, and an own booking is never just “saved”', () => {
    expect(bookingSchema.safeParse({ ...base, mode: 'own', status: 'confirmed', confirmationNumber: 'ABC123' }).success).toBe(true)
    expect(bookingSchema.safeParse({ ...base, mode: 'own', status: 'pending' }).success).toBe(true)
    expect(bookingSchema.safeParse({ ...base, mode: 'demo', status: 'confirmed' }).success).toBe(false)
    expect(bookingSchema.safeParse({ ...base, mode: 'own', status: 'saved' }).success).toBe(false)
  })

  it('writes a hand-added flight time with its offset, and shows only the day when no time was given', () => {
    expect(zonedOffsetIso('2026-10-12', '09:30', 'Asia/Kolkata')).toBe('2026-10-12T09:30:00+05:30')
    const b = { ...base, mode: 'own', status: 'confirmed', startAt: zonedOffsetIso('2026-10-12', '09:30', 'Asia/Kolkata') } as Booking
    expect(bookingWhen(b)).toMatch(/^Mon,? 12 Oct, 09:30$/)
    expect(bookingWhen({ ...b, details: { timeUnknown: true } })).toMatch(/^Mon,? 12 Oct$/)
  })
})

describe('recording a booking made elsewhere', () => {
  it('marks a saved flight as booked with its PNR and price paid, keeps it after Remove + Undo, and can go back to not booked', async () => {
    const saved = await bookingRepo.saveDemo(goaFlight)
    renderApp('/trips/trip-goa/bookings')
    await userEvent.click(await screen.findByRole('button', { name: `Mark ${goaFlight.title} as booked` }))
    const sheet = await screen.findByRole('dialog', { name: 'Mark as booked' })
    await userEvent.type(within(sheet).getByLabelText('Booked with (optional)'), 'IndiGo website')
    await userEvent.type(within(sheet).getByLabelText('PNR or booking reference (optional)'), 'q7xk2p')
    await userEvent.type(within(sheet).getByLabelText('Price paid, ₹ (optional)'), '8,450')
    await userEvent.type(within(sheet).getByLabelText('Details (optional)'), 'Seat 14C')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Mark as booked' }))

    await waitFor(async () => expect((await db.bookings.get(saved.id))?.mode).toBe('own'))
    expect(await db.bookings.get(saved.id)).toMatchObject({ status: 'confirmed', bookedWith: 'IndiGo website', confirmationNumber: 'q7xk2p', pricePaid: { amount: 8450, currency: 'INR' }, bookingNote: 'Seat 14C' })
    const card = (await screen.findByRole('heading', { name: goaFlight.title })).closest('li')!
    expect(within(card).getByText('Booked')).toBeInTheDocument()
    expect(within(card).getByText('with IndiGo website · added by you')).toBeInTheDocument()
    expect(within(card).getByText('q7xk2p')).toBeInTheDocument()
    expect(within(card).getByText('₹8,450')).toBeInTheDocument()
    expect(within(card).queryByText('Saved to trip — not booked')).not.toBeInTheDocument()

    // Remove, then Undo: the booking comes back with everything the traveller typed.
    await userEvent.click(within(card).getByRole('button', { name: `Remove ${goaFlight.title} from trip` }))
    await waitFor(async () => expect(await db.bookings.get(saved.id)).toBeUndefined())
    await clickToastAction('Undo')
    await waitFor(async () => expect((await db.bookings.get(saved.id))?.confirmationNumber).toBe('q7xk2p'))

    await userEvent.click(await screen.findByRole('button', { name: `Edit booking details for ${goaFlight.title}` }))
    const edit = await screen.findByRole('dialog', { name: 'Edit booking' })
    await userEvent.click(within(edit).getByRole('button', { name: 'Not booked after all' }))
    await waitFor(async () => expect(await db.bookings.get(saved.id)).toMatchObject({ mode: 'demo', status: 'saved' }))
    expect((await db.bookings.get(saved.id))?.confirmationNumber).toBeUndefined()
  })

  it('adds a train booked at the counter, waitlisted, without a time', async () => {
    renderApp('/trips/trip-goa/bookings')
    await userEvent.click(await screen.findByRole('button', { name: 'Add a booking' }))
    const sheet = await screen.findByRole('dialog', { name: 'Add a booking' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add booking' }))
    expect(within(sheet).getByText(/Say what it is/)).toBeInTheDocument() // a name is needed

    await chooseOption('What is it?', 'Train', sheet)
    await userEvent.type(within(sheet).getByLabelText('Name'), 'Konkan Kanya Express Mumbai → Madgaon')
    await pickDate('Date', '2026-10-11', sheet)
    await chooseOption('Status', 'Pending or waitlisted', sheet)
    await userEvent.type(within(sheet).getByLabelText('Booked with (optional)'), 'IRCTC')
    await userEvent.type(within(sheet).getByLabelText('PNR or booking reference (optional)'), '4521367890')
    await userEvent.type(within(sheet).getByLabelText('Details (optional)'), 'WL 12')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add booking' }))

    await waitFor(async () => expect((await db.bookings.toArray()).some((b) => b.type === 'train')).toBe(true))
    const train = (await db.bookings.toArray()).find((b) => b.type === 'train')!
    expect(train).toMatchObject({ mode: 'own', status: 'pending', provider: 'IRCTC', confirmationNumber: '4521367890', details: { timeUnknown: true } })
    expect(train.startAt).toBe('2026-10-11T00:00:00+05:30')
    const card = (await screen.findByRole('heading', { name: 'Konkan Kanya Express Mumbai → Madgaon' })).closest('li')!
    expect(within(card).getByText('Pending')).toBeInTheDocument()
    expect(within(card).getByText(/^Sun,? 11 Oct$/)).toBeInTheDocument()
    // the checklist's "getting there" item counts it
    const list = await checklistRepo.list('trip-goa')
    expect(list.find((i) => i.autoRule === 'flight_booked')?.done).toBe(true)
  })

  it('never puts booking details on a published page', async () => {
    const saved = await bookingRepo.saveDemo(goaFlight)
    await bookingRepo.markBooked(saved.id, { status: 'confirmed', bookedWith: 'IndiGo website', confirmationNumber: 'Q7XK2P', bookingNote: 'Seat 14C', pricePaid: { amount: 8450, currency: 'INR' } })
    const page = await publicTripRepo.publish('trip-goa', { description: 'Five days of beaches and seafood.', visibility: 'link' })
    const text = JSON.stringify(page)
    for (const secret of ['Q7XK2P', 'Seat 14C', 'IndiGo website', '8450']) expect(text).not.toContain(secret)
  })
})

describe('Live Trip', () => {
  it('lists today’s real bookings (not demo saves), stays that cover tonight last', () => {
    const at = (b: Partial<Booking>) => ({ id: Math.random().toString(36), tripId: 't', provider: 'x', title: 't', price: { amount: 0, currency: 'INR' }, details: {}, createdAt: '', updatedAt: '', ...b }) as Booking
    const list = [
      at({ id: 'stay', type: 'hotel', mode: 'own', status: 'confirmed', startAt: '2026-10-12T08:30:00Z', details: { checkIn: '2026-10-12', checkOut: '2026-10-16' } }),
      at({ id: 'train', type: 'train', mode: 'own', status: 'pending', startAt: '2026-10-13T06:00:00+05:30' }),
      at({ id: 'demo', type: 'flight', mode: 'demo', status: 'saved', startAt: '2026-10-13T07:00:00+05:30' }),
      at({ id: 'gone', type: 'bus', mode: 'own', status: 'cancelled', startAt: '2026-10-13T09:00:00+05:30' }),
      at({ id: 'tomorrow', type: 'activity', mode: 'own', status: 'confirmed', startAt: '2026-10-14T04:30:00Z' }),
    ]
    expect(todaysBookings(list, '2026-10-13', 'Asia/Kolkata').map((b) => b.id)).toEqual(['train', 'stay'])
    expect(todaysBookings(list, '2026-10-16', 'Asia/Kolkata')).toEqual([]) // checked out
  })
})
