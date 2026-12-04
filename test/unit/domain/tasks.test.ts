import { describe, expect, it } from 'vitest'
import type { AssignmentRecord, SlaSignals, WorkflowTask } from '../../../src/domain/entities/task'
import { NO_SLA_SIGNALS, applyEventToTickets, applyTaskEvent, assignmentLabel, historyKindOf, isOpenTask, slaStateOf, taskActionsFor, toTicket, viewOfStageType } from '../../../src/domain/rules/tasks'
import { countByView, hasPartialFailure, ticketsInView } from '../../../src/domain/rules/views'
import { applyFilters, departmentsOf, dueDayOf, matchesDeadline } from '../../../src/domain/rules/filters'
import { slaOverview } from '../../../src/domain/rules/sla'

const NOW = new Date('2026-12-01T12:00:00Z')
const task = (over: Partial<WorkflowTask> = {}): WorkflowTask => ({
  id: 't1', instanceId: 'i1', nodeKey: 'n1', taskType: 'userTask', departmentId: 'd1', status: 'READY',
  assigneeMode: 'single', assigneeCount: 1, dueAt: null, createdAt: '2026-11-30T00:00:00Z', completedAt: null, recordVersion: 3, ...over,
})
const assignment = (over: Partial<AssignmentRecord> = {}): AssignmentRecord => ({
  id: 'a1', userId: 'u1', isLead: false, assignedBy: null, reason: null, assignedAt: '2026-11-30T00:00:00Z',
  claimedAt: null, completedAt: null, vacatedAt: null, isActive: true, ...over,
})
const sig = (warned: string[] = [], breached: string[] = []): SlaSignals => ({ warned: new Set(warned), breached: new Set(breached) })

describe('slaStateOf', () => {
  it('is none without a due time (and for an unparsable one)', () => {
    expect(slaStateOf(task(), NOW)).toBe('none')
    expect(slaStateOf(task({ dueAt: 'soon' }), NOW)).toBe('none')
  })
  it('is breached past due, warning after a warning event, otherwise on track', () => {
    expect(slaStateOf(task({ dueAt: '2026-12-01T11:00:00Z' }), NOW)).toBe('breached')
    expect(slaStateOf(task({ dueAt: '2026-12-02T00:00:00Z' }), NOW)).toBe('on_track')
    expect(slaStateOf(task({ dueAt: '2026-12-02T00:00:00Z' }), NOW, sig(['t1']))).toBe('warning')
    expect(slaStateOf(task({ dueAt: '2026-12-02T00:00:00Z' }), NOW, sig([], ['t1']))).toBe('breached')
  })
})

describe('toTicket', () => {
  it('joins everything that was found', () => {
    const t = toTicket(
      task({ dueAt: '2026-12-02T00:00:00Z', assigneeMode: 'all', assigneeCount: 2 }),
      {
        instance: { id: 'i1', workflowId: 'w', workflowVersionId: 'v', subjectId: 's', businessKey: 'Stage 2' },
        node: { nodeKey: 'n1', name: 'Legal review', stageType: 'review', roleLevel: 'Senior' },
        departmentName: 'Legal',
        tender: { title: 'Bridge', client: 'City' },
      },
      NOW,
    )
    expect(t).toMatchObject({ id: 't1', status: 'open', stage: 'Stage 2', stageType: 'review', stepName: 'Legal review', roleLevel: 'Senior', department: 'Legal', tenderTitle: 'Bridge', client: 'City', recordVersion: 3, assigneeMode: 'all', assigneeCount: 2, slaState: 'on_track', taskStatus: 'READY' })
    expect(t.detailsUnavailable).toBeUndefined()
  })
  it('uses fallbacks (never an ID) and flags a failed join', () => {
    const t = toTicket(task(), { failed: true }, NOW)
    expect(t).toMatchObject({ stage: '', department: '', roleLevel: '', tenderTitle: '', dueDate: '', slaState: 'none', detailsUnavailable: true })
    expect(JSON.stringify(t)).not.toContain('d1')
  })
})

