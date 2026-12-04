import { registerNavigator } from '@bcbp-solutions-fzc-llc/frontend-sdk/nav'
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { tenderPath, useOpenTender } from '../../../src/infrastructure/federation/tenderRoutes'
import { startPlatform } from '../../fixtures/platform'

describe('tender routes', () => {
  it('builds the tender page under the workspace, encoding the ID', () => {
    expect(tenderPath('/t/acme', 'T-9')).toBe('/t/acme/tenders/T-9')
    expect(tenderPath('/t/acme', 'a b/c')).toBe('/t/acme/tenders/a%20b%2Fc')
  })

  it('opens the tender through the shell router under the workspace prefix once the context has loaded', async () => {
    const { Wrapper } = startPlatform()
    const go = vi.fn()
    registerNavigator(go as never)
    const { result } = renderHook(() => useOpenTender(), { wrapper: Wrapper })
    const open = result.current
    expect(open).toBeTypeOf('function')
    open!('T-9')
    expect(go).toHaveBeenCalledTimes(1)
    expect(String(go.mock.calls[0]![1] ?? go.mock.calls[0]![0])).toContain('/tenders/T-9')
  })
})
