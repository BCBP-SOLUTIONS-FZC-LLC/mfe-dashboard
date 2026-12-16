// The local mock API (scripts/mock-workflow-api.mjs, behind the Envoy gateway in docker-compose.yml) against
// the pinned Swagger: every request below is a request the dashboard's adapters send, and every answer the
// mock gives must be valid for the status it declares, so the mock cannot drift from the real services.
import { spawn, type ChildProcess } from 'node:child_process'
import { request } from 'node:http'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { conformance, type Captured } from './harness'

const SCRIPT = join(__dirname, '../../scripts/mock-workflow-api.mjs')
const PORT = 5900 + Math.floor(Math.random() * 90)
const ME = '00000000-0000-4000-8000-0000000000aa'
let server: ChildProcess

beforeAll(async () => {
  server = spawn(process.execPath, [SCRIPT], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise<void>((resolve, reject) => {
    server.stdout!.on('data', (d: Buffer) => d.toString().includes('listening') || d.toString().includes('mock Workflow') ? resolve() : undefined)
    server.once('error', reject)
    server.once('exit', (c) => reject(new Error(`mock API exited with ${c}`)))
  })
})
afterAll(() => void server.kill())

/** A plain HTTP call (node:http: the test environment's fetch enforces CORS, which the mock does not serve). */
function raw(method: string, path: string, headers: Record<string, string>, body?: string): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: PORT, method, path, headers }, (res) => {
      let text = ''
      res.on('data', (c: Buffer) => (text += c))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, text }))
    })
    req.on('error', reject)
    req.end(body)
  })
}

/** Calls the mock and checks the exchange against the Swagger; returns the answer. */
async function call(method: string, path: string, opts: { body?: unknown; headers?: Record<string, string> } = {}) {
  const url = new URL(path, `http://127.0.0.1:${PORT}`)
  const headers = { 'content-type': 'application/json', ...opts.headers }
  const res = await raw(method, `${url.pathname}${url.search}`, headers, opts.body !== undefined ? JSON.stringify(opts.body) : undefined)
  const body = res.text ? (JSON.parse(res.text) as unknown) : undefined
  const captured: Captured = { method, pathname: decodeURIComponent(url.pathname), rawPath: url.pathname, query: [...url.searchParams.entries()], headers, body: opts.body }
  const check = conformance(captured, { status: res.status, ...(body !== undefined ? { body } : {}) })
  return { status: res.status, body: body as Record<string, any>, problems: check.problems }
}

