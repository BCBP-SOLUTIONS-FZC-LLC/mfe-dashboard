// CI validation of the dashboard's metrics against the Enterprise Platform Observability Standard
// (docs/observability/metrics.md): namespace, suffixes, required and prohibited labels, label
// vocabularies, SDK and registry compliance, and the inventory page. Then what the code records.
import { loadManifest } from '@bcbp-solutions-fzc-llc/frontend-sdk/mfe'
import { NetworkError, ProblemError } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'
import { renderMetricInventory } from '@bcbp-solutions-fzc-llc/frontend-sdk/testing'
import { QueryClient } from '@tanstack/react-query'
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../../src/app/App'
import { createWorkflowRepositories } from '../../../src/app/providers/dependencies'
import { queryCache } from '../../../src/app/providers/queryCache'
import { TaskTicketSource } from '../../../src/application/use-cases/TaskTicketSource'
import type { TaskEventSource } from '../../../src/domain/repositories/workflow'
import { workflowProblemReader } from '../../../src/infrastructure/api/problem'
import { FIXTURE_USER_ID, FixtureTaskRepository } from '../../../src/infrastructure/fixtures/workflow'
import { useTaskActions } from '../../../src/presentation/features/tasks/useTaskActions'
import { useDashboardData } from '../../../src/presentation/features/tickets/useDashboardData'
import { APP_ID } from '../../../src/shared/constants/app'
import { METRICS, METRIC_PREFIX, metricsTelemetry, recordMetric } from '../../../src/infrastructure/telemetry/metrics'
import { FixtureTicketRepository } from '../../../src/infrastructure/fixtures/tickets'
import { testDependencies, withDependencies } from '../../fixtures/dependencies'
import { startPlatform } from '../../fixtures/platform'

const ROOT = join(__dirname, '../../..')
type Registry = {
  constLabels: string[]
  prohibitedLabels: string[]
  prohibitedLabelSuffixes: string[]
  exemptPrefixes: string[]
  labels: Record<string, { values?: string[] }>
  metrics: { name: string }[] | Record<string, unknown>
  legacyNames: string[]
}
const registry = JSON.parse(
  readFileSync(join(ROOT, 'node_modules/@bcbp-solutions-fzc-llc/frontend-sdk/contracts/metric-registry.json'), 'utf8'),
) as Registry
const registryNames = new Set(Array.isArray(registry.metrics) ? registry.metrics.map((m) => m.name) : Object.keys(registry.metrics))
const definitions = Object.values(METRICS)
const filters = { status: 'all', role: 'all', department: 'all', deadline: 'all', tender: 'all' }

/** This remote in the manifest, as web-shell loads it before ./App: the SDK scopes metrics by it. */
async function inShell(o: Parameters<typeof startPlatform>[0] = {}) {
  const platform = startPlatform(o)
  vi.stubGlobal('fetch', async () =>
    Response.json({ [APP_ID]: { entry: '/remotes/dashboard/0.3.0/remoteEntry.js', version: '0.3.0', ownerDomain: 'portal' } }),
  )
  await loadManifest()
  vi.unstubAllGlobals()
  return platform
}

