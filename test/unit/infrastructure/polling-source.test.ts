import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POLL_INTERVAL_MS, createPollingTaskEventSource, silentTaskEvents } from '../../../src/infrastructure/live/pollingTaskEventSource'

let visibility: DocumentVisibilityState = 'visible'
beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const subscribe = (opts?: Parameters<typeof createPollingTaskEventSource>[0]) => {
  const onResync = vi.fn()
  const onEvent = vi.fn()
  const stop = createPollingTaskEventSource(opts).subscribe({ onEvent, onResync })
  return { onResync, onEvent, stop }
}

describe('polling task event source', () => {
  it('asks for a reload every 30 seconds while the page is visible, and never emits events', () => {
    const { onResync, onEvent, stop } = subscribe({ now: () => Date.now() })
    vi.advanceTimersByTime(POLL_INTERVAL_MS - 1)
    expect(onResync).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onResync).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(POLL_INTERVAL_MS * 2)
    expect(onResync).toHaveBeenCalledTimes(3)
    expect(onEvent).not.toHaveBeenCalled()
    stop()
  })

  it('does not poll while the page is hidden, and reloads when it becomes visible again', () => {
    const { onResync, stop } = subscribe({ now: () => Date.now() })
    visibility = 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(POLL_INTERVAL_MS * 3)
    expect(onResync).not.toHaveBeenCalled()
    visibility = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))
    expect(onResync).toHaveBeenCalledTimes(1)
    stop()
  })

  it('reloads when the window gets focus, and a focus and a visibility change together are one reload', () => {
    const { onResync, stop } = subscribe({ now: () => Date.now() })
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(onResync).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1_500)
    window.dispatchEvent(new Event('focus'))
    expect(onResync).toHaveBeenCalledTimes(2)
    stop()
  })

  it('stops listening and polling when unsubscribed', () => {
    const { onResync, stop } = subscribe({ now: () => Date.now() })
    stop()
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(POLL_INTERVAL_MS * 2)
    expect(onResync).not.toHaveBeenCalled()
  })

  it('uses the real clock and a 30 s interval by default, and a silent source says nothing', () => {
    const { onResync, stop } = subscribe()
    window.dispatchEvent(new Event('focus'))
    expect(onResync).toHaveBeenCalledTimes(1)
    stop()
    const quiet = vi.fn()
    silentTaskEvents.subscribe({ onEvent: quiet, onResync: quiet })()
    expect(quiet).not.toHaveBeenCalled()
  })
})
