// Each Workflow and IAM adapter against the pinned Swagger (test/contract/swagger/PIN.json): the
// request it sends exists in the Swagger (method, path, declared query, a body that validates and
// carries no unknown field, no identity header), the fixture it is given is a valid answer for that
// status, and what it returns is the domain value the screens expect. LLD §14.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDefinitionPlan } from '../../src/infrastructure/api/definitionPlan'
import { createExecutionInstances } from '../../src/infrastructure/api/executionInstances'
import { createExecutionTasks } from '../../src/infrastructure/api/executionTasks'
import { createIamDepartments, createIamPeople } from '../../src/infrastructure/api/iam'
import { MappingError } from '../../src/infrastructure/api/readers'
import { unavailableTenders } from '../../src/infrastructure/api/tender'
import { client, conformance, stubServer } from './harness'
import * as f from './fixtures'

afterEach(() => vi.unstubAllGlobals())

const scope = () => ({ client: client() })
const ctl = () => ({ signal: new AbortController().signal })

/** Runs `call` against a stub that answers `status`/`body`; returns the captured request and its conformance. */
async function run<T>(status: number, body: unknown, call: () => Promise<T>) {
  const server = stubServer()
  server.reply(status, body)
  const value = await call()
  const sent = server.calls[0]!
  return { value, sent, check: conformance(sent, { status, body }) }
}

describe('Execution tasks', () => {
  it('listTasks: one status per call, server-side filters, cursor paging', async () => {
    const answer = { items: [f.task()], next_cursor: 'c2' }
    const { value, sent, check } = await run(200, answer, () =>
      createExecutionTasks(scope()).list({ status: 'READY', assigneeUserId: f.U1, departmentId: f.D1, dueBefore: '2026-12-08T00:00:00Z', cursor: 'c1', limit: 100 }, ctl()),
    )
    expect(check.problems).toEqual([])
    expect(`${sent.method} ${sent.pathname}`).toBe('GET /api/v1/tasks')
    expect(Object.fromEntries(sent.query)).toEqual({ status: 'READY', assignee_user_id: f.U1, department_id: f.D1, due_before: '2026-12-08T00:00:00Z', cursor: 'c1', limit: '100' })
    expect(value.nextCursor).toBe('c2')
    expect(value.items[0]).toMatchObject({ id: f.T1, instanceId: f.I1, nodeKey: 'review_stage_1', departmentId: f.D1, status: 'READY', recordVersion: 3, assigneeMode: 'single', assigneeCount: 1, dueAt: '2026-12-02T00:00:00Z', completedAt: null })
  })

  it('listTasks: the last page has no cursor, even for an empty page', async () => {
    const { value, check } = await run(200, { items: [], next_cursor: null }, () => createExecutionTasks(scope()).list({ status: 'IN_PROGRESS' }, ctl()))
    expect(check.problems).toEqual([])
    expect(value).toEqual({ items: [], nextCursor: null })
    const second = await run(200, { items: [f.task()] }, () => createExecutionTasks(scope()).list({ status: 'READY' }, ctl()))
    expect(second.value.nextCursor).toBeNull()
  })

  it('getTask: reads the assignments and never the payload', async () => {
    const answer = { ...f.task({ assignee_mode: 'all', assignee_count: 2 }), payload_json: { secret: 'x' }, assignments: [f.assignment(), f.assignment({ id: f.U1, user_id: f.U2, is_lead: false, claimed_at: f.NOW })] }
    const { value, sent, check } = await run(200, answer, () => createExecutionTasks(scope()).get(f.T1, ctl()))
    expect(check.problems).toEqual([])
    expect(`${sent.method} ${sent.pathname}`).toBe(`GET /api/v1/tasks/${f.T1}`)
    expect(value.assignments).toHaveLength(2)
    expect(value.assignments[0]).toMatchObject({ userId: f.U1, isLead: true, assignedBy: null, reason: 'compiled plan default', isActive: true })
    expect(JSON.stringify(value)).not.toContain('secret')
  })

  it('getTask: a task with no assignments array reads as none', async () => {
    const { value } = await run(200, f.task(), () => createExecutionTasks(scope()).get(f.T1, ctl()))
    expect(value.assignments).toEqual([])
  })

  const action = { taskId: f.T1, recordVersion: 3, idempotencyKey: '99999999-9999-4999-8999-999999999999' }

  it.each([
    ['claim', 'claim', 202, (r: ReturnType<typeof createExecutionTasks>) => r.claim(action, ctl()), { record_version: 3 }],
    ['complete', 'complete', 202, (r: ReturnType<typeof createExecutionTasks>) => r.complete({ ...action, result: { approved: true } }, ctl()), { record_version: 3, result_json: { approved: true } }],
    ['complete with no result', 'complete', 202, (r: ReturnType<typeof createExecutionTasks>) => r.complete(action, ctl()), { record_version: 3 }],
    ['defer', 'defer', 200, (r: ReturnType<typeof createExecutionTasks>) => r.defer({ ...action, reason: 'missing documents' }, ctl()), { record_version: 3, reason: 'missing documents' }],
    ['defer with no reason', 'defer', 200, (r: ReturnType<typeof createExecutionTasks>) => r.defer(action, ctl()), { record_version: 3 }],
    ['reassign', 'reassign', 202, (r: ReturnType<typeof createExecutionTasks>) => r.reassign({ ...action, newUserId: f.U2 }, ctl()), { record_version: 3, new_user_id: f.U2 }],
  ] as const)('%s sends the version read and one Idempotency-Key', async (_name, verb, status, call, body) => {
    const { value, sent, check } = await run(status, f.task({ status: 'IN_PROGRESS', record_version: 4 }), () => call(createExecutionTasks(scope())))
    expect(check.problems).toEqual([])
    expect(`${sent.method} ${sent.pathname}`).toBe(`POST /api/v1/tasks/${f.T1}/${verb}`)
    expect(sent.body).toEqual(body)
    expect(sent.headers['idempotency-key']).toBe(action.idempotencyKey)
    // 202 means accepted, not done; defer answers 200 (applied).
    expect(value.accepted).toBe(status === 202)
    expect(value.task).toMatchObject({ id: f.T1, recordVersion: 4, status: 'IN_PROGRESS' })
  })

  it('an action answer may leave out assignee_count (0 then)', async () => {
    const answer: Record<string, unknown> = f.task()
    delete answer['assignee_count']
    const { value, check } = await run(202, answer, () => createExecutionTasks(scope()).claim(action, ctl()))
    expect(check.problems).toEqual([])
    expect(value.task.assigneeCount).toBe(0)
  })
})

