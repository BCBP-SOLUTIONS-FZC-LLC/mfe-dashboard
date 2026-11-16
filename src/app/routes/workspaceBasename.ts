// The shell's router basename for a pathname: '<workspacePathPrefix><slug>', or '' outside a workspace
// (the standalone page). App and the sidebar both use it, so it lives beside the routes rather than
// in the layout (the layout is imported by the routes).
import { slugFromPath } from '@bcbp-solutions-fzc-llc/frontend-sdk/auth'
import { tryGetConfig } from '@bcbp-solutions-fzc-llc/frontend-sdk/config'

export function workspaceBasename(pathname: string): string {
  const auth = tryGetConfig()?.auth
  const slug = auth && slugFromPath(pathname, auth)
  return slug ? `${auth.workspacePathPrefix}${slug}` : ''
}
