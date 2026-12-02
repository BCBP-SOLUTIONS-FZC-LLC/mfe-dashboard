// What every Workflow and IAM adapter needs: the SDK client (route templates, Problem Details, the
// token, telemetry). Identity, roles, departments and plan are never sent by the remote (WF-UX-1).
import type { ApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'

export interface ApiScope {
  readonly client: ApiClient
}

/** The request option for an optional abort signal: present only when a signal was given. */
export function withSignal(signal?: AbortSignal): { signal?: AbortSignal } {
  return signal ? { signal } : {}
}