describe('views by stage type', () => {
  const rows = [
    toTicket(task({ id: 'a' }), { node: { nodeKey: 'n', name: 'x', stageType: 'review', roleLevel: null } }, NOW),
    toTicket(task({ id: 'b' }), { node: { nodeKey: 'n', name: 'x', stageType: 'approve', roleLevel: null } }, NOW),
    toTicket(task({ id: 'c', dueAt: '2026-12-01T00:00:00Z' }), { node: { nodeKey: 'n', name: 'x', stageType: 'draft', roleLevel: null } }, NOW),
  ]
  it('maps stage types to queues', () => {
    expect(viewOfStageType('review')).toBe('awaiting-review')
    expect(viewOfStageType('approve')).toBe('awaiting-approval')
    expect(viewOfStageType('draft')).toBeUndefined()
    expect(viewOfStageType(undefined)).toBeUndefined()
  })
  it('puts every open task in my tickets (SLA first, no due time last) and splits review and approval', () => {
    expect(ticketsInView(rows, 'my-tickets', false).map((t) => t.id)).toEqual(['c', 'a', 'b'])
    expect(ticketsInView(rows, 'awaiting-review', false).map((t) => t.id)).toEqual(['a'])
    expect(ticketsInView(rows, 'awaiting-approval', false).map((t) => t.id)).toEqual(['b'])
    expect(countByView(rows, false)['my-tickets']).toBe(3)
  })
  it('sorts by due day for fixture-style tickets', () => {
    const a = { ...rows[0]!, id: 'x', slaState: 'on_track' as const, dueDate: '2026-12-05' }
    const b = { ...rows[0]!, id: 'y', slaState: 'on_track' as const, dueDate: '2026-12-03' }
    expect(ticketsInView([a, b], 'my-tickets', false).map((t) => t.id)).toEqual(['y', 'x'])
  })
  it('reports a partial failure in any view when a join failed', () => {
    expect(hasPartialFailure('awaiting-review', rows)).toBe(false)
    expect(hasPartialFailure('awaiting-review', [{ ...rows[0]!, detailsUnavailable: true }])).toBe(true)
  })
  it('leaves none out of the SLA total, and a task without due time matches no deadline filter', () => {
    expect(slaOverview(rows)).toEqual({ total: 1, onTrack: 0, warning: 0, breached: 1 })
    expect(matchesDeadline('', 'week', NOW)).toBe(false)
    expect(matchesDeadline('', 'all', NOW)).toBe(true)
  })
})

describe('assignmentLabel', () => {
  const names = new Map([['u1', 'Ana']])
  it('covers each case', () => {
    expect(assignmentLabel({ assigneeMode: 'single', assigneeCount: 0 }, [], names)).toEqual({ kind: 'unassigned' })
    expect(assignmentLabel({ assigneeMode: 'single', assigneeCount: 1 }, [assignment()], names)).toEqual({ kind: 'single', name: 'Ana' })
    expect(assignmentLabel({ assigneeMode: 'single', assigneeCount: 1 }, [assignment({ userId: 'zz' })], names)).toEqual({ kind: 'single', name: null })
    expect(assignmentLabel({ assigneeMode: 'single', assigneeCount: 1 }, [], names)).toEqual({ kind: 'single', name: null })
    expect(assignmentLabel({ assigneeMode: 'all', assigneeCount: 2 }, [assignment({ isLead: true })], names)).toEqual({ kind: 'leading', name: 'Ana' })
    expect(assignmentLabel({ assigneeMode: 'all', assigneeCount: 2 }, [assignment(), assignment({ id: 'a2', isLead: true, isActive: false })], names)).toEqual({ kind: 'awaitingLead', count: 2 })
  })
})

describe('applyTaskEvent', () => {
  const base = { tasks: [task()], signals: NO_SLA_SIGNALS }
  it('adds a created open task once, ignores a closed or duplicate one', () => {
    const next = applyTaskEvent(base, { type: 'WorkflowTaskCreated', task: task({ id: 't2' }) }, 'me')
    expect(next.tasks.map((t) => t.id)).toEqual(['t1', 't2'])
    expect(applyTaskEvent(base, { type: 'WorkflowTaskCreated', task: task() }, 'me')).toBe(base)
    expect(applyTaskEvent(base, { type: 'WorkflowTaskCreated', task: task({ id: 't9', status: 'COMPLETED' }) }, 'me')).toBe(base)
  })
  it.each(['WorkflowTaskCompleted', 'WorkflowTaskDeferred', 'WorkflowTaskSuperseded', 'WorkflowTaskFailed'] as const)('%s removes the row', (type) => {
    expect(applyTaskEvent(base, { type, taskId: 't1' }, 'me').tasks).toEqual([])
    expect(applyTaskEvent(base, { type, taskId: 'other' }, 'me')).toBe(base)
  })
  it('moves a reassigned task away unless it came to me', () => {
    expect(applyTaskEvent(base, { type: 'WorkflowTaskReassigned', taskId: 't1', newUserId: 'you' }, 'me').tasks).toEqual([])
    expect(applyTaskEvent(base, { type: 'WorkflowTaskReassigned', taskId: 't1', newUserId: 'me' }, 'me')).toBe(base)
    expect(applyTaskEvent(base, { type: 'WorkflowTaskReassigned', taskId: 'zz', newUserId: 'you' }, 'me')).toBe(base)
  })
  it('records SLA signals once and leaves a claim to the next read', () => {
    const w = applyTaskEvent(base, { type: 'WorkflowTaskSlaWarning', taskId: 't1' }, 'me')
    expect(w.signals.warned.has('t1')).toBe(true)
    expect(applyTaskEvent(w, { type: 'WorkflowTaskSlaWarning', taskId: 't1' }, 'me')).toBe(w)
    const b = applyTaskEvent(base, { type: 'WorkflowTaskSlaBreached', taskId: 't1' }, 'me')
    expect(b.signals.breached.has('t1')).toBe(true)
    expect(applyTaskEvent(b, { type: 'WorkflowTaskSlaBreached', taskId: 't1' }, 'me')).toBe(b)
    expect(applyTaskEvent(base, { type: 'WorkflowTaskClaimed', taskId: 't1', claimedByUserId: 'u' }, 'me')).toBe(base)
    expect(applyTaskEvent(base, { type: 'Nope' } as never, 'me')).toBe(base)
  })
  it('knows which statuses are open', () => {
    expect(isOpenTask({ status: 'IN_PROGRESS' })).toBe(true)
    expect(isOpenTask({ status: 'DEFERRED' })).toBe(false)
  })
})

