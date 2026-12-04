// Workflow engine types the dashboard renders (workflow spec §2.2; Execution `TaskSummary`,
// `AssignmentRecord`, `InstanceDetail`; Definition `PlanNode`). Engine codes stay upper case here:
// presentation maps them to labels and shows an unknown code as sent. The task, instance and plan
// vocabularies are kept apart on purpose.

export type TaskStatus = 'READY' | 'IN_PROGRESS' | 'COMPLETED' | 'DEFERRED' | 'SUPERSEDED' | 'FAILED'
export type InstanceStatus = 'RUNNING' | 'PAUSED' | 'DEGRADED' | 'COMPLETED' | 'TERMINATED' | 'FAILED'
export type AssigneeMode = 'single' | 'all'
/** The plan node's stage type. Other values pass through as sent. */
export type StageType = 'review' | 'approve' | (string & {})

/** One visit of a node, as the task list answers it (IDs only). `dueAt` is a UTC instant. */
export type WorkflowTask = {
  id: string
  instanceId: string
  nodeKey: string
  taskType: string
  departmentId: string | null
  status: TaskStatus
  assigneeMode: AssigneeMode
  assigneeCount: number
  dueAt: string | null
  createdAt: string
  completedAt: string | null
  /** Sent back on every action (≥ 1). */
  recordVersion: number
}

/** Who held a task (task detail only). */
export type AssignmentRecord = {
  id: string
  userId: string
  isLead: boolean
  assignedBy: string | null
  reason: string | null
  assignedAt: string
  claimedAt: string | null
  completedAt: string | null
  vacatedAt: string | null
  isActive: boolean
}

/** A plan node of one published (immutable) workflow version. */
export type PlanNode = {
  nodeKey: string
  name: string
  stageType: StageType
  roleLevel: string | null
}

/** Instance fields that never change, cached by instance ID. */
export type InstanceCore = {
  id: string
  workflowId: string
  workflowVersionId: string
  subjectId: string
  businessKey: string
}

/** One workflow instance as the All Tenders view lists it. */
export type InstanceRow = InstanceCore & { status: InstanceStatus; startedAt: string }

/** Task statuses that are "open": they stay in the queue. */
export const OPEN_TASK_STATUSES: readonly TaskStatus[] = ['READY', 'IN_PROGRESS']

/** Join results for one task; any part may be missing when its call failed. */
export type TaskJoin = {
  instance?: InstanceCore | null
  node?: PlanNode | null
  departmentName?: string | null
  tender?: { title: string; client: string } | null
  /** True when a join call failed (as opposed to returning nothing). */
  failed?: boolean
}

/** Live task events the reducer understands (workflow spec §8.2); `taskId` names the row. */
export type TaskEvent =
  | { type: 'WorkflowTaskCreated'; task: WorkflowTask; stageType?: string }
  | { type: 'WorkflowTaskClaimed'; taskId: string; claimedByUserId: string }
  | { type: 'WorkflowTaskCompleted'; taskId: string }
  | { type: 'WorkflowTaskDeferred'; taskId: string }
  | { type: 'WorkflowTaskReassigned'; taskId: string; oldUserId?: string; newUserId: string }
  | { type: 'WorkflowTaskSuperseded'; taskId: string }
  | { type: 'WorkflowTaskFailed'; taskId: string }
  | { type: 'WorkflowTaskSlaWarning'; taskId: string }
  | { type: 'WorkflowTaskSlaBreached'; taskId: string }

/** SLA signals received this session, by task ID. */
export type SlaSignals = { readonly warned: ReadonlySet<string>; readonly breached: ReadonlySet<string> }
