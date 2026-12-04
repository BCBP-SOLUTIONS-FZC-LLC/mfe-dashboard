// App mounted by the shell: the shell draws the frame (sidebar, header, user menu, sign-out), so the
// remote draws only its page, reads nothing for chrome, and ignores the optional props older shells send.
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../../src/app/App'
import { startPlatform } from '../../fixtures/platform'

describe('App mounted by the shell (platform SDK)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('draws the page only: no navigation, banner, user menu, theme picker or sign-out', async () => {
    window.history.replaceState({}, '', '/t/test/dashboard')
    const platform = startPlatform({ user: { sub: 'u-1', name: 'Ada Lovelace', email: 'ada.lovelace@example.com' } })
    render(<App />, { wrapper: platform.Wrapper })
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ada|Logout|Sign out|Choose theme/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    platform.reset()
  })

  it('accepts the optional userLabel and onLogout props and ignores them (the contract stays)', async () => {
    window.history.replaceState({}, '', '/t/test/dashboard')
    const onLogout = vi.fn()
    render(<App userLabel="grace.hopper@example.com" onLogout={onLogout} />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByText(/grace/i)).not.toBeInTheDocument()
    expect(onLogout).not.toHaveBeenCalled()
  })
})
