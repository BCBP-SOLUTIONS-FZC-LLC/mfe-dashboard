// The join of tasks with the services that name their IDs (LLD §7.9), shared by the ticket queue and the
// task drawer: instance core fields and version nodes (immutable, cached by ID), department names, and
// tender fields. A failed read marks the task `failed`; it never hides it.
import type { InstanceCore, PlanNode, TaskJoin, WorkflowTask } from '../../domain/entities/task'
import type { DepartmentCatalog, InstanceRepository, PlanRepository, TenderRepository } from '../../domain/repositories/workflow'
import { mapPool } from '../../shared/async/mapPool'
import type { ImmutableCache } from '../ports/cache'
import type { JoinPart } from '../ports/telemetry'

/** Concurrent join calls. */
export const JOIN_POOL = 6

const FAILED = Symbol('failed')
type Joined<T> = T | typeof FAILED

export type TaskJoinerDeps = {
  instances: InstanceRepository
  plan: PlanRepository
  tenders: TenderRepository
  departments: DepartmentCatalog
  cache: ImmutableCache
  poolSize?: number
  /** Called once per failed read (not per affected row): the metric `ticket_join_failures`. */
  onJoinFailure?: (part: JoinPart) => void
}

export class TaskJoiner {
  private readonly d: TaskJoinerDeps

  constructor(deps: TaskJoinerDeps) {
    this.d = deps
  }

  async join(tasks: readonly WorkflowTask[], signal: AbortSignal): Promise<Map<string, TaskJoin>> {
    const { instances, plan, tenders, departments, cache } = this.d
    const size = this.d.poolSize ?? JOIN_POOL
    // Cached reads are shared by every caller that asks for the same key at the same time (the queue, the
    // summary, the drawer), and they read immutable data. They must not carry one caller's abort signal:
    // when that caller is superseded the read would fail for all the others. A caller that is aborted
    // stops waiting (below) and the read finishes for the cache.
    const shared = { signal: new AbortController().signal }
    const guard = async <T>(part: JoinPart, load: () => Promise<T>): Promise<Joined<T>> => {
      try {
        return await load()
      } catch (error) {
        if (signal.aborted) throw error
        this.d.onJoinFailure?.(part)
        return FAILED
      }
    }

    const instanceIds = [...new Set(tasks.map((t) => t.instanceId))]
    const cores = new Map<string, Joined<InstanceCore>>()
    const departmentsLoaded = guard('department', () => cache.remember(['departments'], () => departments.names(shared)))
    await mapPool(instanceIds, size, async (id) => void cores.set(id, await guard('instance', () => cache.remember(['instance', id], () => instances.get(id, shared)))), signal)

    const versions = new Map<string, InstanceCore>()
    for (const core of cores.values()) if (core !== FAILED) versions.set(core.workflowVersionId, core)
    const nodes = new Map<string, Joined<readonly PlanNode[]>>()
    await mapPool([...versions], size, async ([versionId, core]) => void nodes.set(versionId, await guard('plan', () => cache.remember(['nodes', versionId], () => plan.nodes(core.workflowId, versionId, shared)))), signal)

    const subjectIds = [...new Set([...cores.values()].flatMap((c) => (c === FAILED ? [] : [c.subjectId])))]
    const tenderNames = subjectIds.length > 0 ? await guard('tender', () => tenders.byIds(subjectIds, { signal })) : new Map()
    const names = await departmentsLoaded
    signal.throwIfAborted()

    const out = new Map<string, TaskJoin>()
    for (const task of tasks) {
      const core = cores.get(task.instanceId)
      const planNodes = core && core !== FAILED ? nodes.get(core.workflowVersionId) : undefined
      const node = planNodes && planNodes !== FAILED ? planNodes.find((n) => n.nodeKey === task.nodeKey) : undefined
      const tender = core && core !== FAILED && tenderNames !== FAILED ? tenderNames.get(core.subjectId) : undefined
      const failed = core === undefined || core === FAILED || planNodes === FAILED || planNodes === undefined || !node || names === FAILED || tenderNames === FAILED
      out.set(task.id, {
        instance: core === FAILED ? null : core,
        node: node ?? null,
        departmentName: names === FAILED || !task.departmentId ? null : (names.get(task.departmentId) ?? null),
        tender: tender ?? null,
        ...(failed ? { failed: true } : {}),
      })
    }
    return out
  }
}
