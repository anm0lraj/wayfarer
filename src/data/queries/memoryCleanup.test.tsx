import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_USER_ID, setActorId } from '@/data/actor'
import { resetDemoData } from '@/data/seed'
import { memoryRepo } from '@/data/repositories'
import { ServicesProvider } from '@/services'
import { useToastStore } from '@/components/feedback/toast'
import { storageService } from '@/services/storage/mock'
import { settle } from '@/test/settle'
import { UNDO_WINDOW_MS, useMemoryActions } from './memories'

const remove = vi.fn(async () => undefined)

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ServicesProvider services={{ storage: { ...storageService, remove } }}>{children}</ServicesProvider>
    </QueryClientProvider>
  )
  return renderHook(() => useMemoryActions('trip-goa'), { wrapper })
}

async function aPhotoMemory() {
  return memoryRepo.add({ tripId: 'trip-goa', kind: 'photo', caption: 'Sunset', mediaKey: 'trips/trip-goa/memories/abc', capturedAt: '2026-10-13T10:00:00.000Z', uploadState: 'done', stripLocationOnPublic: true })
}

beforeEach(async () => {
  await settle()
  setActorId(DEMO_USER_ID)
  await resetDemoData()
  remove.mockClear()
})
afterEach(() => { vi.useRealTimers() })

describe('deleting a memory', () => {
  it('removes its stored photo once the Undo window has passed', async () => {
    const m = await aPhotoMemory()
    const { result } = setup()
    vi.useRealTimers() // drop the setup file's Date pin: a second fake-timers install would be ignored
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act(async () => { await result.current.remove(m) })

    expect(remove).not.toHaveBeenCalled() // still undoable
    await act(async () => { vi.advanceTimersByTime(UNDO_WINDOW_MS - 1) })
    expect(remove).not.toHaveBeenCalled()
    await act(async () => { vi.advanceTimersByTime(2) })
    expect(remove).toHaveBeenCalledWith('trips/trip-goa/memories/abc')
  })

  it('keeps the photo when the deletion is undone', async () => {
    const m = await aPhotoMemory()
    const { result } = setup()
    vi.useRealTimers() // drop the setup file's Date pin: a second fake-timers install would be ignored
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act(async () => { await result.current.remove(m) })

    const undo = useToastStore.getState().items.at(-1)!.action!
    await act(async () => { undo.onClick() })
    await act(async () => { vi.advanceTimersByTime(UNDO_WINDOW_MS * 2) })
    expect(remove).not.toHaveBeenCalled()
  })

  it('deletes a whole post with one Undo, and removes every photo afterwards', async () => {
    const add = (i: number) => memoryRepo.add({ tripId: 'trip-goa', kind: 'photo', caption: 'Fort', mediaKey: `trips/trip-goa/memories/p${i}`, capturedAt: '2026-10-13T10:00:00.000Z', uploadState: 'done', stripLocationOnPublic: true, groupId: 'grp_1' })
    const post = [await add(1), await add(2), await add(3)]
    const { result } = setup()
    vi.useRealTimers()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act(async () => { await result.current.remove(post) })
    expect(await memoryRepo.list('trip-goa')).not.toContainEqual(expect.objectContaining({ groupId: 'grp_1' }))
    const t = useToastStore.getState().items.at(-1)!
    expect(t.title).toBe('3 photos deleted')

    await act(async () => { t.action!.onClick() })
    expect((await memoryRepo.list('trip-goa')).filter((m) => m.groupId === 'grp_1')).toHaveLength(3)
    await act(async () => { vi.advanceTimersByTime(UNDO_WINDOW_MS * 2) })
    expect(remove).not.toHaveBeenCalled()

    await act(async () => { await result.current.remove(post) })
    await act(async () => { vi.advanceTimersByTime(UNDO_WINDOW_MS + 1) })
    expect(remove.mock.calls.map((c) => (c as unknown[])[0])).toEqual(['trips/trip-goa/memories/p1', 'trips/trip-goa/memories/p2', 'trips/trip-goa/memories/p3'])
  })

  it('has nothing to clean up for a note', async () => {
    const m = await memoryRepo.add({ tripId: 'trip-goa', kind: 'text', text: 'A note', capturedAt: '2026-10-13T10:00:00.000Z', uploadState: 'done', stripLocationOnPublic: true })
    const { result } = setup()
    vi.useRealTimers() // drop the setup file's Date pin: a second fake-timers install would be ignored
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act(async () => { await result.current.remove(m) })
    await act(async () => { vi.advanceTimersByTime(UNDO_WINDOW_MS * 2) })
    expect(remove).not.toHaveBeenCalled()
  })
})

describe('the Undo toast for a deleted photo', () => {
  it('closes when the photo is removed, even if the toast was paused by hover or focus', async () => {
    const m = await aPhotoMemory()
    const { result } = setup()
    vi.useRealTimers()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act(async () => { await result.current.remove(m) })
    expect(useToastStore.getState().items.some((t) => t.title === 'Memory deleted')).toBe(true)
    await act(async () => { vi.advanceTimersByTime(UNDO_WINDOW_MS) })
    expect(remove).toHaveBeenCalled()
    expect(useToastStore.getState().items.some((t) => t.title === 'Memory deleted')).toBe(false)
  })
})
