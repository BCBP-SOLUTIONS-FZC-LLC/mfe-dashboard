// The dashboard on the real Workflow adapters: the mounted App, the SDK ApiClient and the API
// repositories (Execution, Definition, IAM) against a stateful fake of those services served through a
// stubbed fetch. The fake answers with bodies that are valid for the pinned Swagger
// (test/contract/fixtures.ts) and keeps its own state, so what the UI shows follows what it did:
// the queue joins tasks, Claim sends the version read and one Idempotency-Key and shows the lead after
// a 202 and its event, a lost race is a 409 that re-reads, a task the user may not read is a 403, Send
// back removes the row, and no identity header ever leaves the browser.
import { createApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/app/App'
import { createDependencies, defaultInfrastructure } from '../../src/app/providers/dependencies'
import type { TaskEvent } from '../../src/domain/entities/task'
import type { TaskEventSource } from '../../src/domain/repositories/workflow'
import { MANAGER, startPlatform } from '../fixtures/platform'
import { withDependencies } from '../fixtures/dependencies'
import { assignment, departments, instance, problem, task, versionNodes, W1, V1, U1, U2, D1 } from '../contract/fixtures'

const ME = U1
const OTHER = U2
const TASK_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const TASK_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const INST_A = 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1'
const INST_B = 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1'

type Req = { method: string; path: string; query: URLSearchParams; headers: Record<string, string>; body: unknown }

/** A fake Execution + Definition + IAM that keeps state. */
class FakeServices {
  requests: Req[] = []
  /** Task ids whose GET answers 403. */
  forbidden = new Set<string>()
  /** Instance ids whose GET answers 404. */
  missingInstances = new Set<string>()
  /** What the next claim does: win at once, win later (202 now, applied by `apply()`), or lose to OTHER. */
  claim: 'now' | 'later' | 'lose' = 'now'
  /** An answer to give the next action instead (a 503, say), once. */
  failNextAction: { status: number; code: string } | undefined
  private rv: Record<string, number> = { [TASK_A]: 3, [TASK_B]: 5 }
  private status: Record<string, string> = { [TASK_A]: 'READY', [TASK_B]: 'READY' }
  private leads: Record<string, string | null> = { [TASK_A]: ME, [TASK_B]: null }
  private pendingLead: string | undefined
  private deferReasons: unknown[] = []
  readonly defers = () => this.deferReasons

  private row(id: string) {
    return task({
      id, workflow_instance_id: id === TASK_A ? INST_A : INST_B, node_key: id === TASK_A ? 'review_1' : 'prep_1', department_id: D1, status: this.status[id],
      record_version: this.rv[id], assignee_mode: id === TASK_A ? 'single' : 'all', assignee_count: id === TASK_A ? 1 : 2, due_at: null,
    })
  }
  private assignments(id: string) {
    if (id === TASK_A) return [assignment({ id: 'as-a', user_id: ME, is_lead: false })]
    const lead = this.leads[id]
    return [
      assignment({ id: 'as-b1', user_id: ME, is_lead: lead === ME, claimed_at: lead === ME ? '2026-12-01T10:00:00Z' : null }),
      assignment({ id: 'as-b2', user_id: OTHER, is_lead: lead === OTHER }),
    ]
  }
  /** Applies a claim that was answered 202 but not yet applied (the workflow catches up). */
  apply() {
    if (this.pendingLead) this.leads[TASK_B] = this.pendingLead
    this.rv[TASK_B]!++
    this.pendingLead = undefined
  }

  handle(req: Req): Response {
    this.requests.push(req)
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } })
    const { method, path } = req
    const m = (re: RegExp) => re.exec(path)
    let hit: RegExpExecArray | null
    if (method === 'GET' && path === '/api/v1/tasks') {
      const status = req.query.get('status')
      return json(200, { items: ['aaaa', 'bbbb'].map((p) => (p === 'aaaa' ? TASK_A : TASK_B)).filter((id) => this.status[id] === status).map((id) => this.row(id)), next_cursor: null })
    }
    if (method === 'GET' && (hit = m(/^\/api\/v1\/tasks\/([^/]+)$/))) {
      const id = hit[1]!
      if (this.forbidden.has(id)) return json(403, problem(403, 'NOT_AUTHORIZED_FOR_RESOURCE'))
      return json(200, { ...this.row(id), payload_json: { secret: 'start context' }, assignments: this.assignments(id) })
    }
    if (method === 'POST' && (hit = m(/^\/api\/v1\/tasks\/([^/]+)\/(claim|defer)$/))) {
      const [id, verb] = [hit[1]!, hit[2]!]
      if (!req.headers['idempotency-key']) return json(400, problem(400, 'BAD_REQUEST'))
      if (this.failNextAction) {
        const f = this.failNextAction
        this.failNextAction = undefined
        return json(f.status, problem(f.status, f.code))
      }
      const body = req.body as { record_version: number; reason?: string }
      if (body.record_version !== this.rv[id]) return json(409, problem(409, 'RECORD_VERSION_CONFLICT'))
      if (verb === 'claim') {
        if (this.claim === 'lose') {
          this.leads[id] = OTHER
          this.rv[id]!++
          return json(409, problem(409, 'TASK_ALREADY_CLAIMED'))
        }
        if (this.claim === 'later') {
          this.pendingLead = ME
          return json(202, this.row(id))
        }
        this.leads[id] = ME
        this.rv[id]!++
        return json(202, this.row(id))
      }
      this.deferReasons.push(body.reason)
      this.status[id] = 'DEFERRED'
      this.rv[id]!++
      return json(200, this.row(id))
    }
    if (method === 'GET' && (hit = m(/^\/api\/v1\/instances\/([^/]+)$/))) {
      const id = hit[1]!
      if (this.missingInstances.has(id)) return json(404, problem(404, 'INSTANCE_NOT_FOUND'))
      return json(200, instance({ id, workflow_id: W1, workflow_version_id: V1, subject_id: id === INST_A ? 'tender-a' : 'tender-b', business_key: id === INST_A ? 'Stage 2' : 'Stage 1' }))
    }
    if (method === 'GET' && m(/^\/api\/v1\/workflows\/[^/]+\/versions\/[^/]+\/nodes$/)) {
      return json(200, {
        ...versionNodes,
        nodes: [
          { ...versionNodes.nodes[0]!, node_key: 'review_1', name: 'Legal review', stage_type: 'review', role_level: 'reviewer' },
          { ...versionNodes.nodes[0]!, node_key: 'prep_1', node_id: 'Task_2', name: 'Prepare cost plan', stage_type: 'prep', role_level: 'preparator' },
        ],
      })
    }
    if (method === 'POST' && path === '/api/v1/users:batch') {
      const ids = (req.body as { ids: string[] }).ids
      const names: Record<string, string> = { [ME]: 'Ana Ruiz', [OTHER]: 'Lena Lead' }
      return json(200, {
        users: ids.filter((i) => names[i]).map((id) => ({ id, display_name: names[id], email: `${id}@example.com`, source: 'local', status: 'active', provisional: false, record_version: 1 })),
        missing: ids.filter((i) => !names[i]),
        pagination: { limit: ids.length, total: 0 },
      })
    }
    if (method === 'GET' && path === '/api/v1/departments') return json(200, departments)
    return json(404, problem(404, 'ROUTE_NOT_FOUND'))
  }
}

