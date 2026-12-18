import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/data/db'
import { resetDemoData } from '@/data/seed'
import { installMockApi } from '@/mocks/install'
import { renderApp } from '@/test/renderApp'
import type { Memory } from '@/types'
import * as shareFiles from '../memories/share/shareFiles'
import { pickTripPhotos } from './tripPhotos'

const open = vi.fn()
const writeText = vi.fn<(text: string) => Promise<void>>()

beforeAll(() => installMockApi())
beforeEach(async () => {
  localStorage.clear()
  await resetDemoData()
  open.mockReset()
  writeText.mockReset().mockResolvedValue(undefined)
  vi.spyOn(window, 'open').mockImplementation(open)
  // A computer: no share sheet, so each app opens in a new tab.
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
  Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true })
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  // jsdom can't read blob: addresses, so the photos are supplied directly.
  vi.spyOn(shareFiles, 'loadPostFiles').mockImplementation(async (post) => ({
    files: post.map((m, i) => ({ memoryId: m.id, file: new File([new Uint8Array([1, 2, 3])], `jaipur-${i + 1}.jpg`, { type: 'image/jpeg' }) })),
    missing: 0,
  }))
  vi.spyOn(shareFiles, 'downloadFiles').mockImplementation(() => {})
})
afterEach(() => { vi.restoreAllMocks() })

const photo = (id: string, capturedAt: string, kind: Memory['kind'] = 'photo') =>
  ({ id, kind, capturedAt, mediaKey: kind === 'text' ? undefined : `k-${id}` }) as Memory

describe('photos offered for a trip post', () => {
  it('keeps every photo up to ten, oldest first, and spreads ten over the trip when there are more', () => {
    expect(pickTripPhotos([photo('b', '2026-10-13'), photo('t', '2026-10-12', 'text'), photo('a', '2026-10-12')]).map((m) => m.id)).toEqual(['a', 'b'])
    const many = Array.from({ length: 25 }, (_, i) => photo(`p${i}`, `2026-10-${String(10 + i).padStart(2, '0')}`))
    const picked = pickTripPhotos(many).map((m) => m.id)
    expect(picked).toHaveLength(10)
    expect(picked[0]).toBe('p0')
    expect(picked[9]).toBe('p24')
    expect(new Set(picked).size).toBe(10)
  })
})

describe('sharing a finished trip to social media', () => {
  it('offers it right after publishing, with the page link in the caption, and hands it to WhatsApp and Facebook', async () => {
    renderApp('/trips/trip-jaipur/share')
    await userEvent.click(await screen.findByRole('radio', { name: /Anyone with the link/ }))
    await userEvent.type(screen.getByLabelText('Description'), 'Forts, bazaars and kachori in two days.')
    await userEvent.click(screen.getByRole('button', { name: 'Publish trip' }))

    const sheet = await screen.findByRole('dialog', { name: 'Published. Share it too?' })
    const slug = (await db.publicTrips.toArray()).find((p) => p.tripId === 'trip-jaipur')!.slug
    await waitFor(() => expect(within(sheet).getByText(new RegExp(`/t/${slug}$`))).toBeInTheDocument())
    expect(within(sheet).getByLabelText('Caption')).toHaveValue('Jaipur Weekend\nForts, bazaars and kachori in two days.')

    const whatsapp = within(sheet).getByRole('button', { name: /WhatsApp/ })
    await waitFor(() => expect(whatsapp).toBeEnabled()) // once the photos are ready
    await userEvent.click(whatsapp)
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/\?text=.*Jaipur%20Weekend.*%2Ft%2F/), '_blank', 'noopener')

    // Facebook takes the page link and draws its preview; the caption is copied for pasting.
    await userEvent.click(within(sheet).getByRole('button', { name: /Facebook/ }))
    await waitFor(() => expect(writeText).toHaveBeenCalled())
    expect(writeText.mock.calls.at(-1)![0]).toContain(`/t/${slug}`)

    await userEvent.click(within(sheet).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // and it can be opened again from the published panel
    await userEvent.click(screen.getByRole('button', { name: 'Share to social media' }))
    expect(await screen.findByRole('dialog', { name: 'Share your trip' })).toBeInTheDocument()
  })

  it('the finished trip’s card goes straight to sharing once the trip has a page', async () => {
    const { publicTripRepo } = await import('@/data/repositories')
    await publicTripRepo.publish('trip-jaipur', { description: 'Forts, bazaars and kachori in two days.', visibility: 'link' })
    renderApp('/trips/trip-jaipur')
    const link = await screen.findByRole('link', { name: 'Share to social media' })
    expect(link).toHaveAttribute('href', '/trips/trip-jaipur/share?social=1')
  })
})
