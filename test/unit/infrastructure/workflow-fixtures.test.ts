import { describe, expect, it } from 'vitest'
import {
  FIXTURE_USER_ID, FixtureDepartmentCatalog, FixtureInstanceRepository, FixturePeopleRepository, FixturePlanRepository, FixtureTaskRepository,
} from '../../../src/infrastructure/fixtures/workflow'

const o = () => ({ signal: new AbortController().signal })
const action = { taskId: 'task-2', recordVersion: 2, idempotencyKey: 'k' }

describe('Workflow fixtures', () => {
  it('list the open tasks by status, and read one with its assignments', async () => {
    const tasks = new FixtureTaskRepository()
    expect((await tasks.list({ status: 'READY' }, o())).items.map((t) => t.id)).toEqual(['task-1', 'task-3'])
    expect((await tasks.list({ status: 'IN_PROGRESS' }, o())).items.map((t) => t.id)).toEqual(['task-2'])
    const detail = await tasks.get('task-3', o())
    expect(detail).toMatchObject({ assigneeMode: 'all', assigneeCount: 2 })
    expect(detail.assignments[0]).toMatchObject({ userId: FIXTURE_USER_ID, isActive: true })
    await expect(tasks.get('nope', o())).rejects.toThrow('no fixture task')
  })

  it('answer actions with the next record version: 202 accepted, defer 200 applied', async () => {
    const tasks = new FixtureTaskRepository()
    expect(await tasks.claim(action, o())).toMatchObject({ accepted: true, task: { id: 'task-2', recordVersion: 3 } })
    expect((await tasks.complete(action, o())).accepted).toBe(true)
    expect((await tasks.reassign(action, o())).accepted).toBe(true)
    expect((await tasks.defer(action, o())).accepted).toBe(false)
    await expect(tasks.claim({ ...action, taskId: 'nope' }, o())).rejects.toThrow('no fixture task')
  })

  it('serve instances, plan nodes, departments and people that agree with the tasks', async () => {
    const instances = new FixtureInstanceRepository()
    expect(await instances.get('inst-1', o())).toMatchObject({ workflowVersionId: 'ver-1', subjectId: 'tender-1' })
    await expect(instances.get('nope', o())).rejects.toThrow('no fixture instance')
    expect(await instances.list()).toEqual({ items: [], nextCursor: null })
    expect((await new FixturePlanRepository().nodes('wf-1', 'ver-1', o())).map((n) => n.nodeKey)).toEqual(['review_1', 'approve_1', 'prep_1'])
    expect((await new FixtureDepartmentCatalog().names(o())).get('dept-legal')).toBe('Legal')
    expect([...(await new FixturePeopleRepository().namesByIds([FIXTURE_USER_ID, 'ghost'], o()))]).toEqual([[FIXTURE_USER_ID, 'Sample User']])
  })

  it('stop when the caller aborts', async () => {
    const c = new AbortController()
    c.abort(new Error('stop'))
    await expect(new FixtureTaskRepository().list({ status: 'READY' }, { signal: c.signal })).rejects.toThrow('stop')
  })
})
