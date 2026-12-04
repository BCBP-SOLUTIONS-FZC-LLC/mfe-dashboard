// Workflow task rules: the join of a task with its instance, plan node and tender into a ticket, the
// SLA rule, the label of who holds a task, and the live-event reducer (workflow spec §2, §8.2; LLD
// §6.4). Pure functions: no React, browser or SDK.
import { OPEN_TASK_STATUSES } from '../entities/task'
import type { AssignmentRecord, SlaSignals, TaskEvent, TaskJoin, WorkflowTask } from '../entities/task'
import type { SlaState, TicketItem } from '../entities/ticket'

/** What the reducer needs of a task: its ID and whether it is open. */
export type TaskRef = Pick<WorkflowTask, 'id' | 'status'>

export const NO_SLA_SIGNALS: SlaSignals = { warned: new Set(), breached: new Set() }

/** Whether the task stays in the queue (READY or IN_PROGRESS). */
export const isOpenTask = (task: Pick<WorkflowTask, 'status'>): boolean => OPEN_TASK_STATUSES.includes(task.status)

/**
 * SLA state: no due time → `none`; past due or a breach received → `breached`; a warning received →
 * `warning`; otherwise `on_track`. `now` is an instant, compared with the UTC `dueAt`.
 */
export function slaStateOf(task: Pick<WorkflowTask, 'id' | 'dueAt'>, now: Date, signals: SlaSignals = NO_SLA_SIGNALS): SlaState {
  if (!task.dueAt) return 'none'
  const due = Date.parse(task.dueAt)
  if (Number.isNaN(due)) return 'none'
  if (now.getTime() > due || signals.breached.has(task.id)) return 'breached'
  if (signals.warned.has(task.id)) return 'warning'
  return 'on_track'
}

/**
 * The join (LLD §6.4): one ticket from a task and what was found for it. Missing parts show the
 * fallbacks, never an ID (WF-UX-2); a failed join sets `detailsUnavailable`, and a missing tender is
 * left to the "Tender details unavailable" text without that flag.
 */
export function toTicket(task: WorkflowTask, join: TaskJoin, now: Date, signals: SlaSignals = NO_SLA_SIGNALS): TicketItem {
  const { instance, node, tender, departmentName } = join
  return {
    id: task.id,
    instanceId: task.instanceId,
    nodeKey: task.nodeKey,
    recordVersion: task.recordVersion,
    assigneeMode: task.assigneeMode,
    assigneeCount: task.assigneeCount,
    taskStatus: task.status,
    status: 'open',
    stageType: node?.stageType,
    stepName: node?.name,
    roleLevel: node?.roleLevel ?? '',
    stage: instance?.businessKey ?? '',
    department: departmentName ?? '',
    tenderTitle: tender?.title ?? '',
    client: tender?.client ?? '',
    deliverable: '',
    section: '',
    dueAt: task.dueAt,
    dueDate: '',
    slaState: slaStateOf(task, now, signals),
    unreadComments: 0,
    detailsUnavailable: join.failed === true || undefined,
  }
}

/** Which review/approval queue a stage type belongs to; `undefined` for any other stage. */
export function viewOfStageType(stageType: string | undefined): 'awaiting-review' | 'awaiting-approval' | undefined {
  if (stageType === 'review') return 'awaiting-review'
  if (stageType === 'approve') return 'awaiting-approval'
  return undefined
}

/** Who is leading a task, for a row or the drawer. `names` maps user IDs to display names. */
export type AssignmentLabel =
  | { kind: 'unassigned' }
  | { kind: 'single'; name: string | null }
  | { kind: 'leading'; name: string | null }
  | { kind: 'awaitingLead'; count: number }

export function assignmentLabel(
  task: Pick<WorkflowTask, 'assigneeMode' | 'assigneeCount'>,
  assignments: readonly AssignmentRecord[],
  names: ReadonlyMap<string, string>,
): AssignmentLabel {
  const active = assignments.filter((a) => a.isActive)
  if (task.assigneeCount === 0 && active.length === 0) return { kind: 'unassigned' }
  if (task.assigneeMode === 'single') {
    const who = active[0]
    return { kind: 'single', name: who ? (names.get(who.userId) ?? null) : null }
  }
  const lead = active.find((a) => a.isLead)
  if (lead) return { kind: 'leading', name: names.get(lead.userId) ?? null }
  return { kind: 'awaitingLead', count: task.assigneeCount }
}

/**
 * Applies one live task event to the loaded `tasks` (the queue of the signed-in user) and the SLA
 * signals. Created adds an open task not already listed; completed, deferred, superseded and failed
 * remove it; reassigned removes it when the signed-in user is not the new assignee, and adds nothing
 * (the new assignee's list gets a Created-like reload); SLA events change the signals only. Returns
 * the same objects when nothing changed.
 */
