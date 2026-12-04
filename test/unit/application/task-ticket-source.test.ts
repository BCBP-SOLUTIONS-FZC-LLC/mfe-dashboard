import { describe, expect, it, vi } from 'vitest'
import type { ImmutableCache } from '../../../src/application/ports/cache'
import { MissingUserError, TaskTicketSource, type TaskTicketSourceDeps } from '../../../src/application/use-cases/TaskTicketSource'
import type { InstanceCore, PlanNode, WorkflowTask } from '../../../src/domain/entities/task'
import type { Page } from '../../../src/domain/repositories/workflow'
import { LoadTicketQueueUseCase } from '../../../src/application/use-cases/LoadTicketQueueUseCase'

const NOW = new Date('2026-12-01T12:00:00Z')
const task = (id: string, over: Partial<WorkflowTask> = {}): WorkflowTask => ({
  id, instanceId: 'i1', nodeKey: 'n1', taskType: 'userTask', departmentId: 'd1', status: 'READY', assigneeMode: 'single', assigneeCount: 1,
  dueAt: null, createdAt: '2026-11-30T00:00:00Z', completedAt: null, recordVersion: 1, ...over,
})
const core = (id: string, over: Partial<InstanceCore> = {}): InstanceCore => ({ id, workflowId: 'w1', workflowVersionId: 'v1', subjectId: `s-${id}`, businessKey: `Stage ${id}`, ...over })
const nodes: PlanNode[] = [{ nodeKey: 'n1', name: 'Legal review', stageType: 'review', roleLevel: 'Reviewer' }]
const signal = () => new AbortController().signal

/** A cache that remembers like the real one: once per key. */
function memoryCache(): ImmutableCache & { keys: string[] } {
  const store = new Map<string, Promise<unknown>>()
  const keys: string[] = []
  return {
    keys,
    remember(key, load) {
      const k = key.join('/')
      if (!store.has(k)) {
        keys.push(k)
        store.set(k, load())
      }
      return store.get(k) as Promise<never>
    },
  }
}

function setup(over: Partial<TaskTicketSourceDeps> & { pages?: Record<string, Page<WorkflowTask>[]> } = {}) {
  const pages = over.pages ?? { READY: [{ items: [task('a'), task('b', { instanceId: 'i2' })], nextCursor: null }], IN_PROGRESS: [{ items: [task('c', { status: 'IN_PROGRESS' })], nextCursor: null }] }
  const listed: unknown[] = []
  const counters = { page: { READY: 0, IN_PROGRESS: 0 } as Record<string, number> }
  const deps: TaskTicketSourceDeps = {
    tasks: {
      list: vi.fn(async (q) => {
        listed.push(q)
        const list = pages[q.status] ?? []
        return list[counters.page[q.status]!++] ?? { items: [], nextCursor: null }
      }),
    } as never,
    instances: { get: vi.fn(async (id: string) => core(id)) } as never,
    plan: { nodes: vi.fn(async () => nodes) } as never,
    tenders: { byIds: vi.fn(async (ids: readonly string[]) => new Map(ids.map((id) => [id, { title: `Tender ${id}`, client: 'Client' }]))) } as never,
    departments: { names: vi.fn(async () => new Map([['d1', 'Legal']])) } as never,
    cache: memoryCache(),
    currentUserId: () => 'me',
    now: () => NOW,
    ...over,
  }
  return { source: new TaskTicketSource(deps), deps, listed }
}

