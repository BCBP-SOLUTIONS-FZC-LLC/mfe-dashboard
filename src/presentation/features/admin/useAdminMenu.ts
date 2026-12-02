// The Admin group in the sidebar: which of the admin remote's sections this user may open, and where
// they lead. The sections and their permissions mirror mfe-admin's own navigation (UI hints only: the
// remote and IAM decide, and a section the user may not open says so there). Nothing from the admin
// remote is imported: it is another application, reached by route.
import { useHasPermission } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'

export type AdminMenuItem = { readonly id: string; readonly to: string; readonly label: string }

const ITEMS = [
  { id: 'users', to: 'users', label: 'nav.admin.users' },
  { id: 'departments', to: 'departments', label: 'nav.admin.departments' },
  { id: 'groupMappings', to: 'group-mappings', label: 'nav.admin.groupMappings' },
  { id: 'settings', to: 'settings', label: 'nav.admin.settings' },
  { id: 'audit', to: 'audit', label: 'nav.admin.audit' },
] as const

export function useAdminMenu(): readonly AdminMenuItem[] {
  const readMembers = useHasPermission('read', 'members')
  const manageMembers = useHasPermission('manage', 'members')
  const manageSso = useHasPermission('manage', 'sso')
  const manageTenantSettings = useHasPermission('manage', 'tenant-settings')
  const manageDelegationPolicy = useHasPermission('manage', 'delegation-policy')
  const readAudit = useHasPermission('read', 'audit')
  const members = readMembers || manageMembers
  const allowed: Record<(typeof ITEMS)[number]['id'], boolean> = {
    users: members,
    departments: members,
    groupMappings: manageSso,
    settings: manageTenantSettings || manageDelegationPolicy,
    audit: readAudit,
  }
  return ITEMS.filter((i) => allowed[i.id])
}