describe('filters and sorting on Execution tickets', () => {
  const mk = (id: string, over: Record<string, unknown> = {}) =>
    ({ ...toTicket(task({ id }), { node: { nodeKey: 'n', name: 'x', stageType: 'review', roleLevel: 'Reviewer' }, departmentName: 'Legal' }, NOW), ...over }) as ReturnType<typeof toTicket>
  const all = { status: 'all', role: 'all', department: 'all', deadline: 'all', tender: 'all' }

  it('judges the deadline by the local day of the due time, and a task without one matches none', () => {
    const now = new Date(2026, 11, 1, 12)
    const due = (days: number) => new Date(2026, 11, 1 + days, 15).toISOString()
    const rows = [mk('late', { dueAt: due(-1) }), mk('soon', { dueAt: due(3) }), mk('far', { dueAt: due(20) }), mk('none')]
    expect(applyFilters(rows, { ...all, deadline: 'overdue' }, now).map((t) => t.id)).toEqual(['late'])
    expect(applyFilters(rows, { ...all, deadline: 'week' }, now).map((t) => t.id)).toEqual(['soon'])
    expect(applyFilters(rows, { ...all, deadline: 'all' }, now)).toHaveLength(4)
    expect(dueDayOf({ dueAt: null, dueDate: '2026-12-05' })).toBe('2026-12-05')
  })

  it('filters status by stage type as well as by status', () => {
    const approve = mk('b', { stageType: 'approve' })
    const rows = [mk('a'), approve, mk('c', { stageType: 'prep' })]
    expect(applyFilters(rows, { ...all, status: 'review' }, NOW).map((t) => t.id)).toEqual(['a'])
    expect(applyFilters(rows, { ...all, status: 'approval' }, NOW).map((t) => t.id)).toEqual(['b'])
    expect(applyFilters(rows, { ...all, status: 'open' }, NOW)).toHaveLength(3)
  })

  it('sorts my tickets by due time, and lists no empty department', () => {
    const a = mk('a', { slaState: 'on_track', dueAt: '2026-12-09T00:00:00Z' })
    const b = mk('b', { slaState: 'on_track', dueAt: '2026-12-03T00:00:00Z' })
    expect(ticketsInView([a, b], 'my-tickets', false).map((t) => t.id)).toEqual(['b', 'a'])
    expect(departmentsOf([mk('a'), mk('b', { department: '' })])).toEqual(['Legal'])
  })
})

describe('historyKindOf', () => {
  it.each([
    [{ reason: 'compiled plan default', assignedBy: null }, 'workflow'],
    [{ reason: null, assignedBy: null }, 'workflow'],
    [{ reason: 'admin reassignment', assignedBy: 'a' }, 'reassigned'],
    [{ reason: 'delegation:d1', assignedBy: 'a' }, 'delegation'],
    [{ reason: 'delegation_ended', assignedBy: null }, 'returned'],
    [{ reason: 'automation', assignedBy: null }, 'automation'],
    [{ reason: 'something new', assignedBy: 'a' }, 'other'],
    [{ reason: null, assignedBy: 'a' }, 'other'],
  ] as const)('%j is %s', (a, kind) => {
    expect(historyKindOf(a)).toBe(kind)
  })
})