export function applyTaskEvent<T extends TaskRef>(
  state: { tasks: readonly T[]; signals: SlaSignals },
  event: TaskEvent,
  currentUserId: string,
): { tasks: readonly (T | WorkflowTask)[]; signals: SlaSignals } {
  const { tasks, signals } = state
  const without = (id: string) => (tasks.some((t) => t.id === id) ? tasks.filter((t) => t.id !== id) : tasks)
  switch (event.type) {
    case 'WorkflowTaskCreated':
      return isOpenTask(event.task) && !tasks.some((t) => t.id === event.task.id) ? { tasks: [...tasks, event.task], signals } : state
    case 'WorkflowTaskClaimed':
      return state
    case 'WorkflowTaskCompleted':
    case 'WorkflowTaskDeferred':
    case 'WorkflowTaskSuperseded':
    case 'WorkflowTaskFailed': {
      const next = without(event.taskId)
      return next === tasks ? state : { tasks: next, signals }
    }
    case 'WorkflowTaskReassigned': {
      if (event.newUserId === currentUserId) return state
      const next = without(event.taskId)
      return next === tasks ? state : { tasks: next, signals }
    }
    case 'WorkflowTaskSlaWarning':
      return signals.warned.has(event.taskId) ? state : { tasks, signals: { ...signals, warned: new Set(signals.warned).add(event.taskId) } }
    case 'WorkflowTaskSlaBreached':
      return signals.breached.has(event.taskId) ? state : { tasks, signals: { ...signals, breached: new Set(signals.breached).add(event.taskId) } }
    default:
      return state
  }
}

/** How an assignment came about, for the history list (workflow spec B2). Anything else is `other`. */
export type HistoryKind = 'workflow' | 'reassigned' | 'delegation' | 'returned' | 'automation' | 'other'

export function historyKindOf(a: Pick<AssignmentRecord, 'reason' | 'assignedBy'>): HistoryKind {
  const reason = a.reason ?? ''
  if (reason === 'compiled plan default' || (a.reason === null && a.assignedBy === null)) return 'workflow'
  if (reason === 'admin reassignment') return 'reassigned'
  if (reason.startsWith('delegation:')) return 'delegation'
  if (reason === 'delegation_ended') return 'returned'
  if (reason === 'automation') return 'automation'
  return 'other'
}

/** What the signed-in user may do with an open task (before the `act:tasks` and read-only checks, which presentation adds). */
export type TaskActions = {
  /** My active assignment, if I hold one. */
  mine: AssignmentRecord | undefined
  /** The assignment that leads an `all` task, if someone has claimed it. */
  lead: AssignmentRecord | undefined
  /** `all` task, I hold an active assignment, nobody leads it yet. */
  claim: boolean
  /** I may act: the only assignee of a `single` task, or the lead of an `all` task. */
  canAct: boolean
}

export function taskActionsFor(task: Pick<WorkflowTask, 'status' | 'assigneeMode'>, assignments: readonly AssignmentRecord[], me: string | undefined): TaskActions {
  const active = assignments.filter((a) => a.isActive)
  const mine = me ? active.find((a) => a.userId === me) : undefined
  const lead = active.find((a) => a.isLead)
  const open = isOpenTask(task)
  return {
    mine,
    lead,
    claim: open && task.assigneeMode === 'all' && mine !== undefined && lead === undefined,
    canAct: open && mine !== undefined && (task.assigneeMode === 'single' || mine.isLead),
  }
}

/**
 * Applies one live event to the loaded queue rows (a projection of `applyTaskEvent` onto tickets).
 * A task that closed, moved or went to someone else leaves the list; an SLA event moves the chip. A new
 * task, or one reassigned to me, has no row to add without the join (§7.9), so `reload` is true and the
 * caller reloads the view. The same objects come back when nothing changed.
 */
export function applyEventToTickets(
  state: { tickets: readonly TicketItem[]; signals: SlaSignals },
  event: TaskEvent,
  currentUserId: string,
  now: Date,
): { tickets: readonly TicketItem[]; signals: SlaSignals; reload: boolean } {
  const reload = event.type === 'WorkflowTaskCreated' || (event.type === 'WorkflowTaskReassigned' && event.newUserId === currentUserId)
  const refs: TaskRef[] = state.tickets.map((t) => ({ id: t.id, status: 'READY' }))
  const next = applyTaskEvent({ tasks: refs, signals: state.signals }, event, currentUserId)
  const kept = new Set(next.tasks.map((t) => t.id))
  const remaining = state.tickets.filter((t) => kept.has(t.id))
  const signalsChanged = next.signals !== state.signals
  const tickets = !signalsChanged && remaining.length === state.tickets.length
    ? state.tickets
    : remaining.map((t) => (signalsChanged && t.dueAt !== undefined ? { ...t, slaState: slaStateOf({ id: t.id, dueAt: t.dueAt }, now, next.signals) } : t))
  return { tickets, signals: next.signals, reload }
}
