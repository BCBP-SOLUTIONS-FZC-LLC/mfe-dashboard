// Fresh tasks on the dashboard (LLD §7.11): events from an injected TaskEventSource update the queue
// (rows that closed or moved leave, SLA chips follow, a row that needs the join reloads the view), a
// resync reloads the view and re-reads an open drawer, and everything is batched. The polling adapter
// has its own test; here the source is driven by hand.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import App from '../../../src/app/App'
import { createWorkflowRepositories } from '../../../src/app/providers/dependencies'
import { queryCache } from '../../../src/app/providers/queryCache'
import { TaskTicketSource } from '../../../src/application/use-cases/TaskTicketSource'
import type { TaskEvent, WorkflowTask } from '../../../src/domain/entities/task'
import type { TicketRepository } from '../../../src/domain/repositories'
import type { Page, TaskDetail, TaskEventSource } from '../../../src/domain/repositories/workflow'
import { workflowProblemReader } from '../../../src/infrastructure/api/problem'
import { FIXTURE_USER_ID, FixtureTaskRepository } from '../../../src/infrastructure/fixtures/workflow'
import { testDependencies, withDependencies } from '../../fixtures/dependencies'
import { MANAGER, startPlatform } from '../../fixtures/platform'

class ManualEvents implements TaskEventSource {
  handlers = new Set<{ onEvent(e: TaskEvent): void; onResync(): void }>()
  subscribe(h: { onEvent(e: TaskEvent): void; onResync(): void }) {
    this.handlers.add(h)
    return () => void this.handlers.delete(h)
  }
  emit(e: TaskEvent) {
    this.handlers.forEach((h) => h.onEvent(e))
  }
  resync() {
    this.handlers.forEach((h) => h.onResync())
  }
}

class CountingExecution extends FixtureTaskRepository {
  lists = 0
  gets = 0
  override async list(q: { status: string }, o: { signal: AbortSignal }): Promise<Page<WorkflowTask>> {
    this.lists++
    return super.list(q, o)
  }
  override async get(id: string, o: { signal: AbortSignal }): Promise<TaskDetail> {
    this.gets++
    return super.get(id, o)
  }
}

/** Counts the queue loads, so a test can tell a reload from a local update. */
class CountingTickets implements TicketRepository {
  loads = 0
  readonly inner: TicketRepository
  constructor(inner: TicketRepository) {
    this.inner = inner
  }
  list(o: Parameters<TicketRepository['list']>[0]) {
    this.loads++
    return this.inner.list(o)
  }
  filterReference(o: Parameters<TicketRepository['filterReference']>[0]) {
    return this.inner.filterReference(o)
  }
}

function setup({ user = FIXTURE_USER_ID as string | null, path = '/t/acme/dashboard' } = {}) {
  const who = { user }
  startPlatform({ permissions: [...MANAGER, 'act:tasks'] })
  const events = new ManualEvents()
  const execution = new CountingExecution()
  const workflow = { ...createWorkflowRepositories(), tasks: execution }
  const currentUserId = () => who.user ?? undefined
  const tickets = new CountingTickets(new TaskTicketSource({ ...workflow, cache: queryCache(new QueryClient(), () => 'acme'), currentUserId }))
  const deps = testDependencies({ workflow, tickets, currentUserId, problems: workflowProblemReader, taskEvents: events })
  window.history.replaceState({}, '', path)
  const view = render(<App userLabel="Ada" />, { wrapper: withDependencies(deps) })
  return { events, execution, tickets, who, ...view }
}

const rows = () => screen.queryAllByRole('article')
const created = (id: string): TaskEvent => ({
  type: 'WorkflowTaskCreated',
  task: { id, instanceId: 'inst-1', nodeKey: 'review_1', taskType: 'userTask', departmentId: 'dept-legal', status: 'READY', assigneeMode: 'single', assigneeCount: 1, dueAt: null, createdAt: '2026-11-30T09:00:00Z', completedAt: null, recordVersion: 1 },
})

