// The Workflow problem adapter (workflow spec §7.9, LLD §11). The three Workflow services answer with
// `ProblemDetails` (`code`, `invalid_params`, `trace_id`), while the platform format the SDK parses
// natively says `errorCode`, `validationErrors`, `traceId`. This reads either, so a service that moves
// to the platform format needs no change here. A server's `detail` text is never the main message.
import type { WorkflowFailure, WorkflowProblemReader } from '../../application/ports/problems'
import { AbortedError, NetworkError, TimeoutError, isProblemError } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'

export type InvalidParam = { name: string; reason: string; code?: string }

export type WorkflowProblem = {
  status: number
  /** Upper-case engine code, e.g. `RECORD_VERSION_CONFLICT`. */
  code?: string
  invalidParams: readonly InvalidParam[]
  traceId?: string
}

const str = (v: unknown) => (typeof v === 'string' && v !== '' ? v : undefined)

/** The problem a failed call carries, or undefined for anything else (a network failure, an abort). */
export function readWorkflowProblem(error: unknown): WorkflowProblem | undefined {
  if (!isProblemError(error)) return undefined
  const ext = error.extensions
  const code = (error.errorCode ?? str(ext['code']))?.toUpperCase()
  const traceId = error.traceId ?? str(ext['trace_id'])
  const raw = error.validationErrors?.map((e) => ({ name: e.field, reason: e.message, ...(e.code ? { code: e.code } : {}) })) ?? (Array.isArray(ext['invalid_params']) ? ext['invalid_params'] : [])
  const invalidParams = (raw as unknown[]).flatMap((p): InvalidParam[] => {
    if (typeof p !== 'object' || p === null) return []
    const o = p as Record<string, unknown>
    const name = str(o['name'])
    const reason = str(o['reason'])
    return name && reason ? [{ name, reason, ...(str(o['code']) ? { code: str(o['code'])! } : {}) }] : []
  })
  return { status: error.status, ...(code ? { code } : {}), invalidParams, ...(traceId ? { traceId } : {}) }
}

const FAILURES: Readonly<Record<string, WorkflowFailure>> = {
  NOT_AUTHORIZED_FOR_RESOURCE: 'no_access',
  NOT_ASSIGNEE: 'not_assignee',
  RECORD_VERSION_CONFLICT: 'conflict',
  INVALID_TASK_STATE: 'conflict',
  TASK_ALREADY_CLAIMED: 'already_claimed',
  INVALID_INSTANCE_STATE: 'instance_stopped',
  INSTANCE_ALREADY_TERMINAL: 'instance_stopped',
  IDEMPOTENCY_KEY_REPLAY: 'idempotency',
  IDEMPOTENCY_REQUEST_IN_PROGRESS: 'idempotency',
  ASSIGNEE_INELIGIBLE: 'ineligible',
  OVERRIDE_NO_OP: 'no_op',
  UPSTREAM_UNAVAILABLE: 'unavailable',
}

export function failureOf(error: unknown): WorkflowFailure {
  const p = readWorkflowProblem(error)
  if (!p) return 'other'
  return (p.code ? FAILURES[p.code] : undefined) ?? (p.status === 503 ? 'unavailable' : 'other')
}

/** Whether the caller aborted: not a failure at all. */
export const isAborted = (error: unknown): boolean => error instanceof AbortedError || (error instanceof DOMException && error.name === 'AbortError')

/**
 * Whether a failed read may run again (ADR 0010): no response, a client timeout, `429` and `5xx`,
 * twice at most; never `4xx` (a `409` is the answer, not a glitch) and never an abort. Writes are not
 * retried here: the SDK retries a keyed POST itself, with the same key.
 */
export function isRetryableQueryError(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false
  if (error instanceof NetworkError || error instanceof TimeoutError) return true
  return isProblemError(error) && (error.status === 429 || error.status >= 500)
}

export type { WorkflowFailure }

/** The reader the task screens use (injected by the composition root). */
export const workflowProblemReader: WorkflowProblemReader = {
  failureOf,
  codeOf: (error) => readWorkflowProblem(error)?.code,
  isAborted,
  traceIdOf: (error) => readWorkflowProblem(error)?.traceId,
}