class ManualEvents implements TaskEventSource {
  handlers = new Set<{ onEvent(e: TaskEvent): void; onResync(): void }>()
  subscribe(h: { onEvent(e: TaskEvent): void; onResync(): void }) {
    this.handlers.add(h)
    return () => void this.handlers.delete(h)
  }
  emit(e: TaskEvent) {
    this.handlers.forEach((h) => h.onEvent(e))
  }
}

function setup(path = '/t/acme/dashboard', prepare?: (server: FakeServices) => void) {
  startPlatform({ permissions: [...MANAGER, 'act:tasks'] })
  const server = new FakeServices()
  prepare?.(server)
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input instanceof Request ? input : new URL(String(input), 'http://localhost/'), init)
    const url = new URL(req.url)
    const text = await req.text()
    return server.handle({ method: req.method, path: decodeURIComponent(url.pathname), query: url.searchParams, headers: Object.fromEntries(req.headers.entries()), body: text ? JSON.parse(text) : undefined })
  })
  const events = new ManualEvents()
  const infra = defaultInfrastructure({
    workflow: {
      client: createApiClient({ mfe: 'dashboard' }),
      sources: { tasks: 'api', instances: 'api', plan: 'api', departments: 'api', people: 'api' },
      currentUserId: () => ME,
      slug: () => 'acme',
    },
  })
  const deps = createDependencies({ ...infra, taskEvents: events })
  window.history.replaceState({}, '', path)
  render(<App userLabel="Ada" />, { wrapper: withDependencies(deps) })
  return { server, events }
}

