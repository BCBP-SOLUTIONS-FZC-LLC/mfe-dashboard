// A mock of the Workflow Execution and Definition services and the IAM reads the dashboard needs (people,
// departments), for local development behind the Envoy gateway (docker-compose.yml, dev/envoy/envoy.yaml).
// In memory, no authentication; the user is whoever the gateway says: x-user-id (the gateway sets it and
// overwrites any the client sends). Bodies follow the pinned Swagger (test/contract/swagger).
//   npm run mock-api            listens on 5018 (PORT overrides; MOCK_TASKS sets how many tasks, default 40)
// Tasks that exercise the awkward cases (the task's step name says which):
//   Contested claim   an "all" task another user claims first: claim answers 409 TASK_ALREADY_CLAIMED
//   Forbidden task    listed, but its detail answers 403 NOT_AUTHORIZED_FOR_RESOURCE
//   Flaky action      the first claim or send back answers 503 UPSTREAM_UNAVAILABLE, then works
//   Overdue task      due yesterday (SLA breached); Sunny task has no due time
// Routes outside these answer 404 NOT_FOUND. GET /__whoami echoes the identity headers it received.
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'

const PORT = Number(process.env.PORT ?? 5018)
const DAY = 86_400_000
const now = () => new Date().toISOString()
const inDays = (n) => new Date(Date.now() + n * DAY).toISOString()
const uuid = (n) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`

const ME = uuid(0xaa)
const OTHER = uuid(0xbb)
const TENANT = uuid(1)
const D1 = uuid(0xd1)
const D2 = uuid(0xd2)
const WORKFLOW = uuid(0x71)
const VERSION = uuid(0x72)
const D3 = uuid(0xd3)
const D4 = uuid(0xd4)
const D5 = uuid(0xd5)
const NAMES = ['Omar Haddad', 'Priya Natarajan', 'Samuel Kiptoo', 'Mei Tanaka', 'Jonas Berg', 'Fatima Al-Sayed', 'Diego Morales', 'Hannah Cohen']
const people = new Map([[ME, 'Ana Ruiz'], [OTHER, 'Lena Lead'], ...NAMES.map((n, i) => [uuid(0xc0 + i), n])])
const colleagues = [...people.keys()].filter((id) => id !== ME)
const departments = [
  { id: D1, code: 'LEGAL', name: 'Legal', is_active: true, is_system: false },
  { id: D2, code: 'ESTIMATING', name: 'Estimating', is_active: true, is_system: false },
  { id: D3, code: 'ENGINEERING', name: 'Engineering', is_active: true, is_system: false },
  { id: D4, code: 'COMPLIANCE', name: 'Compliance', is_active: true, is_system: false },
  { id: D5, code: 'COMMERCIAL', name: 'Commercial', is_active: true, is_system: true },
]
const nodes = [
  { node_key: 'review_1', node_id: 'Task_1', name: 'Legal review', stage_type: 'review', role_level: 'reviewer', department: { id: 'legal', label: 'Legal', iam_department_id: D1 }, default_user_ids: [ME] },
  { node_key: 'approve_1', node_id: 'Task_2', name: 'Final approval', stage_type: 'approve', role_level: 'approver', department: { id: 'legal', label: 'Legal', iam_department_id: D1 }, default_user_ids: [ME] },
  { node_key: 'prep_1', node_id: 'Task_3', name: 'Prepare cost plan', stage_type: 'prep', role_level: 'preparator', department: { id: 'est', label: 'Estimating', iam_department_id: D2 }, default_user_ids: [ME] },
  { node_key: 'draft_1', node_id: 'Task_4', name: 'Draft technical response', stage_type: 'draft', role_level: 'preparator', department: { id: 'eng', label: 'Engineering', iam_department_id: D3 }, default_user_ids: [ME] },
  { node_key: 'compliance_1', node_id: 'Task_5', name: 'Compliance check', stage_type: 'review', role_level: 'reviewer', department: { id: 'cmp', label: 'Compliance', iam_department_id: D4 }, default_user_ids: [ME] },
  { node_key: 'commercial_1', node_id: 'Task_6', name: 'Commercial sign-off', stage_type: 'approve', role_level: 'approver', department: { id: 'com', label: 'Commercial', iam_department_id: D5 }, default_user_ids: [ME] },
]
const stageNode = { review: 'review_1', approve: 'approve_1', prep: 'prep_1' }

// [stage, department, due (days from now, or null), mode, extra]
const SPECS = [
  ['review', D1, 1, 'single', {}],
  ['approve', D1, 3, 'single', {}],
  ['prep', D2, 5, 'all', {}],
  ['review', D1, -1, 'single', { status: 'IN_PROGRESS', note: 'Overdue task' }],
  ['prep', D2, null, 'single', { note: 'Sunny task' }],
  ['prep', D2, 2, 'all', { note: 'Contested claim', contested: true }],
  ['review', D1, 4, 'single', { note: 'Forbidden task', forbidden: true }],
  ['review', D1, 6, 'single', { note: 'Flaky action', flaky: true }],
]
// More tasks, generated and deterministic: MOCK_TASKS in all (default 40; the first eight are the special ones
// above). Set MOCK_TASKS=250 to get more than the dashboard's 100-row budget per status ("n+" counts, "Load more").
// A mix of steps, departments, due times (overdue, today, soon, later, none), "all" tasks, a few assigned to
// someone else only (the assignee filter), a few no longer open (COMPLETED, DEFERRED, SUPERSEDED: they are
// never in a list of open tasks, only readable by ID), and instances that are paused or need attention.
const TOTAL = Math.max(Number(process.env.MOCK_TASKS ?? 40) || 40, SPECS.length)
const GENERATED = [
  ['review', D1, 'review_1'], ['approve', D1, 'approve_1'], ['prep', D2, 'prep_1'], ['draft', D3, 'draft_1'], ['review', D4, 'compliance_1'], ['approve', D5, 'commercial_1'],
]
const DUES = [-3, -1, 0, 1, 2, 4, 7, 10, null]
for (let i = SPECS.length; i < TOTAL; i++) {
  const [stage, dept, node] = GENERATED[i % GENERATED.length]
  const extra = { node }
  if (i % 5 === 0) extra.status = 'IN_PROGRESS'
  if (i % 9 === 4) extra.status = ['COMPLETED', 'DEFERRED', 'SUPERSEDED'][Math.floor(i / 9) % 3]
  if (i % 11 === 6) extra.others = true
  if (i % 13 === 3) extra.instStatus = 'PAUSED'
  if (i % 17 === 5) extra.instStatus = 'DEGRADED'
  SPECS.push([stage, dept, DUES[i % DUES.length], i % 7 === 3 ? 'all' : 'single', extra])
}
const instances = SPECS.map((spec, i) => ({
  id: uuid(0x1000 + i), tenant_id: TENANT, workflow_id: WORKFLOW, workflow_version_id: VERSION, subject_id: `tender-${i + 1}`, business_key: `Stage ${(i % 4) + 1}`,
  status: spec[4].instStatus ?? 'RUNNING', started_by_user_id: ME, started_at: inDays(-5), completed_at: null, record_version: 1, created_at: inDays(-5), updated_at: now(),
  current_node_keys: [], saved_node_keys: [],
}))
const tasks = SPECS.map(([stage, dept, due, mode, extra], i) => ({
  id: uuid(0x2000 + i), workflow_instance_id: instances[i].id, tenant_id: TENANT, node_key: extra.node ?? stageNode[stage], task_type: 'userTask', department_id: dept,
  status: extra.status ?? 'READY', record_version: 1 + (i % 3), assignee_mode: mode, assignee_count: mode === 'all' ? 2 : 1, due_at: due === null ? null : inDays(due),
  created_at: inDays(-2), completed_at: null, ...extra,
}))
const assignments = new Map(tasks.map((t, i) => [t.id, assignmentsFor(t, i)]))
function assignment(t, userId, lead, over = {}) {
  return { id: randomUUID(), user_id: userId, is_lead: lead, assigned_by: null, reason: 'compiled plan default', assigned_at: t.created_at, claimed_at: null, completed_at: null, vacated_at: null, is_active: true, ...over }
}
// Who holds each task, and how it came to them: the history kinds the drawer tells (plan default, admin
// reassignment, delegation, returned after delegation, automation) appear on the generated tasks.
function assignmentsFor(t, i) {
  if (i < 8) return t.assignee_mode === 'all' ? [assignment(t, ME, false), assignment(t, OTHER, false)] : [assignment(t, ME, false)]
  const who = t.others ? colleagues[i % colleagues.length] : ME
  const closed = !['READY', 'IN_PROGRESS'].includes(t.status)
  const base = (user, over) => assignment(t, user, false, { ...(closed ? { is_active: false, vacated_at: inDays(-1) } : {}), ...over })
  const group = t.assignee_mode === 'all' ? [base(who, {}), base(colleagues[(i + 1) % colleagues.length], {})] : [base(who, {})]
  const earlier = []
  if (i % 4 === 0) earlier.push(assignment(t, colleagues[(i + 2) % colleagues.length], false, { reason: 'compiled plan default', is_active: false, vacated_at: inDays(-2) }))
  if (i % 4 === 0) group[0] = base(who, { reason: 'admin reassignment', assigned_by: OTHER, assigned_at: inDays(-2) })
  if (i % 6 === 1) group[0] = base(who, { reason: `delegation:${uuid(0x3000 + i)}`, assigned_by: colleagues[i % colleagues.length], assigned_at: inDays(-1) })
  if (i % 10 === 7) group[0] = base(who, { reason: 'delegation_ended', assigned_at: inDays(-1) })
  if (i % 10 === 9) group[0] = base(who, { reason: 'automation', assigned_at: inDays(-1) })
  return [...earlier, ...group]
}
const flakyUsed = new Set()
const forbidden = new Set(tasks.filter((t) => t.forbidden).map((t) => t.id))

const PUBLIC = (t) => ({
  id: t.id, workflow_instance_id: t.workflow_instance_id, tenant_id: t.tenant_id, node_key: t.node_key, task_type: t.task_type, department_id: t.department_id, status: t.status,
  record_version: t.record_version, assignee_mode: t.assignee_mode, assignee_count: t.assignee_count, due_at: t.due_at, created_at: t.created_at, completed_at: t.completed_at,
})

const TYPES = {
  400: ['BAD_REQUEST', 'Bad request'], 403: ['FORBIDDEN', 'Forbidden'], 404: ['NOT_FOUND', 'Not found'], 409: ['CONFLICT', 'Conflict'],
  422: ['BUSINESS_RULE_VIOLATION', 'Business rule violation'], 503: ['UPSTREAM_UNAVAILABLE', 'Service unavailable'],
}
function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json', 'x-request-id': randomUUID(), ...headers })
  res.end(body === undefined ? undefined : JSON.stringify(body))
}
const problem = (res, status, code, detail, path) =>
  send(res, status, { type: `https://errors.example.com/workflow/${code.toLowerCase()}`, title: TYPES[status]?.[1] ?? 'Error', status, detail, instance: path, code: code ?? TYPES[status][0], trace_id: randomUUID() })

