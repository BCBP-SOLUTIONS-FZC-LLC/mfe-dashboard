// Keyboard behaviour of the filter drawer (focus trap, focus returned on close). The user menu and the
// theme picker went with the frame: web-shell draws those.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from '../../../src/app/App'

function mount() {
  window.history.replaceState({}, '', '/t/acme/dashboard')
  render(<App />)
  return userEvent.setup()
}

describe('filter drawer', () => {
  it('keeps focus inside while open and returns it to the Filters button', async () => {
    const user = mount()
    const open = await screen.findByRole('button', { name: /^Filters/ })
    await user.click(open)

    const dialog = screen.getByRole('dialog', { name: 'Filters' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    const first = document.activeElement
    await user.keyboard('{Shift>}{Tab}{/Shift}')
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    await user.tab()
    expect(document.activeElement).toBe(first)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(open).toHaveFocus()
  })
})
