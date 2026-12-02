// Use cases: the task actions the drawer offers. Each sends the record version that was read and one
// idempotency key per user intent (WF-UX-4, WF-UX-6); the caller makes the key. A `202` means accepted,
// not done. Framework-free.
import type { TaskAction, TaskActionResult, TaskRepository } from '../../domain/repositories/workflow'

/** The most characters a send-back reason may have (Execution `deferTask`). */
export const REASON_MAX = 500

export class ClaimTaskUseCase {
  private readonly tasks: TaskRepository
  constructor(tasks: TaskRepository) {
    this.tasks = tasks
  }
  execute(action: TaskAction, signal: AbortSignal): Promise<TaskActionResult> {
    return this.tasks.claim(action, { signal })
  }
}

export class DeferTaskUseCase {
  private readonly tasks: TaskRepository
  constructor(tasks: TaskRepository) {
    this.tasks = tasks
  }
  /** Sends the task back one step. A blank reason is left out; a longer one than the service takes is cut, not refused. */
  execute(action: TaskAction & { reason?: string }, signal: AbortSignal): Promise<TaskActionResult> {
    const reason = action.reason?.trim().slice(0, REASON_MAX)
    const { taskId, recordVersion, idempotencyKey } = action
    return this.tasks.defer({ taskId, recordVersion, idempotencyKey, ...(reason ? { reason } : {}) }, { signal })
  }
}
