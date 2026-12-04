import { useMemo, useState } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { Member } from '../../domain/entities/member'
import { searchMembers } from '../../domain/rules/members'
import { useMemberAccess } from '../features/members/useMemberAccess'
import { useMembers } from '../features/members/useMembers'
import { APP_ID } from '../../shared/constants/app'
import { SearchField } from '../components/SearchField'
import { btnPrimary, pageSubtitle, pageTitle, table, tableWrap, td, tdMessage, th, tr } from '../theme/styles'

function statusBadgeClass(status: Member['status']) {
  switch (status) {
    case 'Active':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-transparent dark:text-emerald-300'
    case 'Invited':
      return 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/50 dark:bg-transparent dark:text-amber-200'
    case 'Disabled':
      return 'border-gray-200 bg-gray-100 text-gray-600 dark:border-aura-border dark:bg-transparent dark:text-aura-muted'
  }
}

export default function UserManagementPage() {
  const [search, setSearch] = useState('')
  const t = useT(APP_ID)
  // Everyone who sees the page may view; only tenant_admin and tenant_owner get the actions.
  const { canManage } = useMemberAccess()

  // The members (listMembers through the SDK's useApi), narrowed by the page's search as the user types.
  const { data: members, failed, retry } = useMembers()
  const users = useMemo(() => searchMembers(members ?? [], search), [members, search])

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className={pageTitle}>{t('users.title')}</h1>
          <p className={pageSubtitle}>{t('users.subtitle')}</p>
          <div className="mt-4 flex">
            <SearchField value={search} onChange={setSearch} label={t('search.users')} />
          </div>
        </div>
        {canManage ? (
          <button type="button" className={btnPrimary}>
            {t('users.invite')}
          </button>
        ) : null}
      </div>

      <div className={tableWrap}>
        <div>
          <table aria-busy={!members && !failed} className={table}>
            <thead>
              <tr>
                <th className={th}>{t('users.col.name')}</th>
                <th className={th}>{t('users.col.email')}</th>
                <th className={th}>{t('users.col.role')}</th>
                <th className={th}>{t('users.col.department')}</th>
                <th className={th}>{t('users.col.status')}</th>
                {canManage ? (
                  <th className={`${th} text-end`}>{t('users.col.actions')}</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {failed ? (
                <tr>
                  <td colSpan={canManage ? 6 : 5} className={tdMessage}>
                    <div role="alert" className="inline-flex flex-wrap items-center gap-2 text-red-800 dark:text-red-300">
                      <span>{t('users.loadFailed')}</span>
                      <button type="button" onClick={retry} className="cursor-pointer font-semibold underline">
                        {t('dashboard.retry')}
                      </button>
                    </div>
                  </td>
                </tr>
              ) : !members ? (
                <tr>
                  <td colSpan={canManage ? 6 : 5} className={tdMessage}>
                    {t('users.loading')}
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 6 : 5} className={tdMessage}>
                    {t('users.empty')}
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id} className={tr}>
                    <td className={`${td} font-medium text-aura-text`}>{user.name}</td>
                    <td className={`${td} text-aura-muted`}>{user.email}</td>
                    <td className={`${td} text-aura-text`}>{user.role}</td>
                    <td className={`${td} text-aura-text`}>{user.department}</td>
                    <td className={td}>
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${statusBadgeClass(user.status)}`}
                      >
                        {t(`users.status.${user.status}`)}
                      </span>
                    </td>
                    {canManage ? (
                      <td className={`${td} text-end`}>
                        <button
                          type="button"
                          className="cursor-pointer text-sm font-semibold text-[color:var(--aura-secondary-ink)] hover:underline"
                        >
                          {t('users.edit')}
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
