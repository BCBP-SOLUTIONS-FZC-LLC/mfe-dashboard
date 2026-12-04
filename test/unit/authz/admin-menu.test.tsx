// useAdminMenu: which of the admin remote's sections a user may open (the permissions the admin remote
// uses). Nothing renders it since this remote's sidebar went (web-shell draws the Admin sub-menu), so
// this stays only with the hook.
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useAdminMenu } from '../../../src/presentation/features/admin/useAdminMenu'
import { startPlatform } from '../../fixtures/platform'

function menu(permissions: readonly `${string}:${string}`[]) {
  const platform = startPlatform({ permissions })
  return renderHook(() => useAdminMenu(), { wrapper: platform.Wrapper }).result.current.map((i) => i.id)
}

describe('useAdminMenu', () => {
  it('is empty without any admin permission', () => {
    expect(menu([])).toEqual([])
  })

  it('lists the sections the permissions allow, in the admin remote’s order', () => {
    expect(menu(['read:members', 'read:audit'])).toEqual(['users', 'departments', 'audit'])
    expect(menu(['manage:members', 'manage:sso', 'manage:tenant-settings', 'read:audit'])).toEqual(['users', 'departments', 'groupMappings', 'settings', 'audit'])
  })
})
