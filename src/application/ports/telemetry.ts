// What the dashboard reports about itself, in use-case terms. The infrastructure layer implements it
// with the platform SDK's metrics (src/infrastructure/telemetry); presentation gets it injected.
import type { DashboardView } from '../../domain/entities/ticket'

export type TicketLoadOutcome = 'success' | 'error'
/** What started a load: the first or a changed query, the user's refresh, or the page's own (focus, the 30 s poll, a live event). */
export type LoadTrigger = 'initial' | 'refresh' | 'automatic'
/** The part of a task join that failed. */
export type JoinPart = 'instance' | 'plan' | 'department' | 'tender'
/** `failure`: the engine said no (a 4xx); `error`: a fault (5xx, no response, a timeout). */
export type TaskActionOutcome = 'success' | 'failure' | 'error'

/** Runs `fn` inside a span named `dashboard.<name>` (SDK tracing; a no-op span when tracing is off). Attributes are bounded values, never IDs. */
export type Traced = <T>(name: string, fn: () => Promise<T>, attrs?: Record<string, string | number | boolean>) => Promise<T>

export interface DashboardTelemetry {
  /** Traces one operation as a span. */
  trace: Traced
  /** A ticket list load finished (superseded loads are not reported). */
  ticketLoadFinished(e: { view: DashboardView; trigger: LoadTrigger; outcome: TicketLoadOutcome; seconds: number }): void
  /** The user asked for an MFA step-up from the approval banner. */
  stepUpRequested(): void
  /** One read failed while joining a task with its instance, plan node, department or tender. */
  ticketJoinFailed(e: { part: JoinPart }): void
  /** A task action finished in the drawer (an aborted one is not reported). */
  taskActionFinished(e: { action: 'claim' | 'send_back'; outcome: TaskActionOutcome }): void
}
