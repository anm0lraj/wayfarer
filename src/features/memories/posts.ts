import type { Memory } from '@/types'

/** Memories in timeline order, with photos added together (same `groupId`) as one post. */
export function toPosts(list: Memory[]): Memory[][] {
  const posts: Memory[][] = []
  const byGroup = new Map<string, Memory[]>()
  for (const m of list) {
    const existing = m.groupId ? byGroup.get(m.groupId) : undefined
    if (existing) { existing.push(m); continue }
    const post = [m]
    if (m.groupId) byGroup.set(m.groupId, post)
    posts.push(post)
  }
  return posts
}

/** The post's least-finished upload state: one failed photo makes the whole post show "Upload failed". */
export function postUploadState(post: Memory[]): Memory['uploadState'] {
  const order: Array<Memory['uploadState']> = ['failed', 'uploading', 'queued', 'done']
  return order.find((s) => post.some((m) => m.uploadState === s)) ?? 'done'
}
