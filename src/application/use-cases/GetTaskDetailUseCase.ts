// Use case: one task for the drawer (B2, LLD §7.10): the task and who holds it, joined with its
// instance, plan node, department and tender like a queue row, plus the names of everyone it mentions.
// Framework-free. A failed join does not fail the read: the header says "Details unavailable".
import type { TicketItem } from '../../domain/entities/ticket'
import type { DepartmentCatalog, InstanceRepository, PeopleRepository, PlanRepository, TaskDetail, TaskRepository, TenderRepository } from '../../domain/repositories/workflow'
import { toTicket } from '../../domain/rules/tasks'
import type { ImmutableCache } from '../ports/cache'
import { TaskJoiner, type TaskJoinerDeps } from './taskJoin'

export type TaskDetailView = {
  task: TaskDetail
  /** The queue row's fields (step, stage, department, level, tender, SLA), `detailsUnavailable` when a join failed. */
  ticket: TicketItem
  /** The tender's ID (the instance's `subject_id`), for "Open in tender"; absent when the instance could not be read. */
  subjectId: string | undefined
  /** Display names by user ID for every user the assignments mention; a missing name is "Unknown user". */
  names: ReadonlyMap<string, string>
}

export type GetTaskDetailDeps = {
  tasks: TaskRepository
  instances: InstanceRepository
  plan: PlanRepository
  tenders: TenderRepository
  departments: DepartmentCatalog
  people: PeopleRepository
  cache: ImmutableCache
  now?: () => Date
  onJoinFailure?: TaskJoinerDeps['onJoinFailure']
}

export class GetTaskDetailUseCase {
  private readonly d: GetTaskDetailDeps
  private readonly joiner: TaskJoiner

  constructor(deps: GetTaskDetailDeps) {
    this.d = deps
    this.joiner = new TaskJoiner(deps)
  }

  async execute(q: { taskId: string; signal: AbortSignal }): Promise<TaskDetailView> {
    const task = await this.d.tasks.get(q.taskId, { signal: q.signal })
    const ids = [...new Set(task.assignments.flatMap((a) => (a.assignedBy ? [a.userId, a.assignedBy] : [a.userId])))]
    const [joins, names] = await Promise.all([
      this.joiner.join([task], q.signal),
      ids.length === 0 ? new Map<string, string>() : this.d.people.namesByIds(ids, { signal: q.signal }).catch((error: unknown) => {
        if (q.signal.aborted) throw error
        return new Map<string, string>()
      }),
    ])
    const join = joins.get(task.id) ?? { failed: true }
    return { task, ticket: toTicket(task, join, this.d.now?.() ?? new Date()), subjectId: join.instance?.subjectId, names }
  }
}
