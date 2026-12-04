// PageLayout: the page outlet and nothing else (the shell draws the frame). A page's render error
// replaces only the page and clears when the path changes; each page's search box is labelled; the
// standalone page keeps its config when it already has one.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PageLayout from '../../../src/app/layouts/PageLayout'
import { FALLBACK_ENVIRONMENT, standaloneIdentity, startStandalone } from '../../../src/infrastructure/configuration/standalone'
import { SearchField } from '../../../src/presentation/components/SearchField'
import { withDependencies } from '../../fixtures/dependencies'
import { startPlatform } from '../../fixtures/platform'

describe('search field', () => {
  it('is labelled for screen readers, not only by its placeholder, and reports what is typed', async () => {
    const onChange = vi.fn()
    render(<SearchField value="" onChange={onChange} label="Search tickets, tenders, clients..." />)
    const box = screen.getByRole('searchbox', { name: 'Search tickets, tenders, clients...' })
    expect(box).toHaveAttribute('placeholder', 'Search tickets, tenders, clients...')
    await userEvent.type(box, 'a')
    expect(onChange).toHaveBeenCalledWith('a')
  })
})

describe('startStandalone when the page already has a config', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps it and fetches nothing (one page, one config)', async () => {
    startPlatform({ identity: standaloneIdentity(FALLBACK_ENVIRONMENT) })
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await startStandalone()
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('page layout', () => {
  function Broken(): never {
    throw new Error('page render failed')
  }

  it('draws no navigation, header, user menu or logout of its own', () => {
    render(
      <MemoryRouter initialEntries={['/ok']}>
        <Routes>
          <Route element={<PageLayout />}>
            <Route path="ok" element={<p>Healthy page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
      { wrapper: withDependencies() },
    )
    expect(screen.getByRole('main')).toHaveTextContent('Healthy page')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('fills the page area under the shell header (--shell-header-height), on the page canvas', () => {
    const { container } = render(
      <MemoryRouter>
        <Routes>
          <Route element={<PageLayout />}>
            <Route index element={<p>x</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
      { wrapper: withDependencies() },
    )
    const root = container.firstElementChild as HTMLElement
    expect(root.className).toContain('min-h-[calc(100dvh-var(--shell-header-height,0px))]')
    expect(root.className).toContain('bg-aura-canvas')
  })

  it('replaces only the page on a render error, and clears when the path changes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <MemoryRouter initialEntries={['/broken']}>
        <Routes>
          <Route element={<PageLayout />}>
            <Route path="broken" element={<Broken />} />
            <Route path="ok" element={<p>Healthy page</p>} />
          </Route>
        </Routes>
        <Link to="/ok">go ok</Link>
      </MemoryRouter>,
      { wrapper: withDependencies() },
    )
    const main = screen.getByRole('main')
    expect(within(main).queryByText('Healthy page')).not.toBeInTheDocument()
    expect(main.textContent).not.toBe('')

    await userEvent.click(screen.getByRole('link', { name: 'go ok' }))
    expect(within(screen.getByRole('main')).getByText('Healthy page')).toBeInTheDocument()
  })
})
