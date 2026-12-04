// In-repo Workflow data behind the Workflow ports, so each repository can run on a fixture while
// another runs on the API (dependencies.ts switches them one by one), and so tests and the standalone
// page need no service. The data is consistent across the ports: every task names an instance, its
// instance names a version, and that version names the task's node.
import type { AssignmentRecord, InstanceCore, PlanNode, WorkflowTask } from '../../domain/entities/task'
import type { DepartmentCatalog, InstanceRepository, PeopleRepository, Page, PlanRepository, TaskActionResult, TaskRepository, TaskDetail } from '../../domain/repositories/workflow'

export const FIXTURE_USER_ID = 'fixture-user'

const DEPARTMENTS = new Map([['dept-legal', 'Legal'], ['dept-estimating', 'Estimating']])
const PEOPLE = new Map([[FIXTURE_USER_ID, 'Sample User'], ['fixture-lead', 'Lena Lead']])

const INSTANCES: Record<string, InstanceCore> = {
  'inst-1': { id: 'inst-1', workflowId: 'wf-1', workflowVersionId: 'ver-1', subjectId: 'tender-1', businessKey: 'Stage 2' },
  'inst-2': { id: 'inst-2', workflowId: 'wf-1', workflowVersionId: 'ver-1', subjectId: 'tender-2', businessKey: 'Stage 1' },
}

const NODES: PlanNode[] = [
  { nodeKey: 'review_1', name: 'Legal review', stageType: 'review', roleLevel: 'Reviewer' },
  { nodeKey: 'approve_1', name: 'Final approval', stageType: 'approve', roleLevel: 'Approver' },
  { nodeKey: 'prep_1', name: 'Prepare cost plan', stageType: 'prep', roleLevel: 'Preparator' },
]

const task = (over: Partial<WorkflowTask>): WorkflowTask => ({
  id: 'task-1', instanceId: 'inst-1', nodeKey: 'review_1', taskType: 'userTask', departmentId: 'dept-legal', status: 'READY', assigneeMode: 'single',
  assigneeCount: 1, dueAt: null, createdAt: '2026-11-30T09:00:00Z', completedAt: null, recordVersion: 1, ...over,
})

const TASKS: WorkflowTask[] = [
  task({ id: 'task-1' }),
  task({ id: 'task-2', instanceId: 'inst-2', nodeKey: 'approve_1', status: 'IN_PROGRESS', dueAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(), recordVersion: 2 }),
  task({ id: 'task-3', instanceId: 'inst-2', nodeKey: 'prep_1', departmentId: 'dept-estimating', assigneeMode: 'all', assigneeCount: 2 }),
]

const assignments = (): AssignmentRecord[] => [
  { id: 'a-1', userId: FIXTURE_USER_ID, isLead: false, assignedBy: null, reason: 'compiled plan default', assignedAt: '2026-11-30T09:00:00Z', claimedAt: null, completedAt: null, vacatedAt: null, isActive: true },
]

const never = (signal: AbortSignal) => signal.throwIfAborted()

export class FixtureTaskRepository implements TaskRepository {
  async list(q: { status: string }, { signal }: { signal: AbortSignal }): Promise<Page<WorkflowTask>> {
    never(signal)
    return { items: TASKS.filter((t) => t.status === q.status), nextCursor: null }
  }
  async get(taskId: string, { signal }: { signal: AbortSignal }): Promise<TaskDetail> {
    never(signal)
    const found = TASKS.find((t) => t.id === taskId)
    if (!found) throw new Error(`no fixture task ${taskId}`)
    return { ...found, assignments: assignments() }
  }
  private async act(taskId: string, signal: AbortSignal, accepted: boolean): Promise<TaskActionResult> {
    never(signal)
    const found = TASKS.find((t) => t.id === taskId)
    if (!found) throw new Error(`no fixture task ${taskId}`)
    return { task: { ...found, recordVersion: found.recordVersion + 1 }, accepted }
  }
  claim({ taskId }: { taskId: string }, { signal }: { signal: AbortSignal }): Promise<TaskActionResult> {
    return this.act(taskId, signal, true)
  }
  complete({ taskId }: { taskId: string }, { signal }: { signal: AbortSignal }): Promise<TaskActionResult> {
    return this.act(taskId, signal, true)
  }
  defer({ taskId }: { taskId: string }, { signal }: { signal: AbortSignal }): Promise<TaskActionResult> {
    return this.act(taskId, signal, false)
  }
  reassign({ taskId }: { taskId: string }, { signal }: { signal: AbortSignal }): Promise<TaskActionResult> {
    return this.act(taskId, signal, true)
  }
}

export class FixtureInstanceRepository implements InstanceRepository {
  async get(id: string, { signal }: { signal: AbortSignal }): Promise<InstanceCore> {
    never(signal)
    const found = INSTANCES[id]
    if (!found) throw new Error(`no fixture instance ${id}`)
    return found
  }
  async list(): Promise<Page<never>> {
    return { items: [], nextCursor: null }
  }
}

export class FixturePlanRepository implements PlanRepository {
  async nodes(_workflowId: string, _versionId: string, { signal }: { signal: AbortSignal }): Promise<readonly PlanNode[]> {
    never(signal)
    return NODES
  }
}

export class FixtureDepartmentCatalog implements DepartmentCatalog {
  async names({ signal }: { signal: AbortSignal }): Promise<ReadonlyMap<string, string>> {
    never(signal)
    return DEPARTMENTS
  }
}

export class FixturePeopleRepository implements PeopleRepository {
  async namesByIds(ids: readonly string[], { signal }: { signal: AbortSignal }): Promise<ReadonlyMap<string, string>> {
    never(signal)
    return new Map(ids.flatMap((id) => (PEOPLE.has(id) ? [[id, PEOPLE.get(id)!] as const] : [])))
  }
}
