// The composition root: inside web-shell (a router is already there) the Workflow and IAM repositories are the
// SDK-client adapters, called as the signed-in user; with no router (the standalone page) they are fixtures.
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '@bcbp-solutions-fzc-llc/frontend-sdk/testing'
import App from '../../src/app/App'
import { startPlatform } from '../fixtures/platform'

afterEach(() => vi.restoreAllMocks())

describe('App composition', () => {
  it('inside the shell, reads the user\'s tasks from Execution with their IAM user ID, and shows no fixture tickets', async () => {
    window.history.replaceState({}, '', '/t/acme/dashboard')
    const platform = startPlatform({ user: { sub: 'user-42', name: 'Ada' } })
    const seen: URL[] = []
    mockApi({
      'GET /v1/tasks': (req) => {
        seen.push(new URL(req.url))
        return Response.json({ items: [], next_cursor: null })
      },
    })
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App />
      </MemoryRouter>,
      { wrapper: platform.Wrapper },
    )
    await waitFor(() => expect(seen.length).toBeGreaterThan(0))
    expect(seen.every((u) => u.searchParams.get('assignee_user_id') === 'user-42')).toBe(true)
    expect(screen.queryByText('IT Infrastructure Modernization')).not.toBeInTheDocument()
    platform.reset()
  })

  it('standalone (no router, no gateway), shows the fixtures and calls no API', async () => {
    window.history.replaceState({}, '', '/dashboard')
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    render(<App />)
    expect(await screen.findByText('IT Infrastructure Modernization')).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
