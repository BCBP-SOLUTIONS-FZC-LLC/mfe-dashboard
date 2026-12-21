import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/app/App'
import { withDependencies } from '../fixtures/dependencies'

describe('dashboard flows', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('filters tickets and searches them, with no frame of its own (the shell draws it)', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
      { wrapper: withDependencies() },
    )

    expect(screen.getAllByText('Updating…').length).toBeGreaterThan(0)
    expect(await screen.findByText('IT Infrastructure Modernization')).toBeInTheDocument()
    expect(screen.getByText(/Tickets are retained below/)).toBeInTheDocument()
    expect(screen.getByText('Tender Details Unavailable')).toBeInTheDocument()
    expect(screen.getAllByText(/Last updated: 1 min ago/).length).toBeGreaterThan(0)

    await user.click(screen.getAllByRole('button', { name: /Awaiting My Review/ })[0]!)
    expect(await screen.findByText('Offshore Wind Substation')).toBeInTheDocument()
    expect(screen.queryByText(/Tickets are retained below/)).not.toBeInTheDocument()
    expect(screen.queryByText('Tender Details Unavailable')).not.toBeInTheDocument()
    // The shell draws the frame: no sidebar, header, user menu, theme picker or logout here.
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Logout|Sign out/ })).not.toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: /Awaiting My Approval/ })[0]!)
    expect(await screen.findByText('Hospital Campus Redevelopment')).toBeInTheDocument()
    // A fresh login (no MFA window in the session context): no step-up needed.
    expect(screen.queryByText(/MFA re-authentication required/)).not.toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: /Delegated To Me/ })[0]!)
    expect(await screen.findByText('From Arjun R')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: /All Tenders In Flight/ })[0]!)
    expect(await screen.findByText('Software Development Framework')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Filters/ }))
    // A press on the backdrop is outside the drawer: useDismiss closes it.
    await user.click(screen.getByTestId('filters-backdrop'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Filters/ }))
    const dialog = screen.getByRole('dialog', { name: 'Filters' })
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'Approver')
    await user.selectOptions(within(dialog).getByLabelText('Status'), 'Open')
    await user.selectOptions(within(dialog).getByLabelText('Department'), 'Operations')
    await user.selectOptions(within(dialog).getByLabelText('Deadline'), 'Overdue')
    await user.selectOptions(within(dialog).getByLabelText('Tender'), 'Hardware')
    await user.click(screen.getByRole('button', { name: 'Close filters panel' }))
    await user.click(screen.getByRole('button', { name: /^Filters/ }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('No tickets found')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Clear Filters →' })[0]!)
    expect(await screen.findByText('Data Centre — Tier IV')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear Filters →' }))

    await user.click(screen.getAllByRole('button', { name: 'My Tickets' })[0]!)
    await user.click(screen.getByRole('button', { name: /^Filters/ }))
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('Data Centre — Tier IV')).toBeInTheDocument()

    await user.type(screen.getByRole('searchbox'), 'zzzz-no-match')
    expect(screen.getByText('No matching tickets')).toBeInTheDocument()
    await user.clear(screen.getByRole('searchbox'))
    expect(screen.getByText('Hardware Integration Project')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled())

  }, 30000)

  it('searches users', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/user-management']}>
        <App />
      </MemoryRouter>,
      { wrapper: withDependencies() },
    )

    expect(screen.getByRole('heading', { name: 'User management' })).toBeInTheDocument()
    // Members load through the MemberRepository (listMembers).
    expect(await screen.findByText('Invited')).toBeInTheDocument()
    expect(screen.getByText('Disabled')).toBeInTheDocument()

    await user.type(screen.getByRole('searchbox'), 'priya.n')
    expect(screen.getByText('Priya N')).toBeInTheDocument()
    expect(screen.queryByText('Arjun R')).not.toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'Engineering')
    expect(screen.getByText('Samuel K')).toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'Approver')
    expect(screen.getByText('Arjun R')).toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'nobody-here')
    expect(screen.getByText(/No users match/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Invite user' }))

    await user.clear(screen.getByRole('searchbox'))
    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0]!)
  })

  it('redirects a standalone visit onto the dashboard routes', async () => {
    window.history.replaceState({}, '', '/unknown')
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'User management' })).not.toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('keeps the last-updated label counting and leaves the filter drawer open for other keys', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-27T12:00:00Z'))
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
      { wrapper: withDependencies() },
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    expect(screen.getAllByText('Last updated: 1 min ago').length).toBeGreaterThan(0)

    // No re-render needed: the label refreshes itself (useNow, every 30 s).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4 * 60_000)
    })
    expect(screen.getAllByText('Last updated: 4 mins ago').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Enter' })
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
