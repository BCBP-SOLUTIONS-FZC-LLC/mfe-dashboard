// Workflow ports (LLD §3 "Planned (WF) additions"): what the ticket queue and the task drawer need
// from the Execution, Definition, IAM and Tender services, in domain terms. Infrastructure
// implements them (`infrastructure/api`); `app/providers/dependencies.ts` wires each one, fixture or
// API, independently. Every call is cancellable.
import type { AssignmentRecord, InstanceCore, InstanceRow, InstanceStatus, PlanNode, TaskEvent, WorkflowTask } from '../entities/task'

export type Signal = { signal: AbortSignal }

/** One page of a cursor list. A list ends **only** when `nextCursor` is null (WF-UX-3). */
export type Page<T> = { items: readonly T[]; nextCursor: string | null }

export type TaskQuery = {
  /** One status per call (the service takes one). */
  status: 'READY' | 'IN_PROGRESS'
  assigneeUserId?: string
  departmentId?: string
  /** UTC instant: tasks due before it. */
  dueBefore?: string
  cursor?: string
  limit?: number
}

/** A task with who holds it. The task's `payload_json` is never read into the domain (never shown raw). */
export type TaskDetail = WorkflowTask & { assignments: readonly AssignmentRecord[] }

/**
 * What an action answered. `accepted` is true for `202` (the workflow applies it shortly: show
 * "Submitting…" until the event or a re-read shows it) and false for `200` (applied). `task` is the
 * state at the answer; its `assigneeCount` is 0 when the service left it out.
 */
export type TaskActionResult = { task: WorkflowTask; accepted: boolean }

/** Every action carries the record version that was read and one key per user intent (WF-UX-4…6). */
export type TaskAction = { taskId: string; recordVersion: number; idempotencyKey: string }

export interface TaskRepository {
  list(query: TaskQuery, o: Signal): Promise<Page<WorkflowTask>>
  get(taskId: string, o: Signal): Promise<TaskDetail>
  claim(action: TaskAction, o: Signal): Promise<TaskActionResult>
  complete(action: TaskAction & { result?: Readonly<Record<string, unknown>> }, o: Signal): Promise<TaskActionResult>
  defer(action: TaskAction & { reason?: string }, o: Signal): Promise<TaskActionResult>
  reassign(action: TaskAction & { newUserId: string }, o: Signal): Promise<TaskActionResult>
}

export interface InstanceRepository {
  /** The fields that never change, cached by instance ID by the caller. */
  get(instanceId: string, o: Signal): Promise<InstanceCore>
  list(query: { status: InstanceStatus; cursor?: string; limit?: number }, o: Signal): Promise<Page<InstanceRow>>
}

export interface PlanRepository {
  /** The nodes of one published (immutable) version. */
  nodes(workflowId: string, versionId: string, o: Signal): Promise<readonly PlanNode[]>
}

export type TenderSummary = { title: string; client: string }

export interface TenderRepository {
  /** Tender fields by subject ID; a tender it cannot name is absent from the map. */
  byIds(ids: readonly string[], o: Signal): Promise<ReadonlyMap<string, TenderSummary>>
}

export interface PeopleRepository {
  /** Display names by user ID (at most 200 per call); an unknown user is absent ("Unknown user"). */
  namesByIds(ids: readonly string[], o: Signal): Promise<ReadonlyMap<string, string>>
}

export interface DepartmentCatalog {
  /** Department names by department ID. */
  names(o: Signal): Promise<ReadonlyMap<string, string>>
}

/** A stream of live task events. Nothing above infrastructure knows where they come from. */
export interface TaskEventSource {
  /** Calls `onEvent` for each event and `onResync` when the source can no longer promise it saw them all. Returns the unsubscribe. */
  subscribe(handlers: { onEvent(event: TaskEvent): void; onResync(): void }): () => void
}
