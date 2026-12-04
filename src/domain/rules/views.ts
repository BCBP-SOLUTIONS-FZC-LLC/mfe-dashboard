// Which tickets each dashboard view (queue) holds, and how many. Pure functions of the tickets: no
// React, no browser, no SDK (the constitution's domain layer).
import { DASHBOARD_VIEWS, type DashboardView, type TicketItem } from '../entities/ticket'

const SLA_ORDER = { breached: 0, warning: 1, on_track: 2, none: 3 } as const

/** Earlier due day first; a ticket without a due day goes last. */
const dueKey = (t: TicketItem) => t.dueAt ?? t.dueDate
const dueSort = (a: TicketItem, b: TicketItem) => (dueKey(a) && dueKey(b) ? dueKey(a).localeCompare(dueKey(b)) : Number(!dueKey(a)) - Number(!dueKey(b)))

/**
 * The tickets of `view`: my tickets are open and not delegated, most urgent SLA first, then by due
 * day; review and approval queues by status; delegated by who delegated; all tenders only for users
 * who may read every tender. An unknown view is empty.
 */
export function ticketsInView(tickets: readonly TicketItem[], view: string, canSeeAllTenders: boolean): TicketItem[] {
  switch (view) {
    case 'my-tickets':
      return tickets
        .filter((t) => t.status === 'open' && !t.delegatedFrom)
        .sort((a, b) => SLA_ORDER[a.slaState] - SLA_ORDER[b.slaState] || dueSort(a, b))
    case 'awaiting-review':
      return tickets.filter((t) => t.status === 'review' || t.stageType === 'review')
    case 'awaiting-approval':
      return tickets.filter((t) => t.status === 'approval' || t.stageType === 'approve')
    case 'delegated':
      return tickets.filter((t) => Boolean(t.delegatedFrom))
    case 'all-tenders':
      return canSeeAllTenders ? [...tickets] : []
    default:
      return []
  }
}

/** Tickets per view, before filters: the KPI cards count the same rows the list shows. */
export function countByView(tickets: readonly TicketItem[], canSeeAllTenders: boolean): Record<DashboardView, number> {
  return Object.fromEntries(DASHBOARD_VIEWS.map((v) => [v, ticketsInView(tickets, v, canSeeAllTenders).length])) as Record<DashboardView, number>
}

/**
 * A queue is partly loaded when a row's join failed (`detailsUnavailable`), in any view; on my tickets
 * also when the fixture flags a row without tender details.
 */
export function hasPartialFailure(view: string, tickets: readonly TicketItem[]): boolean {
  return tickets.some((t) => t.detailsUnavailable) || (view === 'my-tickets' && tickets.some((t) => t.tenderDetailsUnavailable))
}
