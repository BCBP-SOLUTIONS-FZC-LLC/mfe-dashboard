import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { formatNumber, problemMessage } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { isProblemError } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'
import { useHasPermission, useStepUp, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../shared/constants/app'
import {
  IconChevronDown,
  IconChevronRight,
  IconClock,
  IconEmptyDoc,
  IconLoading,
  IconAlertTriangle,
  IconClose,
  IconFilter,
  IconRefresh,
  KpiViewIcon,
} from '../components/DashboardIcons'
import { SearchField } from '../components/SearchField'
import { DashboardRightPanel } from '../widgets/dashboard/DashboardRightPanel'
import { TaskDrawer } from '../widgets/dashboard/TaskDrawer'
import { TicketRow } from '../widgets/dashboard/TicketRow'
import { useDashboardData } from '../features/tickets/useDashboardData'
import { useDismiss } from '../../shared/hooks/useDismiss'
import { useFocusTrap } from '../../shared/hooks/useFocusTrap'
import { useNow } from '../../shared/hooks/useNow'
import { searchTickets } from '../../domain/rules/filters'
import { useDependencies } from '../dependencies'
import { useDashboardSummary } from '../features/summary/useDashboardSummary'
import type { DashboardFilters, DashboardView } from '../../domain/entities/ticket'
import { dashSurfaceClass } from '../theme/themeMode'
import { btnFilter, btnOutline, btnPrimary, card, drawerPanel, drawerScrim, input, pageSubtitle, pageTitle } from '../theme/styles'

// Labels and subtitles: `views.<id>.label` and `views.<id>.subtitle` in the dashboard catalog.
const VIEWS: { id: DashboardView; adminOnly?: boolean }[] = [
  { id: 'my-tickets' },
  { id: 'awaiting-review' },
  { id: 'awaiting-approval' },
  { id: 'delegated' },
  { id: 'all-tenders', adminOnly: true },
]


const KPI_CARD_STYLE: Record<DashboardView, { surface: string; active: string }> = {
  'my-tickets': {
    surface: 'border-aura-primary/35 bg-aura-primary-soft',
    active: 'ring-2 ring-aura-primary/40 border-aura-primary/55',
  },
  'awaiting-review': {
    surface: 'border-aura-secondary/35 bg-aura-secondary-soft',
    active: 'ring-2 ring-aura-secondary/40 border-aura-secondary/55',
  },
  'awaiting-approval': {
    surface: 'border-aura-tertiary/35 bg-aura-tertiary-soft',
    active: 'ring-2 ring-aura-tertiary/40 border-aura-tertiary/55',
  },
  delegated: {
    surface: 'border-aura-accent-coral/40 bg-aura-accent-coral-soft',
    active: 'ring-2 ring-aura-accent-coral/45 border-aura-accent-coral/60',
  },
  'all-tenders': {
    surface: 'border-aura-accent-amber/40 bg-aura-accent-amber-soft',
    active: 'ring-2 ring-aura-accent-amber/45 border-aura-accent-amber/60',
  },
}

const defaultFilters: DashboardFilters = {
  status: 'all',
  role: 'all',
  department: 'all',
  deadline: 'all',
  tender: 'all',
}

function countActiveFilters(filters: DashboardFilters): number {
  let count = 0
  if (filters.status !== 'all') count += 1
  if (filters.role !== 'all') count += 1
  if (filters.department !== 'all') count += 1
  if (filters.deadline !== 'all') count += 1
  if (filters.tender !== 'all') count += 1
  return count
}

function lastUpdatedLabel(t: (key: string, vars?: Record<string, number>) => string, cachedAt: number | null, now: number) {
  if (!cachedAt) {
    return t('lastUpdated.pending')
  }
  return t('lastUpdated.ago', { mins: Math.max(1, Math.floor((now - cachedAt) / 60000)) })
}

export default function DashboardPage() {
  // The shell's header has no search: the page owns it.
  const [search, setSearch] = useState('')
  const [view, setView] = useState<DashboardView>('my-tickets')
  // `?task=<id>` opens the task drawer (B2); notification links and rows use it.
  const [params, setParams] = useSearchParams()
  const openTaskId = params.get('task')
  const [filters, setFilters] = useState<DashboardFilters>(defaultFilters)
  const [filtersDrawerOpen, setFiltersDrawerOpen] = useState(false)
  const filtersDrawerRef = useRef<HTMLDivElement>(null)
  useFocusTrap(filtersDrawerOpen, filtersDrawerRef)
  const t = useT(APP_ID)
  // "All Tenders In Flight" is for users who may read every tender (a UI hint; the API decides).
  const canSeeAllTenders = useHasPermission('read', 'tender')

  // Escape and a press outside close the drawer (useDismiss), and focus returns to the Filters button.
  useDismiss(filtersDrawerOpen, () => setFiltersDrawerOpen(false), { panelRef: filtersDrawerRef, trigger: '[data-filters-trigger]' })

  const activeFilterCount = countActiveFilters(filters)

  // KPI counts, SLA overview, filter options, notifications, delegation (loadDashboardSummary).
  const { data: summary, failed: summaryFailed, retry: retrySummary } = useDashboardSummary(canSeeAllTenders)
  const setTask = (id: string | null) =>
    setParams((p) => {
      const next = new URLSearchParams(p)
      if (id) next.set('task', id)
      else next.delete('task')
      return next
    })
  const { telemetry } = useDependencies()

  const visibleViews = useMemo(
    () => VIEWS.filter((v) => !v.adminOnly || canSeeAllTenders),
    [canSeeAllTenders],
  )

  const { loadState, tickets, cachedAt, refreshing, refresh, error, joining, hasMore } = useDashboardData({
    view,
    filters,
    canSeeAllTenders,
  })

  // "Last updated: N mins ago" keeps counting while the list is shown.
  const now = useNow(30_000, cachedAt !== null)

  const visibleTickets = useMemo(() => searchTickets(tickets, search), [tickets, search])

  // Approvals need a recent MFA login: the SDK compares the login time with the tenant's window
  // (SessionContext.mfaFreshnessSeconds) and redirects back here after re-authentication.
  const stepUp = useStepUp()
  const showMfaBanner = view === 'awaiting-approval' && stepUp.needed
  const showTenderError = tickets.some((t) => t.tenderDetailsUnavailable || t.detailsUnavailable)

  return (
    <>
          <div className="mb-6">
            <h1 className={pageTitle}>{t('dashboard.title')}</h1>
            <p className={pageSubtitle}>{t('dashboard.subtitle')}</p>
            <div className="mt-4 flex">
              <SearchField value={search} onChange={setSearch} label={t('search.tickets')} />
            </div>
          </div>

          {/* The KPI counts, filter options and right panel come from the summary: without it they
              would stay empty with no reason given. */}
          {summaryFailed ? (
            <div
              role="alert"
              className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-500/45 dark:bg-transparent dark:text-red-300"
            >
              <span>{t('dashboard.summaryFailed')}</span>
              <button
                type="button"
                onClick={retrySummary}
                className="cursor-pointer font-semibold text-red-800 underline dark:text-red-300"
              >
                {t('dashboard.retry')}
              </button>
            </div>
          ) : null}

          <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {visibleViews.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                aria-pressed={view === v.id}
                className={`cursor-pointer rounded-[18px] border p-4 text-start shadow-dash transition-all hover:shadow-md ${
                  KPI_CARD_STYLE[v.id].surface
                } ${view === v.id ? KPI_CARD_STYLE[v.id].active : ''}`}
              >
                <div className="flex items-start justify-between">
                  <KpiViewIcon view={v.id} />
                  <IconChevronRight className="h-5 w-5 text-aura-muted" />
                </div>
                <p className="mt-3 text-xs font-medium text-aura-muted dark:text-aura-text">{t(`views.${v.id}.label`)}</p>
                <p className="text-2xl font-bold text-aura-text">{summary ? (summary.hasMore ? t('kpi.countMore', { count: formatNumber(summary.viewCounts[v.id]) }) : formatNumber(summary.viewCounts[v.id])) : '—'}</p>
                <p className="mt-1 text-[0.65rem] text-aura-muted dark:text-aura-text">{t(`views.${v.id}.subtitle`)}</p>
              </button>
            ))}
          </div>

          <div
            className="mb-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex flex-wrap gap-2">
              {visibleViews.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setView(v.id)}
                  aria-pressed={view === v.id}
                  className={`cursor-pointer rounded-xl px-4 py-2.5 text-sm transition-colors ${
                    view === v.id
                      ? 'bg-aura-secondary font-semibold text-white shadow-sm'
                      : 'bg-aura-secondary-soft font-medium text-[color:var(--aura-secondary-on-soft)] hover:bg-aura-secondary/15'
                  }`}
                >
                  {t(`views.${v.id}.label`)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setFiltersDrawerOpen(true)}
              data-filters-trigger
              className={btnFilter}
              aria-expanded={filtersDrawerOpen}
            >
              <IconFilter className="h-4 w-4 text-current" />
              {t('filters.button')}
              {activeFilterCount > 0 ? (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-aura-secondary px-1 text-[0.65rem] font-bold text-white dark:border dark:border-aura-secondary/60 dark:bg-transparent dark:text-aura-secondary">
                  {formatNumber(activeFilterCount)}
                </span>
              ) : null}
            </button>
          </div>

          {filtersDrawerOpen ? (
            <>
              {/* A press here is outside the drawer, which useDismiss closes. Not a button: the focus
                  trap keeps keyboard focus in the drawer, which has its own close button and Escape. */}
              <div data-testid="filters-backdrop" aria-hidden="true" className={drawerScrim} />
              <div
                ref={filtersDrawerRef}
                className={`${drawerPanel} max-w-xs`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="dashboard-filters-title"
              >
                <div className="flex shrink-0 items-center justify-between border-b border-aura-border px-5 py-4">
                  <h2
                    id="dashboard-filters-title"
                    className="text-lg font-semibold text-aura-text"
                  >
                    {t('filters.title')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setFiltersDrawerOpen(false)}
                    className="-me-1 rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-aura-muted dark:hover:bg-aura-hover"
                    aria-label={t('filters.closePanel')}
                  >
                    <IconClose className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                  <FilterSelect
                    label={t('filters.status')}
                    value={filters.status}
                    onChange={(status) => setFilters((f) => ({ ...f, status }))}
                    options={[
                      ['all', t('filters.status.all')],
                      ['open', t('filters.status.open')],
                      ['review', t('filters.status.review')],
                      ['approval', t('filters.status.approval')],
                    ]}
                    stacked
                  />
                  <FilterSelect
                    label={t('filters.role')}
                    value={filters.role}
                    onChange={(role) => setFilters((f) => ({ ...f, role }))}
                    options={[
                      ['all', t('filters.role.all')],
                      ...(summary?.filterOptions.roleLevels ?? []).map((r): [string, string] => [r, r]),
                    ]}
                    stacked
                  />
                  <FilterSelect
                    label={t('filters.department')}
                    value={filters.department}
                    onChange={(department) => setFilters((f) => ({ ...f, department }))}
                    options={[
                      ['all', t('filters.department.all')],
                      ...(summary?.filterOptions.departments ?? []).map((d): [string, string] => [d, d]),
                    ]}
                    stacked
                  />
                  <FilterSelect
                    label={t('filters.deadline')}
                    value={filters.deadline}
                    onChange={(deadline) => setFilters((f) => ({ ...f, deadline }))}
                    options={[
                      ['all', t('filters.deadline.all')],
                      ['week', t('filters.deadline.week')],
                      ['overdue', t('filters.deadline.overdue')],
                    ]}
                    stacked
                  />
                  <FilterSelect
                    label={t('filters.tender')}
                    value={filters.tender}
                    onChange={(tender) => setFilters((f) => ({ ...f, tender }))}
                    options={[
                      ['all', t('filters.tender.all')],
                      ...(summary?.filterOptions.tenders ?? []).map(([k, label]): [string, string] => [k, label]),
                    ]}
                    stacked
                  />
                </div>
                <div className="flex shrink-0 items-center justify-between gap-3 border-t border-aura-border px-5 py-4">
                  <button
                    type="button"
                    onClick={() => setFilters(defaultFilters)}
                    className={btnOutline}
                  >
                    {t('filters.clear')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltersDrawerOpen(false)}
                    className={btnPrimary}
                  >
                    {t('filters.apply')}
                    <IconChevronRight className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </div>
            </>
          ) : null}

          {showMfaBanner ? (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950">
              <span>{t('dashboard.mfaBanner')}</span>
              <button
                type="button"
                onClick={() => {
                  telemetry.stepUpRequested()
                  void stepUp.reauthenticate()
                }}
                className="cursor-pointer font-semibold underline"
              >
                {t('dashboard.reauthenticate')}
              </button>
            </div>
          ) : null}

          {openTaskId ? (
            <TaskDrawer
              key={openTaskId}
              taskId={openTaskId}
              onClose={() => setTask(null)}
              // A claim, a send back or a lost assignment changes the queue and its counts.
              onChanged={() => {
                refresh()
                retrySummary()
              }}
            />
          ) : null}

          <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-aura-text">
                  {hasMore
                    ? t('dashboard.listHeadingMore', { view: t(`views.${view}.label`), count: visibleTickets.length })
                    : t('dashboard.listHeading', { view: t(`views.${view}.label`), count: visibleTickets.length })}
                </h2>
                <div className="flex items-center gap-2 text-xs text-aura-muted">
                  <span>{lastUpdatedLabel(t, cachedAt, now)}</span>
                  <button
                    type="button"
                    onClick={refresh}
                    disabled={refreshing}
                    className="cursor-pointer text-[color:var(--aura-secondary-ink)] hover:underline disabled:opacity-50"
                    aria-label={t('dashboard.refresh')}
                  >
                    <IconRefresh className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {hasMore && (activeFilterCount > 0 || search.trim() !== '') ? (
                <p className="mb-3 text-xs text-aura-muted">{t('dashboard.loadedMatchesOnly')}</p>
              ) : null}

              {error ? (
                <div
                  role="alert"
                  className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-500/45 dark:bg-transparent dark:text-red-300"
                >
                  <span>
                    {t('dashboard.loadFailed')}{' '}
                    {isProblemError(error) ? problemMessage(error) : null}
                  </span>
                  <button
                    type="button"
                    onClick={refresh}
                    className="cursor-pointer font-semibold text-red-800 underline dark:text-red-300"
                  >
                    {t('dashboard.retry')}
                  </button>
                </div>
              ) : null}

              {loadState === 'partial_failure' ? (
                <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {t('dashboard.partialFailure')}
                </p>
              ) : null}

              {/* A live region that is always on the page and changes its text, so screen readers
                  announce it (a region inserted with its text already in it is often skipped). */}
              <p role="status" className="sr-only">
                {loadState === 'loading' ? t('states.loading.body') : joining ? t('dashboard.joining') : ''}
              </p>

              {loadState === 'loading' ? (
                // Decorative: the status above says what is happening.
                <div aria-hidden className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-28 animate-pulse rounded-xl bg-aura-border/60" />
                  ))}
                </div>
              ) : null}

              {loadState === 'empty' ? (
                <div
                  className={`rounded-xl border border-dashed border-aura-border px-6 py-12 text-center ${dashSurfaceClass}`}
                >
                  <p className="text-sm font-medium text-aura-text">{t('dashboard.empty.title')}</p>
                  <p className="mt-1 text-xs text-aura-muted">{t('dashboard.empty.hint')}</p>
                  <button
                    type="button"
                    onClick={() => setFilters(defaultFilters)}
                    className="mt-3 cursor-pointer text-xs font-semibold text-[color:var(--aura-secondary-ink)] hover:underline"
                  >
                    {t('dashboard.clearFilters')}
                  </button>
                </div>
              ) : null}

              {(loadState === 'ready' || loadState === 'partial_failure') && (
                <div className="space-y-3">
                  {visibleTickets.length === 0 ? (
                    <div
                      className={`rounded-xl border border-dashed border-aura-border px-6 py-8 text-center ${dashSurfaceClass}`}
                    >
                      <p className="text-sm font-medium text-aura-text">{t('dashboard.noMatch.title')}</p>
                      <p className="mt-1 text-xs text-aura-muted">{t('dashboard.noMatch.hint')}</p>
                    </div>
                  ) : (
                    visibleTickets.map((ticket) => (
                      <TicketRow key={ticket.id} ticket={ticket} joining={joining} {...(ticket.instanceId ? { onOpen: () => setTask(ticket.id) } : {})} />
                    ))
                  )}
                </div>
              )}
            </section>

            {summary ? <DashboardRightPanel summary={summary} showTenderError={showTenderError} /> : null}
          </div>

          <section className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StateCard
              title={t('states.empty.title')}
              icon={<IconEmptyDoc className="h-4 w-4 text-aura-primary" />}
            >
              <p className="text-xs text-aura-muted">{t('states.empty.body')}</p>
              <button
                type="button"
                onClick={() => setFilters(defaultFilters)}
                className="mt-2 cursor-pointer text-xs font-semibold text-[color:var(--aura-secondary-ink)]"
              >
                {t('dashboard.clearFilters')}
              </button>
            </StateCard>
            <StateCard title={t('states.loading.title')} icon={<IconLoading className="h-4 w-4 text-aura-primary" />}>
              <p className="text-xs text-aura-muted">{t('states.loading.body')}</p>
            </StateCard>
            <StateCard
              title={t('states.fresh.title')}
              icon={<IconClock className="h-4 w-4 text-aura-secondary" />}
            >
              <p className="text-xs font-medium text-aura-text">{lastUpdatedLabel(t, cachedAt, now)}</p>
              <p className="mt-0.5 text-xs text-aura-muted">{t('states.fresh.body')}</p>
            </StateCard>
            <StateCard
              title={t('states.partial.title')}
              icon={<IconAlertTriangle className="h-4 w-4 text-red-500" />}
            >
              <p className="text-xs text-aura-muted">{t('states.partial.body')}</p>
              <button type="button" className="mt-1.5 text-xs font-semibold text-[color:var(--aura-secondary-ink)]">
                {t('states.viewDetails')}
              </button>
            </StateCard>
          </section>
    </>
  )
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
  stacked = false,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: [string, string][]
  stacked?: boolean
}) {
  if (stacked) {
    return (
      <label className="block w-full">
        <span className="mb-1.5 block text-sm font-medium text-aura-text">{label}</span>
        <div className="relative">
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={`${input} cursor-pointer appearance-none pe-9`}
          >
            {options.map(([val, text]) => (
              <option key={val} value={val}>
                {text}
              </option>
            ))}
          </select>
          <IconChevronDown
            className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-aura-muted"
            aria-hidden
          />
        </div>
      </label>
    )
  }

  return (
    <label className="min-w-[8rem] flex-1 text-xs">
      <span className="mb-1 block font-medium text-aura-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${input} cursor-pointer`}
      >
        {options.map(([val, text]) => (
          <option key={val} value={val}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

function StateCard({
  title,
  icon,
  children,
}: {
  title: string
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <div className={`${card} p-4`}>
      <div className="flex items-start gap-2">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-aura-text">{title}</p>
          <div className="mt-1.5">{children}</div>
        </div>
      </div>
    </div>
  )
}
