// The page outlet and nothing more, as mfe-admin's AdminLayout (docs/lld/app-chrome-handoff.md §9).
// web-shell draws the frame: the sidebar (the Dashboard, Tenders and Admin links), the header bar on a
// narrow screen, the user menu (My account, Switch workspace, Sign out) and the banners. So this remote
// draws no navigation, header, logo, user menu, theme picker or sign-out of its own. It fills the page
// area under the shell's header (`--shell-header-height`, 0 when the shell publishes none), with the
// page canvas the shell uses. A page's render error replaces only the page, so the shell's sidebar
// still works; the boundary clears when the path changes.
import { Outlet, useLocation } from 'react-router-dom'
import { MFEErrorBoundary } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../shared/constants/app'

export default function PageLayout() {
  const { pathname } = useLocation()
  return (
    <div className="min-h-[calc(100dvh-var(--shell-header-height,0px))] bg-aura-canvas p-4 font-sans text-aura-text md:p-6">
      <main className="min-w-0">
        <MFEErrorBoundary mfe={APP_ID} resetKeys={[pathname]}>
          <Outlet />
        </MFEErrorBoundary>
      </main>
    </div>
  )
}
