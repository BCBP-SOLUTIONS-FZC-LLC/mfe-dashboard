import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useSessionContext } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { useState } from 'react'
import type { WorkflowFailure } from '../../../application/ports/problems'
import { useDependencies } from '../../dependencies'
import { taskKey } from './useTaskDetail'

type Run = { kind: 'claim' } | { kind: 'defer'; reason?: string }

export type TaskFailure = { kind: WorkflowFailure; code: string | undefined; traceId: string | undefined }

/**
 * Claim and Send back for one task (LLD §7.10). Each click sends the record version that was read and
 * a fresh Idempotency-Key. `claim` answers `202` already committed: the task is re-read. `defer`
 * answers `200` applied: the task has left the queue (`onRemoved`). A failure is never retried
 * blindly: a conflict, an already-claimed task, a stopped workflow or an idempotency clash re-reads
 * the task and shows what it now says; `409 INVALID_TASK_STATE` on Send back hides it (no earlier step).
 */
export function useTaskActions(taskId: string, { onChanged, onRemoved }: { onChanged: () => void; onRemoved: () => void }) {
  const { useCases, problems, telemetry } = useDependencies()
  const slug = useSessionContext()?.slug
  const queryClient = useQueryClient()
  const [failure, setFailure] = useState<TaskFailure | null>(null)
  const [sendBackHidden, setSendBackHidden] = useState(false)
  const reread = () => queryClient.invalidateQueries({ queryKey: taskKey(slug, taskId) })

  const mutation = useMutation({
    mutationFn: ({ recordVersion, run }: { recordVersion: number; run: Run }) => {
      const action = { taskId, recordVersion, idempotencyKey: crypto.randomUUID() }
      const signal = new AbortController().signal
      return telemetry.trace(run.kind === 'claim' ? 'task_claim' : 'task_send_back', () =>
        run.kind === 'claim' ? useCases.claimTask.execute(action, signal) : useCases.deferTask.execute({ ...action, ...(run.reason ? { reason: run.reason } : {}) }, signal),
      )
    },
    onMutate: () => setFailure(null),
    onSuccess: async (_result, { run }) => {
      telemetry.taskActionFinished({ action: run.kind === 'claim' ? 'claim' : 'send_back', outcome: 'success' })
      onChanged()
      if (run.kind === 'defer') onRemoved()
      else await reread()
    },
    onError: async (error, { run }) => {
      if (problems.isAborted(error)) return
      const kind = problems.failureOf(error)
      const code = problems.codeOf(error)
      // A fault (503, another 5xx, no answer) is an error; the engine saying no is a failure.
      telemetry.taskActionFinished({ action: run.kind === 'claim' ? 'claim' : 'send_back', outcome: kind === 'unavailable' || kind === 'other' ? 'error' : 'failure' })
      setFailure({ kind, code, traceId: problems.traceIdOf(error) })
      if (run.kind === 'defer' && code === 'INVALID_TASK_STATE') setSendBackHidden(true)
      if (kind === 'conflict' || kind === 'already_claimed' || kind === 'instance_stopped' || kind === 'idempotency' || kind === 'not_assignee') {
        await reread()
        if (kind === 'not_assignee' || kind === 'instance_stopped') onChanged()
      }
    },
  })

  return {
    claim: (recordVersion: number) => mutation.mutate({ recordVersion, run: { kind: 'claim' } }),
    sendBack: (recordVersion: number, reason?: string) => mutation.mutate({ recordVersion, run: { kind: 'defer', ...(reason ? { reason } : {}) } }),
    /** Which action is in flight, if any. */
    pending: mutation.isPending ? (mutation.variables?.run.kind ?? null) : null,
    failure,
    clearFailure: () => setFailure(null),
    sendBackHidden,
  }
}
