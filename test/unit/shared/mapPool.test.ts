import { describe, expect, it } from 'vitest'
import { mapPool } from '../../../src/shared/async/mapPool'

describe('mapPool', () => {
  it('returns results in item order and never runs more than `limit` at once', async () => {
    let running = 0
    let peak = 0
    const out = await mapPool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running++
      peak = Math.max(peak, running)
      await new Promise((r) => setTimeout(r, 5 - (n % 3)))
      running--
      return n * 2
    })
    expect(out).toEqual([2, 4, 6, 8, 10, 12, 14])
    expect(peak).toBe(3)
  })

  it('handles no items and a limit below one', async () => {
    expect(await mapPool([], 6, async (n: number) => n)).toEqual([])
    expect(await mapPool([1, 2], 0, async (n) => n)).toEqual([1, 2])
  })

  it('rejects with the abort reason once the signal aborts', async () => {
    const c = new AbortController()
    const run = mapPool([1, 2, 3, 4], 1, async (n) => {
      if (n === 2) c.abort(new Error('stop'))
      return n
    }, c.signal)
    await expect(run).rejects.toThrow('stop')
  })

  it('rejects when `fn` rejects', async () => {
    await expect(mapPool([1], 1, async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom')
  })
})
