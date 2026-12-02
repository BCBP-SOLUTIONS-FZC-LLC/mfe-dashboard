import { formatDate } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { useHasPermission, useReadOnly, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { useRef, useState } from 'react'
import type { WorkflowFailure } from '../../../application/ports/problems'
import { REASON_MAX } from '../../../application/use-cases/TaskActionUseCases'
import type { TaskDetailView } from '../../../application/use-cases/GetTaskDetailUseCase'
import type { AssignmentRecord } from '../../../domain/entities/task'
import { historyKindOf, taskActionsFor } from '../../../domain/rules/tasks'
import { APP_ID } from '../../../shared/constants/app'
import { useDismiss } from '../../../shared/hooks/useDismiss'
import { useFocusTrap } from '../../../shared/hooks/useFocusTrap'
import { IconClose } from '../../components/DashboardIcons'
import { useDependencies } from '../../dependencies'
import { useTaskActions } from '../../features/tasks/useTaskActions'
import { useTaskDetail } from '../../features/tasks/useTaskDetail'
import { dashBorderClass } from '../../theme/themeMode'
import { btnOutline, btnPrimary, drawerPanel, drawerScrim, input } from '../../theme/styles'

type T = ReturnType<typeof useT>

const when = (instant: string) => formatDate(instant, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

/** The task status as a person reads it; a code this build does not know is shown as sent. */
function statusLabel(t: T, status: string): string {
  switch (status) {
    case 'READY':
    case 'IN_PROGRESS':
      return t('task.status.open')
    case 'DEFERRED':
      return t('task.status.deferred')
    case 'COMPLETED':
      return t('task.status.completed')
    case 'SUPERSEDED':
      return t('task.status.superseded')
    case 'FAILED':
      return t('task.status.failed')
    default:
      return status
  }
}

function stageLabel(t: T, stageType: string): string {
  return stageType === 'review' ? t('task.stage.review') : stageType === 'approve' ? t('task.stage.approve') : stageType
}

function failureMessage(t: T, kind: WorkflowFailure, leaderName: string | undefined): string {
  switch (kind) {
    case 'no_access':
      return t('task.error.no_access')
    case 'not_assignee':
      return t('task.error.not_assignee')
    case 'conflict':
      return t('task.error.conflict')
    case 'already_claimed':
      return leaderName ? t('task.error.already_claimed', { name: leaderName }) : t('task.error.already_claimedUnknown')
    case 'instance_stopped':
      return t('task.error.instance_stopped')
    case 'idempotency':
      return t('task.error.idempotency')
    case 'ineligible':
      return t('task.error.ineligible')
    case 'no_op':
      return t('task.error.no_op')
    case 'unavailable':
      return t('task.error.unavailable')
    default:
      return t('task.error.other')
  }
}

function historyText(t: T, a: AssignmentRecord, name: (id: string | null) => string | undefined): string {
  switch (historyKindOf(a)) {
    case 'workflow':
      return t('task.history.workflow')
    case 'reassigned':
      return t('task.history.reassigned', { name: name(a.assignedBy) ?? t('task.unknownUser') })
    case 'delegation': {
      const who = name(a.assignedBy)
      return who ? t('task.history.delegation', { name: who }) : t('task.history.delegationUnknown')
    }
    case 'returned':
      return t('task.history.returned')
    case 'automation':
      return t('task.history.automation')
    default:
      return t('task.history.other')
  }
}

/**
 * The task detail drawer (B2, LLD §7.10): header, people and history, "Open in tender", Claim and Send
 * back. A modal dialog: focus is trapped, Escape and a press outside close it, and a status line says
 * "Submitting…" while an action is in flight. `onChanged` tells the page the queue is out of date.
 */
export function TaskDrawer({ taskId, onClose, onChanged }: { taskId: string; onClose: () => void; onChanged: () => void }) {
  const t = useT(APP_ID)
  const ref = useRef<HTMLElement>(null)
  useFocusTrap(true, ref)
  useDismiss(true, onClose, { panelRef: ref, trigger: `[data-task-trigger="${taskId}"]` })
  const { problems, currentUserId, useOpenTender } = useDependencies()
  const openTender = useOpenTender()
  const mayActPermission = useHasPermission('act', 'tasks')
  const readOnly = useReadOnly()
  const mayAct = mayActPermission && !readOnly
  const detail = useTaskDetail(taskId)
  const actions = useTaskActions(taskId, { onChanged, onRemoved: onClose })
  const [reasoning, setReasoning] = useState(false)
  const [reason, setReason] = useState('')

  const view: TaskDetailView | undefined = detail.data
  const name = (id: string | null) => (id ? view?.names.get(id) : undefined)
  // A mutation stays pending until its re-read of the task has finished, so "Submitting…" covers it.
  const submitting = actions.pending !== null
  const loadKind = detail.error ? problems.failureOf(detail.error) : undefined
  const loadTrace = detail.error ? problems.traceIdOf(detail.error) : undefined

  const task = view?.task
  const mine = task ? taskActionsFor(task, task.assignments, currentUserId()) : undefined
  const leaderName = mine?.lead ? (name(mine.lead.userId) ?? t('task.unknownUser')) : undefined
  const showClaim = mayAct && mine?.claim === true
  const showSendBack = mayAct && mine?.canAct === true && !actions.sendBackHidden
  const open = view?.ticket.taskStatus === 'READY' || view?.ticket.taskStatus === 'IN_PROGRESS'

  return (
    <>
      <div data-testid="task-backdrop" aria-hidden="true" className={drawerScrim} />
      <aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-drawer-title"
        className={`${drawerPanel} max-w-md`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-aura-border px-5 py-4">
          <div className="min-w-0">
            <h2 id="task-drawer-title" className="text-lg font-semibold text-aura-text">
              {view?.ticket.stepName || t('task.drawer.label')}
            </h2>
            {view ? (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-aura-muted">
                {[view.ticket.stageType ? stageLabel(t, view.ticket.stageType) : '', view.ticket.department, view.ticket.roleLevel].filter(Boolean).join(' · ')}
              </p>
            ) : null}
          </div>
          <button type="button" onClick={onClose} aria-label={t('task.close')} className="-me-1 rounded-md p-1.5 text-gray-500 hover:bg-gray-100 dark:text-aura-muted dark:hover:bg-aura-hover">
            <IconClose className="h-5 w-5" />
          </button>
        </div>

        {/* Always on the page, so a change of text is announced. */}
        <p role="status" className="sr-only">
          {detail.isPending ? t('task.loading') : submitting ? t('task.submitting') : ''}
        </p>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {detail.isPending ? (
            <div aria-hidden className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded-lg bg-aura-border/60" />
              ))}
            </div>
          ) : null}

          {detail.isError ? (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-500/45 dark:bg-transparent dark:text-red-300">
              <p>{loadKind === 'no_access' ? t('task.error.no_access') : t('task.loadFailed')}</p>
              {loadKind !== 'no_access' ? (
                <button type="button" onClick={() => void detail.refetch()} className="mt-1 cursor-pointer font-semibold underline">
                  {t('dashboard.retry')}
                </button>
              ) : null}
              {loadTrace ? <p className="mt-1 text-[0.65rem]">{t('task.error.support', { trace: loadTrace })}</p> : null}
            </div>
          ) : null}

          {view && task ? (
            <>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
                <Field label={t('task.field.stage')} value={view.ticket.stage} />
                <Field label={t('task.field.tender')} value={view.ticket.tenderTitle || t('ticket.detailsUnavailable')} />
                <Field label={t('ticket.dueDate')} value={view.ticket.dueAt ? when(view.ticket.dueAt) : '—'} />
                <Field label={t('ticket.slaState')} value={t(`sla.${view.ticket.slaState}`)} />
                <Field label={t('task.field.status')} value={statusLabel(t, task.status)} />
              </dl>
              {view.ticket.detailsUnavailable ? <p className="text-xs font-medium text-red-600 dark:text-red-300">{t('ticket.rowDetailsUnavailable')}</p> : null}

              {openTender && view.subjectId ? (
                <button type="button" onClick={() => openTender(view.subjectId!)} className={`${btnPrimary} w-full`}>
                  {t('task.openInTender')}
                </button>
              ) : null}

              <section aria-labelledby="task-people">
                <h3 id="task-people" className="mb-2 text-sm font-semibold text-aura-text">{t('task.people')}</h3>
                <ul className="space-y-1 text-sm">
                  {task.assignments.filter((a) => a.isActive).map((a) => (
                    <li key={a.id} className="flex items-center gap-2 text-aura-text">
                      <span>{name(a.userId) ?? t('task.unknownUser')}</span>
                      {a.isLead ? <span className="rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[0.65rem] font-semibold text-sky-800 dark:border-sky-400/45 dark:bg-transparent dark:text-sky-300">{t('task.leadBadge')}</span> : null}
                    </li>
                  ))}
                  {task.assignments.every((a) => !a.isActive) ? <li className="text-xs text-aura-muted">{t('task.noAssignee')}</li> : null}
                </ul>
                {task.assigneeMode === 'all' && !mine?.lead ? <p className="mt-1 text-xs text-aura-muted">{t('task.awaitingLead')}</p> : null}
              </section>

              <section aria-labelledby="task-history">
                <h3 id="task-history" className="mb-2 text-sm font-semibold text-aura-text">{t('task.history')}</h3>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-aura-text">
                  {task.assignments.map((a) => (
                    <li key={a.id} className={`rounded-lg border px-3 py-2 ${dashBorderClass}`}>
                      <p className="font-medium">{name(a.userId) ?? t('task.unknownUser')} — {historyText(t, a, name)}</p>
                      <p className="text-aura-muted">
                        {[t('task.time.assigned', { date: when(a.assignedAt) }), a.claimedAt ? t('task.time.claimed', { date: when(a.claimedAt) }) : '', a.completedAt ? t('task.time.completed', { date: when(a.completedAt) }) : '', a.vacatedAt ? t('task.time.removed', { date: when(a.vacatedAt) }) : ''].filter(Boolean).join(' · ')}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          ) : null}

          {actions.failure ? (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-500/45 dark:bg-transparent dark:text-red-300">
              <p>{failureMessage(t, actions.failure.kind, leaderName)}</p>
              {actions.failure.traceId ? <p className="mt-1 text-[0.65rem]">{t('task.error.support', { trace: actions.failure.traceId })}</p> : null}
            </div>
          ) : null}
        </div>

        {view && task && open && (showClaim || showSendBack) ? (
          <div className="shrink-0 space-y-3 border-t border-aura-border px-5 py-4">
            {reasoning ? (
              <label className="block text-xs">
                <span className="mb-1 block font-medium text-aura-text">{t('task.sendBack.reason')}</span>
                <textarea value={reason} maxLength={REASON_MAX} onChange={(e) => setReason(e.target.value)} className={input} rows={3} />
              </label>
            ) : null}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {reasoning ? (
                <>
                  <button type="button" disabled={submitting} onClick={() => setReasoning(false)} className={btnOutline}>
                    {t('task.sendBack.cancel')}
                  </button>
                  <button type="button" disabled={submitting} onClick={() => actions.sendBack(task.recordVersion, reason)} className={btnPrimary}>
                    {t('task.sendBack.confirm')}
                  </button>
                </>
              ) : (
                <>
                  {showSendBack ? (
                    <button type="button" disabled={submitting} onClick={() => { actions.clearFailure(); setReasoning(true) }} className={btnOutline}>
                      {t('task.sendBack')}
                    </button>
                  ) : null}
                  {showClaim ? (
                    <button type="button" disabled={submitting} onClick={() => actions.claim(task.recordVersion)} className={btnPrimary}>
                      {t('task.claim')}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        ) : null}
      </aside>
    </>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[0.65rem] text-slate-500 dark:text-aura-muted">{label}</dt>
      <dd className="font-medium text-slate-800 dark:text-aura-text">{value || '—'}</dd>
    </div>
  )
}
