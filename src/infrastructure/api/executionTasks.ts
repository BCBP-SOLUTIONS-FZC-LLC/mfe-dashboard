// Execution tasks over the SDK ApiClient (Execution Swagger `listTasks`, `getTask`, `claimTask`,
// `completeTask`, `deferTask`, `reassignTask`). Route templates start at /v1: the client adds the
// same-origin /api prefix. Identity headers are never sent (the gateway injects them). Every action
// sends the `record_version` that was read and an `Idempotency-Key` that belongs to one user intent;
// the SDK retries a keyed POST only on 429/503-class failures, and never with a new key.
import type { TaskAction, TaskActionResult, TaskRepository } from '../../domain/repositories/workflow'
import { toTask, toTaskDetail, toTaskPage } from './mappers'
import { withSignal, type ApiScope } from './scope'

export function createExecutionTasks(scope: ApiScope): TaskRepository {
  const { client } = scope

  async function act(path: '/v1/tasks/:id/claim' | '/v1/tasks/:id/complete' | '/v1/tasks/:id/defer' | '/v1/tasks/:id/reassign', a: TaskAction, extra: Record<string, unknown>, signal: AbortSignal): Promise<TaskActionResult> {
    const res = await client.post(path, {
      params: { id: a.taskId },
      body: { record_version: a.recordVersion, ...extra },
      idempotencyKey: a.idempotencyKey,
      retry: { unsafe: true },
      ...withSignal(signal),
    })
    return { task: toTask(res.data, 'task', false), accepted: res.status === 202 }
  }

  return {
    async list(q, { signal }) {
      const res = await client.get('/v1/tasks', {
        query: { status: q.status, assignee_user_id: q.assigneeUserId, department_id: q.departmentId, due_before: q.dueBefore, cursor: q.cursor, limit: q.limit },
        signal,
      })
      return toTaskPage(res.data)
    },
    async get(taskId, { signal }) {
      const res = await client.get('/v1/tasks/:id', { params: { id: taskId }, signal })
      return toTaskDetail(res.data)
    },
    claim: (a, { signal }) => act('/v1/tasks/:id/claim', a, {}, signal),
    complete: (a, { signal }) => act('/v1/tasks/:id/complete', a, a.result ? { result_json: a.result } : {}, signal),
    defer: (a, { signal }) => act('/v1/tasks/:id/defer', a, a.reason ? { reason: a.reason } : {}, signal),
    reassign: (a, { signal }) => act('/v1/tasks/:id/reassign', a, { new_user_id: a.newUserId }, signal),
  }
}
