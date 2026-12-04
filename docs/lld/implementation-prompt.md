# Implementation Prompt: mfe-dashboard, Workflow tasks (Planned (WF))

Paste the prompt below into a fresh Claude Code session started in the `mfe-dashboard` checkout, with the sibling repos (`mfe-admin`, `web-shell`, `mfe-tender`) and the shared `docs/` folder beside it. It was written against [mfe-dashboard-lld.md](mfe-dashboard-lld.md) v1.23 and the Workflow Product and Screen Specification v0.1 (1 Dec 2026). If either changes, update this prompt with it.

Notes:
- It builds the **Planned (WF)** parts of the LLD: the workflow spec's phase 1a (B1 My Tickets / Review / Approval from Execution, B2 read, claim and send back). Phase 3 (All Tenders In Flight, Reassign) and the user-management redirect are gated behind explicit checks.
- It stops at known blockers (LLD §15 items 22–28) and asks instead of inventing.
- It ends by waiting for a go-ahead. Delete the last sentence to let the session start straight away.

---

````text
You are extending `mfe-dashboard`, the dashboard Module Federation remote (container `dashboard`, ownerDomain `portal`, v0.4.0) of the Tender Management SaaS platform. The ticket queue now runs on fixtures. Your job is to replace those fixtures with the Workflow Execution Service's tasks, and to add the B2 task drawer, exactly as the LLD's **Planned (WF)** sections describe. Work from the design documents, not from memory.

## Source of truth (read first, in this order)
1. docs/lld/mfe-dashboard-lld.md (v1.23). Read §15 items 1 and 20–28 first, then §6.4, §7.9–§7.11, §8, §10, §11, §13, §14, plus every row and paragraph marked "Planned (WF)".
2. /Users/balaji/BCBP/xpertpms/docs/workflow-product-screen-spec.md v0.1 (the workflow spec). It wins over the LLD on any Workflow matter. Read §2 (model and statuses), §3 (WF-UX-1…15), §5.4, §6 B1 and B2, §7 (shared components), §8 (live events), §9 (errors), §11.2 and §14.
3. The Workflow Swagger in /Users/balaji/BCBP/xpertpms/docs/workflow-swagger/:
   - workflow-execution-service.yaml: listTasks, getTask, claimTask, completeTask, deferTask, reassignTask, listInstances, getInstance, and the schemas TaskSummary, TaskDetail, AssignmentRecord, InstanceDetail and ProblemDetails.
   - workflow-definition-service.yaml: getVersionNodes and the schemas VersionNodes, PlanNode and PlanWait.
   - workflow-stream-gateway.yaml: read it for the event contract only; this remote opens no stream.
   Every path already starts with /api/v1.
4. The repo's own rules: .claude/CLAUDE.md, .claude/architecture.md, docs/adr/0001–0009 (ADR 0002 says server state goes through the SDK's useApi), ARCHITECTURE.md and docs/observability/metrics.md.
5. Sibling repos, as read-only references:
   - ../mfe-admin is the model for the API side. Copy its approach to adapters on the SDK ApiClient with route templates, its reader/mapper split with MappingError, its pinned-Swagger contract tests (test/contract, PIN.json), its problem reader, the user batcher, the interim identity components (ADR 0003) and its use of SDK `navigate`.
   - ../web-shell is the host. Look at its role map in src/domain/rules/permissions.ts, its remote routes and its SDK version.
   - ../mfe-tender is the target of "Open in tender".
6. The IAM screen spec (/Users/balaji/BCBP/xpertpms/docs/iam-product-screen-spec.md) for P-9 (department members), P-12 (level labels), GET /departments and POST /users:batch.

Where the LLD, the workflow spec, the Swagger and a sibling repo disagree, say so and ask; do not silently pick one. LLD §15 item 28 already lists the known disagreements. Once code exists, the code wins over the LLD: when you diverge, update the LLD and its revision history in the same change.

## Scope
Build in this order (spec phase 1a):
- The domain: TicketItem changes and new types (LLD §3 "Planned (WF) additions", §6.4), and the rules toTicket, slaStateOf, view rules by stageType, applyTaskEvent and assignmentLabel. Test every rule on both paths.
- Ports: TaskRepository, InstanceRepository, PlanRepository, TenderRepository, PeopleRepository, DepartmentCatalog and TaskEventSource.
- Adapters in infrastructure/api: Execution tasks and instances, Definition version nodes, and IAM people and departments, plus a Workflow problem adapter that reads `code ?? errorCode`, `invalid_params ?? validationErrors` and `trace_id ?? traceId`. Each needs contract tests against vendored, SHA-256-pinned copies of the three Workflow YAMLs (and the IAM files it uses).
- LoadTicketQueueUseCase as the join (LLD §7.9):
  - Two listTasks calls (READY and IN_PROGRESS), each followed by next_cursor up to the budget. A list ends only when next_cursor is absent.
  - Task rows render first; joined fields show skeleton text.
  - A join pool of 6, with ID-keyed caches for instance core fields and version nodes.
  - Server-side filters for department_id and due_before; role and tender filters run client-side and the list says "Showing matches in loaded tickets".
  - If a join fails, keep the row and mark it "Details unavailable".
