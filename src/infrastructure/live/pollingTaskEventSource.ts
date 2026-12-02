// Freshness until the shared live-update client exists (LLD §7.11, §15 item 24): there is no stream,
// so the queue is reloaded when the window gets focus or the tab becomes visible again, and every 30
// seconds while the page is visible. This remote never opens its own EventSource (five streams per
// user, ten ticket mints a minute): when the shared client arrives, another TaskEventSource replaces
// this one in the composition root and nothing above infrastructure changes.
import type { TaskEventSource } from '../../domain/repositories/workflow'

export const POLL_INTERVAL_MS = 30_000
/** Two signals closer than this (a focus and a visibility change fire together) are one reload. */
const MIN_GAP_MS = 1_000

export type PollingOptions = {
  intervalMs?: number
  now?: () => number
}

export function createPollingTaskEventSource({ intervalMs = POLL_INTERVAL_MS, now = Date.now }: PollingOptions = {}): TaskEventSource {
  return {
    subscribe({ onResync }) {
      let last = Number.NEGATIVE_INFINITY
      const resync = () => {
        const t = now()
        if (t - last < MIN_GAP_MS) return
        last = t
        onResync()
      }
      const visible = () => document.visibilityState === 'visible'
      const onFocus = () => resync()
      const onVisibility = () => {
        if (visible()) resync()
      }
      const timer = window.setInterval(() => {
        if (visible()) resync()
      }, intervalMs)
      window.addEventListener('focus', onFocus)
      document.addEventListener('visibilitychange', onVisibility)
      return () => {
        window.clearInterval(timer)
        window.removeEventListener('focus', onFocus)
        document.removeEventListener('visibilitychange', onVisibility)
      }
    },
  }
}

/** A source that never says anything: for tests and for a build that wants no freshness work. */
export const silentTaskEvents: TaskEventSource = { subscribe: () => () => {} }
