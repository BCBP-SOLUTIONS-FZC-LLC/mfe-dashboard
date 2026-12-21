import { useEffect, useMemo, useRef, useState } from 'react'
import { getLogger } from '@bcbp-solutions-fzc-llc/frontend-sdk/logging'
import { useApi } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { SlaSignals, TaskEvent } from '../../../domain/entities/task'
import type { DashboardFilters, DashboardView, TicketItem } from '../../../domain/entities/ticket'
import { NO_SLA_SIGNALS, applyEventToTickets, slaStateOf } from '../../../domain/rules/tasks'
import { APP_ID } from '../../../shared/constants/app'
import { useDependencies } from '../../dependencies'
import { useLiveTasks } from '../tasks/useLiveTasks'

export type DashboardLoadState = 'loading' | 'error' | 'ready' | 'empty' | 'partial_failure'

type Options = {
  view: DashboardView
  filters: DashboardFilters
  canSeeAllTenders: boolean
}

const NO_TICKETS: readonly TicketItem[] = []

type Loaded = { key: string; tickets: TicketItem[]; partialFailure: boolean; hasMore: boolean; cachedAt: number }
/** Rows reported while a load is still joining them with their details (skeleton text for the joined fields). */
type EarlyRows = { key: string; tickets: TicketItem[]; hasMore: boolean; joining: boolean }

/**
 * The dashboard's ticket list: the injected LoadTicketQueueUseCase, run by
 * the platform SDK's useApi (run on change, abort the superseded load, reload; ADR 0002). Finished
 * loads are reported to the injected telemetry.
 */
export function useDashboardData({ view, filters, canSeeAllTenders }: Options) {
  const key = JSON.stringify([view, filters, canSeeAllTenders])
  // What started the next load: the user's refresh, or the page's own (focus, poll, event); else the first load.
  const nextTrigger = useRef<'refresh' | 'automatic' | null>(null)
  const [partial, setPartial] = useState<EarlyRows | null>(null)
  // What live events changed since the last load: rows that left, and the SLA signals received this session.
  const [live, setLive] = useState<{ cachedAt: number | null; removed: ReadonlySet<string>; signals: SlaSignals }>({ cachedAt: null, removed: new Set(), signals: NO_SLA_SIGNALS })

  const { useCases, telemetry, currentUserId } = useDependencies()

  const { data, error, loading, reload } = useApi(async (_api, signal): Promise<Loaded> => {
    const trigger = nextTrigger.current ?? 'initial'
    const refresh = trigger === 'refresh'
    nextTrigger.current = null
    setPartial(null)
    const started = performance.now()
    // A finished load is counted and timed; one superseded by a newer load (aborted) is not.
    const finish = (outcome: 'success' | 'error') => {
      if (signal.aborted) return
      telemetry.ticketLoadFinished({ view, trigger, outcome, seconds: (performance.now() - started) / 1000 })
    }
    try {
      const queue = await telemetry.trace('ticket_load', () => useCases.loadTicketQueue.execute({
        view,
        filters,
        canSeeAllTenders,
        now: new Date(),
        refresh,
        signal,
        // Rows first, details after: a superseded load's rows are dropped.
        onProgress: (p) => {
          if (!signal.aborted) setPartial({ key, tickets: [...p.tickets], hasMore: p.hasMore, joining: p.joining })
        },
      }), { view, trigger })
      finish('success')
      return { key, ...queue, cachedAt: Date.now() }
    } catch (failure) {
      finish('error')
      throw failure
    }
  }, [key])

  // useApi keeps the last data while it loads: a refresh of the same query shows it, a new query
  // (view or filters changed) is a fresh load. An API error (ProblemError, timeout, network) is
  // 'error' with the error; useApi drops the rows then, and throws any other exception to the
  // error boundary (the shell's RemoteBoundary).
  const current = data?.key === key ? data : undefined
  const failed = error !== undefined && !loading
  const early = !current && !failed && partial?.key === key ? partial : undefined

  // The SDK redacts the record and tags it with the remote; the shell exports it with its logs.
  useEffect(() => {
    if (error) {
      getLogger({ mfe: APP_ID }).warn('dashboard tickets failed to load', { error, view })
    }
  }, [error, view])
  const loadState: DashboardLoadState = !current
    ? failed
      ? 'error'
      : early
        ? early.tickets.length === 0 && !early.joining
          ? 'empty'
          : 'ready'
        : 'loading'
    : current.partialFailure
      ? 'partial_failure'
      : current.tickets.length === 0
        ? 'empty'
        : 'ready'

  // Live events (LLD §7.11): rows that closed or moved leave the list at once, SLA chips follow the
  // events, and anything that needs the join (a new task, one reassigned to me) reloads the view.
  const base = useMemo(() => current?.tickets ?? early?.tickets ?? NO_TICKETS, [current, early])
  const loadedAt = current?.cachedAt ?? null
  // A reload the page starts itself (focus, the 30 s poll, an event that needs the join) is its own trigger.
  const reloadAutomatically = () => {
    nextTrigger.current ??= 'automatic'
    reload()
  }
  const onEvents = (events: readonly TaskEvent[]) => {
    const me = currentUserId()
    if (!me) {
      reloadAutomatically()
      return
    }
    const start = live.cachedAt === loadedAt ? live.removed : new Set<string>()
    let shown = base.filter((t) => !start.has(t.id))
    let signals = live.signals
    let needsReload = false
    for (const event of events) {
      const next = applyEventToTickets({ tickets: shown, signals }, event, me, new Date())
      shown = [...next.tickets]
      signals = next.signals
      needsReload ||= next.reload
    }
    const kept = new Set(shown.map((t) => t.id))
    setLive({ cachedAt: loadedAt, removed: new Set(base.filter((t) => !kept.has(t.id)).map((t) => t.id)), signals })
    if (needsReload) reloadAutomatically()
  }
  useLiveTasks({ onEvents, onResync: reloadAutomatically })
  const removed = live.cachedAt === loadedAt ? live.removed : undefined
  const shownTickets = useMemo(() => {
    const rows = removed && removed.size > 0 ? base.filter((t) => !removed.has(t.id)) : base
    if (live.signals === NO_SLA_SIGNALS) return rows
    const now = new Date()
    return rows.map((t) => (t.dueAt !== undefined ? { ...t, slaState: slaStateOf({ id: t.id, dueAt: t.dueAt }, now, live.signals) } : t))
  }, [base, removed, live.signals])

  return {
    loadState,
    tickets: shownTickets,
    /** The rows are shown but their joined fields (step, department, tender…) are still loading. */
    joining: early?.joining === true,
    /** The source has more rows than were loaded: counts read "n+", role and tender filters cover loaded rows only. */
    hasMore: current?.hasMore ?? early?.hasMore ?? false,
    cachedAt: current?.cachedAt ?? null,
    refreshing: loading && current !== undefined,
    /** The failed load's SDK ApiError, until a reload succeeds. */
    error: failed ? error : undefined,
    refresh: () => {
      nextTrigger.current = 'refresh'
      reload()
    },
  }
}