- Views (LLD §6.4):
  - my-tickets: every open task.
  - awaiting-review: stageType `review`. awaiting-approval: stageType `approve`, with the step-up banner kept.
  - delegated: hidden, or "Coming soon".
  - The SLA rule includes `none`. KPI counts show "+" while a list has more pages.
- B2 task drawer (LLD §7.10), opened by `?task=<id>`:
  - Read the task with getTask. Show the people and their history, with payload_json never rendered raw.
  - Open in tender: use SDK navigate('tenders', …). Until Tender defines a deep-link path, link to the tender's page.
  - Claim and Send back: send the task's record_version and a fresh Idempotency-Key per click. Show "Submitting…" until the change lands.
  - Map errors exactly as in LLD §11.
- Freshness until the shared live-update client exists (LLD §7.11, §15 item 24):
  - A TaskEventSource adapter that reloads on window focus and polls every 30 s while the page is visible.
  - applyTaskEvent written and tested against the spec §8.2 event shapes, so a real stream can be plugged in later without touching anything above infrastructure.
- Metrics: extend docs/observability/metrics.md first, then the code. Possible additions are a join-failure count and task-action outcomes. Keep the existing portal_dashboard_* contract.

Do NOT build:
- Mark complete (hidden until WF-FE-Q6).
- The Delegated To Me data (WF-FE-Q15).
- Your own EventSource or SSE ticket minting. This is a hard rule: it would burn the 5-streams-per-user cap.
- A Tender batch adapter that calls a route not in any spec. TenderRepository gets an "unavailable" implementation and every row shows "Tender details unavailable" with no partial-failure banner.
- Any C7, D or E screen, anything in web-shell, mfe-admin or mfe-tender, and notifications (no API).

Gated, so ask me before starting:
- Phase 3, All Tenders In Flight and Reassign: these need `manage:workflow-runs` in web-shell's role map (§15 item 23).
- The user-management redirect and deletion (§15 item 20): wait until mfe-admin's E1 is deployed.
- Dropping this remote's own frame (§15 item 21).

## Blockers to check before writing feature code (stop and report if unmet)
1. Platform packages (§15 item 22): this repo is on 1.0.0-alpha.6; web-shell 0.5.0 and mfe-admin are on 1.0.0-alpha.10. Propose the upgrade as its own first change. Move the SDK, webpack-preset and eslint-plugin together, never newer than web-shell's, with a CHANGELOG entry, and note it needs a matching web-shell deploy. Check that useApiClient, useSessionContext, navigate and useCurrentUser behave as mfe-admin relies on them.
2. Server state (§15 item 26): ADR 0002 (useApi, no cache) does not cover a join with shared ID-keyed caches. Present both options with trade-offs:
   (a) a cache behind the repositories, keeping useApi;
   (b) TanStack Query, as mfe-admin's ADR 0001 does.
   Wait for my choice, then write the ADR before §7.9 code.
