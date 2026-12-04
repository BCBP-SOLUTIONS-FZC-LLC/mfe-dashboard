import { QueryClient } from '@tanstack/react-query'
import { createApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'
import { describe, expect, it, vi } from 'vitest'
import { createDependencies, createWorkflowRepositories, defaultInfrastructure, MissingClientError } from '../../../src/app/providers/dependencies'
import { createQueryClient } from '../../../src/app/providers/queryClient'
import { immutableKey, queryCache } from '../../../src/app/providers/queryCache'
import { FixtureTaskRepository } from '../../../src/infrastructure/fixtures/workflow'
import { FixtureTicketRepository } from '../../../src/infrastructure/fixtures/tickets'
import { TaskTicketSource } from '../../../src/application/use-cases/TaskTicketSource'
import { unavailableTenders } from '../../../src/infrastructure/api/tender'
import { FIXTURE_USER_ID } from '../../../src/infrastructure/fixtures/workflow'
import { NetworkError } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'

const signal = () => new AbortController().signal

describe('createWorkflowRepositories', () => {
  it('defaults every repository to its fixture, and the tender repository names nothing', () => {
    const w = createWorkflowRepositories()
    expect(w.tasks).toBeInstanceOf(FixtureTaskRepository)
    expect(w.tenders).toBe(unavailableTenders)
  })

  it('switches each repository on its own', () => {
    const client = createApiClient({ mfe: 'dashboard' })
    const w = createWorkflowRepositories({ client, sources: { tasks: 'api', plan: 'api' } })
    expect(w.tasks).not.toBeInstanceOf(FixtureTaskRepository)
    expect(w.instances.constructor.name).toBe('FixtureInstanceRepository')
    expect(w.plan.constructor.name).toBe('Object')
    expect(w.departments.constructor.name).toBe('FixtureDepartmentCatalog')
    const all = createWorkflowRepositories({ client, sources: { tasks: 'api', instances: 'api', plan: 'api', departments: 'api', people: 'api' } })
    expect(Object.values(all).every((r) => r.constructor.name !== 'FixtureTaskRepository')).toBe(true)
  })

  it('refuses an API source with no client', () => {
    expect(() => createWorkflowRepositories({ sources: { people: 'api' } })).toThrow(MissingClientError)
  })
})

describe('defaultInfrastructure', () => {
  it('keeps the fixture tickets unless the Workflow queue is asked for', () => {
    expect(defaultInfrastructure().tickets).toBeInstanceOf(FixtureTicketRepository)
  })

  it('builds the join over the fixtures when asked, with the cache on the QueryClient', async () => {
    const infra = defaultInfrastructure({ workflow: { queryClient: createQueryClient(), slug: () => 'acme', currentUserId: () => FIXTURE_USER_ID } })
    expect(infra.tickets).toBeInstanceOf(TaskTicketSource)
    const tickets = await infra.tickets.list({ signal: signal() })
    // READY tasks first, then IN_PROGRESS.
    expect(tickets.map((t) => [t.id, t.stageType, t.department, t.detailsUnavailable ?? false])).toEqual([
      ['task-1', 'review', 'Legal', false],
      ['task-3', 'prep', 'Estimating', false],
      ['task-2', 'approve', 'Legal', false],
    ])
  })

  it('makes its own QueryClient and treats a missing user as not known', async () => {
    const infra = defaultInfrastructure({ workflow: {} })
    expect(infra.queryClient).toBeInstanceOf(QueryClient)
    await expect(infra.tickets.list({ signal: signal() })).rejects.toThrow(/signed-in user/)
  })

  it('createDependencies runs the dashboard use cases on the join', async () => {
    const infra = defaultInfrastructure({ workflow: { queryClient: createQueryClient(), currentUserId: () => FIXTURE_USER_ID } })
    const deps = createDependencies(infra)
    const filters = { status: 'all', role: 'all', department: 'all', deadline: 'all', tender: 'all' }
    const queue = await deps.useCases.loadTicketQueue.execute({ view: 'awaiting-approval', filters, canSeeAllTenders: false, now: new Date(), refresh: false, signal: signal() })
    expect(queue.tickets.map((t) => t.id)).toEqual(['task-2'])
  })
})

describe('query client and cache', () => {
  it('queries retry only what is retryable, twice at most; mutations never; no refetch on focus', () => {
    const d = createQueryClient().getDefaultOptions()
    expect(d.queries?.refetchOnWindowFocus).toBe(false)
    expect(d.mutations?.retry).toBe(false)
    const retry = d.queries!.retry as (n: number, e: unknown) => boolean
    expect(retry(0, new NetworkError('x'))).toBe(true)
    expect(retry(2, new NetworkError('x'))).toBe(false)
  })

  it('remembers by workspace and key, loads once for concurrent callers, and never mixes workspaces', async () => {
    const client = new QueryClient()
    let slug = 'acme'
    const cache = queryCache(client, () => slug)
    const load = vi.fn(async () => ({ v: 1 }))
    const [a, b] = await Promise.all([cache.remember(['instance', 'i1'], load), cache.remember(['instance', 'i1'], load)])
    expect(a).toBe(b)
    expect(load).toHaveBeenCalledTimes(1)
    expect(client.getQueryData(immutableKey('acme', ['instance', 'i1']))).toEqual({ v: 1 })
    slug = 'other'
    await cache.remember(['instance', 'i1'], load)
    expect(load).toHaveBeenCalledTimes(2)
    expect(immutableKey(undefined, ['x'])).toEqual(['dashboard', '', 'immutable', 'x'])
  })

  it('does not cache a failure', async () => {
    const cache = queryCache(new QueryClient(), () => 's')
    const load = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce('ok')
    await expect(cache.remember(['k'], load)).rejects.toThrow('x')
    await expect(cache.remember(['k'], load)).resolves.toBe('ok')
  })
})

describe('useDependencies', () => {
  it('refuses to run outside a provider', async () => {
    const { renderHook } = await import('@testing-library/react')
    const { useDependencies } = await import('../../../src/presentation/dependencies')
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderHook(() => useDependencies())).toThrow(/DependenciesProvider/)
    quiet.mockRestore()
  })
})
