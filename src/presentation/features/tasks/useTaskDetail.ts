import { useQuery } from '@tanstack/react-query'
import { useSessionContext } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { useDependencies } from '../../dependencies'

/** The drawer's query key; includes the workspace so a switch never shows another workspace's task. */
export const taskKey = (slug: string | undefined, taskId: string) => ['dashboard', slug ?? '', 'task', taskId] as const

/** The task for the drawer (B2): the task, its people and the joined header fields, as one TanStack query. */
export function useTaskDetail(taskId: string) {
  const { useCases } = useDependencies()
  const slug = useSessionContext()?.slug
  return useQuery({
    queryKey: taskKey(slug, taskId),
    queryFn: ({ signal }) => useCases.getTaskDetail.execute({ taskId, signal }),
  })
}