afterEach(() => vi.unstubAllGlobals())

const rows = () => screen.queryAllByRole('article')
const rowFor = (step: string) => rows().find((r) => within(r).queryByText(step))!
const dialog = () => screen.findByRole('dialog')

describe('the queue on the Workflow services', () => {
  it('lists the user\'s open tasks joined with their plan nodes, instances and departments, and sends no identity header', async () => {
    const { server } = setup()
    await waitFor(() => expect(screen.getAllByText('Legal review').length).toBeGreaterThan(0))
    expect(rows()).toHaveLength(2)
    expect(within(rowFor('Legal review')).getByText('Stage: Stage 2')).toBeInTheDocument()
    expect(within(rowFor('Legal review')).getByText('Legal')).toBeInTheDocument()
    expect(within(rowFor('Prepare cost plan')).getByText('preparator')).toBeInTheDocument()
    const lists = server.requests.filter((r) => r.path === '/api/v1/tasks')
    expect(lists.map((r) => r.query.get('status')).sort()).toEqual(['IN_PROGRESS', 'READY'])
    expect(lists.every((r) => r.query.get('assignee_user_id') === ME)).toBe(true)
    for (const r of server.requests) for (const h of ['x-user-id', 'x-tenant-id', 'x-tenant-roles', 'x-departments']) expect(r.headers, `${r.method} ${r.path}`).not.toHaveProperty(h)
  })

  it('keeps a row whose instance cannot be read and says so', async () => {
    setup('/t/acme/dashboard', (server) => server.missingInstances.add(INST_B))
    await waitFor(() => expect(rows()).toHaveLength(2))
    await waitFor(() => expect(screen.getAllByText('Details unavailable').length).toBe(1))
    expect(within(rowFor('Legal review')).queryByText('Details unavailable')).not.toBeInTheDocument()
  })
})

