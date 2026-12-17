import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { memoryRepo, storyRepo } from '../repositories'
import { processMemoryUploads } from '../uploadQueue'
import { dismissToast, toast, toastDuration } from '@/components/feedback/toast'
import { useServices } from '@/services'
import type { Memory, Story } from '@/types'

const memKey = (tripId: string) => ['memories', tripId] as const
const storyKey = (tripId: string) => ['stories', tripId] as const

export const useMemories = (tripId: string | undefined) =>
  useQuery({ queryKey: memKey(tripId ?? ''), enabled: !!tripId, queryFn: () => memoryRepo.list(tripId!) })

export const useStories = (tripId: string | undefined) =>
  useQuery({ queryKey: storyKey(tripId ?? ''), enabled: !!tripId, queryFn: () => storyRepo.list(tripId!) })

export const useStory = (id: string | undefined) =>
  useQuery({ queryKey: ['story', id], enabled: !!id, queryFn: async () => (await storyRepo.get(id!)) ?? null })

/** Everything that changes after a memory or story write. */
export function useMemoryRefresh() {
  const qc = useQueryClient()
  return (tripId: string) => Promise.all([
    qc.invalidateQueries({ queryKey: memKey(tripId) }), qc.invalidateQueries({ queryKey: ['memories', 'recent'] }),
    qc.invalidateQueries({ queryKey: storyKey(tripId) }), qc.invalidateQueries({ queryKey: ['story'] }),
  ])
}

/** A little longer than the toast's own 6 s, so a late tap on Undo still finds the photo. */
/** The Undo toast's lifetime; the stored photo is deleted (and the toast closed) once it has passed. */
export const UNDO_WINDOW_MS = toastDuration.action

export function useMemoryActions(tripId: string) {
  const refresh = useMemoryRefresh()
  const { storage } = useServices()
  return {
    /** Deletes one memory or a whole post (photos added together), with one Undo for all of it. */
    remove: async (target: Memory | Memory[]) => {
      const post = Array.isArray(target) ? target : [target]
      for (const m of post) await memoryRepo.remove(m.id)
      await refresh(tripId)
      // The stored photos have to survive the Undo, so they are only deleted once that window has closed.
      // The toast pauses while hovered or focused, so it is closed here too: Undo is never offered after the photos are gone.
      let toastId = 0
      const keys = post.flatMap((m) => (m.mediaKey ? [m.mediaKey] : []))
      const cleanup = keys.length
        ? setTimeout(() => { dismissToast(toastId); for (const k of keys) void storage.remove(k).catch(() => undefined) }, UNDO_WINDOW_MS)
        : undefined
      toastId = toast({
        title: post.length > 1 ? `${post.length} photos deleted` : 'Memory deleted',
        durationMs: UNDO_WINDOW_MS,
        action: { label: 'Undo', onClick: () => { clearTimeout(cleanup); void Promise.all(post.map((m) => memoryRepo.restore(m))).then(() => refresh(tripId)) } },
      })
    },
    retry: async () => {
      await processMemoryUploads(storage, { retryFailed: true })
      await refresh(tripId)
    },
  }
}

export function useSaveStory(tripId: string) {
  const refresh = useMemoryRefresh()
  return useMutation({
    mutationFn: (input: Parameters<typeof storyRepo.save>[0]): Promise<Story> => storyRepo.save(input),
    onSuccess: () => refresh(tripId),
  })
}

export function useDeleteStory(tripId: string) {
  const refresh = useMemoryRefresh()
  return useMutation({
    mutationFn: (id: string) => storyRepo.remove(id),
    onSuccess: async (removed) => {
      await refresh(tripId)
      if (removed) toast({ title: 'Story deleted', action: { label: 'Undo', onClick: () => void storyRepo.save(removed).then(() => refresh(tripId)) } })
    },
  })
}
