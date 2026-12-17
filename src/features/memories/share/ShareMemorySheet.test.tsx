import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/data/db'
import { resetDemoData } from '@/data/seed'
import { installMockApi } from '@/mocks/install'
import { renderApp } from '@/test/renderApp'
import * as shareFiles from './shareFiles'

const photo = (name: string) => new File([new Uint8Array([1, 2, 3, 4])], name, { type: 'image/jpeg' })
const share = vi.fn<(data: ShareData) => Promise<void>>()
const writeText = vi.fn<(text: string) => Promise<void>>()
const open = vi.fn()

/** jsdom can't read blob: addresses, so the post's files are supplied directly. */
function stubFiles(n: number) {
  vi.spyOn(shareFiles, 'loadPostFiles').mockImplementation(async (post) => ({
    files: post.slice(0, n).map((m, i) => ({ memoryId: m.id, file: photo(`jaipur-${i + 1}.jpg`) })),
    missing: 0,
  }))
}

function device({ touch, files }: { touch: boolean; files: boolean }) {
  Object.defineProperty(navigator, 'share', { value: share, configurable: true })
  Object.defineProperty(navigator, 'canShare', { value: () => files, configurable: true })
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  vi.spyOn(window, 'matchMedia').mockImplementation((q) => ({ matches: touch && q === '(pointer: coarse)', media: q, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }))
}

beforeAll(() => installMockApi())
beforeEach(async () => {
  localStorage.clear()
  await resetDemoData()
  share.mockReset().mockResolvedValue(undefined)
  writeText.mockReset().mockResolvedValue(undefined)
  open.mockReset()
  vi.spyOn(window, 'open').mockImplementation(open)
})
afterEach(() => { vi.restoreAllMocks() })

describe('adding several photos at once', () => {
  it('saves them as one post, shows one card and offers to share it', async () => {
    const router = renderApp('/trips/trip-goa/memories/new')
    await userEvent.upload(await screen.findByLabelText('Choose photos'), [photo('a.jpg'), photo('b.jpg'), photo('c.jpg')])
    expect(screen.getByRole('list', { name: '3 photos' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove photo 2' }))
    expect(screen.getByRole('list', { name: '2 photos' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Caption (optional)'), 'Fort Aguada at dusk')
    await userEvent.click(screen.getByRole('button', { name: 'Save memory' }))

    expect(await screen.findByRole('dialog', { name: 'Saved. Share it too?' }, { timeout: 10_000 })).toBeInTheDocument()
    const saved = (await db.memories.where('tripId').equals('trip-goa').sortBy('capturedAt')).filter((m) => m.caption === 'Fort Aguada at dusk')
    expect(saved).toHaveLength(2)
    expect(saved[0]!.groupId).toBeTruthy()
    expect(saved[1]!.groupId).toBe(saved[0]!.groupId)
    expect(router.state.location.search).toBe(`?share=${saved[0]!.id}&new=1`)

    await userEvent.click(screen.getByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.getByRole('list', { name: '2 photos' })).toBeInTheDocument() // one card, two photos
  })

  it('stops at ten photos', async () => {
    renderApp('/trips/trip-goa/memories/new')
    await userEvent.upload(await screen.findByLabelText('Choose photos'), Array.from({ length: 12 }, (_, i) => photo(`${i}.jpg`)))
    expect(screen.getByRole('list', { name: '10 photos' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('only the first 10 were added')
  })
})

describe('sharing a memory', () => {
  it('on a phone, copies the caption and hands the photos to the share sheet for Instagram', async () => {
    device({ touch: true, files: true })
    stubFiles(1)
    renderApp('/trips/trip-jaipur/memories')
    await userEvent.click(await screen.findByRole('button', { name: 'Options for Courtyard of the City Palace' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Share…' }))
    const sheet = await screen.findByRole('dialog', { name: 'Share this memory' })

    await userEvent.click(await within(sheet).findByRole('button', { name: 'Instagram' }))
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(writeText).toHaveBeenCalledWith('Courtyard of the City Palace')
    expect(share.mock.calls[0]![0].files).toHaveLength(1)
    expect(within(sheet).getByRole('status')).toHaveTextContent('Caption copied. Pick Instagram, then paste the caption into your post.')
    expect(within(sheet).getByRole('button', { name: 'Done' })).toBeInTheDocument()
  })

  it('on a computer, pre-fills X and downloads the photo', async () => {
    device({ touch: false, files: true })
    stubFiles(1)
    // Downloads are temporary links clicked in code; jsdom can't follow them, so the click is caught.
    const clicked: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this.download) })
    renderApp('/trips/trip-jaipur/memories?share=mem-jaipur-1')
    const sheet = await screen.findByRole('dialog', { name: 'Share this memory' })
    await userEvent.click(await within(sheet).findByLabelText('Add hashtags (#Jaipur)'))
    await userEvent.click(await within(sheet).findByRole('button', { name: 'X' }))
    expect(open).toHaveBeenCalledWith(`https://x.com/intent/tweet?text=${encodeURIComponent('Courtyard of the City Palace\n\n#Jaipur')}`, '_blank', 'noopener')
    expect(clicked).toEqual(['jaipur-1.jpg'])
    expect(share).not.toHaveBeenCalled()
  })

  it('doesn’t offer to share a co-traveller’s memory', async () => {
    await db.memories.update('mem-jaipur-1', { authorId: 'user-someone-else' })
    renderApp('/trips/trip-jaipur/memories?share=mem-jaipur-1')
    await userEvent.click(await screen.findByRole('button', { name: 'Options for Courtyard of the City Palace' }))
    expect(screen.queryByRole('menuitem', { name: 'Share…' })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Share this memory' })).not.toBeInTheDocument()
  })
})