describe('TaskTicketSource', () => {
  it('needs to know the signed-in user', async () => {
    const { source, deps } = setup({ currentUserId: () => undefined })
    await expect(source.list({ signal: signal() })).rejects.toBeInstanceOf(MissingUserError)
    expect(deps.tasks.list).not.toHaveBeenCalled()
  })

  it('lists READY and IN_PROGRESS for the user, joins them, and reports rows first', async () => {
    const { source, listed } = setup()
    const progress: { joining: boolean; n: number; filled: boolean }[] = []
    const tickets = await source.list({ signal: signal(), onProgress: (p) => progress.push({ joining: p.joining, n: p.tickets.length, filled: Boolean(p.tickets[0]?.stepName) }) })
    expect(listed).toEqual(expect.arrayContaining([expect.objectContaining({ status: 'READY', assigneeUserId: 'me' }), expect.objectContaining({ status: 'IN_PROGRESS', assigneeUserId: 'me' })]))
    expect(progress).toEqual([{ joining: true, n: 3, filled: false }, { joining: false, n: 3, filled: true }])
    expect(tickets.map((t) => t.id)).toEqual(['a', 'b', 'c'])
    expect(tickets[0]).toMatchObject({ stepName: 'Legal review', stageType: 'review', roleLevel: 'Reviewer', department: 'Legal', stage: 'Stage i1', tenderTitle: 'Tender s-i1', status: 'open' })
    expect(tickets.every((t) => !t.detailsUnavailable)).toBe(true)
  })

  it('works inside LoadTicketQueueUseCase: the review view holds the review tasks', async () => {
    const { source } = setup()
    const filters = { status: 'all', role: 'all', department: 'all', deadline: 'all', tender: 'all' }
    const queue = await new LoadTicketQueueUseCase(source).execute({ view: 'awaiting-review', filters, canSeeAllTenders: false, now: NOW, refresh: false, signal: signal() })
    expect(queue.tickets).toHaveLength(3)
    expect(queue.partialFailure).toBe(false)
  })

  it('caches instance fields and version nodes by ID: one read each, even across loads', async () => {
    const { source, deps } = setup()
    await source.list({ signal: signal() })
    await source.list({ signal: signal() })
    expect(deps.instances.get).toHaveBeenCalledTimes(2) // i1 and i2, once
    expect(deps.plan.nodes).toHaveBeenCalledTimes(1) // one version
    expect(deps.departments.names).toHaveBeenCalledTimes(1)
  })

  it('follows next_cursor until it is absent, and an empty page with a cursor is not the end', async () => {
    const { source, listed } = setup({
      pages: {
        READY: [{ items: [task('a')], nextCursor: 'c1' }, { items: [], nextCursor: 'c2' }, { items: [task('b')], nextCursor: null }],
        IN_PROGRESS: [],
      },
    })
    const progress: boolean[] = []
    const tickets = await source.list({ signal: signal(), onProgress: (p) => progress.push(p.hasMore) })
    expect(tickets.map((t) => t.id)).toEqual(['a', 'b'])
    expect((listed as { cursor?: string }[]).filter((q) => q.cursor).map((q) => q.cursor)).toEqual(['c1', 'c2'])
    expect(progress).toEqual([false, false])
  })

  it('stops at the row budget and says there is more', async () => {
    const { source } = setup({
      rowBudget: 2,
      pages: { READY: [{ items: [task('a'), task('b')], nextCursor: 'more' }], IN_PROGRESS: [] },
    })
    const progress: boolean[] = []
    const tickets = await source.list({ signal: signal(), onProgress: (p) => progress.push(p.hasMore) })
    expect(tickets).toHaveLength(2)
    expect(progress).toEqual([true, true])
  })

  it('gives up on a service that keeps sending empty pages with a cursor', async () => {
    const endless = Array.from({ length: 60 }, (_, i) => ({ items: [], nextCursor: `c${i}` }))
    const { source } = setup({ pages: { READY: endless, IN_PROGRESS: [] } })
    const progress: boolean[] = []
    await source.list({ signal: signal(), onProgress: (p) => progress.push(p.hasMore) })
    expect(progress[0]).toBe(true)
  })

  it('shows a task listed under both statuses once', async () => {
    const { source } = setup({ pages: { READY: [{ items: [task('a')], nextCursor: null }], IN_PROGRESS: [{ items: [task('a')], nextCursor: null }] } })
    expect(await source.list({ signal: signal() })).toHaveLength(1)
  })

  it('keeps a row whose instance cannot be read, marked as details unavailable', async () => {
    const { source } = setup({ instances: { get: vi.fn(async (id: string) => (id === 'i2' ? Promise.reject(new Error('down')) : core(id))) } as never })
    const tickets = await source.list({ signal: signal() })
    expect(tickets.map((t) => [t.id, t.detailsUnavailable ?? false])).toEqual([['a', false], ['b', true], ['c', false]])
    expect(tickets[1]).toMatchObject({ stepName: undefined, tenderTitle: '' })
  })

  it('marks every row when the plan, the departments or the tenders cannot be read', async () => {
    for (const key of ['plan', 'departments', 'tenders'] as const) {
      const failing = { nodes: vi.fn(async () => Promise.reject(new Error('x'))), names: vi.fn(async () => Promise.reject(new Error('x'))), byIds: vi.fn(async () => Promise.reject(new Error('x'))) }
      const { source } = setup({ [key]: failing } as never)
      expect((await source.list({ signal: signal() })).every((t) => t.detailsUnavailable)).toBe(true)
    }
  })

  it('marks a task whose node is not in its version', async () => {
    const { source } = setup({ plan: { nodes: vi.fn(async () => [{ nodeKey: 'other', name: 'x', stageType: 'prep', roleLevel: null }]) } as never })
    expect((await source.list({ signal: signal() })).every((t) => t.detailsUnavailable)).toBe(true)
  })

  it('a task with no department shows none, and a tender it cannot name is not a failure', async () => {
    const { source } = setup({
      pages: { READY: [{ items: [task('a', { departmentId: null })], nextCursor: null }], IN_PROGRESS: [] },
      tenders: { byIds: vi.fn(async () => new Map()) } as never,
    })
    const [t] = await source.list({ signal: signal() })
    expect(t).toMatchObject({ department: '', tenderTitle: '' })
    expect(t!.detailsUnavailable).toBeUndefined()
  })

  it('skips the tender call when no instance could be read', async () => {
    const { source, deps } = setup({ instances: { get: vi.fn(async () => Promise.reject(new Error('x'))) } as never })
    await source.list({ signal: signal() })
    expect(deps.tenders.byIds).not.toHaveBeenCalled()
  })

  it('rejects when the load is aborted, instead of reporting a join failure', async () => {
    const c = new AbortController()
    const { source } = setup({
      instances: { get: vi.fn(async () => { c.abort(new Error('superseded')); throw new Error('aborted') }) } as never,
    })
    await expect(source.list({ signal: c.signal })).rejects.toBeDefined()
  })

  it('offers the role levels it has seen as filter reference, and no tender keywords', async () => {
    const { source } = setup()
    expect(await source.filterReference()).toEqual({ roleLevels: [], tenders: [] })
    await source.list({ signal: signal() })
    expect(await source.filterReference()).toEqual({ roleLevels: ['Reviewer'], tenders: [] })
  })

  it('uses its own clock and join pool defaults when none are given', async () => {
    const { source } = setup({ now: undefined })
    expect(await source.list({ signal: signal() })).toHaveLength(3)
  })
})

describe('shared cached reads and aborted callers', () => {
  it('a caller that is superseded does not fail the others that share its reads', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    const seen: AbortSignal[] = []
    const { source } = setup({
      instances: { get: vi.fn(async (id: string, o: { signal: AbortSignal }) => { seen.push(o.signal); await gate; o.signal.throwIfAborted(); return core(id) }) } as never,
    })
    const first = new AbortController()
    const superseded = source.list({ signal: first.signal })
    const kept = source.list({ signal: signal() })
    first.abort(new Error('superseded'))
    release()
    await expect(superseded).rejects.toBeDefined()
    const tickets = await kept
    expect(tickets.every((t) => !t.detailsUnavailable)).toBe(true)
    expect(seen.every((s) => !s.aborted)).toBe(true)
  })
})
