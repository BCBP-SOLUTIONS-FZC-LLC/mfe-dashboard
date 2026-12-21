import { describe, expect, it } from 'vitest'
import { normalizeEvidenceTier, rollUpEvidenceTier } from '../../../src/domain/rules/evidence'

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

describe('rollUpEvidenceTier', () => {
  it('the lowest tier wins', () => {
    expect(rollUpEvidenceTier(['SUPPORTED', 'PARTIAL'])).toBe('PARTIAL')
    expect(rollUpEvidenceTier(['SUPPORTED', 'PARTIAL', 'INSUFFICIENT'])).toBe('INSUFFICIENT')
    expect(rollUpEvidenceTier(['SUPPORTED', 'SUPPORTED'])).toBe('SUPPORTED')
  })
  it('any NOT_COMPUTED or unknown value makes the roll-up NOT_COMPUTED', () => {
    expect(rollUpEvidenceTier(['SUPPORTED', 'NOT_COMPUTED', 'INSUFFICIENT'])).toBe('NOT_COMPUTED')
    expect(rollUpEvidenceTier(['SUPPORTED', 'A'])).toBe('NOT_COMPUTED')
  })
  it('ignores Sections without an AI draft, and is undefined when none has one', () => {
    expect(rollUpEvidenceTier([undefined, null, 'PARTIAL'])).toBe('PARTIAL')
    expect(rollUpEvidenceTier([undefined, null])).toBeUndefined()
    expect(rollUpEvidenceTier([])).toBeUndefined()
  })
})
