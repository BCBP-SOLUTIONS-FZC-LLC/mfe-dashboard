// What presentation needs from the layers below: the use cases (application) and telemetry (an
// application port). Pages call use cases (`useCases.loadTicketQueue.execute(...)`); they never see a
// repository or an implementation. The composition root (src/app/providers) builds them.
import { createContext, useContext, type ReactNode } from 'react'
import type { WorkflowProblemReader } from '../application/ports/problems'
import type { TaskEventSource } from '../domain/repositories/workflow'
import type { DashboardTelemetry } from '../application/ports/telemetry'
import type { ListMembersUseCase } from '../application/use-cases/ListMembersUseCase'
import type { GetTaskDetailUseCase } from '../application/use-cases/GetTaskDetailUseCase'
import type { ClaimTaskUseCase, DeferTaskUseCase } from '../application/use-cases/TaskActionUseCases'
import type { LoadDashboardSummaryUseCase } from '../application/use-cases/LoadDashboardSummaryUseCase'
import type { LoadTicketQueueUseCase } from '../application/use-cases/LoadTicketQueueUseCase'

export type UseCases = {
  loadTicketQueue: LoadTicketQueueUseCase
  loadDashboardSummary: LoadDashboardSummaryUseCase
  listMembers: ListMembersUseCase
  getTaskDetail: GetTaskDetailUseCase
  claimTask: ClaimTaskUseCase
  deferTask: DeferTaskUseCase
}

export type Dependencies = {
  useCases: UseCases
  telemetry: DashboardTelemetry
  problems: WorkflowProblemReader
  taskEvents: TaskEventSource
  /** A hook returning a function that opens a tender, or undefined until the workspace is known. */
  useOpenTender: () => ((tenderId: string) => void) | undefined
  /** The signed-in user's IAM user ID, or undefined while it is not known. */
  currentUserId: () => string | undefined
}

const DependenciesContext = createContext<Dependencies | null>(null)

export function DependenciesProvider({ value, children }: { value: Dependencies; children: ReactNode }) {
  return <DependenciesContext.Provider value={value}>{children}</DependenciesContext.Provider>
}

/** The dependencies an outer provider supplies, or null (the composition root then supplies its own). */
export function useProvidedDependencies(): Dependencies | null {
  return useContext(DependenciesContext)
}

export function useDependencies(): Dependencies {
  const deps = useContext(DependenciesContext)
  if (!deps) throw new Error('useDependencies: render inside DependenciesProvider (src/app/App.tsx provides it)')
  return deps
}