const find = (id) => tasks.find((t) => t.id === id)
const stateOf = (t) => assignments.get(t.id)

async function readBody(req) {
  let text = ''
  for await (const chunk of req) text += chunk
  try { return text ? JSON.parse(text) : {} } catch { return undefined }
}

async function act(req, res, t, verb, path) {
  const key = req.headers['idempotency-key']
  if (!key) return problem(res, 400, 'BAD_REQUEST', 'Idempotency-Key header is required', path)
  const body = await readBody(req)
  if (!body || !Number.isInteger(body.record_version) || body.record_version < 1) return problem(res, 400, 'BAD_REQUEST', 'record_version is required and at least 1', path)
  if (t.flaky && !flakyUsed.has(t.id)) {
    flakyUsed.add(t.id)
    return problem(res, 503, 'UPSTREAM_UNAVAILABLE', 'The workflow engine did not answer. Nothing was changed.', path)
  }
  if (body.record_version !== t.record_version) return problem(res, 409, 'RECORD_VERSION_CONFLICT', `The task is at version ${t.record_version}`, path)
  if (!['READY', 'IN_PROGRESS'].includes(t.status)) return problem(res, 409, 'INVALID_TASK_STATE', `The task is ${t.status}`, path)
  const mine = stateOf(t).find((a) => a.user_id === (req.headers['x-user-id'] ?? ME) && a.is_active)
  if (!mine) return problem(res, 403, 'NOT_ASSIGNEE', 'The task is not assigned to you', path)
  if (verb === 'claim') {
    if (t.assignee_mode !== 'all') return problem(res, 409, 'CLAIM_NOT_APPLICABLE', 'Only an "all" task is claimed', path)
    if (t.contested || stateOf(t).some((a) => a.is_lead)) {
      for (const a of stateOf(t)) a.is_lead = a.user_id === OTHER
      t.record_version++
      return problem(res, 409, 'TASK_ALREADY_CLAIMED', 'Another assignee leads this task', path)
    }
    mine.is_lead = true
    mine.claimed_at = now()
    t.record_version++
    return send(res, 202, PUBLIC(t))
  }
  if (t.assignee_mode === 'all' && !mine.is_lead) return problem(res, 403, 'NOT_ASSIGNEE', 'Only the lead acts for the group', path)
  t.status = 'DEFERRED'
  t.record_version++
  return send(res, 200, PUBLIC(t))
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const path = decodeURIComponent(url.pathname)
  const q = url.searchParams
  const get = req.method === 'GET'
  let m
  if (get && path === '/__whoami') return send(res, 200, Object.fromEntries(['x-user-id', 'x-tenant-id', 'x-tenant-roles', 'x-departments'].map((h) => [h, req.headers[h] ?? null])))
  if (get && path === '/api/v1/tasks') {
    let items = tasks.filter((t) => (!q.get('status') || t.status === q.get('status')) && (!q.get('department_id') || t.department_id === q.get('department_id')) && (!q.get('instance_id') || t.workflow_instance_id === q.get('instance_id')))
    if (q.get('assignee_user_id')) items = items.filter((t) => stateOf(t).some((a) => a.is_active && a.user_id === q.get('assignee_user_id')))
    if (q.get('due_before')) items = items.filter((t) => t.due_at && t.due_at < q.get('due_before'))
    const limit = Math.min(Math.max(Number(q.get('limit') ?? 25) || 25, 1), 100)
    const from = Number(q.get('cursor') ?? 0) || 0
    const page = items.slice(from, from + limit)
    return send(res, 200, { items: page.map(PUBLIC), next_cursor: from + limit < items.length ? String(from + limit) : null })
  }
  if (get && (m = /^\/api\/v1\/tasks\/([^/]+)$/.exec(path))) {
    const t = find(m[1])
    if (!t) return problem(res, 404, 'TASK_NOT_FOUND', 'No such task', path)
    if (forbidden.has(t.id)) return problem(res, 403, 'NOT_AUTHORIZED_FOR_RESOURCE', 'You may not read this task', path)
    return send(res, 200, { ...PUBLIC(t), payload_json: { start_context: 'never shown by the dashboard' }, assignments: stateOf(t) })
  }
  if (req.method === 'POST' && (m = /^\/api\/v1\/tasks\/([^/]+)\/(claim|defer)$/.exec(path))) {
    const t = find(m[1])
    return t ? act(req, res, t, m[2], path) : problem(res, 404, 'TASK_NOT_FOUND', 'No such task', path)
  }
  if (get && path === '/api/v1/instances') {
    const items = instances.filter((i) => !q.get('status') || i.status === q.get('status'))
    return send(res, 200, { items, next_cursor: null })
  }
  if (get && (m = /^\/api\/v1\/instances\/([^/]+)$/.exec(path))) {
    const i = instances.find((x) => x.id === m[1])
    return i ? send(res, 200, { ...i, tasks: tasks.filter((t) => t.workflow_instance_id === i.id).map(PUBLIC), has_context: false }) : problem(res, 404, 'INSTANCE_NOT_FOUND', 'No such instance', path)
  }
  if (get && /^\/api\/v1\/workflows\/[^/]+\/versions\/[^/]+\/nodes$/.test(path)) return send(res, 200, { workflow_id: WORKFLOW, version_id: VERSION, version_number: 1, nodes, waits: [] })
  if (req.method === 'POST' && path === '/api/v1/users:batch') {
    const body = await readBody(req)
    const ids = Array.isArray(body?.ids) ? body.ids : []
    if (ids.length > 200) return problem(res, 400, 'BAD_REQUEST', 'At most 200 ids', path)
    return send(res, 200, {
      users: ids.filter((id) => people.has(id)).map((id) => ({ id, display_name: people.get(id), email: `${people.get(id).toLowerCase().replace(/ /g, '.')}@example.com`, source: 'local', status: 'active', provisional: false, record_version: 1 })),
      missing: ids.filter((id) => !people.has(id)), pagination: { limit: ids.length, total: ids.filter((id) => people.has(id)).length },
    })
  }
  if (get && path === '/api/v1/departments') return send(res, 200, { items: departments })
  return problem(res, 404, 'NOT_FOUND', `No route for ${req.method} ${path}`, path)
}).listen(PORT, () => console.log(`mock Workflow and IAM API on :${PORT} (the gateway sets the user; the default is ${ME})`))