describe('taskActionsFor', () => {
  const mine = assignment({ userId: 'me' })
  it('offers Claim on an open "all" task I hold when nobody leads, and no action to act yet', () => {
    expect(taskActionsFor({ status: 'READY', assigneeMode: 'all' }, [mine], 'me')).toMatchObject({ claim: true, canAct: false, mine })
  })
  it('lets the lead act, and not claim', () => {
    const lead = assignment({ userId: 'me', isLead: true })
    expect(taskActionsFor({ status: 'IN_PROGRESS', assigneeMode: 'all' }, [lead], 'me')).toMatchObject({ claim: false, canAct: true, lead })
  })
  it('lets the only assignee of a single task act, without a claim', () => {
    expect(taskActionsFor({ status: 'READY', assigneeMode: 'single' }, [mine], 'me')).toMatchObject({ claim: false, canAct: true })
  })
  it('offers nothing when someone else leads, I hold nothing, the user is unknown, my assignment is vacated, or the task is closed', () => {
    const other = assignment({ userId: 'you', isLead: true })
    expect(taskActionsFor({ status: 'READY', assigneeMode: 'all' }, [mine, other], 'me')).toMatchObject({ claim: false, canAct: false })
    expect(taskActionsFor({ status: 'READY', assigneeMode: 'single' }, [other], 'me')).toMatchObject({ claim: false, canAct: false, mine: undefined })
    expect(taskActionsFor({ status: 'READY', assigneeMode: 'single' }, [mine], undefined).canAct).toBe(false)
    expect(taskActionsFor({ status: 'READY', assigneeMode: 'single' }, [{ ...mine, isActive: false }], 'me').canAct).toBe(false)
    expect(taskActionsFor({ status: 'DEFERRED', assigneeMode: 'single' }, [mine], 'me')).toMatchObject({ claim: false, canAct: false })
  })
})

describe('applyEventToTickets', () => {
  const NOW2 = new Date('2026-12-01T12:00:00Z')
  const row = (id: string, dueAt: string | null = null) => toTicket(task({ id, dueAt }), {}, NOW2)
  const state = (...rows: ReturnType<typeof row>[]) => ({ tickets: rows, signals: NO_SLA_SIGNALS })

  it('removes a row whose task closed, moved to someone else, or failed', () => {
    for (const type of ['WorkflowTaskCompleted', 'WorkflowTaskDeferred', 'WorkflowTaskSuperseded', 'WorkflowTaskFailed'] as const) {
      const r = applyEventToTickets(state(row('a'), row('b')), { type, taskId: 'a' }, 'me', NOW2)
      expect(r.tickets.map((t) => t.id)).toEqual(['b'])
      expect(r.reload).toBe(false)
    }
    expect(applyEventToTickets(state(row('a')), { type: 'WorkflowTaskReassigned', taskId: 'a', newUserId: 'you' }, 'me', NOW2).tickets).toEqual([])
  })

  it('asks for a reload when a task is created or reassigned to me, because that row needs the join', () => {
    const created = applyEventToTickets(state(row('a')), { type: 'WorkflowTaskCreated', task: task('n') }, 'me', NOW2)
    expect(created.reload).toBe(true)
    const toMe = applyEventToTickets(state(row('a')), { type: 'WorkflowTaskReassigned', taskId: 'z', newUserId: 'me' }, 'me', NOW2)
    expect(toMe.reload).toBe(true)
    expect(toMe.tickets.map((t) => t.id)).toEqual(['a'])
  })

  it('moves the SLA chip on a warning or a breach, only for tickets with a due time, and keeps the same rows otherwise', () => {
    const due = '2026-12-02T00:00:00Z'
    const s = state(row('a', due), row('b'))
    const warned = applyEventToTickets(s, { type: 'WorkflowTaskSlaWarning', taskId: 'a' }, 'me', NOW2)
    expect(warned.tickets.map((t) => t.slaState)).toEqual(['warning', 'none'])
    const breached = applyEventToTickets({ tickets: warned.tickets, signals: warned.signals }, { type: 'WorkflowTaskSlaBreached', taskId: 'a' }, 'me', NOW2)
    expect(breached.tickets[0]!.slaState).toBe('breached')
    expect(applyEventToTickets(s, { type: 'WorkflowTaskClaimed', taskId: 'a', claimedByUserId: 'x' }, 'me', NOW2).tickets).toBe(s.tickets)
    expect(applyEventToTickets(s, { type: 'WorkflowTaskCompleted', taskId: 'nobody' }, 'me', NOW2).tickets).toBe(s.tickets)
  })
})