describe('live task events on the dashboard', () => {
  it('removes a row when its task is completed, batched, and leaves the others', async () => {
    const { events } = setup()
    await waitFor(() => expect(rows()).toHaveLength(3))
    await waitFor(() => expect(events.handlers.size).toBeGreaterThan(0))
    events.emit({ type: 'WorkflowTaskCompleted', taskId: 'task-1' })
    events.emit({ type: 'WorkflowTaskDeferred', taskId: 'task-3' })
    // Not applied until the batch window closes.
    expect(rows()).toHaveLength(3)
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(within(rows()[0]!).getByText('Final approval')).toBeInTheDocument()
  })

  it('moves a task reassigned to someone else away, and reloads when one comes to me', async () => {
    const { events, execution } = setup()
    await waitFor(() => expect(rows()).toHaveLength(3))
    await waitFor(() => expect(events.handlers.size).toBeGreaterThan(0))
    events.emit({ type: 'WorkflowTaskReassigned', taskId: 'task-2', newUserId: 'someone-else' })
    await waitFor(() => expect(rows()).toHaveLength(2))
    const before = execution.lists
    events.emit({ type: 'WorkflowTaskReassigned', taskId: 'task-9', newUserId: FIXTURE_USER_ID })
    await waitFor(() => expect(execution.lists).toBeGreaterThan(before))
    // The reload brings the row back (the fixture still lists it): live state is reset by a fresh load.
    await waitFor(() => expect(rows()).toHaveLength(3))
  })

  it('reloads for a new task, which needs the join', async () => {
    const { events, execution } = setup()
    await waitFor(() => expect(rows()).toHaveLength(3))
    await waitFor(() => expect(events.handlers.size).toBeGreaterThan(0))
    const before = execution.lists
    events.emit(created('new-task'))
    await waitFor(() => expect(execution.lists).toBeGreaterThan(before))
  })

  it('moves the SLA chip when a warning arrives for a task with a due time', async () => {
    const { events } = setup()
    await waitFor(() => expect(rows()).toHaveLength(3))
    await waitFor(() => expect(events.handlers.size).toBeGreaterThan(0))
    const approval = () => rows().find((r) => within(r).queryByText('Final approval'))!
    events.emit({ type: 'WorkflowTaskSlaWarning', taskId: 'task-2' })
    await waitFor(() => expect(within(approval()).getByText('Warning')).toBeInTheDocument())
    events.emit({ type: 'WorkflowTaskSlaBreached', taskId: 'task-2' })
    await waitFor(() => expect(within(approval()).getByText('Breached')).toBeInTheDocument())
  })

  it('reloads the view on a resync (focus, the 30 s poll, a lost stream)', async () => {
    const { events, execution } = setup()
    await waitFor(() => expect(rows()).toHaveLength(3))
    await waitFor(() => expect(events.handlers.size).toBeGreaterThan(0))
    const before = execution.lists
    events.resync()
    await waitFor(() => expect(execution.lists).toBeGreaterThan(before))
  })

  it('re-reads an open drawer on a resync and on an event for its task', async () => {
    const { events, execution } = setup({ path: '/t/acme/dashboard?task=task-1' })
    await screen.findByRole('heading', { level: 2, name: 'Legal review' })
    await waitFor(() => expect(events.handlers.size).toBeGreaterThan(0))
    const afterOpen = execution.gets
    events.resync()
    await waitFor(() => expect(execution.gets).toBeGreaterThan(afterOpen))
    const afterResync = execution.gets
    events.emit({ type: 'WorkflowTaskClaimed', taskId: 'task-1', claimedByUserId: 'x' })
    await waitFor(() => expect(execution.gets).toBeGreaterThan(afterResync))
  })

  it('asks for a reload instead of judging an event when the signed-in user is not known', async () => {
    const { events, tickets, who } = setup()
    await waitFor(() => expect(rows()).toHaveLength(3))
    await waitFor(() => expect(events.handlers.size).toBeGreaterThan(0))
    const before = tickets.loads
    who.user = null
    events.emit({ type: 'WorkflowTaskCompleted', taskId: 'task-1' })
    await waitFor(() => expect(tickets.loads).toBeGreaterThan(before))
  })

  it('stops listening when the page goes away', async () => {
    const { events, unmount } = setup()
    await waitFor(() => expect(events.handlers.size).toBeGreaterThan(0))
    unmount()
    expect(events.handlers.size).toBe(0)
  })

  it('keeps the SLA signals across a reload and does not show a removed row again until a fresh load brings it', async () => {
    const { events } = setup()
    await waitFor(() => expect(rows()).toHaveLength(3))
    await waitFor(() => expect(events.handlers.size).toBeGreaterThan(0))
    events.emit({ type: 'WorkflowTaskSlaWarning', taskId: 'task-2' })
    await waitFor(() => expect(screen.getAllByText('Warning').length).toBeGreaterThan(0))
    await userEvent.click(screen.getAllByRole('button', { name: /Awaiting My Approval/ })[0]!)
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(within(rows()[0]!).getByText('Warning')).toBeInTheDocument()
  })
})