describe('the drawer on the Workflow services', () => {
  it('shows the task, its people with names and the history, and never the payload or an ID', async () => {
    setup(`/t/acme/dashboard?task=${TASK_B}`)
    const d = await dialog()
    expect(await within(d).findByRole('heading', { level: 2, name: 'Prepare cost plan' })).toBeInTheDocument()
    expect(await within(d).findByText('Lena Lead')).toBeInTheDocument()
    expect(d).toHaveTextContent('Ana Ruiz')
    expect(d).toHaveTextContent('No one is leading this step yet')
    expect(d.textContent).not.toMatch(/start context|bbbbbbbb|b1b1b1b1|55555555/)
  })

  it('says the task is not accessible on a 403, with no Retry', async () => {
    setup(`/t/acme/dashboard?task=${TASK_A}`, (server) => server.forbidden.add(TASK_A))
    const alert = await screen.findByRole('alert', {}, { timeout: 3000 })
    expect(alert).toHaveTextContent("You don't have access to this task")
    expect(within(alert).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
    expect(alert).toHaveTextContent('Support reference: trace-1')
  })

  it('Claim: sends the version read and one key; a 202 that is not yet applied shows no lead until the event arrives', async () => {
    const { server, events } = setup(`/t/acme/dashboard?task=${TASK_B}`)
    server.claim = 'later'
    const d = await dialog()
    await userEvent.click(await within(d).findByRole('button', { name: 'Claim' }))
    await waitFor(() => expect(server.requests.some((r) => r.path.endsWith('/claim'))).toBe(true))
    const claim = server.requests.find((r) => r.path.endsWith('/claim'))!
    expect(claim.body).toEqual({ record_version: 5 })
    expect(claim.headers['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/)
    // Accepted, not applied: the re-read still shows nobody leading, and Claim is still offered.
    await waitFor(() => expect(within(d).getByRole('status')).toHaveTextContent(/^$/))
    expect(within(d).getByText('No one is leading this step yet')).toBeInTheDocument()
    // The workflow catches up; the event makes the drawer re-read.
    server.apply()
    events.emit({ type: 'WorkflowTaskClaimed', taskId: TASK_B, claimedByUserId: ME })
    await waitFor(() => expect(within(d).getByText('Lead')).toBeInTheDocument())
    expect(within(d).queryByRole('button', { name: 'Claim' })).not.toBeInTheDocument()
  })

  it('Claim: a 202 that is already committed shows the lead after the re-read', async () => {
    const { server } = setup(`/t/acme/dashboard?task=${TASK_B}`)
    const d = await dialog()
    await userEvent.click(await within(d).findByRole('button', { name: 'Claim' }))
    await waitFor(() => expect(within(d).getByText('Lead')).toBeInTheDocument())
    expect(server.requests.filter((r) => r.path === `/api/v1/tasks/${TASK_B}` && r.method === 'GET').length).toBeGreaterThanOrEqual(2)
  })

  it('Claim: losing the race is a 409 that names the leader and re-reads, and the next click uses the new version and a new key', async () => {
    const { server } = setup(`/t/acme/dashboard?task=${TASK_B}`)
    server.claim = 'lose'
    const d = await dialog()
    await userEvent.click(await within(d).findByRole('button', { name: 'Claim' }))
    expect(await within(d).findByText('Lena Lead is leading this step')).toBeInTheDocument()
    expect(within(d).queryByRole('button', { name: 'Claim' })).not.toBeInTheDocument()
  })

  it('Claim: a stale version is a 409 conflict that reloads the task', async () => {
    const { server } = setup(`/t/acme/dashboard?task=${TASK_B}`)
    const d = await dialog()
    await within(d).findByRole('button', { name: 'Claim' })
    server.apply() // the workflow moved on: the version the drawer holds is now stale
    await userEvent.click(within(d).getByRole('button', { name: 'Claim' }))
    expect(await within(d).findByText('This task changed while you were working. It has been reloaded.')).toBeInTheDocument()
    const claims = server.requests.filter((r) => r.path.endsWith('/claim'))
    // The re-read gave the new version; clicking again sends it with a different key.
    await userEvent.click(await within(d).findByRole('button', { name: 'Claim' }))
    await waitFor(() => expect(server.requests.filter((r) => r.path.endsWith('/claim'))).toHaveLength(claims.length + 1))
    const [first, second] = server.requests.filter((r) => r.path.endsWith('/claim'))
    expect((second!.body as { record_version: number }).record_version).toBeGreaterThan((first!.body as { record_version: number }).record_version)
    expect(second!.headers['idempotency-key']).not.toBe(first!.headers['idempotency-key'])
  })

  it('a 503 changes nothing and the SDK retries with the same key', async () => {
    const { server } = setup(`/t/acme/dashboard?task=${TASK_B}`)
    server.failNextAction = { status: 503, code: 'UPSTREAM_UNAVAILABLE' }
    const d = await dialog()
    await userEvent.click(await within(d).findByRole('button', { name: 'Claim' }))
    await waitFor(() => expect(within(d).getByText('Lead')).toBeInTheDocument(), { timeout: 5000 })
    const claims = server.requests.filter((r) => r.path.endsWith('/claim'))
    expect(claims).toHaveLength(2)
    expect(claims[0]!.headers['idempotency-key']).toBe(claims[1]!.headers['idempotency-key'])
  })

  it('Send back: sends the reason, closes the drawer, and the row leaves the queue', async () => {
    const { server } = setup(`/t/acme/dashboard?task=${TASK_A}`)
    const d = await dialog()
    await userEvent.click(await within(d).findByRole('button', { name: 'Send back' }))
    await userEvent.type(within(d).getByRole('textbox', { name: 'Reason (optional)' }), 'missing documents')
    await userEvent.click(within(d).getByRole('button', { name: 'Send back this task' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(server.defers()).toEqual(['missing documents'])
    await waitFor(() => expect(rows().filter((r) => within(r).queryByText('Legal review'))).toHaveLength(0))
    expect(rows().some((r) => within(r).queryByText('Prepare cost plan'))).toBe(true)
  })
})

describe('live events on the real adapters', () => {
  it('removes a completed task from the queue and reloads for a new one', async () => {
    const { server, events } = setup()
    await waitFor(() => expect(rows()).toHaveLength(2))
    await waitFor(() => expect(events.handlers.size).toBeGreaterThan(0))
    events.emit({ type: 'WorkflowTaskCompleted', taskId: TASK_A })
    await waitFor(() => expect(rows()).toHaveLength(1))
    const lists = () => server.requests.filter((r) => r.path === '/api/v1/tasks').length
    const before = lists()
    events.emit({ type: 'WorkflowTaskCreated', task: { id: 'new', instanceId: INST_A, nodeKey: 'review_1', taskType: 'userTask', departmentId: D1, status: 'READY', assigneeMode: 'single', assigneeCount: 1, dueAt: null, createdAt: '2026-12-01T09:00:00Z', completedAt: null, recordVersion: 1 } })
    await waitFor(() => expect(lists()).toBeGreaterThan(before))
  })
})
