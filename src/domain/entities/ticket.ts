/** The platform's evidence tier; the roll-up for a Section is the lowest tier of its versions. */
export type EvidenceTier = 'SUPPORTED' | 'PARTIAL' | 'INSUFFICIENT' | 'NOT_COMPUTED'

export type DashboardView =
  | 'my-tickets'
  | 'awaiting-review'
  | 'awaiting-approval'
  | 'delegated'
  | 'all-tenders'

/** `none`: the task has no due time, so no chip is shown. */
export type SlaState = 'on_track' | 'warning' | 'breached' | 'none'

export type TicketItem = {
  id: string
  tenderTitle: string
  client: string
  stage: string
  deliverable: string
  section: string
  department: string
  roleLevel: string
  dueDate: string
  slaState: SlaState
  restricted?: boolean
  /** R&G's closed evidence tier for the Section's AI draft; absent = no AI draft. */
  evidenceTier?: EvidenceTier
  delegatedFrom?: string
  unreadComments: number
  tenderDetailsUnavailable?: boolean
  status: string
  /** Planned (WF) fields, set for tickets that come from Execution (all optional, so fixtures stay valid). */
  instanceId?: string
  nodeKey?: string
  /** Sent back on every task action. */
  recordVersion?: number
  assigneeMode?: 'single' | 'all'
  assigneeCount?: number
  /** Engine task status, e.g. `READY`. */
  taskStatus?: string
  /** The plan node's stage type (`review`, `approve`, …); the review and approval views key on it. */
  stageType?: string
  stepName?: string
  /** UTC instant, or null/absent when the task has no due time. `dueDate` is '' for such a ticket. */
  dueAt?: string | null
  /** An instance, plan, tender or people join failed: the row stays and says "Details unavailable". */
  detailsUnavailable?: boolean
}

export type DashboardFilters = {
  status: string
  role: string
  department: string
  deadline: string
  tender: string
}

/** Every view, in the order the dashboard shows them. */
export const DASHBOARD_VIEWS: readonly DashboardView[] = ['my-tickets', 'awaiting-review', 'awaiting-approval', 'delegated', 'all-tenders']

/** Ticket counts per SLA state for one queue. */
export type SlaOverview = { total: number; onTrack: number; warning: number; breached: number }

/** Values the filters offer: departments from the tickets, roles and tender keywords as reference data. */
export type FilterOptions = {
  departments: readonly string[]
  /** Matched as a substring of `roleLevel` (e.g. 'Reviewer' matches 'Senior Reviewer'). */
  roleLevels: readonly string[]
  /** [keyword matched in the tender title, label]. */
  tenders: readonly (readonly [string, string])[]
}
