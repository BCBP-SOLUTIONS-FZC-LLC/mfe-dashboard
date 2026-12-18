import { describe, expect, it } from 'vitest'
import { normalizeEvidenceTier } from '../../../src/domain/rules/evidence'

describe('normalizeEvidenceTier', () => {
  it.each(['SUPPORTED', 'PARTIAL', 'INSUFFICIENT', 'NOT_COMPUTED'])('keeps the closed value %s', (tier) => {
    expect(normalizeEvidenceTier(tier)).toBe(tier)
  })

  it.each([undefined, null])('is undefined (no AI draft) for %s', (value) => {
    expect(normalizeEvidenceTier(value)).toBeUndefined()
  })

  it.each(['', 'A', 'supported', ' SUPPORTED', 'constructor', '__proto__', 'toString', 0, 1, true, false, {}, [], ['SUPPORTED']])(
    'reads %j as NOT_COMPUTED, never as passing',
    (value) => {
      expect(normalizeEvidenceTier(value)).toBe('NOT_COMPUTED')
    },
  )
})
