// Workflow problem bodies through the real SDK client and the problem adapter (workflow spec §7.9, §9;
// LLD §11): `code`, `invalid_params` and `trace_id` are read as sent, the platform names work too, and
// every code the task screens have a message for maps to its failure.
import { NetworkError, ProblemError } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createExecutionTasks } from '../../src/infrastructure/api/executionTasks'
import { failureOf, isAborted, isRetryableQueryError, readWorkflowProblem } from '../../src/infrastructure/api/problem'
import { client, problemProblems, stubServer } from './harness'
import * as f from './fixtures'

afterEach(() => vi.unstubAllGlobals())

async function failure(status: number, body: unknown): Promise<unknown> {
  const server = stubServer()
  // The SDK retries a keyed POST on 429/503-class failures, so the same answer comes back each time.
  server.reply(status, body, 4)
  return createExecutionTasks({ client: client() }).claim({ taskId: f.T1, recordVersion: 1, idempotencyKey: 'k' }, { signal: new AbortController().signal }).catch((e: unknown) => e)
}

describe('retrying a keyed action', () => {
  it('after a 503 the retry carries the same Idempotency-Key and the same version', async () => {
    const server = stubServer()
    server.reply(503, f.problem(503, 'UPSTREAM_UNAVAILABLE'))
    server.reply(202, f.task({ record_version: 4 }))
    const result = await createExecutionTasks({ client: client() }).claim({ taskId: f.T1, recordVersion: 3, idempotencyKey: 'one-intent' }, { signal: new AbortController().signal })
    expect(result.accepted).toBe(true)
    expect(server.calls.map((c) => c.headers['idempotency-key'])).toEqual(['one-intent', 'one-intent'])
    expect(server.calls.map((c) => (c.body as { record_version: number }).record_version)).toEqual([3, 3])
  })
})

describe('Workflow problem adapter', () => {
  it('the fixtures are valid ProblemDetails', () => {
    expect(problemProblems('workflow-execution-service', f.problem(409, 'RECORD_VERSION_CONFLICT'))).toEqual([])
  })

  it('reads code, invalid_params and trace_id as the Workflow services send them', async () => {
    const error = await failure(400, f.problem(400, 'bad_request', { invalid_params: [{ name: 'record_version', reason: 'must be at least 1', code: 'MIN' }, { reason: 'no name' }, 'junk'] }))
    expect(error).toBeInstanceOf(ProblemError)
    expect(readWorkflowProblem(error)).toEqual({ status: 400, code: 'BAD_REQUEST', invalidParams: [{ name: 'record_version', reason: 'must be at least 1', code: 'MIN' }], traceId: 'trace-1' })
  })

  it('reads the platform names too (errorCode, validationErrors, traceId)', () => {
    const error = new ProblemError({ type: 't', title: 'x', status: 422, errorCode: 'assignee_ineligible', traceId: 'tr', validationErrors: [{ field: 'user', message: 'gone' }, { field: 'u', message: 'm', code: 'C' }], extensions: {} })
    expect(readWorkflowProblem(error)).toEqual({ status: 422, code: 'ASSIGNEE_INELIGIBLE', invalidParams: [{ name: 'user', reason: 'gone' }, { name: 'u', reason: 'm', code: 'C' }], traceId: 'tr' })
  })

  it('a problem with no code, trace or params still reads', () => {
    const error = new ProblemError({ type: 't', title: 'x', status: 500, extensions: {} })
    expect(readWorkflowProblem(error)).toEqual({ status: 500, invalidParams: [] })
    expect(failureOf(error)).toBe('other')
  })

  it('reads nothing from a failure that is not a problem', () => {
    expect(readWorkflowProblem(new NetworkError('offline'))).toBeUndefined()
    expect(failureOf(new Error('x'))).toBe('other')
  })

  it.each([
    [403, 'NOT_AUTHORIZED_FOR_RESOURCE', 'no_access'],
    [403, 'NOT_ASSIGNEE', 'not_assignee'],
    [409, 'RECORD_VERSION_CONFLICT', 'conflict'],
    [409, 'INVALID_TASK_STATE', 'conflict'],
    [409, 'TASK_ALREADY_CLAIMED', 'already_claimed'],
    [409, 'INVALID_INSTANCE_STATE', 'instance_stopped'],
    [409, 'INSTANCE_ALREADY_TERMINAL', 'instance_stopped'],
    [409, 'IDEMPOTENCY_KEY_REPLAY', 'idempotency'],
    [409, 'IDEMPOTENCY_REQUEST_IN_PROGRESS', 'idempotency'],
    [422, 'ASSIGNEE_INELIGIBLE', 'ineligible'],
    [400, 'OVERRIDE_NO_OP', 'no_op'],
    [503, 'UPSTREAM_UNAVAILABLE', 'unavailable'],
    [503, 'SOMETHING_NEW', 'unavailable'],
    [409, 'SOMETHING_NEW', 'other'],
  ] as const)('%s %s is %s', async (status, code, kind) => {
    expect(failureOf(await failure(status, f.problem(status, code)))).toBe(kind)
  })

  it('retries a read only for no response, a timeout, 429 and 5xx, twice at most', async () => {
    expect(isRetryableQueryError(0, new NetworkError('x'))).toBe(true)
    expect(isRetryableQueryError(2, new NetworkError('x'))).toBe(false)
    for (const status of [429, 500, 503]) expect(isRetryableQueryError(0, await failure(status, f.problem(status, 'X')))).toBe(true)
    for (const status of [400, 403, 409, 422]) expect(isRetryableQueryError(0, await failure(status, f.problem(status, 'X')))).toBe(false)
    expect(isRetryableQueryError(0, new Error('x'))).toBe(false)
  })

  it('an abort is not a failure', () => {
    expect(isAborted(new DOMException('x', 'AbortError'))).toBe(true)
    expect(isAborted(new Error('x'))).toBe(false)
  })
})
