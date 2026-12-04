// One QueryClient per mount of ./App, never at module level (ADR 0010). HTTP stays in the SDK
// ApiClient; TanStack Query owns caching, request de-duplication and invalidation. Queries retry only
// what isRetryableQueryError allows, twice at most; mutations are never retried here (the SDK retries
// a keyed POST itself, with the same Idempotency-Key). Refetch on focus is off: freshness is the live
// task source's job (LLD §7.11), not every query's.
import { QueryClient } from '@tanstack/react-query'
import { isRetryableQueryError } from '../../infrastructure/api/problem'

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: isRetryableQueryError, refetchOnWindowFocus: false, staleTime: 0 },
      mutations: { retry: false },
    },
  })
}
