// Answers that are valid for the pinned Swagger, as the services would send them.
export const U1 = '11111111-1111-4111-8111-111111111111'
export const U2 = '22222222-2222-4222-8222-222222222222'
export const T1 = '33333333-3333-4333-8333-333333333333'
export const I1 = '44444444-4444-4444-8444-444444444444'
export const D1 = '55555555-5555-4555-8555-555555555555'
export const W1 = '66666666-6666-4666-8666-666666666666'
export const V1 = '77777777-7777-4777-8777-777777777777'
export const TENANT = '88888888-8888-4888-8888-888888888888'
export const NOW = '2026-12-01T09:00:00Z'

export const task = (over: Record<string, unknown> = {}) => ({
  id: T1, workflow_instance_id: I1, tenant_id: TENANT, node_key: 'review_stage_1', task_type: 'userTask', department_id: D1,
  status: 'READY', record_version: 3, assignee_mode: 'single', assignee_count: 1, due_at: '2026-12-02T00:00:00Z', created_at: NOW, completed_at: null, ...over,
})

export const assignment = (over: Record<string, unknown> = {}) => ({ id: U2, user_id: U1, is_lead: true, assigned_by: null, reason: 'compiled plan default', assigned_at: NOW, claimed_at: null, completed_at: null, vacated_at: null, is_active: true, ...over })

export const instance = (over: Record<string, unknown> = {}) => ({
  id: I1, tenant_id: TENANT, workflow_id: W1, workflow_version_id: V1, subject_id: 'tender-9', business_key: 'Stage 2', status: 'RUNNING',
  started_by_user_id: U1, started_at: NOW, completed_at: null, record_version: 1, created_at: NOW, updated_at: NOW, ...over,
})

export const versionNodes = {
  workflow_id: W1, version_id: V1, version_number: 2, waits: [],
  nodes: [{ node_key: 'review_stage_1', node_id: 'Task_1', name: 'Legal review', stage_type: 'review', role_level: 'reviewer', department: { id: 'legal', label: 'Legal' }, default_user_ids: [U1] }],
}

export const usersBatch = {
  users: [{ id: U1, display_name: 'Ana Ruiz', email: 'ana@example.com', source: 'local', status: 'active', provisional: false, record_version: 1 }],
  missing: [U2],
  pagination: { limit: 2, total: 1 },
}

export const departments = { items: [{ id: D1, code: 'LEGAL', name: 'Legal', is_active: true, is_system: false }] }

export const problem = (status: number, code: string, over: Record<string, unknown> = {}) => ({
  type: 'https://errors.example.com/workflow/error', title: 'Error', status, detail: 'detail', instance: '/api/v1/tasks/x', code, trace_id: 'trace-1', ...over,
})
