// Definition version nodes over the SDK ApiClient (`getVersionNodes`). A published version never
// changes, so callers cache the answer by version ID for the session.
import type { PlanRepository } from '../../domain/repositories/workflow'
import { toPlanNodes } from './mappers'
import type { ApiScope } from './scope'

export function createDefinitionPlan({ client }: ApiScope): PlanRepository {
  return {
    async nodes(workflowId, versionId, { signal }) {
      const res = await client.get('/v1/workflows/:id/versions/:version_id/nodes', { params: { id: workflowId, version_id: versionId }, signal })
      return toPlanNodes(res.data)
    },
  }
}
