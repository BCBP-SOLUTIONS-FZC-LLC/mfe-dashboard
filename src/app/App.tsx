// The module the shell mounts (./App), and the page the standalone build renders (src/main.tsx).
// The signed-in user, sign-out, the workspace and the route templates come from the platform SDK:
// the shell's singleton inside web-shell, the SDK's anonymous defaults standalone. Props the shell
// passes still win, so a shell that sends userLabel/onLogout keeps working unchanged.
import { QueryClientProvider } from '@tanstack/react-query'
import { useApiClient, useCurrentUser, useSessionContext } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useInRouterContext } from 'react-router-dom'
import { DashboardRoutes, workspaceBasename, type DashboardRoutesProps } from './routes/DashboardRoutes'
import { DependenciesProvider, useProvidedDependencies } from '../presentation/dependencies'
import { createDependencies, defaultInfrastructure, type WorkflowOptions } from './providers/dependencies'
import './configuration/i18n'
import './styles/index.css'

/** ./App's props (the shell's contract): both optional. */
export type DashboardAppProps = DashboardRoutesProps

export { workspaceBasename }

/** Every Workflow repository on the API: what runs inside web-shell, where the SDK client, the user and the gateway exist. */
const API_SOURCES: NonNullable<WorkflowOptions['sources']> = { tasks: 'api', instances: 'api', plan: 'api', departments: 'api', people: 'api' }

/**
 * The composition root's implementations, unless an outer provider (a test) supplies its own, and the
 * mount's QueryClient (ADR 0010): one per mount, shared by the join's cache and the drawer's queries,
 * cleared when the mount goes. Inside web-shell (a router is already there) the Workflow and IAM
 * repositories are the SDK-client adapters; standalone there is no gateway or identity, so they are fixtures.
 */
function WithDependencies({ children }: { children: ReactNode }) {
  const provided = useProvidedDependencies()
  const inShell = useInRouterContext()
  const Compose = inShell && !provided ? ApiDependencies : FixtureDependencies
  return <Compose provided={provided}>{children}</Compose>
}

/** The signed-in user and workspace, which arrive after the first render; the repositories read them when they run. */
class Latest {
  userId: string | undefined
  slug: string | undefined
  set(userId: string | undefined, slug: string | undefined) {
    this.userId = userId
    this.slug = slug
  }
}

type ComposeProps = { provided: ReturnType<typeof useProvidedDependencies>; children: ReactNode }

function Provide({ infra, deps, provided, children }: ComposeProps & { infra: ReturnType<typeof defaultInfrastructure>; deps: ReturnType<typeof createDependencies> }) {
  useEffect(() => () => infra.queryClient.clear(), [infra])
  return (
    <QueryClientProvider client={infra.queryClient}>
      <DependenciesProvider value={provided ?? deps}>{children}</DependenciesProvider>
    </QueryClientProvider>
  )
}

function FixtureDependencies({ provided, children }: ComposeProps) {
  const [own] = useState(() => {
    const infra = defaultInfrastructure()
    return { infra, deps: createDependencies(infra) }
  })
  return <Provide infra={own.infra} deps={own.deps} provided={provided}>{children}</Provide>
}

function ApiDependencies({ provided, children }: ComposeProps) {
  const client = useApiClient()
  // The user and the workspace load after the first render: the repositories read them when they run.
  const [latest] = useState(() => new Latest())
  const sub = useCurrentUser()?.sub
  const workspace = useSessionContext()?.slug
  // A layout effect runs before any child's effect, so the first load already sees both.
  useLayoutEffect(() => {
    latest.set(sub, workspace)
  }, [latest, sub, workspace])
  const [own] = useState(() => {
    const infra = defaultInfrastructure({ workflow: { sources: API_SOURCES, client, slug: () => latest.slug, currentUserId: () => latest.userId } })
    return { infra, deps: createDependencies(infra) }
  })
  return <Provide infra={own.infra} deps={own.deps} provided={provided}>{children}</Provide>
}

export default function App(props: DashboardAppProps) {
  return (
    <WithDependencies>
      <AppRoutes {...props} />
    </WithDependencies>
  )
}

function AppRoutes(props: DashboardAppProps) {
  if (useInRouterContext()) {
    return <DashboardRoutes {...props} />
  }

  // The SDK does not share react-router-dom, so the remote runs its own router under the shell's
  // workspace prefix, worked out as the shell does (bootstrap.tsx). Standalone there is no config.
  const basename = workspaceBasename(window.location.pathname)
  return (
    <BrowserRouter {...(basename ? { basename } : {})}>
      <Routes>
        <Route path="/dashboard/*" element={<DashboardRoutes {...props} />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
