// A cache for data that never changes while it is in use: an instance's workflow, version and subject,
// a published version's nodes. Keyed by ID, shared by the ticket queue and the task drawer, and
// de-duplicating concurrent loads of the same key. The composition root supplies it (ADR 0010:
// TanStack Query's cache, scoped to the workspace); the application layer knows only this port.
export interface ImmutableCache {
  /** The cached value for `key`, or the result of `load` (once, however many callers ask at the same time). */
  remember<T>(key: readonly string[], load: () => Promise<T>): Promise<T>
}
