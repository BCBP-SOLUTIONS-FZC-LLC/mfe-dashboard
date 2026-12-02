import { describe, expect, it, vi } from 'vitest'
import { GetTaskDetailUseCase } from '../../../src/application/use-cases/GetTaskDetailUseCase'
import { DeferTaskUseCase, ClaimTaskUseCase, REASON_MAX } from '../../../src/application/use-cases/TaskActionUseCases'
import { createWorkflowRepositories } from '../../../src/app/providers/dependencies'
import { queryCache } from '../../../src/app/providers/queryCache'
import { QueryClient } from '@tanstack/react-query'
import { FIXTURE_USER_ID } from '../../../src/infrastructure/fixtures/workflow'

const signal = () => new AbortController().signal
const make = (over: Record<string, unknown> = {}) => new GetTaskDetailUseCase({ ...createWorkflowRepositories(), cache: queryCache(new QueryClient(), () => 's'), now: () => new Date('2026-12-01T12:00:00Z'), ...over } as never)

describe('GetTaskDetailUseCase', () => {
  it('reads the task, joins the header fields, and names the people', async () => {
    const view = await make().execute({ taskId: 'task-2', signal: signal() })
    expect(view.task.id).toBe('task-2')
    expect(view.ticket).toMatchObject({ stepName: 'Final approval', stageType: 'approve', department: 'Legal', slaState: 'on_track', taskStatus: 'IN_PROGRESS' })
    expect(view.subjectId).toBe('tender-2')
    expect(view.names.get(FIXTURE_USER_ID)).toBe('Sample User')
  })

  it('still answers when the people cannot be named (names are empty), and when the join fails (no subject)', async () => {
    const view = await make({
      people: { namesByIds: vi.fn(async () => Promise.reject(new Error('down'))) },
      instances: { get: vi.fn(async () => Promise.reject(new Error('down'))) },
    }).execute({ taskId: 'task-1', signal: signal() })
    expect(view.names.size).toBe(0)
    expect(view.subjectId).toBeUndefined()
    expect(view.ticket.detailsUnavailable).toBe(true)
  })

  it('does not ask for names when nobody is assigned', async () => {
    const tasks = createWorkflowRepositories().tasks
    const namesByIds = vi.fn()
    const view = await make({
      tasks: { ...tasks, get: async (id: string, o: { signal: AbortSignal }) => ({ ...(await tasks.get(id, o)), assignments: [] }) },
      people: { namesByIds },
    }).execute({ taskId: 'task-1', signal: signal() })
    expect(namesByIds).not.toHaveBeenCalled()
    expect(view.names.size).toBe(0)
  })

  it('names the user who assigned someone as well', async () => {
    const tasks = createWorkflowRepositories().tasks
    const namesByIds = vi.fn(async () => new Map())
    await make({
      tasks: { ...tasks, get: async (id: string, o: { signal: AbortSignal }) => ({ ...(await tasks.get(id, o)), assignments: [{ id: 'a', userId: 'u1', assignedBy: 'admin1', isLead: false, reason: null, assignedAt: 'x', claimedAt: null, completedAt: null, vacatedAt: null, isActive: true }] }) },
      people: { namesByIds },
    }).execute({ taskId: 'task-1', signal: signal() })
    expect(namesByIds).toHaveBeenCalledWith(['u1', 'admin1'], expect.anything())
  })

  it('rejects when aborted rather than hiding it as a missing name', async () => {
    const c = new AbortController()
    const run = make({ people: { namesByIds: vi.fn(async () => { c.abort(new Error('stop')); throw new Error('aborted') }) } }).execute({ taskId: 'task-1', signal: c.signal })
    await expect(run).rejects.toBeDefined()
  })

  it('works with its own clock', async () => {
    expect((await make({ now: undefined }).execute({ taskId: 'task-1', signal: signal() })).task.id).toBe('task-1')
  })
})

describe('task actions', () => {
  const action = { taskId: 't', recordVersion: 4, idempotencyKey: 'k' }
  it('Claim passes the action through', async () => {
    const claim = vi.fn(async () => ({ task: {} as never, accepted: true }))
    await new ClaimTaskUseCase({ claim } as never).execute(action, signal())
    expect(claim).toHaveBeenCalledWith(action, expect.anything())
  })

  it('Send back trims the reason, cuts it to 500, and leaves out a blank one', async () => {
    const defer = vi.fn(async () => ({ task: {} as never, accepted: false }))
    const use = new DeferTaskUseCase({ defer } as never)
    await use.execute({ ...action, reason: `  ${'x'.repeat(600)}  ` }, signal())
    expect(defer.mock.calls[0]![0]).toEqual({ ...action, reason: 'x'.repeat(REASON_MAX) })
    await use.execute({ ...action, reason: '   ' }, signal())
    expect(defer.mock.calls[1]![0]).toEqual(action)
    await use.execute(action, signal())
    expect(defer.mock.calls[2]![0]).toEqual(action)
  })
})
