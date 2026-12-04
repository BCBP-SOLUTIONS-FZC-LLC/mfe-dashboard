// IAM reads the queue needs: display names (`POST /users:batch`) and department names (`GET
// /departments`, any member). Both are chunked or cached by the caller; a name that cannot be read is
// shown as "Unknown user" or "Department", never an ID (WF-UX-2).
import type { DepartmentCatalog, PeopleRepository } from '../../domain/repositories/workflow'
import { toDepartmentNames, toNames } from './mappers'
import type { ApiScope } from './scope'

/** The service takes at most 200 IDs per call. */
export const BATCH_LIMIT = 200

/**
 * The SDK's route-template parser reads any `:name` as a path parameter, so `/users:batch` is sent
 * as `/users` plus a parameter whose value is the literal `:batch` (`/api/v1/users%3Abatch`), as
 * mfe-admin does (its LLD §15 #18). The fix belongs in the SDK.
 */
const BATCH_PARAMS = { batch: ':batch' } as const

export function createIamPeople({ client }: ApiScope): PeopleRepository {
  return {
    async namesByIds(ids, { signal }) {
      const unique = [...new Set(ids)]
      const names = new Map<string, string>()
      for (let i = 0; i < unique.length; i += BATCH_LIMIT) {
        const res = await client.post('/v1/users:batch', { params: BATCH_PARAMS, body: { ids: unique.slice(i, i + BATCH_LIMIT) }, signal })
        for (const [id, name] of toNames(res.data)) names.set(id, name)
      }
      return names
    },
  }
}

export function createIamDepartments({ client }: ApiScope): DepartmentCatalog {
  return {
    async names({ signal }) {
      const res = await client.get('/v1/departments', { signal })
      return toDepartmentNames(res.data)
    },
  }
}
