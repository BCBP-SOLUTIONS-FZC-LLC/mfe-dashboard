// How the task screens read a failed Workflow call, without knowing the SDK's error classes: a closed
// set of failures with a message each (LLD §11). Implemented in infrastructure/api/problem.ts.
export type WorkflowFailure =
  | 'no_access'
  | 'not_assignee'
  | 'conflict'
  | 'already_claimed'
  | 'instance_stopped'
  | 'idempotency'
  | 'ineligible'
  | 'no_op'
  | 'unavailable'
  | 'other'

export interface WorkflowProblemReader {
  failureOf(error: unknown): WorkflowFailure
  /** The engine code, upper case, e.g. `INVALID_TASK_STATE`. */
  codeOf(error: unknown): string | undefined
  /** The caller aborted: not a failure at all. */
  isAborted(error: unknown): boolean
  /** The support trace of a failed call, if the service sent one. */
  traceIdOf(error: unknown): string | undefined
}