describe('Execution instances', () => {
  it('getInstance reads the fields that never change', async () => {
    const { value, sent, check } = await run(200, { ...f.instance(), tasks: [f.task()], has_context: false }, () => createExecutionInstances(scope()).get(f.I1, ctl()))
    expect(check.problems).toEqual([])
    expect(`${sent.method} ${sent.pathname}`).toBe(`GET /api/v1/instances/${f.I1}`)
    expect(value).toEqual({ id: f.I1, workflowId: f.W1, workflowVersionId: f.V1, subjectId: 'tender-9', businessKey: 'Stage 2' })
  })

  it('listInstances: one status per call', async () => {
    const { value, sent, check } = await run(200, { items: [f.instance({ status: 'PAUSED' })], next_cursor: 'n' }, () => createExecutionInstances(scope()).list({ status: 'PAUSED', cursor: 'c', limit: 50 }, ctl()))
    expect(check.problems).toEqual([])
    expect(Object.fromEntries(sent.query)).toEqual({ status: 'PAUSED', cursor: 'c', limit: '50' })
    expect(value.nextCursor).toBe('n')
    expect(value.items[0]).toMatchObject({ id: f.I1, status: 'PAUSED', startedAt: f.NOW, businessKey: 'Stage 2' })
  })
})

describe('Definition version nodes', () => {
  it('reads step name, stage type and role level for one version', async () => {
    const { value, sent, check } = await run(200, f.versionNodes, () => createDefinitionPlan(scope()).nodes(f.W1, f.V1, ctl()))
    expect(check.problems).toEqual([])
    expect(`${sent.method} ${sent.pathname}`).toBe(`GET /api/v1/workflows/${f.W1}/versions/${f.V1}/nodes`)
    expect(value).toEqual([{ nodeKey: 'review_stage_1', name: 'Legal review', stageType: 'review', roleLevel: 'reviewer' }])
  })

  it('a node with no name reads as an empty name, never its ID', async () => {
    const node = { ...f.versionNodes.nodes[0]!, name: undefined, role_level: '' }
    const { value } = await run(200, { ...f.versionNodes, nodes: [node] }, () => createDefinitionPlan(scope()).nodes(f.W1, f.V1, ctl()))
    expect(value[0]).toMatchObject({ name: '', roleLevel: null })
  })
})

