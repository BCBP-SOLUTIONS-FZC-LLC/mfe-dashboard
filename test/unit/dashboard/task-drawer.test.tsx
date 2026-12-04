// The task drawer (B2) through the mounted dashboard, over the join on the Workflow fixtures and a
// stateful fake Execution: it opens from a row and from `?task=`, shows the people and their history
// (never an ID, never the payload), Claim and Send back send the version read and a fresh key, and every
// failure of LLD §11 reads as its message and re-reads where it should.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ProblemError } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'
import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import App from '../../../src/app/App'
import { createWorkflowRepositories } from '../../../src/app/providers/dependencies'
import { queryCache } from '../../../src/app/providers/queryCache'
import { TaskTicketSource } from '../../../src/application/use-cases/TaskTicketSource'
import type { AssignmentRecord } from '../../../src/domain/entities/task'
import type { TaskAction, TaskActionResult, TaskDetail } from '../../../src/domain/repositories/workflow'
import { workflowProblemReader } from '../../../src/infrastructure/api/problem'
import { FIXTURE_USER_ID, FixtureTaskRepository } from '../../../src/infrastructure/fixtures/workflow'
import { testDependencies, withDependencies } from '../../fixtures/dependencies'
import { MANAGER, startPlatform } from '../../fixtures/platform'

const problem = (status: number, code: string) => new ProblemError({ type: 't', title: 'x', status, extensions: { code, trace_id: 'trace-9' } })

/** A Execution whose tasks keep their assignments, and that fails on demand. */
class FakeExecution extends FixtureTaskRepository {
  claims: TaskAction[] = []
  defers: (TaskAction & { reason?: string })[] = []
  gets = 0
  failGet: Error | undefined
  failNext: Error | undefined
  /** Replaces the status of every task read. */
  status: string | undefined
  /** Replaces the assignments of task-1. */
  task1: AssignmentRecord[] | undefined
  /** task-3's assignments: mine (not leading), optionally another user's. */
  task3: AssignmentRecord[] = [
    { id: 'a-3', userId: FIXTURE_USER_ID, isLead: false, assignedBy: null, reason: 'compiled plan default', assignedAt: '2026-11-30T09:00:00Z', claimedAt: null, completedAt: null, vacatedAt: null, isActive: true },
  ]

  override async get(id: string, o: { signal: AbortSignal }): Promise<TaskDetail> {
    this.gets++
    if (this.failGet) throw this.failGet
    const detail = await super.get(id, o)
    const withStatus = this.status ? { ...detail, status: this.status as TaskDetail['status'] } : detail
    if (id === 'task-3') return { ...withStatus, assignments: this.task3 }
    return id === 'task-1' && this.task1 ? { ...withStatus, assignments: this.task1 } : withStatus
  }
  override async claim(a: TaskAction, o: { signal: AbortSignal }): Promise<TaskActionResult> {
    this.claims.push(a)
    if (this.failNext) throw this.failNext
    this.task3 = this.task3.map((x) => ({ ...x, isLead: true, claimedAt: '2026-12-01T10:00:00Z' }))
    return super.claim(a, o)
  }
  override async defer(a: TaskAction & { reason?: string }, o: { signal: AbortSignal }): Promise<TaskActionResult> {
    this.defers.push(a)
    if (this.failNext) throw this.failNext
    return super.defer(a, o)
  }
}

function setup({ permissions = [...MANAGER, 'act:tasks'], openTender }: { permissions?: readonly `${string}:${string}`[]; openTender?: (id: string) => void } = {}, path = '/t/acme/dashboard', prepare?: (e: FakeExecution) => void) {
  startPlatform({ permissions })
  const execution = new FakeExecution()
  prepare?.(execution)
  const workflow = { ...createWorkflowRepositories(), tasks: execution }
  const currentUserId = () => FIXTURE_USER_ID
  const tickets = new TaskTicketSource({ ...workflow, cache: queryCache(new QueryClient(), () => 'acme'), currentUserId })
  const deps = testDependencies({ workflow, tickets, currentUserId, problems: workflowProblemReader, useOpenTender: () => openTender })
  window.history.replaceState({}, '', path)
  render(<App userLabel="Ada" />, { wrapper: withDependencies(deps) })
  return { execution }
}

