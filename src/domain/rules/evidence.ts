import type { EvidenceTier } from '../entities/ticket'

const TIERS: ReadonlySet<string> = new Set<EvidenceTier>(['SUPPORTED', 'PARTIAL', 'INSUFFICIENT', 'NOT_COMPUTED'])

/**
 * The evidence tier of a value read from outside (a Tender ticket or Section read): `undefined` when
 * there is no AI draft (absent or null), the tier when it is one of the closed four, and
 * `NOT_COMPUTED` for anything else, so an unknown value is never shown as passing.
 */
export function normalizeEvidenceTier(value: unknown): EvidenceTier | undefined {
  if (value === undefined || value === null) return undefined
  return typeof value === 'string' && TIERS.has(value) ? (value as EvidenceTier) : 'NOT_COMPUTED'
}

const SEVERITY: Record<EvidenceTier, number> = { NOT_COMPUTED: 0, INSUFFICIENT: 1, PARTIAL: 2, SUPPORTED: 3 }

/**
 * The roll-up of several tiers (a Section's versions, a Deliverable's Sections): the lowest tier wins, and any
 * `NOT_COMPUTED` (or unknown value) makes the roll-up `NOT_COMPUTED`, so a gap is never hidden behind a pass.
 * `undefined` when there is nothing graded to roll up (no AI draft in any of them).
 */
export function rollUpEvidenceTier(values: readonly unknown[]): EvidenceTier | undefined {
  let lowest: EvidenceTier | undefined
  for (const value of values) {
    const tier = normalizeEvidenceTier(value)
    if (tier && (!lowest || SEVERITY[tier] < SEVERITY[lowest])) lowest = tier
  }
  return lowest
}
