// Contract harness: runs an adapter through the real SDK ApiClient with a stubbed fetch, then checks
// what it sent and what it was given against the vendored Swagger (test/contract/swagger, pinned by
// SHA-256 in PIN.json): the operation exists for the method and path, every query name is declared,
// no identity header is sent, the body validates and carries no field the schema does not know, and
// the answer a fixture stands in for validates against the status' schema. The Workflow files are
// OpenAPI 3; the IAM files are Swagger 2: both are read.
import { createApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'
import Ajv, { type ValidateFunction } from 'ajv'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { vi } from 'vitest'
import { parse } from 'yaml'

export const DIR = join(__dirname, 'swagger')

type Node = Record<string, unknown>
type Schema = Node

export const SERVICES = ['workflow-execution-service', 'workflow-definition-service', 'iam-user-profile', 'iam-catalog-admin'] as const
export type Service = (typeof SERVICES)[number]

const docs = new Map<Service, Node>(SERVICES.map((s) => [s, parse(readFileSync(join(DIR, `${s}.yaml`), 'utf8')) as Node]))

/** Follows `$ref`s (`#/a/b/c`) inside one document. */
function deref(doc: Node, node: unknown): Node | undefined {
  let cur = node as Node | undefined
  for (let i = 0; cur && typeof cur['$ref'] === 'string' && i < 20; i++) {
    cur = (cur['$ref'] as string).slice(2).split('/').reduce<unknown>((n, k) => (n as Node | undefined)?.[k], doc) as Node | undefined
  }
  return cur
}

interface Operation {
  service: Service
  method: string
  /** The Swagger path as written, and the browser path (the base path in front). */
  path: string
  full: string
  regex: RegExp
  queryNames: Set<string>
  headerNames: Set<string>
  bodyRequired: boolean
  bodySchema?: Schema
  responses: Map<string, { schema?: Schema }>
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const
const index: Operation[] = []

for (const [service, doc] of docs) {
  const oas3 = typeof doc['openapi'] === 'string'
  const base = !oas3 && typeof doc['basePath'] === 'string' && doc['basePath'] !== '/' ? (doc['basePath'] as string).replace(/\/$/, '') : ''
  for (const [path, rawItem] of Object.entries(doc['paths'] as Record<string, Node>)) {
    const item = rawItem as Node
    for (const method of METHODS) {
      const op = item[method] as Node | undefined
      if (!op) continue
      const params = [...((item['parameters'] as unknown[]) ?? []), ...((op['parameters'] as unknown[]) ?? [])].map((p) => deref(doc, p)!)
      const full = `${base}${path}`
      const regex = new RegExp(`^${full.split(/(\{[^}]+\})/).map((p) => (p.startsWith('{') ? '[^/]+' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`)
      let bodySchema: Schema | undefined
      let bodyRequired = false
      if (oas3) {
        const rb = deref(doc, op['requestBody'])
        bodySchema = ((rb?.['content'] as Node | undefined)?.['application/json'] as Node | undefined)?.['schema'] as Schema | undefined
        bodyRequired = rb?.['required'] === true
      } else {
        const bp = params.find((p) => p['in'] === 'body')
        bodySchema = bp?.['schema'] as Schema | undefined
        bodyRequired = bp?.['required'] === true
      }
      const responses = new Map<string, { schema?: Schema }>()
      for (const [status, r] of Object.entries(op['responses'] as Record<string, unknown>)) {
        const res = deref(doc, r)
        const schema = oas3 ? (((res?.['content'] as Node | undefined)?.['application/json'] as Node | undefined)?.['schema'] as Schema | undefined) : (res?.['schema'] as Schema | undefined)
        responses.set(status, schema ? { schema } : {})
      }
      const named = (where: string) => new Set(params.filter((p) => p['in'] === where).map((p) => String(p['name']).toLowerCase()))
      index.push({ service, method: method.toUpperCase(), path, full, regex, queryNames: named('query'), headerNames: named('header'), bodyRequired, ...(bodySchema ? { bodySchema } : {}), responses })
    }
  }
}

/** The operation a concrete call matches, preferring the path with the most literal characters. */
export function findOperation(method: string, pathname: string): Operation {
  const hits = index.filter((o) => o.method === method && o.regex.test(pathname))
  if (hits.length === 0) throw new Error(`no Swagger operation for ${method} ${pathname}`)
  hits.sort((a, b) => b.full.replace(/\{[^}]+\}/g, '').length - a.full.replace(/\{[^}]+\}/g, '').length)
  return hits[0]!
}

const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false })
const validators = new Map<string, ValidateFunction>()

/**
 * The Execution Swagger writes `nullable: true` beside an `allOf` with no `type` (`override_map`),
 * which a strict validator refuses; drop `nullable` where there is no `type` to qualify.
 */
function sanitize<T>(node: T): T {
  if (Array.isArray(node)) return node.map(sanitize) as T
  if (node === null || typeof node !== 'object') return node
  const o = node as Record<string, unknown>
  const out = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, sanitize(v)]))
  if ('nullable' in out && !('type' in out)) delete out['nullable']
  return out as T
}

function validator(service: Service, schema: Schema): ValidateFunction {
  const doc = docs.get(service)!
  const key = `${service}:${JSON.stringify(schema)}`
  let v = validators.get(key)
  if (!v) {
    v = ajv.compile(sanitize({ ...schema, components: doc['components'], definitions: doc['definitions'] }))
    validators.set(key, v)
  }
  return v
}

