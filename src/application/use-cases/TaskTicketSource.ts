// The ticket queue from Execution (LLD §7.9): the signed-in user's open tasks, joined with their
// instance, plan node, department and tender into tickets. It implements the TicketRepository contract,
// so LoadTicketQueueUseCase and the dashboard run on it unchanged.
//
// - Two listTasks calls (READY and IN_PROGRESS), each followed by `next_cursor` up to the row budget. A
//   list ends only when `next_cursor` is absent; an empty page with a cursor is not the end (WF-UX-3).
// - Task rows are reported first (`onProgress`, joined fields empty); then the joins run in a pool.
// - Instance core fields and version nodes are immutable: cached by ID, shared with the task drawer.
// - A failed join keeps the row and marks it `detailsUnavailable`; it never hides it.
// - The Tender repository names what it can; a tender it cannot name is simply missing (not a failure).
import type { WorkflowTask } from '../../domain/entities/task'
import type { TicketItem } from '../../domain/entities/ticket'
import type { LoadOptions, QueueProgress, TicketRepository } from '../../domain/repositories'
import type { DepartmentCatalog, InstanceRepository, PlanRepository, TaskRepository, TenderRepository } from '../../domain/repositories/workflow'
import { toTicket } from '../../domain/rules/tasks'
import type { ImmutableCache } from '../ports/cache'
import { TaskJoiner, type TaskJoinerDeps } from './taskJoin'

/** Rows per status call before "Load more" (LLD §6.4). */
export const ROW_BUDGET = 100
/** A guard against a service that keeps answering empty pages with a cursor. */
const MAX_PAGES = 50

export class MissingUserError extends Error {
  override readonly name = 'MissingUserError'
  constructor() {
    super('the signed-in user is not known, so there is no assignee to list tasks for')
  }
}

export type TaskTicketSourceDeps = {
  tasks: TaskRepository
  instances: InstanceRepository
  plan: PlanRepository
  tenders: TenderRepository
  departments: DepartmentCatalog
  cache: ImmutableCache
  /** The signed-in user's IAM user ID (the assignee filter), or undefined when it is not known yet. */
  currentUserId: () => string | undefined
  now?: () => Date
  rowBudget?: number
  poolSize?: number
  onJoinFailure?: TaskJoinerDeps['onJoinFailure']
}

export class TaskTicketSource implements TicketRepository {
  private readonly d: TaskTicketSourceDeps
  private readonly joiner: TaskJoiner
  private roleLevels: readonly string[] = []

  constructor(deps: TaskTicketSourceDeps) {
    this.d = deps
    this.joiner = new TaskJoiner(deps)
  }

  async list(o: LoadOptions & { refresh?: boolean; onProgress?: (progress: QueueProgress) => void }): Promise<readonly TicketItem[]> {
    const userId = this.d.currentUserId()
    if (!userId) throw new MissingUserError()
    const now = this.d.now?.() ?? new Date()
    const { tasks, hasMore } = await this.loadTasks(userId, o.signal)
    o.onProgress?.({ tickets: tasks.map((t) => toTicket(t, {}, now)), hasMore, joining: true })
    const joins = await this.joiner.join(tasks, o.signal)
    const tickets = tasks.map((t) => toTicket(t, joins.get(t.id) ?? { failed: true }, now))
    this.roleLevels = [...new Set(tickets.map((t) => t.roleLevel).filter(Boolean))].sort()
    o.onProgress?.({ tickets, hasMore, joining: false })
    return tickets
  }

  /** Role levels seen in the loaded tickets; there are no tender keywords until Tender has a route. */
  async filterReference() {
    return { roleLevels: this.roleLevels, tenders: [] as readonly (readonly [string, string])[] }
  }

  private async loadTasks(assigneeUserId: string, signal: AbortSignal): Promise<{ tasks: WorkflowTask[]; hasMore: boolean }> {
    const budget = this.d.rowBudget ?? ROW_BUDGET
    const one = async (status: 'READY' | 'IN_PROGRESS') => {
      const items: WorkflowTask[] = []
      let cursor: string | undefined
      for (let pages = 0; pages < MAX_PAGES; pages++) {
        const page = await this.d.tasks.list({ status, assigneeUserId, ...(cursor ? { cursor } : {}), limit: Math.min(budget - items.length, 100) }, { signal })
        items.push(...page.items)
        if (!page.nextCursor) return { items, more: false }
        cursor = page.nextCursor
        if (items.length >= budget) return { items, more: true }
      }
      return { items, more: true }
    }
    const [ready, progress] = await Promise.all([one('READY'), one('IN_PROGRESS')])
    const seen = new Set<string>()
    const tasks = [...ready.items, ...progress.items].filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
    return { tasks, hasMore: ready.more || progress.more }
  }
}