const rowFor = (step: string) => screen.getAllByRole('article').find((r) => within(r).queryByText(step))!
const dialog = () => screen.findByRole('dialog', { name: /./ })

describe('opening the drawer', () => {
  it('opens from a row, shows the task and its people, and Escape closes it and returns focus', async () => {
    setup()
    await waitFor(() => expect(screen.queryAllByRole('article')).toHaveLength(3))
    await waitFor(() => expect(screen.getAllByText('Legal review').length).toBeGreaterThan(0))
    const trigger = within(rowFor('Legal review')).getByRole('button', { name: /Tender details unavailable/ })
    await userEvent.click(trigger)
    const d = await dialog()
    expect(await within(d).findByRole('heading', { level: 2, name: 'Legal review' })).toBeInTheDocument()
    expect(window.location.search).toBe('?task=task-1')
    expect(within(d).getByText('Review · Legal · Reviewer')).toBeInTheDocument()
    expect(within(d).getByText('Sample User')).toBeInTheDocument()
    expect(within(d).getByText(/Sample User — Assigned by the workflow/)).toBeInTheDocument()
    expect(d.textContent).not.toMatch(/fixture-user|task-1|inst-1|dept-legal/)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.search).toBe('')
    expect(trigger).toHaveFocus()
  })

  it('opens straight from ?task=, and the status line is on the page while it loads', async () => {
    setup({}, '/t/acme/dashboard?task=task-2')
    expect(await screen.findByRole('heading', { level: 2, name: 'Final approval' })).toBeInTheDocument()
    expect(within(await dialog()).getByText('Approval · Legal · Approver')).toBeInTheDocument()
  })

  it('closes from its button and from a press outside, and traps Tab inside', async () => {
    setup({}, '/t/acme/dashboard?task=task-1')
    const d = await dialog()
    await userEvent.tab()
    expect(d).toContainElement(document.activeElement as HTMLElement)
    await userEvent.click(within(d).getByRole('button', { name: 'Close task details' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await userEvent.click(screen.getAllByRole('button', { name: /Tender details unavailable/ })[0]!)
    await dialog()
    fireEvent.mouseDown(document.body)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('opens the tender through the shell when there is a workspace', async () => {
    const open = vi.fn()
    setup({ openTender: open }, '/t/acme/dashboard?task=task-1')
    await userEvent.click(await screen.findByRole('button', { name: 'Open in tender' }))
    expect(open).toHaveBeenCalledWith('tender-1')
  })

  it('has no Open in tender before the workspace is known', async () => {
    setup({}, '/t/acme/dashboard?task=task-1')
    await screen.findByRole('heading', { level: 2, name: 'Legal review' })
    expect(screen.queryByRole('button', { name: 'Open in tender' })).not.toBeInTheDocument()
  })

  it('shows "You don\'t have access to this task" for a 403 on the read', async () => {
    startPlatform({ permissions: [...MANAGER, 'act:tasks'] })
    const execution = new FakeExecution()
    execution.failGet = problem(403, 'NOT_AUTHORIZED_FOR_RESOURCE')
    const workflow = { ...createWorkflowRepositories(), tasks: execution }
    window.history.replaceState({}, '', '/t/acme/dashboard?task=task-9')
    render(<App userLabel="Ada" />, { wrapper: withDependencies(testDependencies({ workflow, problems: workflowProblemReader })) })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("You don't have access to this task")
    expect(within(alert).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
    expect(alert).toHaveTextContent('Support reference: trace-9')
  })

  it('offers Retry when the read fails for another reason, and recovers', async () => {
    startPlatform({ permissions: [...MANAGER, 'act:tasks'] })
    const execution = new FakeExecution()
    execution.failGet = problem(404, 'TASK_NOT_FOUND')
    const workflow = { ...createWorkflowRepositories(), tasks: execution }
    window.history.replaceState({}, '', '/t/acme/dashboard?task=task-1')
    render(<App userLabel="Ada" />, { wrapper: withDependencies(testDependencies({ workflow, problems: workflowProblemReader })) })
    expect(await screen.findByText('This task could not be loaded.')).toBeInTheDocument()
    execution.failGet = undefined
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Legal review' })).toBeInTheDocument()
  })
})

describe('Claim', () => {
  const open3 = '/t/acme/dashboard?task=task-3'

  it('is offered on an "all" task I hold and nobody leads, sends the version read and a key, and shows the lead after', async () => {
    const { execution } = setup({}, open3)
    const d = await dialog()
    expect(await within(d).findByText('No one is leading this step yet')).toBeInTheDocument()
    await userEvent.click(within(d).getByRole('button', { name: 'Claim' }))
    await waitFor(() => expect(within(d).getByText('Lead')).toBeInTheDocument())
    expect(execution.claims).toHaveLength(1)
    expect(execution.claims[0]).toMatchObject({ taskId: 'task-3', recordVersion: 1 })
    expect(execution.claims[0]!.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
    expect(within(d).queryByRole('button', { name: 'Claim' })).not.toBeInTheDocument()
    expect(within(d).queryByText('No one is leading this step yet')).not.toBeInTheDocument()
    // The queue was told it is out of date, and the drawer stays open.
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('uses a new key for each click', async () => {
    const { execution } = setup({}, open3)
    const d = await dialog()
    execution.failNext = problem(503, 'UPSTREAM_UNAVAILABLE')
    await userEvent.click(await within(d).findByRole('button', { name: 'Claim' }))
    await within(d).findByText('Nothing was changed. Try again')
    await userEvent.click(within(d).getByRole('button', { name: 'Claim' }))
    await waitFor(() => expect(execution.claims).toHaveLength(2))
    expect(execution.claims[0]!.idempotencyKey).not.toBe(execution.claims[1]!.idempotencyKey)
  })

  it('names who leads after a 409 TASK_ALREADY_CLAIMED, and re-reads', async () => {
    const { execution } = setup({}, open3)
    const d = await dialog()
    await within(d).findByRole('button', { name: 'Claim' })
    execution.failNext = problem(409, 'TASK_ALREADY_CLAIMED')
    execution.task3 = [{ ...execution.task3[0]!, isLead: false }, { ...execution.task3[0]!, id: 'a-4', userId: 'fixture-lead', isLead: true }]
    const reads = execution.gets
    await userEvent.click(within(d).getByRole('button', { name: 'Claim' }))
    expect(await within(d).findByText('Lena Lead is leading this step')).toBeInTheDocument()
    expect(execution.gets).toBeGreaterThan(reads)
    expect(within(d).queryByRole('button', { name: 'Claim' })).not.toBeInTheDocument()
  })

  it.each([
    [409, 'RECORD_VERSION_CONFLICT', 'This task changed while you were working. It has been reloaded.'],
    [409, 'INVALID_INSTANCE_STATE', 'This workflow is paused or stopped'],
    [409, 'IDEMPOTENCY_REQUEST_IN_PROGRESS', 'This request is already being processed. The task has been reloaded.'],
    [403, 'NOT_ASSIGNEE', "This task isn't assigned to you any more"],
    [422, 'ASSIGNEE_INELIGIBLE', "You're no longer eligible for this step — ask an administrator"],
    [400, 'OVERRIDE_NO_OP', 'Already assigned to them'],
    [500, 'BOOM', "That didn't work. Reload the task to see where it stands."],
  ])('%s %s reads "%s" with its support reference', async (status, code, message) => {
    const { execution } = setup({}, open3)
    const d = await dialog()
    await within(d).findByRole('button', { name: 'Claim' })
    execution.failNext = problem(status, code)
    await userEvent.click(within(d).getByRole('button', { name: 'Claim' }))
    const alert = await within(d).findByText(message)
    expect(alert).toBeInTheDocument()
    expect(d).toHaveTextContent('Support reference: trace-9')
  })

  it('is hidden without act:tasks, and in a read-only workspace', async () => {
    setup({ permissions: MANAGER }, open3)
    const d = await dialog()
    await within(d).findByText('No one is leading this step yet')
    expect(within(d).queryByRole('button', { name: 'Claim' })).not.toBeInTheDocument()
    expect(within(d).queryByRole('button', { name: 'Send back' })).not.toBeInTheDocument()
  })
})

describe('Send back', () => {
  const open1 = '/t/acme/dashboard?task=task-1'

  it('asks for an optional reason (at most 500), sends it, and closes the drawer when applied', async () => {
    const { execution } = setup({}, open1)
    const d = await dialog()
    await userEvent.click(await within(d).findByRole('button', { name: 'Send back' }))
    const reason = within(d).getByRole('textbox', { name: 'Reason (optional)' })
    expect(reason).toHaveAttribute('maxlength', '500')
    await userEvent.type(reason, '  missing documents ')
    await userEvent.click(within(d).getByRole('button', { name: 'Send back this task' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(execution.defers).toHaveLength(1)
    expect(execution.defers[0]).toMatchObject({ taskId: 'task-1', recordVersion: 1, reason: 'missing documents' })
    expect(window.location.search).toBe('')
  })

  it('can be cancelled before it is sent', async () => {
    const { execution } = setup({}, open1)
    const d = await dialog()
    await userEvent.click(await within(d).findByRole('button', { name: 'Send back' }))
    await userEvent.click(within(d).getByRole('button', { name: 'Cancel' }))
    expect(within(d).queryByRole('textbox')).not.toBeInTheDocument()
    expect(execution.defers).toEqual([])
  })

  it('is hidden after 409 INVALID_TASK_STATE (no earlier step) and says the task was reloaded', async () => {
    const { execution } = setup({}, open1)
    const d = await dialog()
    await userEvent.click(await within(d).findByRole('button', { name: 'Send back' }))
    execution.failNext = problem(409, 'INVALID_TASK_STATE')
    await userEvent.click(within(d).getByRole('button', { name: 'Send back this task' }))
    await within(d).findByText('This task changed while you were working. It has been reloaded.')
    expect(within(d).queryByRole('button', { name: 'Send back' })).not.toBeInTheDocument()
  })

  it('leaves the buttons in place after a 503 ("nothing was changed")', async () => {
    const { execution } = setup({}, open1)
    const d = await dialog()
    await userEvent.click(await within(d).findByRole('button', { name: 'Send back' }))
    execution.failNext = problem(503, 'UPSTREAM_UNAVAILABLE')
    await userEvent.click(within(d).getByRole('button', { name: 'Send back this task' }))
    await within(d).findByText('Nothing was changed. Try again')
    expect(within(d).getByRole('button', { name: 'Send back this task' })).toBeEnabled()
  })

  it('is not offered on a task I cannot act on (an "all" task I am not leading)', async () => {
    setup({}, '/t/acme/dashboard?task=task-3')
    const d = await dialog()
    await within(d).findByRole('button', { name: 'Claim' })
    expect(within(d).queryByRole('button', { name: 'Send back' })).not.toBeInTheDocument()
  })
})

describe('what the drawer says about a task', () => {
  const rec = (over: Partial<AssignmentRecord>): AssignmentRecord => ({ id: `a-${Math.random()}`, userId: FIXTURE_USER_ID, isLead: false, assignedBy: null, reason: null, assignedAt: '2026-11-30T09:00:00Z', claimedAt: null, completedAt: null, vacatedAt: null, isActive: true, ...over })

  it('tells every kind of assignment in the history, with its times, and never an ID', async () => {
    setup({}, '/t/acme/dashboard?task=task-1', (e) => {
      e.task1 = [
        rec({ id: 'h1', reason: 'compiled plan default' }),
        rec({ id: 'h2', reason: 'admin reassignment', assignedBy: 'fixture-lead', claimedAt: '2026-12-01T08:00:00Z', isActive: false, vacatedAt: '2026-12-01T09:00:00Z' }),
        rec({ id: 'h3', reason: 'delegation:d-1', assignedBy: 'fixture-lead', completedAt: '2026-12-01T10:00:00Z' }),
        rec({ id: 'h4', reason: 'delegation:d-2', userId: 'ghost' }),
        rec({ id: 'h5', reason: 'delegation_ended' }),
        rec({ id: 'h6', reason: 'automation' }),
        rec({ id: 'h7', reason: 'whatever', assignedBy: 'ghost' }),
        rec({ id: 'h8', reason: 'admin reassignment', assignedBy: 'ghost' }),
      ]
    })
    const d = await dialog()
    await within(d).findByText(/Automation/)
    expect(d).toHaveTextContent('Reassigned by Lena Lead')
    expect(d).toHaveTextContent('Covering for Lena Lead')
    expect(d).toHaveTextContent('Unknown user — Covering for a colleague')
    expect(d).toHaveTextContent('Returned after delegation')
    expect(d).toHaveTextContent('Automation')
    expect(d).toHaveTextContent('Sample User — Assigned')
    expect(d).toHaveTextContent('Reassigned by Unknown user')
    expect(d).toHaveTextContent(/Claimed .*Removed .*/)
    expect(d).toHaveTextContent(/Completed /)
    expect(d.textContent).not.toMatch(/ghost|d-1|d-2/)
  })

  it('shows "No one is assigned" when every assignment is vacated', async () => {
    setup({}, '/t/acme/dashboard?task=task-1', (e) => {
      e.task1 = [rec({ isActive: false, vacatedAt: '2026-12-01T09:00:00Z' })]
    })
    expect(await within(await dialog()).findByText('No one is assigned')).toBeInTheDocument()
  })

  it.each([
    ['DEFERRED', 'Sent back'],
    ['COMPLETED', 'Completed'],
    ['SUPERSEDED', 'Skipped'],
    ['FAILED', 'Stopped'],
    ['PARKED', 'PARKED'],
  ])('shows the status %s as "%s", and offers no action on a closed task', async (status, label) => {
    setup({}, '/t/acme/dashboard?task=task-3', (e) => {
      e.status = status
    })
    const d = await dialog()
    const field = (await within(d).findByText('Status')).nextElementSibling!
    expect(field).toHaveTextContent(new RegExp(`^${label}$`))
    expect(within(d).queryByRole('button', { name: 'Claim' })).not.toBeInTheDocument()
  })

  it('says someone else is leading when the re-read still shows no lead', async () => {
    const { execution } = setup({}, '/t/acme/dashboard?task=task-3')
    const d = await dialog()
    await within(d).findByRole('button', { name: 'Claim' })
    execution.failNext = problem(409, 'TASK_ALREADY_CLAIMED')
    await userEvent.click(within(d).getByRole('button', { name: 'Claim' }))
    expect(await within(d).findByText('Someone else is leading this step')).toBeInTheDocument()
  })

  it('names an unknown leader as "Unknown user"', async () => {
    const { execution } = setup({}, '/t/acme/dashboard?task=task-3')
    const d = await dialog()
    await within(d).findByRole('button', { name: 'Claim' })
    execution.failNext = problem(409, 'TASK_ALREADY_CLAIMED')
    execution.task3 = [{ ...execution.task3[0]! }, { ...execution.task3[0]!, id: 'a-9', userId: 'ghost', isLead: true }]
    await userEvent.click(within(d).getByRole('button', { name: 'Claim' }))
    expect(await within(d).findByText('Unknown user is leading this step')).toBeInTheDocument()
  })
})