describe('the mock Workflow and IAM API conforms to the pinned Swagger', () => {
  it('lists tasks (a page with a cursor, and the last page without one)', async () => {
    const first = await call('GET', `/api/v1/tasks?status=READY&assignee_user_id=${ME}&limit=3`)
    expect(first.problems).toEqual([])
    expect(first.body['items']).toHaveLength(3)
    expect(first.body['next_cursor']).toBe('3')
    const last = await call('GET', `/api/v1/tasks?status=READY&assignee_user_id=${ME}&limit=100`)
    expect(last.problems).toEqual([])
    expect(last.body['next_cursor']).toBeNull()
    expect((await call('GET', `/api/v1/tasks?status=IN_PROGRESS&assignee_user_id=${ME}&due_before=2100-01-01T00:00:00Z`)).problems).toEqual([])
  })

  it('reads a task with its assignments, answers 404 and the awkward 403', async () => {
    const list = (await call('GET', `/api/v1/tasks?status=READY&assignee_user_id=${ME}&limit=100`)).body['items'] as { id: string; assignee_mode: string }[]
    const detail = await call('GET', `/api/v1/tasks/${list[0]!.id}`)
    expect(detail.problems).toEqual([])
    expect(detail.body['assignments'].length).toBeGreaterThan(0)
    expect((await call('GET', '/api/v1/tasks/00000000-0000-4000-8000-0000000fffff')).status).toBe(404)
    const forbidden = list.find((t) => t.id.endsWith('2006'))!
    const denied = await call('GET', `/api/v1/tasks/${forbidden.id}`)
    expect(denied.status).toBe(403)
    expect(denied.problems).toEqual([])
    expect(denied.body['code']).toBe('NOT_AUTHORIZED_FOR_RESOURCE')
  })

  it('claims (202), refuses a stale version (409), a missing key (400) and a lost race (409), and sends back (200)', async () => {
    const list = (await call('GET', `/api/v1/tasks?status=READY&assignee_user_id=${ME}&limit=100`)).body['items'] as { id: string; assignee_mode: string; record_version: number }[]
    const group = list.find((t) => t.assignee_mode === 'all' && t.id.endsWith('2002'))!
    const key = { 'idempotency-key': 'k-1' }
    expect((await call('POST', `/api/v1/tasks/${group.id}/claim`, { body: { record_version: group.record_version } })).status).toBe(400)
    const claimed = await call('POST', `/api/v1/tasks/${group.id}/claim`, { body: { record_version: group.record_version }, headers: key })
    expect(claimed.status).toBe(202)
    expect(claimed.problems).toEqual([])
    const stale = await call('POST', `/api/v1/tasks/${group.id}/claim`, { body: { record_version: group.record_version }, headers: { 'idempotency-key': 'k-2' } })
    expect(stale.status).toBe(409)
    expect(stale.problems).toEqual([])
    expect(stale.body['code']).toBe('RECORD_VERSION_CONFLICT')

    const contested = list.find((t) => t.id.endsWith('2005'))!
    const lost = await call('POST', `/api/v1/tasks/${contested.id}/claim`, { body: { record_version: contested.record_version }, headers: { 'idempotency-key': 'k-3' } })
    expect(lost.status).toBe(409)
    expect(lost.body['code']).toBe('TASK_ALREADY_CLAIMED')
    expect(lost.problems).toEqual([])

    const single = list.find((t) => t.assignee_mode === 'single' && t.id.endsWith('2000'))!
    const back = await call('POST', `/api/v1/tasks/${single.id}/defer`, { body: { record_version: single.record_version, reason: 'missing documents' }, headers: { 'idempotency-key': 'k-4' } })
    expect(back.status).toBe(200)
    expect(back.problems).toEqual([])
    expect(back.body['status']).toBe('DEFERRED')
  })

  it('answers the flaky task 503 once, then works', async () => {
    const list = (await call('GET', `/api/v1/tasks?status=READY&assignee_user_id=${ME}&limit=100`)).body['items'] as { id: string; record_version: number }[]
    const flaky = list.find((t) => t.id.endsWith('2007'))!
    const first = await call('POST', `/api/v1/tasks/${flaky.id}/defer`, { body: { record_version: flaky.record_version }, headers: { 'idempotency-key': 'k-5' } })
    expect(first.status).toBe(503)
    expect(first.body['code']).toBe('UPSTREAM_UNAVAILABLE')
    expect((await call('POST', `/api/v1/tasks/${flaky.id}/defer`, { body: { record_version: flaky.record_version }, headers: { 'idempotency-key': 'k-5' } })).status).toBe(200)
  })

  it('has more than a page of tasks, in several statuses, and every one of them conforms (history kinds included)', async () => {
    const page = await call('GET', `/api/v1/tasks?status=READY&assignee_user_id=${ME}&limit=10`)
    expect(page.problems).toEqual([])
    expect(page.body['items']).toHaveLength(10)
    expect(page.body['next_cursor']).toBe('10')
    const reasons = new Set<string>()
    const statuses = new Set<string>()
    for (let n = 0; n < 40; n++) {
      const id = `00000000-0000-4000-8000-${(0x2000 + n).toString(16).padStart(12, '0')}`
      const r = await call('GET', `/api/v1/tasks/${id}`)
      if (r.status === 403) continue
      expect(r.status, id).toBe(200)
      expect(r.problems, id).toEqual([])
      statuses.add(r.body['status'])
      for (const a of r.body['assignments'] as { reason: string }[]) reasons.add(a.reason.replace(/^delegation:.*/, 'delegation:*'))
    }
    expect([...statuses].sort()).toEqual(expect.arrayContaining(['READY', 'IN_PROGRESS', 'COMPLETED', 'DEFERRED', 'SUPERSEDED']))
    expect([...reasons].sort()).toEqual(['admin reassignment', 'automation', 'compiled plan default', 'delegation:*', 'delegation_ended'])
  })

  it('reads instances that are running, paused or need attention', async () => {
    const instance = await call('GET', '/api/v1/instances/00000000-0000-4000-8000-000000001000')
    expect(instance.problems).toEqual([])
    for (const status of ['RUNNING', 'PAUSED', 'DEGRADED']) {
      const list = await call('GET', `/api/v1/instances?status=${status}`)
      expect(list.problems, status).toEqual([])
      expect(list.body['items'].length, status).toBeGreaterThan(0)
    }
    expect((await call('GET', '/api/v1/instances/00000000-0000-4000-8000-000000000fff')).status).toBe(404)
    const nodes = await call('GET', `/api/v1/workflows/${instance.body['workflow_id']}/versions/${instance.body['workflow_version_id']}/nodes`)
    expect(nodes.problems).toEqual([])
    expect(nodes.body['nodes']).toHaveLength(6)
  })

  it('names users (the unknown ones are missing) and lists departments', async () => {
    const users = await call('POST', '/api/v1/users:batch', { body: { ids: [ME, '00000000-0000-4000-8000-0000000000ff'] } })
    expect(users.problems).toEqual([])
    expect(users.body['users']).toHaveLength(1)
    expect(users.body['missing']).toEqual(['00000000-0000-4000-8000-0000000000ff'])
    const departments = await call('GET', '/api/v1/departments')
    expect(departments.problems).toEqual([])
    expect(departments.body['items'].length).toBeGreaterThan(0)
  })

  it('echoes the identity headers it receives and answers 404 for anything else', async () => {
    const who = await raw('GET', '/__whoami', { 'x-user-id': 'u-1' })
    expect((JSON.parse(who.text) as Record<string, unknown>)['x-user-id']).toBe('u-1')
    const nope = await raw('GET', '/api/v1/nope', {})
    expect(nope.status).toBe(404)
    expect((JSON.parse(nope.text) as { code: string }).code).toBe('NOT_FOUND')
  })
})
