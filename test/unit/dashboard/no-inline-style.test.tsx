// The image's CSP is `style-src 'self'`: an inline `style` attribute is a violation in WebKit (and the SLA
// donut once was one). Nothing this remote renders may carry one: colours and sizes are classes, or
// SVG presentation attributes. The browser suite cannot see this in WebKit, which also reports a
// <select> (an engine quirk), so it is checked here, with the filter and task drawers open.
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from '../../../src/app/App'

const styled = () => [...document.querySelectorAll('[style]')].map((e) => `${e.tagName.toLowerCase()} style="${e.getAttribute('style')}"`)

describe('no inline style attribute', () => {
  it('on the dashboard, the SLA overview and the open filter drawer', async () => {
    window.history.replaceState({}, '', '/t/acme/dashboard')
    render(<App />)
    await screen.findByText('IT Infrastructure Modernization')
    await screen.findByText('SLA Overview')
    expect(styled()).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    await screen.findByRole('dialog', { name: 'Filters' })
    expect(styled()).toEqual([])
  })

  it('in the task drawer', async () => {
    window.history.replaceState({}, '', '/t/acme/dashboard?task=task-1')
    render(<App />)
    await screen.findByRole('heading', { level: 2, name: 'Legal review' })
    await waitFor(() => expect(screen.getByText(/Assigned by the workflow/)).toBeInTheDocument())
    expect(styled()).toEqual([])
  })

  it('draws the SLA donut from SVG circles, one per non-empty share', async () => {
    window.history.replaceState({}, '', '/t/acme/dashboard')
    render(<App />)
    const total = await screen.findByText('Total Tickets')
    const donut = total.closest('div.relative')!.querySelector('svg')!
    expect(donut.querySelectorAll('circle').length).toBeGreaterThanOrEqual(2) // the track and at least one share
    expect(donut).toHaveAttribute('aria-hidden', 'true')
  })
})
