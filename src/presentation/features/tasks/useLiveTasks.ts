import { useQueryClient } from '@tanstack/react-query'
import { useSessionContext } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { useEffect, useEffectEvent } from 'react'
import type { TaskEvent } from '../../../domain/entities/task'
import { useDependencies } from '../../dependencies'
import { taskKey } from './useTaskDetail'

/** Events are applied in batches: an admin's connection carries every task event of the workspace (LLD §7.11). */
export const EVENT_BATCH_MS = 250

const taskIdOf = (e: TaskEvent): string => (e.type === 'WorkflowTaskCreated' ? e.task.id : e.taskId)

/**
 * Subscribes to the injected task event source for as long as the page is mounted. Events are batched
 * and handed to `onEvents`; a resync (window focus, the 30 s poll, or a stream that lost frames) goes
 * to `onResync`. Either way a task the drawer may have open is re-read. Handlers may change between
 * renders: the latest are used.
 */
export function useLiveTasks({ onEvents, onResync }: { onEvents: (events: readonly TaskEvent[]) => void; onResync: () => void }) {
  const { taskEvents } = useDependencies()
  const queryClient = useQueryClient()
  const slug = useSessionContext()?.slug
  // Effect events always call the handlers of the latest render without resubscribing.
  const handleEvents = useEffectEvent(onEvents)
  const handleResync = useEffectEvent(onResync)

  useEffect(() => {
    let batch: TaskEvent[] = []
    let timer: number | undefined
    const flush = () => {
      timer = undefined
      const events = batch
      batch = []
      for (const id of new Set(events.map(taskIdOf))) void queryClient.invalidateQueries({ queryKey: taskKey(slug, id) })
      handleEvents(events)
    }
    const unsubscribe = taskEvents.subscribe({
      onEvent: (event) => {
        batch.push(event)
        timer ??= window.setTimeout(flush, EVENT_BATCH_MS)
      },
      onResync: () => {
        void queryClient.invalidateQueries({ queryKey: ['dashboard', slug ?? '', 'task'] })
        handleResync()
      },
    })
    return () => {
      unsubscribe()
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [taskEvents, queryClient, slug])
}