/** The recorded series of `name` (Prometheus text from the SDK), without HELP/TYPE lines. */
const series = (name: string) =>
  renderMetricInventory()
    .split('\n')
    .filter((l) => l.startsWith(`${name}{`) || l.startsWith(`${name} `))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('metric definitions (observability standard)', () => {
  it('are Tier 3: portal_dashboard_*, never platform_*, a registry metric or a legacy name', () => {
    expect(METRIC_PREFIX).toBe(`portal_${APP_ID}_`)
    for (const d of definitions) {
      expect(d.name, d.name).toMatch(/^portal_dashboard_[a-z0-9_]+$/)
      expect(registryNames.has(d.name), d.name).toBe(false)
      expect(registry.legacyNames, d.name).not.toContain(d.name)
      expect(registry.exemptPrefixes.some((p) => d.name.startsWith(p)), d.name).toBe(false)
    }
  })

  it('end counters in _total and histograms in _seconds', () => {
    for (const d of definitions) expect(d.name, d.name).toMatch(d.type === 'counter' ? /_total$/ : /_seconds$/)
  })

  it('declare no central or prohibited label, at most 8, each with a closed value set', () => {
    for (const d of definitions) {
      const labels = Object.keys(d.labels)
      expect(labels.length, d.name).toBeLessThanOrEqual(8)
      for (const label of labels) {
        expect(label, d.name).toMatch(/^[a-z][a-z0-9_]*$/)
        expect(registry.constLabels, d.name).not.toContain(label)
        expect(registry.prohibitedLabels, d.name).not.toContain(label)
        expect(registry.prohibitedLabelSuffixes.some((s) => label.endsWith(s)), `${d.name} ${label}`).toBe(false)
        const values = (d.labels as Record<string, readonly string[]>)[label]!
        expect(values.length, `${d.name} ${label}`).toBeGreaterThan(0)
        // A registry label keeps the registry's vocabulary (e.g. outcome: success | failure | error).
        const vocabulary = registry.labels[label]?.values
        if (vocabulary) for (const v of values) expect(vocabulary, `${d.name} ${label}=${v}`).toContain(v)
      }
    }
  })

  it('are accepted by the SDK, which injects domain, service and environment', async () => {
    await inShell()
    recordMetric('ticketLoads', 1, { view: 'my-tickets', trigger: 'initial', outcome: 'success' })
    recordMetric('ticketLoadDuration', 0.5, { view: 'my-tickets', outcome: 'success' })
    recordMetric('stepUpRequests', 1, {})
    recordMetric('ticketJoinFailures', 1, { part: 'instance' })
    recordMetric('taskActions', 1, { action: 'claim', outcome: 'success' })
    const inventory = renderMetricInventory()
    for (const d of definitions) {
      expect(inventory, d.name).toContain(`# TYPE ${d.name} ${d.type}`)
      for (const line of series(d.name)) expect(line).toMatch(/domain="portal",environment="test",.*service="dashboard"/)
    }
  })

  it('match the inventory in docs/observability/metrics.md', () => {
    const doc = readFileSync(join(ROOT, 'docs/observability/metrics.md'), 'utf8')
    const rows = new Map(
      [...doc.matchAll(/^\| `(portal_dashboard_[a-z0-9_]+)` \| (\w+) \| ([^|]*) \| ([^|]*) \|$/gm)].map((m) => [m[1]!, m]),
    )
    expect([...rows.keys()].sort()).toEqual(definitions.map((d) => d.name).sort())
    for (const d of definitions) {
      const row = rows.get(d.name)!
      expect(row[2], d.name).toBe(d.type)
      const labels = Object.entries(d.labels as Record<string, readonly string[]>)
        .map(([l, vs]) => `\`${l}\` (${vs.map((v) => `\`${v}\``).join(', ')})`)
        .join(', ')
      expect(row[3]!.trim(), d.name).toBe(labels || '—')
      expect(row[4]!.trim(), d.name).toBe(d.help)
    }
  })
})

describe('recording', () => {
  it('leaves run-time validation to the SDK: it drops a value outside a registry vocabulary', async () => {
    await inShell()
    // outcome is a registry label (success | failure | error); recordMetric does not check it again.
    // Other values are closed by recordMetric's types, which tsc checks at every call site in src/.
    recordMetric('ticketLoads', 1, { view: 'my-tickets', trigger: 'initial', outcome: 'timeout' as never })
    expect(series('portal_dashboard_ticket_loads_total')).toEqual([])
  })

  it('records nothing and warns once without the remote in the manifest (standalone)', () => {
    const { logs } = startPlatform()
    expect(() => {
      recordMetric('stepUpRequests', 1, {})
      recordMetric('stepUpRequests', 1, {})
    }).not.toThrow()
    expect(series('portal_dashboard_step_up_requests_total')).toEqual([])
    expect(logs.filter((l) => l.message === 'dashboard metrics unavailable').length).toBeLessThanOrEqual(1)
  })

  it('counts and times a finished ticket load by view, trigger and outcome', async () => {
    await inShell()
    vi.useFakeTimers()
    const { result } = renderHook(() => useDashboardData({ view: 'delegated', filters, canSeeAllTenders: true }), { wrapper: withDependencies() })
    await act(() => vi.advanceTimersByTimeAsync(700))
    expect(result.current.loadState).not.toBe('loading')
    act(() => result.current.refresh())
    await act(() => vi.advanceTimersByTimeAsync(400))
    expect(series('portal_dashboard_ticket_loads_total').map((l) => l.replace(/ \d+$/, ''))).toEqual([
      'portal_dashboard_ticket_loads_total{domain="portal",environment="test",outcome="success",service="dashboard",trigger="initial",view="delegated"}',
      'portal_dashboard_ticket_loads_total{domain="portal",environment="test",outcome="success",service="dashboard",trigger="refresh",view="delegated"}',
    ])
    expect(series('portal_dashboard_ticket_load_duration_seconds_count').map((l) => l.replace(/ \d+$/, ''))).toEqual([
      'portal_dashboard_ticket_load_duration_seconds_count{domain="portal",environment="test",outcome="success",service="dashboard",view="delegated"}',
    ])
  })

  it('records a failed load as outcome="error"', async () => {
    await inShell()
    vi.useFakeTimers()
    // The ticket API answers a network error (the repository rejects after its usual delay).
    class Failing extends FixtureTicketRepository {
      override async list(o: Parameters<FixtureTicketRepository['list']>[0]): Promise<never> {
        await super.list(o)
        throw new NetworkError(false, 'req-1')
      }
    }
    renderHook(() => useDashboardData({ view: 'my-tickets', filters, canSeeAllTenders: true }), {
      wrapper: withDependencies(testDependencies({ tickets: new Failing() })),
    })
    await act(() => vi.advanceTimersByTimeAsync(700))
    expect(renderMetricInventory()).toContain(
      'portal_dashboard_ticket_loads_total{domain="portal",environment="test",outcome="error",service="dashboard",trigger="initial",view="my-tickets"}',
    )
  })

  it('does not count a load superseded by a newer one', async () => {
    await inShell()
    vi.useFakeTimers()
    const { rerender } = renderHook(({ view }) => useDashboardData({ view, filters, canSeeAllTenders: true }), {
      initialProps: { view: 'my-tickets' as const as 'my-tickets' | 'delegated' },
      wrapper: withDependencies(),
    })
    await act(() => vi.advanceTimersByTimeAsync(100))
    rerender({ view: 'delegated' })
    await act(() => vi.advanceTimersByTimeAsync(700))
    const loads = series('portal_dashboard_ticket_loads_total').join('\n')
    expect(loads).toContain('view="delegated"')
    expect(loads).not.toContain('view="my-tickets"')
  })

  it('counts a step-up (MFA) request from the approval banner', async () => {
    const { Wrapper } = await inShell({
      user: { sub: 'u-1', email: 'ada@example.com', authTime: Math.floor(Date.now() / 1000) - 3600 },
      context: { mfaFreshnessSeconds: 300 },
    })
    render(
      <MemoryRouter initialEntries={['/']}>
        <App userLabel="Ada" />
      </MemoryRouter>,
      { wrapper: Wrapper },
    )
    await userEvent.click((await screen.findAllByRole('button', { name: /Awaiting My Approval/ }))[0]!)
    expect(series('portal_dashboard_step_up_requests_total')).toEqual([])
    await userEvent.click(await screen.findByRole('button', { name: 'Re-authenticate' }))
    expect(series('portal_dashboard_step_up_requests_total')).toEqual([
      'portal_dashboard_step_up_requests_total{domain="portal",environment="test",service="dashboard"} 1',
    ])
  })
})

describe('Workflow metrics', () => {
  /** The inventory lists the series that exist, not their totals: counts are checked on the telemetry port. */
  const seriesLabels = (name: string) => series(name).map((l) => l.replace(/ \d+$/, '').replace(/^[^{]*\{|\}$/g, '').replace(/domain="portal",|environment="test",|service="dashboard",?/g, '').replace(/,$/, ''))

  it('counts a load the page starts itself (a resync) as trigger="automatic"', async () => {
    await inShell()
    vi.useFakeTimers()
    const events = { resync: () => {} }
    const source: TaskEventSource = { subscribe: (h) => { events.resync = h.onResync; return () => {} } }
    renderHook(() => useDashboardData({ view: 'my-tickets', filters, canSeeAllTenders: true }), { wrapper: withDependencies(testDependencies({ taskEvents: source })) })
    await act(() => vi.advanceTimersByTimeAsync(700))
    act(() => events.resync())
    await act(() => vi.advanceTimersByTimeAsync(700))
    const loads = series('portal_dashboard_ticket_loads_total').join('\n')
    expect(loads).toContain('trigger="initial"')
    expect(loads).toContain('trigger="automatic"')
    expect(loads).not.toContain('trigger="refresh"')
  })

  it('reports each failed join read once, by part, to the metric', async () => {
    await inShell()
    const workflow = createWorkflowRepositories()
    const fail = () => Promise.reject(new Error('down'))
    const reported: string[] = []
    const source = new TaskTicketSource({
      ...workflow,
      instances: { get: fail, list: workflow.instances.list },
      plan: { nodes: fail },
      departments: { names: fail },
      tenders: { byIds: fail },
      cache: queryCache(new QueryClient(), () => 's'),
      currentUserId: () => FIXTURE_USER_ID,
      onJoinFailure: (part) => {
        reported.push(part)
        metricsTelemetry.ticketJoinFailed({ part })
      },
    })
    await source.list({ signal: new AbortController().signal })
    // Two instances (inst-1, inst-2) and the departments once; no plan or tender read because no instance could be read.
    expect(reported.sort()).toEqual(['department', 'instance', 'instance'])
    expect(seriesLabels('portal_dashboard_ticket_join_failures_total').sort()).toEqual(['part="department"', 'part="instance"'])
  })

  it('reports a task action by outcome: success, failure (the engine said no) and error (a fault)', async () => {
    await inShell()
    const problem = (status: number, code: string) => new ProblemError({ type: 't', title: 'x', status, extensions: { code } })
    const tasks = new FixtureTaskRepository()
    let next: Error | undefined
    const flaky = Object.assign(Object.create(tasks) as FixtureTaskRepository, {
      claim: async (...a: Parameters<FixtureTaskRepository['claim']>) => { if (next) throw next; return tasks.claim(...a) },
      defer: async (...a: Parameters<FixtureTaskRepository['defer']>) => { if (next) throw next; return tasks.defer(...a) },
    })
    const reported: string[] = []
    const telemetry = { ...metricsTelemetry, taskActionFinished: (e: Parameters<typeof metricsTelemetry.taskActionFinished>[0]) => { reported.push(`${e.action}/${e.outcome}`); metricsTelemetry.taskActionFinished(e) } }
    const deps = testDependencies({ workflow: { ...createWorkflowRepositories(), tasks: flaky }, problems: workflowProblemReader, telemetry })
    const { result } = renderHook(() => useTaskActions('task-3', { onChanged: () => {}, onRemoved: () => {} }), { wrapper: withDependencies(deps) })
    const run = async (start: () => void) => {
      const before = reported.length
      act(start)
      await waitFor(() => expect(reported.length).toBe(before + 1))
    }
    await run(() => result.current.claim(1))
    next = problem(409, 'RECORD_VERSION_CONFLICT')
    await run(() => result.current.claim(1))
    next = problem(503, 'UPSTREAM_UNAVAILABLE')
    await run(() => result.current.sendBack(1, 'why'))
    next = new Error('boom')
    await run(() => result.current.sendBack(1))
    expect(reported).toEqual(['claim/success', 'claim/failure', 'send_back/error', 'send_back/error'])
    expect(seriesLabels('portal_dashboard_task_actions_total').sort()).toEqual(['action="claim",outcome="failure"', 'action="claim",outcome="success"', 'action="send_back",outcome="error"'])
  })
})
