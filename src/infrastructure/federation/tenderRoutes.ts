// Where the tenders remote lives, for "Open in tender" in the task drawer: the shell mounts it at
// /t/<slug>/tenders/*, and navigation between remotes goes through the shell's router (SDK /nav).
// Tender has not defined a deep link to a Section or Deliverable yet (LLD §15 item 27), so this opens
// the tender's page; the subject ID of the instance is the tender ID (workflow spec §2.2).
import { navigate } from '@bcbp-solutions-fzc-llc/frontend-sdk/nav'
import { useCallback } from 'react'
import { useWorkspacePrefix } from './workspace'

export const TENDERS_REMOTE = 'tenders'

/** The tender's page in this workspace, for example `/t/acme/tenders/T-9`. */
export function tenderPath(workspacePrefix: string, tenderId: string): string {
  return `${workspacePrefix}/tenders/${encodeURIComponent(tenderId)}`
}

/** A function that opens a tender through the shell's router, or undefined until the session context has loaded (no workspace prefix yet). */
export function useOpenTender(): ((tenderId: string) => void) | undefined {
  const prefix = useWorkspacePrefix()
  const open = useCallback((tenderId: string) => navigate(TENDERS_REMOTE, tenderPath(prefix, tenderId)), [prefix])
  return prefix ? open : undefined
}