3. Permissions (§15 item 23): `act:tasks` is not in web-shell's map. useHasPermission('act','tasks') would hide Claim and Send back for everyone. Do not hard-code a role or grant around it. Report it, keep the actions behind the check, and draft (without applying) the web-shell change for me to raise.
4. User identity (§15 item 28): find how the signed-in user's IAM user ID (the gateway's x-user-id) is read through the SDK. listTasks?assignee_user_id needs it. If the SDK does not expose it, stop and ask.
5. Swagger versus spec (§15 item 28): before writing the claim/lead UI, report the AssigneeMode wording conflict and the node_key format difference, with the exact Swagger lines.
6. ApiClient limits (mfe-admin §15 #18): `/users:batch` may be sent as `users%3Abatch`. Reuse mfe-admin's workaround or finding; do not invent a new one.

## Architecture rules (unchanged; enforce with the existing tooling)
- Layers, per LLD §3:
  - app: may import every layer.
  - presentation: application, domain, shared.
  - application: domain and shared only; no React, SDK or browser APIs.
  - domain: nothing (pure TypeScript).
  - infrastructure: application, domain, shared.
  - shared: nothing.
  `npm run arch-lint`, test/unit/architecture/layers.test.ts and test/unit/sdk/dependency-rules.test.ts must stay green. Extend them rather than loosen them.
- Every Workflow and IAM call is an infrastructure adapter on the SDK ApiClient with route templates. Never send identity, roles, departments or plan headers (WF-UX-1). Never show a UUID; fall back to "Unknown user", "Department" and "Tender details unavailable" (WF-UX-2).
- Every mutation sends the record_version you read and one Idempotency-Key per user intent, reused only on automatic retry.
  - On 409, re-read; never retry blindly.
  - A 202 means accepted, not done.
  - A 503 means nothing changed (WF-UX-4, 5, 6, 13).
  - Retry only on 429 or 503, and only for reads or keyed calls.
- Engine codes stay upper case in the domain. Map them to labels in presentation, and show an unknown code as sent. Keep the task, instance, SLA and version vocabularies apart.
- Use the SDK only through public subpaths. No raw storage, console, role literals, dangerouslySetInnerHTML or tokens.
- i18n: every new string goes in src/app/configuration/locales/en.json, and the catalog test must pass with no unused keys.
- Times are UTC on the wire and rendered with formatDate in the user's locale and time zone. Keep CalendarDay only for the delegation period.
- Accessibility: the drawer is a dialog with useFocusTrap, Escape and focus return, plus a live status for "Submitting…". Extend the axe browser suite to cover the drawer.

## Build order (one small, reviewable change each, with tests)
0. The alpha.10 upgrade, plus the ADR for server state, once I have chosen (blockers 1 and 2).
1. Domain types and rules, with both-path tests. Keep the existing fixture views working: map fixtures through the new TicketItem.
2. Ports, adapters, mappers and the Workflow problem adapter, plus test/contract with the pinned Swagger copies and a `contracts:check` script (copy mfe-admin's approach).
3. The join use case and its caches. Wire dependencies.ts so each repository can switch between fixture and API independently. The standalone page and the tests keep the fixtures.
4. Dashboard views on the new data: load states, the "Details unavailable" row, the "+" counts, client-side-filter wording and the SLA chip with `none`.
5. The B2 drawer: read first, then Claim and Send back, with the error mapping from LLD §11.
6. The freshness adapter (focus plus a 30 s poll) and applyTaskEvent.
7. Hardening: e2e against a fake Execution (including a 202 followed by the event, a 409 conflict and a 403 on the drawer), Playwright and axe on the drawer, the metrics test, and docs (LLD revision, ARCHITECTURE.md, CHANGELOG [Unreleased] in the repo's format, README).

## Working rules
- After each step, run `npm run lint`, `npm run arch-lint`, `tsc`, `npm run test:ci` (95% gate, and every src/domain file above 90%) and `npm run test:browser` when the UI changed.
- Do not invent routes or fields. If something is not in the workflow spec or the Swagger, stop and list it against the spec's WF-FE-Q numbers.
- Do not resolve LLD open items yourself. Record the dependency and carry on where you can.
- The working tree already has uncommitted changes (the Admin menu: CHANGELOG, AppShellLayout, features/admin, federation, tests). Leave them alone, and do not stage, revert or commit them.
- Never commit secrets. Do not commit, push or open PRs unless I ask.
- Keep the LLD accurate. When something is built, turn its "Planned (WF)" marks into the as-built text and add a revision-history row.

## Definition of done for this milestone
- Inside web-shell, with the API repositories switched on against a fake Execution, Definition and IAM:
  - My Tickets, Awaiting My Review and Awaiting My Approval show joined rows.
  - Join failures keep their rows.
  - The B2 drawer opens from a row and from `?task=`, and Claim and Send back work end to end with the right 202, 200 and 409 handling.
- The fixture standalone page still works.
- Lint, arch-lint, types, the coverage gate, contract tests, the browser and axe suites and the image smoke test are green.
- A short report lists what remains blocked: act:tasks in the role map, the shared live-update client, the Tender batch and deep link, WF-FE-Q1, Q3, Q6, Q15 and Q16, and the item 28 discrepancies.

Start by reading the documents, then reply with:
1. which of blockers 1–6 you confirmed, could not confirm, or found resolved;
2. the two server-state options with your recommendation;
3. a step-0 and step-1 plan listing the exact files you will create or change;
4. any contradictions between the LLD, the workflow spec, the Swagger and the sibling repos.

Wait for my go-ahead before writing code.
````
