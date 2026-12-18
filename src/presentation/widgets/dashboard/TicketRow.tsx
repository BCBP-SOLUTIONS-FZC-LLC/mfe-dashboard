import { formatDate, formatNumber } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'
import {
  IconBuilding,
  IconCalendar,
  IconChat,
  IconChevronRight,
  IconEvidence,
  IconLock,
  IconUser,
  TicketTypeIcon,
} from '../../components/DashboardIcons'
import type { EvidenceTier, TicketItem } from '../../../domain/entities/ticket'
import { normalizeEvidenceTier } from '../../../domain/rules/evidence'
import { card } from '../../theme/styles'

const slaDot = {
  on_track: 'bg-emerald-500',
  warning: 'bg-amber-400',
  breached: 'bg-red-500',
  none: '',
} as const

/** A due date is a calendar day (`YYYY-MM-DD`): the SDK formats it as that day in every time zone. */
function formatDue(day: string) {
  return formatDate(day, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** A pulsing bar where a joined field is still loading. Decorative: the page's status line says what is happening. */
function Skeleton({ className = 'w-20' }: { className?: string }) {
  return <span aria-hidden className={`inline-block h-3 animate-pulse rounded bg-aura-border/70 align-middle ${className}`} />
}

/** A due time is an instant (Execution): shown in the user's locale and time zone, with the time. */
function formatDueAt(instant: string) {
  return formatDate(instant, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/**
 * One ticket. `joining`: the details that come from other services (stage, step, department, role,
 * tender) are still loading and show skeleton text. A ticket whose join failed stays and says so.
 */
export function TicketRow({ ticket, joining = false, onOpen }: { ticket: TicketItem; joining?: boolean; onOpen?: () => void }) {
  const t = useT(APP_ID)
  const tenderMissing = !ticket.tenderTitle
  return (
    // Laid out by the card's own width (a container query), not the viewport's: the list shares the
    // row with the right panel, so at 1280px a viewport breakpoint squeezed the title column to zero. The row
    // layout starts at 72rem of the card (the base size is 14px, as in web-shell): below it the card stacks.
    <article className={`@container ${card} px-4 py-4 transition-shadow hover:shadow-md`}>
      <div className="flex flex-col gap-3 @6xl:flex-row @6xl:items-center">
      <div className="flex min-w-0 flex-1 gap-3">
        <TicketTypeIcon />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-aura-text">
            {onOpen ? (
              <button type="button" onClick={onOpen} data-task-trigger={ticket.id} className="max-w-full cursor-pointer truncate text-start hover:underline">
                {joining && tenderMissing ? <Skeleton className="w-48" /> : tenderMissing ? t('ticket.detailsUnavailable') : ticket.tenderTitle}
              </button>
            ) : joining && tenderMissing ? (
              <Skeleton className="w-48" />
            ) : tenderMissing ? (
              t('ticket.detailsUnavailable')
            ) : (
              ticket.tenderTitle
            )}
          </h3>
          {ticket.client ? <p className="text-xs text-slate-500 dark:text-aura-muted">{t('ticket.client', { client: ticket.client })}</p> : null}
          {ticket.stepName ? <p className="text-xs font-medium text-slate-700 dark:text-aura-text">{ticket.stepName}</p> : joining ? <Skeleton className="mt-1 w-32" /> : null}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ticket.stage ? <Pill label={t('ticket.stage', { stage: ticket.stage })} /> : joining ? <Skeleton className="w-16" /> : null}
            {ticket.deliverable ? <Pill label={t('ticket.deliverable', { deliverable: ticket.deliverable })} /> : null}
            {ticket.section ? <Pill label={t('ticket.section', { section: ticket.section })} /> : null}
          </div>
          {ticket.tenderDetailsUnavailable ? (
            <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-300">{t('ticket.detailsUnavailable')}</p>
          ) : null}
          {ticket.detailsUnavailable && !joining ? (
            <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-300">{t('ticket.rowDetailsUnavailable')}</p>
          ) : null}
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-600 dark:text-aura-text @lg:grid-cols-4">
        <Meta icon="building" label={t('ticket.department')} value={ticket.department} joining={joining} fallback={t('ticket.departmentFallback')} />
        <Meta icon="user" label={t('ticket.roleLevel')} value={ticket.roleLevel} joining={joining} fallback="—" />
        <div>
          <p className="text-[0.65rem] text-slate-500 dark:text-aura-muted">{t('ticket.dueDate')}</p>
          <p className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-aura-text">
            <IconCalendar className="h-4 w-4 text-slate-400 dark:text-aura-muted" />
            {ticket.dueAt ? formatDueAt(ticket.dueAt) : ticket.dueDate ? formatDue(ticket.dueDate) : '—'}
          </p>
        </div>
        <div>
          <p className="text-[0.65rem] text-slate-500 dark:text-aura-muted">{t('ticket.slaState')}</p>
          <p className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-aura-text">
            {ticket.slaState === 'none' ? null : <span className={`h-2 w-2 rounded-full ${slaDot[ticket.slaState]}`} />}
            {t(`sla.${ticket.slaState}`)}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {normalizeEvidenceTier(ticket.evidenceTier) ? <EvidenceBadge tier={ticket.evidenceTier} /> : null}
        {ticket.restricted ? (
          <Badge tone="red" icon="lock">
            {t('ticket.restricted')}
          </Badge>
        ) : null}
        {ticket.delegatedFrom ? (
          <Badge tone="sky">{t('ticket.delegatedFrom', { name: ticket.delegatedFrom })}</Badge>
        ) : null}
        {ticket.unreadComments > 0 ? (
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <IconChat className="h-4 w-4" />
            {formatNumber(ticket.unreadComments)}
          </span>
        ) : null}
        <IconChevronRight className="h-5 w-5 text-slate-300" aria-hidden />
      </div>
      </div>
    </article>
  )
}

const evidenceTone: Record<EvidenceTier, string> = {
  SUPPORTED: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/45 dark:bg-transparent dark:text-emerald-300',
  PARTIAL: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/45 dark:bg-transparent dark:text-amber-300',
  INSUFFICIENT: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/45 dark:bg-transparent dark:text-red-300',
  // Outline only: "not graded" is never green or neutral-positive (LLM-UX-2).
  NOT_COMPUTED: 'border-slate-300 bg-transparent text-slate-600 dark:border-slate-500 dark:text-slate-300',
}

/** The evidence tier, always with a text label. A value outside the closed set reads "Not graded", never as passing. */
function EvidenceBadge({ tier }: { tier: unknown }) {
  const t = useT(APP_ID)
  const known = normalizeEvidenceTier(tier) ?? 'NOT_COMPUTED'
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[0.65rem] font-semibold ${evidenceTone[known]}`}>
      <IconEvidence />
      {t(`ticket.evidence.${known}`)}
    </span>
  )
}

function Pill({ label }: { label: string }) {
  return (
    <span className="rounded-md border border-blue-100 bg-blue-50 px-2 py-0.5 text-[0.65rem] font-medium text-blue-800 dark:border-aura-border dark:bg-transparent dark:text-aura-muted">
      {label}
    </span>
  )
}

function Meta({
  label,
  value,
  icon,
  joining = false,
  fallback = '—',
}: {
  label: string
  value: string
  icon: 'building' | 'user'
  joining?: boolean
  fallback?: string
}) {
  const Icon = icon === 'building' ? IconBuilding : IconUser
  return (
    <div>
      <p className="text-[0.65rem] text-slate-500 dark:text-aura-muted">{label}</p>
      <p className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-aura-text">
        <Icon className="h-4 w-4 shrink-0 text-slate-400 dark:text-aura-muted" />
        {value || (joining ? <Skeleton /> : fallback)}
      </p>
    </div>
  )
}

function Badge({
  children,
  tone,
  icon,
}: {
  children: string
  tone: 'red' | 'sky'
  icon?: 'lock'
}) {
  const styles = {
    red: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/45 dark:bg-transparent dark:text-red-300',
    sky: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-400/45 dark:bg-transparent dark:text-sky-300',
  }[tone]

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[0.65rem] font-semibold ${styles}`}
    >
      {icon === 'lock' ? <IconLock /> : null}
      {children}
    </span>
  )
}
