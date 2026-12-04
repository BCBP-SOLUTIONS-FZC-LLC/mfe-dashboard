// The ImmutableCache port over the mount's QueryClient (ADR 0010): immutable data (an instance's
// fixed fields, a published version's nodes) is kept for the life of the mount, keyed by the workspace
// slug so a workspace switch never shows another workspace's data, and shared with every query that
// uses the same key (the task drawer).
import type { QueryClient } from '@tanstack/react-query'
import type { ImmutableCache } from '../../application/ports/cache'
import { isRetryableQueryError } from '../../infrastructure/api/problem'

/** The query key for an immutable cache entry; the drawer's hooks build the same key. */
export const immutableKey = (slug: string | undefined, key: readonly string[]) => ['dashboard', slug ?? '', 'immutable', ...key] as const

export function queryCache(client: QueryClient, slug: () => string | undefined): ImmutableCache {
  return {
    remember: (key, load) =>
      client.fetchQuery({ queryKey: immutableKey(slug(), key), queryFn: load, staleTime: Infinity, gcTime: Infinity, retry: isRetryableQueryError }),
  }
}
