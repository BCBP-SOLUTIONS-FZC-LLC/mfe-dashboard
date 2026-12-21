// The dashboard's traces, through the SDK's /tracing only (never OpenTelemetry directly). Inside web-shell
// the shell starts tracing and exports (consent-gated); until then, and on the standalone page, spans are
// no-ops, so this never needs a guard. The SDK's HTTP client injects the traceparent of the active span
// into each request, so a span started before the first await links the API calls it makes.
// Attributes are closed value sets or numbers: never a user, tenant, task or tender ID.
import { withSpan } from '@bcbp-solutions-fzc-llc/frontend-sdk/tracing'
import type { Traced } from '../../application/ports/telemetry'

export const tracedOperation: Traced = (name, fn, attrs) => withSpan(`dashboard.${name}`, () => fn(), attrs)
