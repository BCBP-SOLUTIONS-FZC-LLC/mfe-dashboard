// Traces go through the SDK's withSpan only: the port wraps the work in a `dashboard.*` span, returns its result and rethrows its error.
import { describe, expect, it } from 'vitest'
import { tracedOperation } from '../../../src/infrastructure/telemetry/tracing'

describe('tracedOperation', () => {
  it('runs the work and returns its result (a no-op span when tracing is off)', async () => {
    await expect(tracedOperation('ticket_load', async () => 42, { view: 'my-tickets' })).resolves.toBe(42)
  })
  it('rethrows what the work throws', async () => {
    await expect(tracedOperation('task_claim', async () => { throw new Error('boom') })).rejects.toThrow('boom')
  })
})
