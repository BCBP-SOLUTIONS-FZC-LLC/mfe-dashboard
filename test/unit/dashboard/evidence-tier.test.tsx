// The evidence tier on a task row (LLM screen spec §2.3, §2.9, LLM-UX-1/2): the four closed values with
// their labels and tones, the badge before the other chips, a text label (never colour alone), separate
// from the SLA chip, and an unknown value never shown as passing.
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { EvidenceTier, TicketItem } from '../../../src/domain/entities/ticket'
import { FIXTURE_TICKETS } from '../../../src/infrastructure/fixtures/tickets'
import { TicketRow } from '../../../src/presentation/widgets/dashboard/TicketRow'

const base: TicketItem = { ...FIXTURE_TICKETS.find((t) => t.id === 'T-2001')!, evidenceTier: undefined, slaState: 'warning' }
const withTier = (evidenceTier: string | null | undefined): TicketItem => ({ ...base, evidenceTier: (evidenceTier ?? undefined) as EvidenceTier | undefined })

// test/setup.ts starts the platform (with this remote's messages) before every test.
const renderRow = (ticket: TicketItem) => render(<TicketRow ticket={ticket} />)

const cases: [EvidenceTier, string, string][] = [
  ['SUPPORTED', 'Supported', 'emerald'],
  ['PARTIAL', 'Partly supported', 'amber'],
  ['INSUFFICIENT', 'Insufficient evidence', 'red'],
  ['NOT_COMPUTED', 'Not graded', 'slate'],
]

describe('evidence tier badge', () => {
  it.each(cases)('%s reads "%s" with a %s tone', async (tier, label, tone) => {
    renderRow(withTier(tier))
    const badge = screen.getByText(label).closest('span')!
    expect(badge.className).toContain(tone)
    expect(badge.querySelector('svg')).not.toBeNull()
  })

  it('NOT_COMPUTED is an outline, never green or filled', async () => {
    renderRow(withTier('NOT_COMPUTED'))
    const cls = screen.getByText('Not graded').closest('span')!.className
    expect(cls).toContain('bg-transparent')
    expect(cls).not.toMatch(/emerald|green/)
  })

  it.each(['A', 'Evidence Grade A', 'supported', '', 'SUPPORTED '])('an unknown value %j reads "Not graded", never as passing', async (value) => {
    renderRow(withTier(value))
    const badge = screen.getByText('Not graded').closest('span')!
    expect(badge.className).not.toMatch(/emerald|green/)
    expect(screen.queryByText('Supported')).not.toBeInTheDocument()
  })

  it.each(['constructor', 'toString', '__proto__'])('an inherited object key (%s) is not a tier', (key) => {
    renderRow(withTier(key))
    expect(screen.getByText('Not graded')).toBeInTheDocument()
  })

  it('shows no badge when the Section has no AI draft', async () => {
    renderRow(withTier(undefined))
    for (const [, label] of cases) expect(screen.queryByText(label)).not.toBeInTheDocument()
  })

  it('shows no badge for a null tier either', () => {
    renderRow({ ...base, evidenceTier: null as never })
    expect(screen.queryByText('Not graded')).not.toBeInTheDocument()
  })

  it('comes before the other chips on the row', async () => {
    renderRow({ ...withTier('PARTIAL'), delegatedFrom: 'Sam' })
    const evidence = screen.getByText('Partly supported')
    const restricted = screen.getByText('Restricted')
    const delegated = screen.getByText('From Sam')
    expect(evidence.compareDocumentPosition(restricted) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(evidence.compareDocumentPosition(delegated) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('is separate from the SLA chip: the two vocabularies are never merged', async () => {
    renderRow(withTier('SUPPORTED'))
    const badge = screen.getByText('Supported').closest('span')!
    const sla = screen.getByText('Warning')
    expect(badge).not.toContainElement(sla)
    expect(sla.closest('span')).not.toBe(badge)
  })
})

describe('ticket fixtures', () => {
  it('cover the four tiers and at least one ticket without a draft', () => {
    const tiers = new Set(FIXTURE_TICKETS.map((t) => t.evidenceTier))
    for (const tier of ['SUPPORTED', 'PARTIAL', 'INSUFFICIENT', 'NOT_COMPUTED'] as const) expect(tiers.has(tier)).toBe(true)
    expect(tiers.has(undefined)).toBe(true)
  })

  it('use only the closed set', () => {
    const allowed = ['SUPPORTED', 'PARTIAL', 'INSUFFICIENT', 'NOT_COMPUTED', undefined]
    for (const t of FIXTURE_TICKETS) expect(allowed).toContain(t.evidenceTier)
  })

  it('no longer carry the free-text evidenceGrade', () => {
    for (const t of FIXTURE_TICKETS) expect(t).not.toHaveProperty('evidenceGrade')
  })
})
