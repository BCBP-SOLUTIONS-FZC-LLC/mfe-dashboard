// The use cases over in-memory repositories: no React, no SDK runtime (ADR 0001, 0002).
import { describe, expect, it } from 'vitest'
import { ListMembersUseCase } from '../../../src/application/use-cases/ListMembersUseCase'
import { LoadDashboardSummaryUseCase } from '../../../src/application/use-cases/LoadDashboardSummaryUseCase'
import { LoadTicketQueueUseCase } from '../../../src/application/use-cases/LoadTicketQueueUseCase'
import type { DashboardInfoRepository, MemberRepository, TicketRepository } from '../../../src/domain/repositories'
import { FIXTURE_TICKETS, FixtureTicketRepository } from '../../../src/infrastructure/fixtures/tickets'
import { FixtureDashboardInfoRepository } from '../../../src/infrastructure/fixtures/dashboardInfo'

const signal = new AbortController().signal
const calls: unknown[] = []
const tickets: TicketRepository = {
  async list(o) {
    calls.push(o)
    return FIXTURE_TICKETS
  },
  async filterReference() {
    return { roleLevels: ['Lead'], tenders: [['IT', 'IT']] as const }
  },
}
const info: DashboardInfoRepository = { async get() { return { unreadNotifications: 4, delegation: { coveredBy: 'X', from: '2026-01-01', to: '2026-01-02' } } } }
const members: MemberRepository = { async list() { return [{ id: '1', name: 'A', email: 'a@x', role: 'Admin', department: 'IT', status: 'Active' }] } }
const filters = { status: 'all', role: 'all', department: 'all', deadline: 'all', tender: 'all' }

describe('LoadTicketQueueUseCase', () => {
  it('loads through the repository (passing refresh and the signal), then applies the view and filters', async () => {
    const queue = await new LoadTicketQueueUseCase(tickets).execute({ view: 'my-tickets', filters, canSeeAllTenders: true, now: new Date(2026, 9, 20), refresh: true, signal })
    expect(calls.at(-1)).toEqual({ signal, refresh: true, onProgress: expect.any(Function) })
    expect(queue.tickets.every((t) => t.status === 'open' && !t.delegatedFrom)).toBe(true)
    expect(queue.partialFailure).toBe(queue.tickets.some((t) => t.tenderDetailsUnavailable))
  })
})

describe('LoadDashboardSummaryUseCase', () => {
  it('combines view counts, SLA, filter options and dashboard info', async () => {
    const s = await new LoadDashboardSummaryUseCase(tickets, info).execute({ signal, canSeeAllTenders: false })
    expect(s.viewCounts['all-tenders']).toBe(0)
    expect(s.sla.total).toBe(s.sla.onTrack + s.sla.warning + s.sla.breached)
    expect(s.filterOptions.roleLevels).toEqual(['Lead'])
    expect(s.filterOptions.departments.length).toBeGreaterThan(0)
    expect(s.unreadNotifications).toBe(4)
  })
})

describe('ListMembersUseCase', () => {
  it('returns the repository\'s members', async () => {
    expect(await new ListMembersUseCase(members).execute({ signal })).toHaveLength(1)
  })
})

describe('progress and "more rows"', () => {
  const filters = { status: 'all', role: 'all', department: 'all', deadline: 'all', tender: 'all' }
  const more: TicketRepository = {
    list: async (o) => {
      o.onProgress?.({ tickets: [], hasMore: true, joining: true })
      o.onProgress?.({ tickets: [], hasMore: true, joining: false })
      return []
    },
    filterReference: async () => ({ roleLevels: [], tenders: [] }),
  }

  it('the queue passes progress on with the view and filters applied, and reports hasMore', async () => {
    const seen: boolean[] = []
    const queue = await new LoadTicketQueueUseCase(more).execute({ view: 'my-tickets', filters, canSeeAllTenders: false, now: new Date(), refresh: false, signal: new AbortController().signal, onProgress: (p) => seen.push(p.joining) })
    expect(seen).toEqual([true, false])
    expect(queue.hasMore).toBe(true)
  })

  it('the queue reports no more rows for a source that does not page, and works without a progress listener', async () => {
    const queue = await new LoadTicketQueueUseCase(more).execute({ view: 'my-tickets', filters, canSeeAllTenders: false, now: new Date(), refresh: false, signal: new AbortController().signal })
    expect(queue.hasMore).toBe(true)
    const plain = await new LoadTicketQueueUseCase(new FixtureTicketRepository()).execute({ view: 'my-tickets', filters, canSeeAllTenders: true, now: new Date(), refresh: false, signal: new AbortController().signal })
    expect(plain.hasMore).toBe(false)
  })

  it('the summary says the counts are "n+" when the source has more rows', async () => {
    const summary = await new LoadDashboardSummaryUseCase(more, new FixtureDashboardInfoRepository()).execute({ signal: new AbortController().signal, canSeeAllTenders: true })
    expect(summary.hasMore).toBe(true)
  })
})
