// The workspace's route prefix, for links to other remotes (SDK /nav `navigate`): the shell mounts every
// remote under it, for example /t/acme/tenders/*.
import { tryGetConfig } from '@bcbp-solutions-fzc-llc/frontend-sdk/config'
import { useSessionContext } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'

/** The workspace prefix from the session context's slug (not useWorkspace(), which may have none after a trial sign-in from an invitation), for example `/t/acme`, or '' until the context has loaded. */
export function useWorkspacePrefix(): string {
  const slug = useSessionContext()?.slug
  const prefix = tryGetConfig()?.auth.workspacePathPrefix
  return slug && prefix ? `${prefix}${slug}` : ''
}
