// The composition root: which implementation backs each contract, and the use cases built on them.
// The ticket, member and info contracts run on fixtures. Each Workflow repository (tasks, instances,
// plan, departments, people) runs on a fixture or on the SDK-client adapters in src/infrastructure/api,
// chosen one by one; the Tender repository has no route yet and names nothing. The ticket queue runs
// on Execution (`TaskTicketSource`, the join of LLD §7.9) only when `workflow` is given; the dashboard
// does not pass it yet (open: where the switch lives, and the signed-in user's IAM ID, LLD §15).
import type { ImmutableCache } from '../../application/ports/cache'
import type { WorkflowProblemReader } from '../../application/ports/problems'
import type { ApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'
import type { QueryClient } from '@tanstack/react-query'
import type { DashboardTelemetry } from '../../application/ports/telemetry'
import { ListMembersUseCase } from '../../application/use-cases/ListMembersUseCase'
import { LoadDashboardSummaryUseCase } from '../../application/use-cases/LoadDashboardSummaryUseCase'
import { GetTaskDetailUseCase } from '../../application/use-cases/GetTaskDetailUseCase'
import { ClaimTaskUseCase, DeferTaskUseCase } from '../../application/use-cases/TaskActionUseCases'
import { LoadTicketQueueUseCase } from '../../application/use-cases/LoadTicketQueueUseCase'
import { TaskTicketSource } from '../../application/use-cases/TaskTicketSource'
import type { DashboardInfoRepository, MemberRepository, TicketRepository } from '../../domain/repositories'
import type { DepartmentCatalog, InstanceRepository, PeopleRepository, PlanRepository, TaskEventSource, TaskRepository, TenderRepository } from '../../domain/repositories/workflow'
import { createDefinitionPlan } from '../../infrastructure/api/definitionPlan'
import { createExecutionInstances } from '../../infrastructure/api/executionInstances'
import { createExecutionTasks } from '../../infrastructure/api/executionTasks'
import { createIamDepartments, createIamPeople } from '../../infrastructure/api/iam'
import { createPollingTaskEventSource } from '../../infrastructure/live/pollingTaskEventSource'
import { workflowProblemReader } from '../../infrastructure/api/problem'
import { unavailableTenders } from '../../infrastructure/api/tender'
import { useOpenTender } from '../../infrastructure/federation/tenderRoutes'
import { FixtureDashboardInfoRepository } from '../../infrastructure/fixtures/dashboardInfo'
import { FixtureMemberRepository } from '../../infrastructure/fixtures/members'
import { FixtureTicketRepository } from '../../infrastructure/fixtures/tickets'
import { FixtureDepartmentCatalog, FixtureInstanceRepository, FixturePeopleRepository, FixturePlanRepository, FixtureTaskRepository } from '../../infrastructure/fixtures/workflow'
import { metricsTelemetry } from '../../infrastructure/telemetry/metrics'
import type { Dependencies } from '../../presentation/dependencies'
import { createQueryClient } from './queryClient'
import { queryCache } from './queryCache'

export type WorkflowSource = 'fixture' | 'api'

/** Every repository the Workflow screens use; each is a fixture or the API adapter. */
export type WorkflowRepositories = {
  tasks: TaskRepository
  instances: InstanceRepository
  plan: PlanRepository
  tenders: TenderRepository
  departments: DepartmentCatalog
  people: PeopleRepository
}

export type WorkflowOptions = {
  /** Which repositories use the API (default: all fixtures). */
  sources?: Partial<Record<Exclude<keyof WorkflowRepositories, 'tenders'>, WorkflowSource>>
  /** The SDK client; required when any source is `api`. */
  client?: ApiClient
  /** The mount's QueryClient: the cache behind the join's immutable data (ADR 0010). */
  queryClient?: QueryClient
  /** The workspace slug, for cache keys. */
  slug?: () => string | undefined
  /** The signed-in user's IAM user ID, the assignee filter of the queue. */
  currentUserId?: () => string | undefined
}

export class MissingClientError extends Error {
  override readonly name = 'MissingClientError'
  constructor(source: string) {
    super(`the ${source} repository is set to the API, but no ApiClient was given`)
  }
}

/** The Workflow repositories: a fixture or the API adapter for each, as `sources` says. */
export function createWorkflowRepositories(o: WorkflowOptions = {}): WorkflowRepositories {
  const pick = <T>(name: keyof NonNullable<WorkflowOptions['sources']>, fixture: () => T, api: (client: ApiClient) => T): T => {
    if ((o.sources?.[name] ?? 'fixture') === 'fixture') return fixture()
    if (!o.client) throw new MissingClientError(name)
    return api(o.client)
  }
  return {
    tasks: pick('tasks', () => new FixtureTaskRepository(), (client) => createExecutionTasks({ client })),
    instances: pick('instances', () => new FixtureInstanceRepository(), (client) => createExecutionInstances({ client })),
    plan: pick('plan', () => new FixturePlanRepository(), (client) => createDefinitionPlan({ client })),
    departments: pick('departments', () => new FixtureDepartmentCatalog(), (client) => createIamDepartments({ client })),
    people: pick('people', () => new FixturePeopleRepository(), (client) => createIamPeople({ client })),
    tenders: unavailableTenders,
  }
}

export type Infrastructure = {
  workflow: WorkflowRepositories
  /** The mount's QueryClient: the drawer's queries and the join's cache share it (ADR 0010). */
  queryClient: QueryClient
  cache: ImmutableCache
  problems: WorkflowProblemReader
  /** Where fresh task events come from: window focus and a 30 s poll until the shared live-update client exists (LLD §7.11). */
  taskEvents: TaskEventSource
  /** A hook returning a function that opens a tender (undefined until the workspace is known). */
  useOpenTender: () => ((tenderId: string) => void) | undefined
  /** The signed-in user's IAM user ID; undefined until it is known (LLD §15 item 28). */
  currentUserId: () => string | undefined
  tickets: TicketRepository
  dashboardInfo: DashboardInfoRepository
  members: MemberRepository
  telemetry: DashboardTelemetry
}

/**
 * The default implementations: the in-repo fixtures and the SDK-backed metrics. With `workflow`, the
 * Workflow repositories follow its `sources` and the ticket queue is the join over them.
 */
export function defaultInfrastructure(o: { workflow?: WorkflowOptions } = {}): Infrastructure {
  const workflow = createWorkflowRepositories(o.workflow)
  const w = o.workflow
  const queryClient = w?.queryClient ?? createQueryClient()
  const cache = queryCache(queryClient, w?.slug ?? (() => undefined))
  const currentUserId = w?.currentUserId ?? (() => undefined)
  return {
    workflow,
    queryClient,
    cache,
    problems: workflowProblemReader,
    taskEvents: createPollingTaskEventSource(),
    useOpenTender,
    currentUserId,
    tickets: w ? new TaskTicketSource({ ...workflow, cache, currentUserId, onJoinFailure: (part) => metricsTelemetry.ticketJoinFailed({ part }) }) : new FixtureTicketRepository(),
    dashboardInfo: new FixtureDashboardInfoRepository(),
    members: new FixtureMemberRepository(),
    telemetry: metricsTelemetry,
  }
}

/** The use cases over `infra` (tests pass their own repositories through `overrides`). */
export function createDependencies(overrides: Partial<Infrastructure> = {}): Dependencies {
  const infra = { ...defaultInfrastructure(), ...overrides }
  return {
    useCases: {
      loadTicketQueue: new LoadTicketQueueUseCase(infra.tickets),
      loadDashboardSummary: new LoadDashboardSummaryUseCase(infra.tickets, infra.dashboardInfo),
      listMembers: new ListMembersUseCase(infra.members),
      getTaskDetail: new GetTaskDetailUseCase({ ...infra.workflow, cache: infra.cache, onJoinFailure: (part) => infra.telemetry.ticketJoinFailed({ part }) }),
      claimTask: new ClaimTaskUseCase(infra.workflow.tasks),
      deferTask: new DeferTaskUseCase(infra.workflow.tasks),
    },
    telemetry: infra.telemetry,
    problems: infra.problems,
    taskEvents: infra.taskEvents,
    useOpenTender: infra.useOpenTender,
    currentUserId: infra.currentUserId,
  }
}
