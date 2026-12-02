// Execution instances over the SDK ApiClient (`getInstance`, `listInstances`).
import type { InstanceRepository } from '../../domain/repositories/workflow'
import { toInstanceCore, toInstancePage } from './mappers'
import type { ApiScope } from './scope'

export function createExecutionInstances({ client }: ApiScope): InstanceRepository {
  return {
    async get(instanceId, { signal }) {
      const res = await client.get('/v1/instances/:id', { params: { id: instanceId }, signal })
      return toInstanceCore(res.data)
    },
    async list(q, { signal }) {
      const res = await client.get('/v1/instances', { query: { status: q.status, cursor: q.cursor, limit: q.limit }, signal })
      return toInstancePage(res.data)
    },
  }
}
