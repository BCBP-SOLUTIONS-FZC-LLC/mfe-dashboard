/**
 * Runs `fn` over `items` with at most `limit` calls in flight and returns the results in item order.
 * Throws the abort reason as soon as `signal` aborts (calls already started are left to finish). `fn`
 * should catch what it wants to survive: a rejection rejects the whole pool.
 */
export async function mapPool<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>, signal?: AbortSignal): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      signal?.throwIfAborted()
      const i = next++
      results[i] = await fn(items[i]!, i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(limit, 1), items.length) }, worker))
  signal?.throwIfAborted()
  return results
}
