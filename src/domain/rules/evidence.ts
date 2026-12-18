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
