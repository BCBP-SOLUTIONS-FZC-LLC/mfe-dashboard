// The production build of the standalone page in Chromium, Firefox and WebKit under the image's CSP and
// Trusted Types (test/browser/server.mjs serves dist/ as nginx does). Standalone there is no shell, so
// there is no frame either (the shell draws the sidebar, header, user menu and sign-out): the page is the
// dashboard alone, on the fixtures. The user is anonymous and permissions deny all, so All Tenders and
// User management are hidden (covered by test/e2e and web-shell's contract suite, which mount the remote
// in the shell). What only a real browser proves: no CSP violation or Trusted Types refusal, no request
// to /api or /otel (the page has no identity and the data is fixtures), deep routes that reload, the
// container the shell loads, and WCAG 2.1 A and AA.
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { wcagViolations } from './axe'

/** The first visible match: the page also renders some text in a layout hidden at this width. */
const shown = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first()

const csp = (page: Page) => page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)

test.beforeEach(async ({ page, request }) => {
  await request.get('/__test/reset')
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] }
    w.__csp = []
    document.addEventListener('securitypolicyviolation', (e) => w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`))
  })
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  // The summary (KPI counts) and the first ticket load have finished.
  await expect(shown(page, 'IT Infrastructure Modernization')).toBeVisible()
})

test.afterEach(async ({ request, browserName }) => {
  const state = await (await request.get('/__test/state')).json()
  // WebKit reports `style-src-attr` whenever a <select> is created under a strict style-src, even in a plain
  // page with no script of ours (checked): an engine quirk with no visible effect. Every other report counts.
  // Inline style attributes of our own are kept out by test/unit/dashboard/no-inline-style.test.tsx.
  const reports = (state.cspReports as string[]).filter((r) => !(browserName === 'webkit' && r.includes('style-src-attr')))
  expect(reports, 'reports at /csp-report').toEqual([])
  expect(state.requests, 'any /api or /otel request: the standalone page has no identity').toEqual([])
})

test('switches views and shows each queue', async ({ page }) => {
  const review = page.getByRole('button', { name: /Awaiting My Review/ }).first()
  await review.click()
  await expect(review).toHaveAttribute('aria-pressed', 'true')
  await expect(shown(page, 'Offshore Wind Substation')).toBeVisible()
  await page.getByRole('button', { name: /Delegated To Me/ }).first().click()
  await expect(shown(page, 'From Arjun R')).toBeVisible()
  await expect(page.getByRole('button', { name: /All Tenders In Flight/ })).toHaveCount(0)
})

test('filters, clears, and searches the ticket list', async ({ page }) => {
  const filters = page.getByRole('button', { name: /^Filters/ })
  await filters.click()
  const dialog = page.getByRole('dialog', { name: 'Filters' })
  await dialog.getByLabel('Deadline').selectOption('overdue')
  await dialog.getByLabel('Tender').selectOption({ label: 'Hardware' })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(filters).toBeFocused()
  await expect(shown(page, 'No tickets found')).toBeVisible()
  await page.getByRole('button', { name: 'Clear Filters →' }).first().click()
  await expect(shown(page, 'IT Infrastructure Modernization')).toBeVisible()

  await page.getByRole('searchbox').fill('zzzz-no-match')
  await expect(shown(page, 'No matching tickets')).toBeVisible()
  await page.getByRole('searchbox').fill('')
  await expect(shown(page, 'Hardware Integration Project')).toBeVisible()
})

test('loads without a CSP violation, a console error or a failed request', async ({ page }) => {
  const problems: string[] = []
  const failed: string[] = []
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  page.on('requestfailed', (r) => failed.push(r.url()))
  await page.reload()
  await expect(shown(page, 'IT Infrastructure Modernization')).toBeVisible()
  expect(await csp(page)).toEqual([])
  expect(failed).toEqual([])
  expect(problems).toEqual([])
})

test('serves the remote entry the shell loads, and its runtime configuration', async ({ request }) => {
  const config = await request.get('/config/runtime.json')
  expect(config.status()).toBe(200)
  const entry = await request.get('/remoteEntry.js')
  expect(entry.status()).toBe(200)
  expect((await entry.text()).startsWith('var __platform_mfe_dashboard;')).toBe(true)
  expect((await request.get('/config/nope.json')).status()).toBe(404) // a missing file is a 404, never index.html
})

test('is usable at a narrow width: nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 })
  await page.goto('/dashboard')
  await expect(shown(page, 'IT Infrastructure Modernization')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
})

test('reloads a nested route: its assets load (root-absolute) and an unknown path returns to the dashboard', async ({ page }) => {
  await page.goto('/dashboard/anything/deeper')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(page).toHaveURL(/\/dashboard$/)
})

// axe is an injected script, which Trusted Types refuse: these cases load the page without its CSP (?nocsp).
test.describe('WCAG 2.1 AA (axe-core)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard?nocsp')
    await expect(shown(page, 'IT Infrastructure Modernization')).toBeVisible()
  })

  test('the dashboard has no violations', async ({ page }) => {
    expect(await wcagViolations(page)).toEqual([])
  })

  test('the open filter drawer has no violations', async ({ page }) => {
    await page.getByRole('button', { name: /^Filters/ }).click()
    await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible()
    expect(await wcagViolations(page)).toEqual([])
  })

  test('the open task drawer has no violations', async ({ page }) => {
    // Standalone runs on the Workflow fixtures, so ?task=task-1 opens a real drawer (no actions: no user).
    await page.goto('/dashboard?task=task-1&nocsp')
    const drawer = page.getByRole('dialog', { name: 'Legal review' })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByText('Assigned by the workflow')).toBeVisible()
    expect(await wcagViolations(page)).toEqual([])
    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)
  })
})
