// The dashboard over the Workflow join (TaskTicketSource on the Workflow fixtures): rows first with
// skeleton text, then the joined details; a failed join keeps its row; "n+" counts and the
// "matches in loaded tickets" note when the source has more rows than it loaded; no SLA chip without
// a due time. Rendered through the mounted App with the join as the ticket repository.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import App from '../../../src/app/App'
import { createWorkflowRepositories } from '../../../src/app/providers/dependencies'
import { queryCache } from '../../../src/app/providers/queryCache'
import { TaskTicketSource, type TaskTicketSourceDeps } from '../../../src/application/use-cases/TaskTicketSource'
import type { Page, TaskRepository } from '../../../src/domain/repositories/workflow'
import type { WorkflowTask } from '../../../src/domain/entities/task'
import { FixtureTaskRepository, FIXTURE_USER_ID } from '../../../src/infrastructure/fixtures/workflow'
import { testDependencies, withDependencies } from '../../fixtures/dependencies'

function source(over: Partial<TaskTicketSourceDeps> = {}) {
  const workflow = createWorkflowRepositories()
  return new TaskTicketSource({ ...workflow, cache: queryCache(new QueryClient(), () => 'acme'), currentUserId: () => FIXTURE_USER_ID, ...over })
}

function renderQueue(tickets: TaskTicketSource) {
  window.history.replaceState({}, '', '/t/acme/dashboard')
  return render(<App userLabel="Ada" />, { wrapper: withDependencies(testDependencies({ tickets })) })
}

const rows = () => screen.queryAllByRole('article')

describe('dashboard on Execution tasks', () => {
  it('shows the open tasks with their step, stage, department and role once joined', async () => {
    renderQueue(source())
    await waitFor(() => expect(rows()).toHaveLength(3))
    await waitFor(() => expect(screen.getAllByText('Legal review').length).toBeGreaterThan(0))
    const review = rows().find((r) => within(r).queryByText('Legal review'))!
    expect(within(review).getByText('Stage: Stage 2')).toBeInTheDocument()
    expect(within(review).getByText('Legal')).toBeInTheDocument()
    expect(within(review).getByText('Reviewer')).toBeInTheDocument()
    // No tender route yet: the title says so, without a partial-failure banner.
    expect(within(review).getByText('Tender details unavailable.')).toBeInTheDocument()
    expect(screen.queryByText('Some tender details could not be loaded. Tickets are retained below.')).not.toBeInTheDocument()
  })

  it('shows skeleton text for the joined fields while the details load, then the details', async () => {
    let release = () => {}
    const slow = createWorkflowRepositories().instances
    const gate = new Promise<void>((resolve) => (release = resolve))
    renderQueue(source({ instances: { get: async (id, o) => (await gate, slow.get(id, o)), list: slow.list } }))
    await waitFor(() => expect(rows()).toHaveLength(3))
    expect(screen.queryByText('Legal review')).not.toBeInTheDocument()
    expect(document.querySelectorAll('[aria-hidden].animate-pulse').length).toBeGreaterThan(0)
    expect(screen.getByRole('status')).toHaveTextContent('Loading ticket details…')
    release()
    await waitFor(() => expect(screen.getAllByText('Legal review').length).toBeGreaterThan(0))
    expect(screen.getByRole('status')).toHaveTextContent(/^$/)
  })

  it('keeps a row whose details failed, says so, and shows the partial-failure banner', async () => {
    const ok = createWorkflowRepositories().instances
    renderQueue(source({ instances: { get: async (id, o) => (id === 'inst-2' ? Promise.reject(new Error('down')) : ok.get(id, o)), list: ok.list } }))
    await waitFor(() => expect(screen.getAllByText('Details unavailable').length).toBe(2))
    expect(rows()).toHaveLength(3)
    expect(await screen.findByText('Some tender details could not be loaded. Tickets are retained below.')).toBeInTheDocument()
  })

  it('shows no SLA chip for a task without a due time, and a chip for one with', async () => {
    renderQueue(source())
    await waitFor(() => expect(rows()).toHaveLength(3))
    expect(screen.getAllByText('No due time').length).toBe(2)
    expect(screen.getAllByText(/On Track|Breached|Warning/).length).toBeGreaterThan(0)
  })

  it('splits the review and approval queues by stage type', async () => {
    renderQueue(source())
    await waitFor(() => expect(rows()).toHaveLength(3))
    await userEvent.click(screen.getAllByRole('button', { name: /Awaiting My Review/ })[0]!)
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(within(rows()[0]!).getByText('Legal review')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: /Awaiting My Approval/ })[0]!)
    await waitFor(() => expect(within(rows()[0]!).getByText('Final approval')).toBeInTheDocument())
  })

  it('reads "n+" and notes that filters cover loaded tickets when the source has more rows', async () => {
    const real = new FixtureTaskRepository()
    const more: TaskRepository = {
      ...real,
      list: async (q, o): Promise<Page<WorkflowTask>> => ({ ...(await real.list(q, o)), nextCursor: 'more' }),
      get: real.get.bind(real), claim: real.claim, complete: real.complete, defer: real.defer, reassign: real.reassign,
    }
    renderQueue(source({ tasks: more, rowBudget: 1 }))
    await waitFor(() => expect(screen.getAllByText('1+').length).toBeGreaterThan(0))
    expect(screen.getByRole('heading', { level: 2, name: /My Tickets \(\d+\+\)/ })).toBeInTheDocument()
    expect(screen.queryByText('Showing matches in loaded tickets')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Deadline' }), 'week')
    expect(await screen.findByText('Showing matches in loaded tickets')).toBeInTheDocument()
  })

  it('says the user is unknown as a load failure, not an empty queue', async () => {
    renderQueue(source({ currentUserId: () => undefined }))
    expect(await screen.findAllByText(/could not|failed/i)).not.toHaveLength(0)
  })
})
