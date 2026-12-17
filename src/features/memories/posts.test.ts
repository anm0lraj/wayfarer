import { describe, expect, it } from 'vitest'
import type { Memory } from '@/types'
import { postUploadState, toPosts } from './posts'

const m = (id: string, groupId?: string, uploadState: Memory['uploadState'] = 'done') =>
  ({ id, groupId, uploadState, tripId: 't', authorId: 'u', kind: 'photo', capturedAt: '2026-10-13T10:00:00.000Z', stripLocationOnPublic: true, createdAt: '', updatedAt: '' }) as Memory

describe('toPosts', () => {
  it('keeps order and gathers photos added together into one post', () => {
    expect(toPosts([m('a'), m('b', 'g'), m('c'), m('d', 'g'), m('e', 'h')]).map((p) => p.map((x) => x.id))).toEqual([['a'], ['b', 'd'], ['c'], ['e']])
  })
})

describe('postUploadState', () => {
  it('shows the least-finished state of the post', () => {
    expect(postUploadState([m('a'), m('b', 'g', 'queued')])).toBe('queued')
    expect(postUploadState([m('a', 'g', 'uploading'), m('b', 'g', 'failed')])).toBe('failed')
    expect(postUploadState([m('a')])).toBe('done')
  })
})