describe('IAM', () => {
  it('users:batch is sent as users%3Abatch; missing users are absent', async () => {
    const { value, sent, check } = await run(200, f.usersBatch, () => createIamPeople(scope()).namesByIds([f.U1, f.U2, f.U1], ctl()))
    expect(check.problems).toEqual([])
    expect(sent.rawPath).toBe('/api/v1/users%3Abatch')
    expect(sent.body).toEqual({ ids: [f.U1, f.U2] })
    expect([...value]).toEqual([[f.U1, 'Ana Ruiz']])
  })

  it('users:batch chunks at 200 IDs', async () => {
    const ids = Array.from({ length: 201 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
    const server = stubServer()
    server.reply(200, { users: [], missing: [] })
    server.reply(200, { users: [], missing: [] })
    await createIamPeople(scope()).namesByIds(ids, ctl())
    expect(server.calls.map((c) => (c.body as { ids: string[] }).ids.length)).toEqual([200, 1])
  })

  it('GET /departments reads names by ID', async () => {
    const { value, sent, check } = await run(200, f.departments, () => createIamDepartments(scope()).names(ctl()))
    expect(check.problems).toEqual([])
    expect(`${sent.method} ${sent.pathname}`).toBe('GET /api/v1/departments')
    expect([...value]).toEqual([[f.D1, 'Legal']])
  })
})

describe('Tender (no route yet)', () => {
  it('names no tender and calls nothing', async () => {
    const server = stubServer()
    expect(await unavailableTenders.byIds(['tender-9'], ctl())).toEqual(new Map())
    expect(server.calls).toEqual([])
  })
})

describe('mapping failures are loud', () => {
  it.each([
    ['a task with no id', () => createExecutionTasks(scope()).get(f.T1, ctl()), { ...f.task(), id: undefined }, 'task.id'],
    ['an unknown assignee mode', () => createExecutionTasks(scope()).get(f.T1, ctl()), f.task({ assignee_mode: 'some' }), 'task.assignee_mode'],
    ['a list with no assignee_count', () => createExecutionTasks(scope()).list({ status: 'READY' }, ctl()), { items: [{ ...f.task(), assignee_count: undefined }] }, 'tasks.items[0].assignee_count'],
    ['a cursor that is not a string', () => createExecutionTasks(scope()).list({ status: 'READY' }, ctl()), { items: [], next_cursor: 4 }, 'tasks.next_cursor'],
    ['an assignment with a bad flag', () => createExecutionTasks(scope()).get(f.T1, ctl()), { ...f.task(), assignments: [{ ...f.assignment(), is_active: 'yes' }] }, 'task.assignments[0].is_active'],
    ['a nullable field of the wrong type', () => createExecutionTasks(scope()).get(f.T1, ctl()), f.task({ due_at: 5 }), 'task.due_at'],
    ['a user with no name', () => createIamPeople(scope()).namesByIds([f.U1], ctl()), { users: [{ id: f.U1 }] }, 'batch.users[0].display_name'],
    ['a department with no name', () => createIamDepartments(scope()).names(ctl()), { items: [{ id: f.D1 }] }, 'catalog.items[0].name'],
  ])('%s', async (_name, call, body, path) => {
    const server = stubServer()
    server.reply(200, body)
    const error = await call().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(MappingError)
    expect((error as MappingError).path).toBe(path)
  })
})
