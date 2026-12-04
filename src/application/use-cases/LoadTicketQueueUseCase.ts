// Use case: the tickets of one dashboard view, filtered. Framework-free (no React, no browser); the
// presentation layer runs it through the platform SDK's useApi (ADR 0002), which supplies the signal.
import type { DashboardFilters, DashboardView, TicketItem } from '../../domain/entities/ticket'
import type { QueueProgress, TicketRepository } from '../../domain/repositories'
import { applyFilters } from '../../domain/rules/filters'
import { hasPartialFailure, ticketsInView } from '../../domain/rules/views'

export type TicketQueueQuery = {
  view: DashboardView
  filters: DashboardFilters
  canSeeAllTenders: boolean
  /** The local time the deadline filter is evaluated against. */
  now: Date
  refresh: boolean
  signal: AbortSignal
  /** Called with the rows as they become known: first with joined fields empty (`joining`), then finished. Views and filters are applied. */
  onProgress?: (progress: QueueProgress) => void
}

/** `hasMore`: the source has more rows than it loaded, so counts read "n+" and role and tender filters cover loaded rows only. */
export type TicketQueue = { tickets: TicketItem[]; partialFailure: boolean; hasMore: boolean }

export class LoadTicketQueueUseCase {
  private readonly tickets: TicketRepository

  constructor(tickets: TicketRepository) {
    this.tickets = tickets
  }

  async execute(q: TicketQueueQuery): Promise<TicketQueue> {
    const shape = (all: readonly TicketItem[]) => applyFilters(ticketsInView(all, q.view, q.canSeeAllTenders), q.filters, q.now)
    let hasMore = false
    const all = await this.tickets.list({
      signal: q.signal,
      refresh: q.refresh,
      onProgress: (p) => {
        hasMore = p.hasMore
        q.onProgress?.({ ...p, tickets: shape(p.tickets) })
      },
    })
    const queue = shape(all)
    return { tickets: queue, partialFailure: hasPartialFailure(q.view, queue), hasMore }
  }
}
