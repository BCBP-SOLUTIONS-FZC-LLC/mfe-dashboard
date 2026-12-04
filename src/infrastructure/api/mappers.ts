// Swagger answers → domain values (Execution `TaskSummary`, `TaskDetail`, `AssignmentRecord`,
// `InstanceSummary`; Definition `VersionNodes`; IAM `BatchUsersResponse`, `DepartmentListResponse`).
// A missing or mistyped field the screens need is a MappingError. Status codes are read as sent: an
// unknown code passes through and presentation shows it as is (workflow spec §2.2).
import type { AssignmentRecord, InstanceCore, InstanceRow, InstanceStatus, PlanNode, TaskStatus, WorkflowTask } from '../../domain/entities/task'
import type { Page, TaskDetail } from '../../domain/repositories/workflow'
import { MappingError, arrayOrEmpty, boolean, integer, nullableString, object, oneOf, optInteger, optString, string, type Json } from './readers'

const ASSIGNEE_MODES = ['single', 'all'] as const

/** `next_cursor` is absent or null on the last page; an empty string is treated as absent. */
function page<T>(body: unknown, what: string, item: (v: unknown, path: string) => T): Page<T> {
  const o = object(body, what)
  const cursor = o['next_cursor']
  if (cursor !== undefined && cursor !== null && typeof cursor !== 'string') throw new MappingError(`${what}.next_cursor`, 'a string or null')
  return { items: arrayOrEmpty(o['items'], `${what}.items`).map((v, i) => item(v, `${what}.items[${i}]`)), nextCursor: cursor ? cursor : null }
}

/** `assignee_count` is required on a list or detail read and may be left out of an action's answer (0 then). */
export function toTask(body: unknown, path = 'task', countRequired = true): WorkflowTask {
  const o = object(body, path)
  const count = countRequired ? integer(o, 'assignee_count', path) : (optInteger(o, 'assignee_count') ?? 0)
  return {
    id: string(o, 'id', path),
    instanceId: string(o, 'workflow_instance_id', path),
    nodeKey: string(o, 'node_key', path),
    taskType: string(o, 'task_type', path),
    departmentId: string(o, 'department_id', path),
    status: string(o, 'status', path) as TaskStatus,
    assigneeMode: oneOf(o, 'assignee_mode', ASSIGNEE_MODES, path),
    assigneeCount: count,
    dueAt: nullableString(o, 'due_at', path),
    createdAt: string(o, 'created_at', path),
    completedAt: nullableString(o, 'completed_at', path),
    recordVersion: integer(o, 'record_version', path),
  }
}

export const toTaskPage = (body: unknown): Page<WorkflowTask> => page(body, 'tasks', (v, p) => toTask(v, p))

export function toAssignment(body: unknown, path: string): AssignmentRecord {
  const o = object(body, path)
  return {
    id: string(o, 'id', path),
    userId: string(o, 'user_id', path),
    isLead: boolean(o, 'is_lead', path),
    assignedBy: nullableString(o, 'assigned_by', path),
    reason: nullableString(o, 'reason', path),
    assignedAt: string(o, 'assigned_at', path),
    claimedAt: nullableString(o, 'claimed_at', path),
    completedAt: nullableString(o, 'completed_at', path),
    vacatedAt: nullableString(o, 'vacated_at', path),
    isActive: boolean(o, 'is_active', path),
  }
}

/** The task and its assignments. `payload_json` is deliberately not read: it is never rendered raw. */
export function toTaskDetail(body: unknown): TaskDetail {
  const o = object(body, 'task')
  return { ...toTask(o), assignments: arrayOrEmpty(o['assignments'], 'task.assignments').map((v, i) => toAssignment(v, `task.assignments[${i}]`)) }
}

export function toInstanceCore(body: unknown, path = 'instance'): InstanceCore {
  const o = object(body, path)
  return {
    id: string(o, 'id', path),
    workflowId: string(o, 'workflow_id', path),
    workflowVersionId: string(o, 'workflow_version_id', path),
    subjectId: string(o, 'subject_id', path),
    businessKey: string(o, 'business_key', path),
  }
}

export const toInstancePage = (body: unknown): Page<InstanceRow> =>
  page(body, 'instances', (v, p) => ({ ...toInstanceCore(v, p), status: string(object(v, p), 'status', p) as InstanceStatus, startedAt: string(object(v, p), 'started_at', p) }))

export function toPlanNodes(body: unknown): PlanNode[] {
  const o = object(body, 'versionNodes')
  return arrayOrEmpty(o['nodes'], 'versionNodes.nodes').map((v, i) => {
    const path = `versionNodes.nodes[${i}]`
    const n = object(v, path)
    return { nodeKey: string(n, 'node_key', path), name: optString(n, 'name') ?? '', stageType: string(n, 'stage_type', path), roleLevel: optString(n, 'role_level') ?? null }
  })
}

/** `POST /users:batch`: display names by user ID. Users in `missing` are simply absent. */
export function toNames(body: unknown): Map<string, string> {
  const o = object(body, 'batch')
  return new Map(
    arrayOrEmpty(o['users'], 'batch.users').map((v, i) => {
      const path = `batch.users[${i}]`
      const u = object(v, path)
      return [string(u, 'id', path), string(u, 'display_name', path)] as const
    }),
  )
}

/** `GET /departments`: names by department ID (the catalogue's ID is `id`). */
export function toDepartmentNames(body: unknown): Map<string, string> {
  const o = object(body, 'catalog')
  return new Map(
    arrayOrEmpty(o['items'], 'catalog.items').map((v, i) => {
      const path = `catalog.items[${i}]`
      const d = object(v, path)
      return [string(d, 'id', path), string(d, 'name', path)] as const
    }),
  )
}

export type { Json }