/** The declared properties of a schema, through `$ref` and `allOf`; `open` when extra keys are allowed. */
function shape(doc: Node, schema: unknown): { props: Record<string, Schema>; open: boolean; known: boolean } {
  const s = deref(doc, schema)
  if (!s) return { props: {}, open: true, known: false }
  let props = (s['properties'] as Record<string, Schema> | undefined) ?? {}
  let open = s['additionalProperties'] !== undefined && s['additionalProperties'] !== false
  let known = s['properties'] !== undefined
  for (const part of (s['allOf'] as unknown[] | undefined) ?? []) {
    const p = shape(doc, part)
    props = { ...props, ...p.props }
    open ||= p.open
    known ||= p.known
  }
  return { props, open, known }
}

/** Keys in `value` the schema does not declare (an object with properties and no `additionalProperties`). */
function unknownKeys(doc: Node, schema: unknown, value: unknown, path: string): string[] {
  const s = deref(doc, schema)
  if (!s || value === null || typeof value !== 'object') return []
  if (Array.isArray(value)) return value.flatMap((v, i) => unknownKeys(doc, s['items'], v, `${path}[${i}]`))
  const { props, open, known } = shape(doc, s)
  if (!known) return []
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => (k in props ? unknownKeys(doc, props[k], v, `${path}.${k}`) : open ? [] : [`${path}.${k}`]))
}

function problems(service: Service, schema: Schema | undefined, value: unknown, what: string): string[] {
  if (!schema) return []
  const doc = docs.get(service)!
  const validate = validator(service, schema)
  const out: string[] = []
  if (!validate(value)) out.push(...(validate.errors ?? []).map((e) => `${what}${e.instancePath} ${e.message}`))
  out.push(...unknownKeys(doc, schema, value, what).map((k) => `${k} is not in the Swagger`))
  return out
}

export interface Captured {
  method: string
  /** The path as the server would route it: percent-decoded, with the `/api` prefix. */
  pathname: string
  rawPath: string
  query: [string, string][]
  headers: Record<string, string>
  body: unknown
}

export interface Conformance {
  service: Service
  swaggerPath: string
  problems: string[]
}

const IDENTITY_HEADERS = ['x-user-id', 'x-tenant-id', 'x-tenant-roles', 'x-departments', 'x-plan', 'x-feature-flags', 'x-residency-mode', 'x-auth-time']

/** Whether a captured call, and the answer it was given, conform to the Swagger. */
export function conformance(call: Captured, answer: { status: number; body?: unknown }): Conformance {
  const hit = findOperation(call.method, call.pathname)
  const out: string[] = []
  for (const [name] of call.query) if (!hit.queryNames.has(name.toLowerCase())) out.push(`query ${name} is not declared by ${hit.method} ${hit.path}`)
  for (const h of IDENTITY_HEADERS) if (h in call.headers) out.push(`identity header ${h} must never be sent`)
  if (hit.bodySchema) {
    if (call.body === undefined) {
      if (hit.bodyRequired) out.push(`${hit.method} ${hit.path} needs a body`)
    } else out.push(...problems(hit.service, hit.bodySchema, call.body, 'request'))
  } else if (call.body !== undefined) out.push(`${hit.method} ${hit.path} takes no body`)
  const response = hit.responses.get(String(answer.status))
  if (!response) out.push(`${hit.method} ${hit.path} declares no ${answer.status} answer`)
  else if (response.schema && answer.body !== undefined) out.push(...problems(hit.service, response.schema, answer.body, `answer ${answer.status}`))
  else if (response.schema && answer.status !== 204) out.push(`${answer.status} should carry a body`)
  return { service: hit.service, swaggerPath: hit.path, problems: out }
}

/** Replaces fetch: records each request and answers with what `reply` queued. */
export function stubServer() {
  const calls: Captured[] = []
  const answers: { status: number; body?: unknown }[] = []
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input instanceof Request ? input : new URL(String(input), 'http://localhost/'), init)
    const url = new URL(req.url)
    const text = await req.text()
    calls.push({
      method: req.method,
      pathname: decodeURIComponent(url.pathname),
      rawPath: url.pathname,
      query: [...url.searchParams.entries()],
      headers: Object.fromEntries(req.headers.entries()),
      body: text ? JSON.parse(text) : undefined,
    })
    const a = answers.shift() ?? { status: 200, body: {} }
    return a.status === 204 || a.body === undefined
      ? new Response(null, { status: a.status })
      : new Response(JSON.stringify(a.body), { status: a.status, headers: { 'content-type': a.status >= 400 ? 'application/problem+json' : 'application/json' } })
  })
  return {
    calls,
    /** Queues the answer to the next request (`times` for the SDK's own retries). */
    reply(status: number, body?: unknown, times = 1) {
      for (let i = 0; i < times; i++) answers.push({ status, ...(body !== undefined ? { body } : {}) })
    },
  }
}

export const client = () => createApiClient({ mfe: 'dashboard' })

/** The `ProblemDetails` schema of a Workflow service validates `body`. */
export function problemProblems(service: Service, body: unknown): string[] {
  return problems(service, { $ref: '#/components/schemas/ProblemDetails' }, body, 'problem')
}
