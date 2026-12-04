# 0010: TanStack Query for the Workflow task join (amends 0002)

**Status:** Accepted (2026-12-01). Amends [0002](0002-server-state-platform-sdk.md) for the Workflow task screens (LLD §15 item 26).

## Context

The ticket queue (B1) and the task drawer (B2) are built from several services: Execution tasks, Execution instances, Definition version nodes, and IAM people and departments. LLD §7.9 needs ID-keyed caches for instance and version-node data that B1 and B2 share, request de-duplication, paging with a cursor budget, and cache updates from live events (`applyTaskEvent`). The SDK's `useApi` keeps no cache and has no keys, so it cannot share data between B1 and B2.

`mfe-admin` solved the same problem with TanStack Query (its ADR 0001). The constitution makes TanStack Query the default for server state.

## Decision

- Use TanStack Query for the task join, the task drawer and their mutations. Other reads (and everything that stays on fixtures) keep `useApi`.
- HTTP still goes through the SDK `ApiClient` (route templates, Problem Details, auth, telemetry). TanStack Query owns caching, de-duplication, retries and invalidation only. It never calls `fetch`.
- Query keys are built in one place, `src/application/queries/keys.ts`, as plain arrays that include the workspace slug.
- One `QueryClient` per mount of `./App`, created in `src/app/`, never at module level, cleared on unmount.
- Ports and domain rules never import TanStack Query. Only `presentation` feature hooks and `app` do. `.dependency-cruiser.cjs` and `test/unit/sdk/dependency-rules.test.ts` get matching rules (the latter no longer rejects the package, but rejects it outside those folders).
- Retries: none on 4xx except 429; reads at most twice on network errors, timeouts, 429 and 5xx; mutations never retried automatically except with the same Idempotency-Key on 429/503 (workflow spec WF-UX-4…6).
- Bundled in this remote, as in `mfe-admin`; the shell shares only React, React DOM, OpenTelemetry and SDK subpaths.

## Rejected alternative

A cache behind the repositories with `useApi`. We would own de-duplication, staleness, invalidation and event patching for the life of the remote.

## Consequences

- Bundle size grows; check it when the first screen lands.
- The cache is private to this remote. Sharing it across remotes is LLD §15 item 24.
- 0002 still holds for everything not listed above.
- Added in build step 3 with the rule changes above (`.dependency-cruiser.cjs` `tanstack-query-only-in-app-and-feature-hooks`, `test/unit/sdk/dependency-rules.test.ts`). The use case sees only the `ImmutableCache` port (`application/ports/cache.ts`); `src/app/providers/queryCache.ts` implements it over the mount's `QueryClient`, so the queue and the drawer share one cache.
