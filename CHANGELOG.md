# Changelog

All notable changes to this remote are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html) as [VERSIONING.md](VERSIONING.md) applies it to the runtime contract: the container, `./App`, shared modules, routes, permissions, `runtime.json`, image paths, metrics.

**How releases map to this file:**
- **Sections:** each Git tag `vX.Y.Z` has a dated `## [X.Y.Z] - YYYY-MM-DD` section. `release.yml` refuses a tag without one and uses its text as the GitHub Release notes.
- **Versions:** `package.json` `version` matches the latest section.
- **What needs a line:** a pull request that changes `src/`, dependencies, the `Dockerfile`, `nginx/`, `rsbuild.config.ts` or `index.html` adds a line under `[Unreleased]` (`changelog-check.yml`).
- **Released sections are not edited.** They are what each release shipped. A later fix appears in a later section, with a *(Previously: …)* note when it reverses something.

**Conventions:**
- **Entries:** each starts with a **bold lead**, says what changed and why, and names the files, tests or ADRs involved.
- **Grouping in `[Unreleased]`:** entries are grouped into themed, dated subsections (`### Changed (YYYY-MM-DD — topic, #PR)`), newest first.
- **At cut time:** the subsections merge into `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed` and `Security`.
- **End of `[Unreleased]`:** *Known gaps* and *Current architecture notes* describe the state of `main`.

## [Unreleased]

### Changed (2026-12-21 — Workflow and IAM repositories on the real APIs)

- **Inside web-shell the composition root now uses the API adapters** for tasks, instances, plan (Execution, Definition), departments and people (IAM), through the SDK client (`useApiClient`), called as the signed-in user (`useCurrentUser().sub`) in the session's workspace. Before, `App` always built fixtures. Standalone (no router, no gateway) and tests that supply their own dependencies still get fixtures. Dashboard KPIs, notifications, delegation and members stay fixtures until their APIs exist; "Open in tender" keeps the tender-less fallback. `app/App.tsx`; `test/e2e/app-wiring.test.tsx`. (Previously: `defaultInfrastructure()` with no options, so the shipped queue was `FixtureTicketRepository`.)

### Added (2026-12-21 — Traces through the SDK)

- **Spans for the ticket load and the task claim / send-back** (`dashboard.ticket_load`, `dashboard.task_claim`, `dashboard.task_send_back`) through the SDK's `withSpan` only, in `src/infrastructure/telemetry/tracing.ts`, reached by `DashboardTelemetry.trace`. Attributes are `view` and `trigger`, never an ID. Spans are no-ops until the shell starts tracing, so the standalone page records none. `dependency-rules.test.ts` now fails on `withSpan`, `getTracer` or a `traceparent` outside that file. Logs (`getLogger`) and metrics (`getServiceMeter`) already went through the SDK only.

### Changed (2026-12-21 — Docs match the master-CSS styling)

- **README, ARCHITECTURE, LLD, ADR 0008/0009, the constitution assessment and `.claude/CLAUDE.md` no longer describe daisyUI or `aura.css`**, which #56 removed; the unused `daisyui` dependency is removed too.

### Added (2026-12-21 — Evidence roll-up and drafting paths)

- **`rollUpEvidenceTier`** (`domain/rules/evidence.ts`): the lowest tier wins and any `NOT_COMPUTED` or unknown value makes the roll-up `NOT_COMPUTED`. **Drafting path builders** (`infrastructure/federation/draftingRoutes.ts`) for the Section, run and approval routes of the LLM screen spec §4.2. Neither is wired to the UI yet: a task row carries section and deliverable names, not the `sectionRef`, `generationId` or `deliverableId` the routes need.

### Fixed (2026-12-18 — Standalone page colour tokens, #57)

- **The standalone page defines its own Aura tokens again** (`src/app/styles/standalone-tokens.css`, imported by `bootstrap/main.tsx` only). Dropping `aura.css` left the standalone page with no `--aura-*` variables (the master CSS lives in web-shell), so surfaces were transparent and axe's `color-contrast` failed on the dashboard and both drawers. Inside web-shell its master CSS still applies and the remote ships no tokens. The file sets `--shell-filter-color` to the AA violet `#7329e0` (web-shell's `#8b5cf6` is 4.2:1 on white).

### Changed (2026-12-18 — Dependencies and platform packages to latest)

- **Platform packages `1.0.0-alpha.10` → `1.0.0-alpha.12`** (`frontend-sdk`, `webpack-preset`, `eslint-plugin`, and the SDK peer range), the same version as web-shell. **All other dependencies to latest**, including `@testing-library/jest-dom` 8, TypeScript native 7.1, Playwright 1.66, `dependency-cruiser` 18.9 and `@rsbuild/core` 2.3.10. Lint, arch-lint, build, `test:ci` (98.9% statements) and `test:browser` (axe) pass.

### Changed (2026-12-18 — Evidence tier on task rows)

- **`evidenceGrade` (free text) replaced by `evidenceTier`:** the closed `SUPPORTED` / `PARTIAL` / `INSUFFICIENT` / `NOT_COMPUTED` set. `TicketRow` shows it first among the chips, with a text label and green / amber / red / grey-outline tone; an unknown value reads "Not graded". Fixtures use the four values; LLD §7 says why `llm.*` frames are ignored (`src/domain/entities/ticket.ts`, `TicketRow.tsx`, `en.json`, `presentational.test.tsx`). **`normalizeEvidenceTier`** (`src/domain/rules/evidence.ts`) is the one place a value from outside is mapped: absent or null → no badge, anything outside the four → `NOT_COMPUTED`. New tests: `test/unit/domain/evidence.test.ts`, `test/unit/dashboard/evidence-tier.test.tsx`. `IconEvidenceGrade` renamed `IconEvidence`.
- **Docs aligned:** LLD (revision 1.32, item 22 done on `main`), README, ARCHITECTURE and its diagram, VERSIONING's `main` row, `.claude/` and `test/README.md`.
- **Audit:** `npm audit fix` clears the dev-tool advisories (`vite`, `cross-spawn`, `ws`, `terser`, `minimatch`); the `minimatch` override is `^11.0.18`. Runtime dependencies had none.

### Changed (2026-12-05 — Dependency bumps and a fixture fix, #44, #48, #50, #51)

- **Actions and base image bumped in one branch:** `docker/login-action` 4.7.0 → 4.8.0, `github/codeql-action` 4.39.1 → 4.39.5, `sigstore/cosign-installer` 4.1.2 → 4.1.4 (`.github/workflows/ci.yml`, `release.yml`) and the `node` base image digest (`Dockerfile`).
- **Fixed a time-dependent fixture:** `task-2`'s due time was fixed at 2026-12-03, so it read as breached once that day passed and two live-update tests failed. It is now seven days from load (`src/infrastructure/fixtures/workflow.ts`).

### Changed (2026-12-01 — Platform packages alpha.10, ADR 0010)

- **Platform packages `1.0.0-alpha.6` → `1.0.0-alpha.10`** (frontend-sdk, webpack-preset, eslint-plugin, and the SDK peer range), the version web-shell 0.5.0 and mfe-admin use. Needs a matching web-shell deploy. `package.json`, `package-lock.json`; lint, arch-lint, types and unit tests pass unchanged (LLD §15 item 22).
- **ADR 0010: TanStack Query for the Workflow task join**, amending ADR 0002 for B1/B2 only (LLD §15 item 26). No code yet; the dependency arrives with the first code that uses it.

### Changed (2026-12-16 — More mock data in the local mock API)

- **`scripts/mock-workflow-api.mjs`** serves 40 tasks by default (the eight special ones are unchanged) and `MOCK_TASKS=<n>` sets the count (`MOCK_TASKS=250` exceeds the dashboard's 100-row budget per status, for the "n+" counts and cursor paging). Generated: six step kinds (review, approve, prep, draft, compliance, commercial; six plan nodes), five departments, ten people, due times from overdue to none, `all` tasks, tasks assigned to someone else only (the assignee filter), closed tasks (COMPLETED, DEFERRED, SUPERSEDED), every assignment-history kind, and PAUSED and DEGRADED instances. `test/contract/mock-api.contract.test.ts` checks every generated task and instance against the pinned Swagger.

### Added (2026-12-16 — OWASP Dependency-Check in the pipeline)

- **`Validate / Dependencies`** (`.github/workflows/validate-dependencies.yml`, `.github/scripts/dependency-check.sh`, `config/dependency-check-suppressions.xml`; the same scanner and rules as mfe-workflow-designer and commercial-billing-service): OWASP Dependency-Check on `package-lock.json`, production dependencies only, pinned CLI (version and SHA-256 checked before it runs), **blocking at CVSS 7.0**, suppressions only in the XML file (one CVE per entry, with reason, owner and expiry), NVD data cached between runs, HTML and JSON report uploaded. It runs in parallel with the other validations and gates the image push (`ci.yml`) and the release build (`release.yml`); the PR summary lists it. **Needs the repository secret `NVD_API_KEY`**: without it the job fails by design.

### Added (2026-12-16 — A local stack with an Envoy gateway)

- **`docker-compose.yml`** (modelled on mfe-operator's): `gateway` (`envoyproxy/envoy:v1.34.1`, `dev/envoy/envoy.yaml`, port 5018) in front of `mock-api`, and `dashboard-remote` (nginx, 5002). The gateway routes the Workflow and IAM paths to the mock, answers `/healthz` and CORS for web-shell and the standalone page, returns 404 (never the SPA) for anything else, and, like the platform gateway, **sets the identity headers itself and overwrites any the client sends** (a fixed development user; the token is not validated).
- **`scripts/mock-workflow-api.mjs`** (`npm run mock-api`): a stateful in-memory mock of Execution tasks and instances, Definition version nodes and the IAM reads (users batch, departments), with a few awkward tasks (overdue, no due time, a contested claim, a forbidden one, a flaky one). `test/contract/mock-api.contract.test.ts` runs it and checks every answer against the pinned Swagger, so it cannot drift from the real services.
- Not wired yet: the dashboard still runs on its fixtures; this stack is what the switch to the API (LLD §15 items 23, 28) will run against.

### Added (2026-12-16 — Tests aligned with mfe-operator's: smoke suite, three browsers, CSP and Trusted Types)

- **Smoke suite** (`test/smoke`, `npm run test:smoke`, `vitest.smoke.config.ts`; modelled on mfe-operator's): GET-only checks of the served remote against `SMOKE_BASE_URL`: the document and its scripts (external, same-origin, immutable, no source maps), the SPA rule, `remoteEntry.js` (container global, CORS, integrity against the manifest entry the build wrote), every chunk, `runtime.json` validated by the SDK (and, live, that it names the target environment), and the security headers. CI's `smoke-tests.sh` runs it in image mode (the `Smoke tests` job now installs dependencies first); a localhost URL is the image, any other is a deployment.
- **Browser suite on the image's CSP:** `test/browser/server.mjs` serves `dist/` as nginx does (the image's CSP plus Trusted Types, the SPA rule, the dev runtime config) and records every `/api`, `/otel` and `/csp-report` request; the suite runs in **Chromium, Firefox and WebKit** (CI installs all three) and every test ends by asserting nothing was requested and no CSP report was sent. New cases: no CSP violation, console error or failed request on load; `remoteEntry.js` and `runtime.json`; no sideways scroll at 360px. axe also runs the `best-practice` tag.
- **Scripts:** `typecheck`, `metrics-check`.
- **Fixed, found by the new suites:** (1) the SLA donut set its colours in an inline `style` attribute, which WebKit blocks under the image's `style-src 'self'` (an empty donut in Safari); it is now SVG (`unit/dashboard/no-inline-style.test.tsx` keeps inline styles out). (2) The two drawers were `<aside role="dialog">`, a role that element may not have (axe `aria-allowed-role`); they are `<div role="dialog">`.
- **Known:** Firefox could not be launched on the development Mac (the installed build fails to start), so it was not run locally; CI runs it on Linux. WebKit ignores one report, `style-src-attr` from creating a `<select>`, which WebKit raises under a strict `style-src` even in a page with no script of ours (documented in `test/README.md`).

### Changed (2026-12-02 — One page style across the Dashboard, User management and the drawers)

- **Shared styles** (`src/presentation/theme/styles.ts`): the same classes mfe-admin's screens use, so a user moving between `/dashboard` and `/admin` sees one product: the card (`rounded-[18px]`, white edge, `shadow-dash`), the data table (`tableWrap`, `table`, `th`, `tr`, `td`, `tdMessage`), the field (`input`), the page title (`text-xl font-semibold`, subtitle below), the buttons (`btnPrimary`, `btnOutline`) and the drawer (a `bg-black/40` blurred scrim, a `max-w-md` panel with `shadow-2xl`).
- **Applied to:** the Dashboard (title, ticket cards, right-panel cards, state cards, the Filters button, the filter drawer and its fields), User management (title, Invite button, the table), the search field (now the shared field, not a pill) and the task drawer (scrim, panel, buttons, reason field). One difference from mfe-admin: `btnPrimary` is `bg-aura-secondary` (violet, passes WCAG 2.1 AA with white text), where mfe-admin's `bg-aura-primary` is recoloured by the shell to `#8b5cf6` (4.2:1). The KPI cards and view pills keep their own colours (they are this page's design).

### Removed (2026-12-02 — The remote's own frame: header and sidebar, LLD §15 item 21)

- **No frame of its own**, aligned with web-shell's layout (and with mfe-admin): `AppShellLayout` is replaced by `PageLayout`, the page outlet only (`min-h` under `--shell-header-height`, the page canvas, the per-page `MFEErrorBoundary`). The sidebar, its Admin group, the header, the logo, the user menu, the theme picker, the notification bell, the availability control, the language item and the sign-out are gone: web-shell draws the frame, the user menu and the sign-out.
- **Search moves into the page:** `DashboardPage` and `UserManagementPage` own their search state and render a `SearchField` (the shell's header has none); the outlet context is gone.
- **Removed code:** `ThemePicker`, `BrandLogo` and the three logo images, the theme preference (`infrastructure/storage`, `shared/ui/themes`, the `appTheme`/`themeMode` keys), `GetDashboardInfoUseCase` and `useDashboardInfo`, `goToSignIn` (`infrastructure/auth/signIn.ts`), and the `menu` mode of `useDismiss`. The remote no longer consumes the SDK's `/storage` module.
- **Consequences:** the standalone page (`npm run dev`) has no frame and no logout, and its theme is whatever the page sets; the header's notification count is gone (the right panel still shows unread notifications); `./App`'s `userLabel` and `onLogout` props stay optional and are ignored. Tests: the removed chrome's tests are gone, `test/unit/app/page-layout.test.tsx` and `sdk-app.test.tsx` assert the frame is not drawn, and the axe suite no longer has a dark-theme check (its theme control went; that check was the pre-existing failure).
- **Left in place:** `useAdminMenu` (and its test and `nav.admin.*` keys) is now unused, since the shell draws the Admin sub-menu; delete it when convenient.

### Changed (2026-12-02 — Theme aligned with web-shell)

- **Fonts:** Inter only, as web-shell (it dropped Geist): `@fontsource-variable/geist` and its import are removed, and `tailwind.config.js` is byte-identical to the shell's (`Inter Variable` first).
- **Tokens and base size:** the page canvas is `#f5f6f8`, `--shell-canvas` is added (light `#f5f6f8`, dark `#241858`), and the root font size is 14px, the size every remote's rem sizes follow inside the shell (the standalone page was 16px, so it looked larger than the same page in the shell). The ink tokens for brand-coloured text stay.
- **Ticket row breakpoint:** at 14px the card's container-query breakpoints (rem) are smaller in pixels, so the row layout started too early and squeezed the title; it now starts at `@6xl` (72rem of the card) instead of `@4xl`.
- **Standalone page rules:** web-shell's `.shell-page` rules (placeholder `#bcc1c9`, primary buttons `#8b5cf6`, highlight pink `#ff4fa3` on `border-aura-primary` and notices, the selected tab) are mirrored under `#app` in `src/app/styles/index.css`, so the standalone page looks as the remote does in the shell. Not mirrored: the shell's font override (not needed) and its select chevron (this remote draws its own).

### Fixed (2026-12-02 — Shared join reads and aborted callers)

- **A superseded load no longer fails the loads that share its reads.** `TaskJoiner`'s cached reads (instance fields, version nodes, department names) took the first caller's abort signal, so when that caller was superseded (two loads at once, or the drawer closing) every caller sharing the in-flight read got `AbortError` and its rows read "Details unavailable". Found by running the app (the drawer showed no department). The cached reads now use no caller's signal; an aborted caller stops waiting and the read finishes for the cache. Test: `test/unit/application/task-ticket-source.test.ts`.

### Added (2026-12-02 — Hardening: metrics, an end-to-end suite and docs, build step 7)

- **Metrics** (`docs/observability/metrics.md` first, then `src/infrastructure/telemetry/metrics.ts`): `portal_dashboard_ticket_join_failures_total` (`part`: instance, plan, department, tender; one per failed read), `portal_dashboard_task_actions_total` (`action`: claim, send_back; `outcome`: success, failure for the engine's 4xx, error for a fault), and a third load `trigger` value, `automatic` (focus, the 30 s poll, a live event that needs a reload), so polling no longer counts as `initial`. `DashboardTelemetry` gains `ticketJoinFailed` and `taskActionFinished`. Nothing is recorded until the Workflow repositories run on the API.
- **End-to-end on the real adapters** (`test/e2e/workflow-api.test.tsx`): the mounted App, the SDK client and the API repositories against a stateful fake Execution, Definition and IAM that serves bodies valid for the pinned Swagger. It covers the queue join, a row whose instance cannot be read, the drawer's people and history, a 403 on the read, Claim with a 202 that is applied later and its event, an already-committed 202, a lost race (`TASK_ALREADY_CLAIMED`), a stale version (`RECORD_VERSION_CONFLICT`), a 503 retried by the SDK with the same key, Send back, live events, and that no identity header is ever sent.
- **Docs:** LLD §6.4 and §7.9–§7.11 say what is built and where it differs, with revision 1.30; ARCHITECTURE.md (data freshness, decisions), `.claude/architecture.md`, README (commands) and `test/README.md` are aligned. The Workflow work of phase 1a is built and switched off: see LLD §15 items 20–28 and `docs/lld/workflow-handoff-open-blockers.md`.

### Added (2026-12-01 — Fresh tasks: focus, a 30 s poll and live events, build step 6)

- **Freshness until the shared live-update client exists** (LLD §7.11, §15 item 24): `createPollingTaskEventSource` (`src/infrastructure/live/pollingTaskEventSource.ts`, behind the `TaskEventSource` port) asks for a reload when the window gets focus or the tab becomes visible, and every 30 s while the page is visible (a focus and a visibility change together count once). It never opens an `EventSource`, so it cannot use up the five streams per user. A real stream later replaces it in `dependencies.ts` and nothing above infrastructure changes.
- **Events on the queue** (`useLiveTasks`, `applyEventToTickets`): events are batched every 250 ms. A task that completed, was sent back, skipped, failed or went to someone else leaves the list at once; an SLA warning or breach moves the chip (kept across reloads); a new task or one reassigned to me reloads the view, because its row needs the join; an event while the user is unknown reloads. A resync reloads the view and re-reads an open drawer, and an event for the drawer's task re-reads it. `applyTaskEvent` now takes any list of `{ id, status }`.
- Tests: `test/unit/dashboard/live-updates.test.tsx` (a hand-driven event source), `test/unit/infrastructure/polling-source.test.ts`, more cases in `test/unit/domain/tasks.test.ts`. The flaky assertion in `summary-and-members-errors.test.tsx` now waits instead of racing one microtask.

### Added (2026-12-01 — The task drawer (B2), build step 5)

- **Task drawer** (`TaskDrawer`, LLD §7.10): a row (when it comes from Execution) or `?task=<id>` opens a modal dialog with the step, stage type, department and level, tender and Stage, status and SLA, **Open in tender**, the people (the lead marked on `all` tasks) and the assignment history ("Assigned by the workflow", "Reassigned by …", "Covering for …", "Returned after delegation", "Automation") with their times. Names fall back to "Unknown user"; no ID and no `payload_json` is ever shown. Focus is trapped and returns to the row, Escape and a press outside close it (`useFocusTrap`, `useDismiss`), and a status line reads "Loading task…" and "Submitting…".
- **Claim** (an `all` task I hold that nobody leads; `202` already committed, so the task is re-read) and **Send back** (optional reason, at most 500; `200` applied, so the drawer closes and the queue reloads). Both send the record version that was read and a fresh `Idempotency-Key` per click, and are shown only with `act:tasks` outside a read-only workspace. Failures read as LLD §11 (`no_access`, `not_assignee`, `conflict`, `already_claimed` with the leader's name, `instance_stopped`, `idempotency`, `ineligible`, `no_op`, `unavailable`, `other`) with the support reference; a conflict, an already-claimed task, a stopped workflow, an idempotency clash and a lost assignment re-read the task and never retry blindly; `409 INVALID_TASK_STATE` on Send back hides Send back. **Mark complete** and **Reassign** are not built (WF-FE-Q6, phase 3).
- **Use cases and ports:** `GetTaskDetailUseCase` (the task, the shared join `TaskJoiner` extracted from `TaskTicketSource`, and the people's names), `ClaimTaskUseCase`, `DeferTaskUseCase`; domain rules `historyKindOf` and `taskActionsFor`; `WorkflowProblemReader` port (`application/ports/problems.ts`) so presentation reads failures without the SDK's error classes.
- **TanStack Query in use** (ADR 0010): `App` provides one `QueryClient` per mount (cleared on unmount), shared by the join's cache and the drawer's `useQuery` / `useMutation` (`presentation/features/tasks`). `src/infrastructure/federation/tenderRoutes.ts` opens `/t/<slug>/tenders/<tender>` through the SDK `navigate('tenders', …)` (the tender's page until Tender defines a deep link, LLD §15 item 27); it is injected as `useOpenTender`.
- Tests: `test/unit/dashboard/task-drawer.test.tsx` (a stateful fake Execution), `test/unit/application/task-detail.test.ts`, more cases in `test/unit/domain/tasks.test.ts`; the axe browser suite opens the drawer (`?task=task-1` on the standalone fixtures).

### Changed (2026-12-01 — Dashboard views on Execution tickets, build step 4)

- **Rows first, details after** (LLD §6.4, §7.9): `useDashboardData` shows the task rows as soon as they are listed, with skeleton text for the fields that come from other services (stage, step, department, role, tender), a status line "Loading ticket details…", and the finished rows after. `LoadTicketQueueUseCase` passes `onProgress` through with the view and filters applied and returns `hasMore`.
- **"Details unavailable"**: a ticket whose join failed stays in the list with that line, and the partial-failure banner shows in every view (not only My Tickets). A task whose tender cannot be named reads "Tender details unavailable" with no banner.
- **"n+" counts**: while a source has more rows than it loaded, the KPI cards and the list heading read "n+" (`LoadDashboardSummaryUseCase` returns `hasMore`), and with a filter or a search active the list says "Showing matches in loaded tickets". Nothing changes for the fixture source, which never has more.
- **SLA and due time**: `none` shows the text "No due time" and no dot; a due time is shown with its time in the user's locale and time zone (`formatDate` of the instant); my tickets sort by due time, tasks without one last.
- **Filters on Execution tickets**: the deadline filter judges the local day of `dueAt` (`dueDayOf`) on the loaded rows, and Status review/approval also match the plan node's stage type. *(Differs from the LLD's server-side `due_before`: see LLD revision 1.27.)* The department filter no longer lists an empty department.
- Tests: `test/unit/dashboard/task-queue.test.tsx` renders the mounted dashboard over the join on the Workflow fixtures; more cases in `test/unit/domain/tasks.test.ts` and `test/unit/application/use-cases.test.ts`.

### Added (2026-12-01 — The queue join, caches and wiring, build step 3)

- **`TaskTicketSource`** (`src/application/use-cases/TaskTicketSource.ts`, LLD §7.9): the signed-in user's tickets from Execution behind the existing `TicketRepository` contract, so `LoadTicketQueueUseCase` and the dashboard run on it unchanged.
  - Two `listTasks` calls (READY, IN_PROGRESS), each followed by `next_cursor` up to a 100-row budget; a list ends only when the cursor is absent, an empty page with a cursor is not the end, and a task listed under both statuses shows once.
  - Rows are reported first (`onProgress`, joined fields empty, `joining`), then joined with instance, plan node, departments and tender in a pool of 6 (`src/shared/async/mapPool.ts`).
  - A failed join keeps the row and sets `detailsUnavailable`; a tender the repository cannot name is not a failure. An aborted load rejects instead of reporting a failure.
  - `TicketRepository.list` takes an optional `onProgress` (`QueueProgress`: rows, `hasMore`, `joining`) for the "n+" counts and skeleton text of build step 4.
- **Caches** (ADR 0010): instance core fields, version nodes and department names go through the `ImmutableCache` port, implemented over the mount's TanStack Query client in `src/app/providers/queryCache.ts` (keys include the workspace slug; a failure is not cached). New dependency `@tanstack/react-query`; `.dependency-cruiser.cjs` and `dependency-rules.test.ts` allow it only in `src/app` and `src/presentation/features`.
- **Wiring** (`src/app/providers/dependencies.ts`): each Workflow repository (tasks, instances, plan, departments, people) runs on a fixture (`src/infrastructure/fixtures/workflow.ts`) or the API adapter, chosen one by one (`createWorkflowRepositories`); the Tender repository names nothing. The ticket queue runs on Execution only when `defaultInfrastructure({ workflow })` is given. **The dashboard does not pass it yet**, so the standalone page and every test still run on the fixture tickets.
- Tests: `test/unit/application/task-ticket-source.test.ts`, `test/unit/app/workflow-wiring.test.ts`, `test/unit/shared/mapPool.test.ts`, `test/unit/infrastructure/workflow-fixtures.test.ts`.

### Added (2026-12-01 — Workflow ports, adapters and contract tests, build step 2)

- **Ports** (`src/domain/repositories/workflow.ts`): `TaskRepository`, `InstanceRepository`, `PlanRepository`, `TenderRepository`, `PeopleRepository`, `DepartmentCatalog`, `TaskEventSource`. Nothing is wired yet: `app/providers/dependencies.ts` still builds fixtures only (step 3).
- **Adapters on the SDK `ApiClient`** (`src/infrastructure/api/`): Execution tasks (list, get, claim, complete, defer, reassign: each action sends the `record_version` read and one `Idempotency-Key`, and `202` is "accepted", `200` "applied") and instances, Definition version nodes, IAM names (`users:batch` sent as `users%3Abatch`, as mfe-admin does, chunked at 200) and departments, and a Tender implementation that names nothing until a route exists (LLD §15 item 27). Answers go through mfe-admin's reader approach (`readers.ts`, `MappingError`, `mappers.ts`); `payload_json` is never read.
- **Workflow problem adapter** (`problem.ts`): reads `code ?? errorCode`, `invalid_params ?? validationErrors`, `trace_id ?? traceId`; `failureOf` maps the LLD §11 codes to a closed set; `isRetryableQueryError`.
- **Contract tests** (`test/contract`, `npm run test:contract`): every adapter method runs through the real SDK client against vendored, SHA-256-pinned copies of the three Workflow YAMLs and the two IAM files it reads (`test/contract/swagger`, `PIN.json`; `npm run contracts:check` / `contracts:pin`, `scripts/contracts.mjs`). They check method, path, declared query, body, answer shape and that no identity header is sent. New dev dependencies: `ajv`, `yaml` (as mfe-admin).

### Added (2026-12-01 — Workflow task domain, build step 1)

- **Domain types and rules for Workflow tasks** (LLD §6.4), no API calls yet: `src/domain/entities/task.ts` (`WorkflowTask`, `AssignmentRecord`, `PlanNode`, `InstanceCore`, `TaskEvent`, …) and `src/domain/rules/tasks.ts` (`toTicket` join, `slaStateOf`, `viewOfStageType`, `assignmentLabel`, `applyTaskEvent`). `TicketItem` gains optional Workflow fields (`stageType`, `recordVersion`, `dueAt`, `detailsUnavailable`, …), so the fixtures are unchanged.
- **SLA state `none`** (no due time): sorted last, left out of the SLA overview total, new catalog key `sla.none`, matches no deadline filter. The review and approval views also key on `stageType`; a failed join shows the partial-failure banner in every view. Tests: `test/unit/domain/tasks.test.ts`.

### Removed (2026-11-25 — User management menu item)

- **User management link removed from the sidebar:** the route `/dashboard/user-management` and its page stay; only the menu entry, its `nav.userManagement` catalog key and the unused `useMemberAccess` call in `AppShellLayout` are gone.

### Added (2026-11-25 — Admin menu)

- **Admin menu:** the sidebar has an **Admin** group (below User management) whose sub-menu lists mfe-admin's sections (Users, Departments, Group mappings, Settings, Audit log), each shown only when the user holds the permission that section needs. A click opens the section in the workspace through the shell's router (SDK `navigate`); a modified click or a middle click keeps the browser's own behaviour. The workspace prefix comes from `useSessionContext().slug` (not `useWorkspace()`, which may have none after a trial sign-in). web-shell `0.5.0`'s header also links Admin; this group can go when the dashboard's own frame does (web-shell §15 #23). Files: `src/presentation/features/admin/useAdminMenu.ts`, `src/infrastructure/federation/adminRoutes.ts`, `AppShellLayout`; tests in `test/unit/authz/admin-menu.test.tsx`. The remote now imports the SDK's `/nav`, so the shell's share scope must provide it (every SDK subpath is shared by the preset).

## [0.4.0] - 2026-11-06

Platform packages `1.0.0-alpha.6`: this release needs web-shell #44 or later (a shell SDK `^1.0.0-alpha.6`); an alpha.5 shell refuses it. Release and deploy the two together. The remote's contract is otherwise unchanged since `0.3.0` (container `dashboard`, `./App` with optional props), so this is a MINOR. The source is now in the Frontend Architecture Constitution's layers, checked by arch-lint, and every load failure is visible. Configuration is runtime-only: the standalone page reads `environment` and `auth.signInUrl` from `/config/runtime.json`, and `PUBLIC_APP1_URL` is gone, so one image serves every environment; each environment mounts its own `runtime.json` at deploy.

### Added

#### Architecture lint, #33 (2026-11-06)

- **Architecture lint:** run with `npm run arch-lint`; the CI step `Architecture lint` runs it in `validate-quality.yml`, right after Lint. The tool is dependency-cruiser `18.7.0`, pinned exactly; newer releases were under two weeks old.
  - **`.dependency-cruiser.cjs`** (136 lines) is written like iam-org-membership's `.go-arch-lint.yml`:
    - a commented component per layer;
    - a `MAY_DEPEND_ON` table, compiled into dependency-cruiser's `allowed` list (an allow-list: any import it does not list fails);
    - `VENDOR_ALLOWED` (`app`, `presentation`, `infrastructure`, `shared`), the equivalent of `anyVendorDeps`, so `domain` and `application` can import no package at all.
  - **Named forbidden rules:**
    - `presentation-no-sdk-data-access`: no SDK `storage`, `metrics` or `config` in presentation;
    - `no-telemetry-libraries`: OpenTelemetry, prom-client, web-vitals;
    - `no-server-state-libraries`: TanStack Query, SWR, axios, ky (ADR 0002);
    - `no-circular`;
    - `src-not-to-test`;
    - `no-unresolvable`.
  - **Proof:** five violations were injected and then reverted: `domain` → `react`, `application` → the SDK, `presentation` → SDK storage, `presentation` → infrastructure, `shared` → `domain`. Each was reported, with exit code 1.
  - **Two traps fixed while writing it:**
    - `includeOnly: '^src/'` dropped every package import from the graph, so `domain` → `react` passed;
    - an unanchored `dist/` exclude also dropped the SDK, which resolves to `node_modules/…/frontend-sdk/dist/`.

    The config now anchors `exclude` to the repository root.
  - **Overlap with the test:** `test/unit/architecture/layers.test.ts` stays, for what an import graph cannot see: the set of top-level folders, and browser globals in `domain/` and `application/`. ADR 0001 has a table of what each check enforces, and CLAUDE.md says a new layer rule goes into both.

#### Browser tests, WCAG 2.1 AA, layer and domain tests, #32 (2026-11-06)

- **Playwright journeys and WCAG 2.1 AA checks** (ADR 0009): `test/browser/dashboard.spec.ts` and `test/browser/axe.ts`, run with `npm run test:browser`.
  - **Setup:** `playwright.config.ts` runs Chromium against `rsbuild preview` of the production build of the standalone page. Playwright is `1.64.1`.
  - **CI:** the job `Browser (Playwright, axe)`, which `Push image → GHCR` waits for; it uploads `playwright-report-<sha>`.
  - **Journeys:**
    - "switches views and shows each queue";
    - "filters, clears, and searches the ticket list";
    - "reloads a nested route: its assets load (root-absolute) and an unknown path returns to the dashboard";
    - "logs out to the runtime config's sign-in page".
  - **axe-core** (WCAG 2.0 and 2.1, A and AA): "the dashboard has no violations", "the open filter drawer has no violations", "the dark theme has no violations".
  - **Why:** happy-dom has no layout or colour, and this suite found the 1280px layout bug and 11 contrast failures (see *Fixed*).
- **`CalendarDay`** (`src/domain/value-objects/CalendarDay.ts`): an immutable `YYYY-MM-DD` day.
  - `parse` rejects anything that is not a real day.
  - `fromLocalDate` is the viewer's local today.
  - `addDays` crosses months and years.
  - `isBefore` and `equals` compare strings.
  - The deadline filter and the sample dates use it.
- **`test/unit/architecture/layers.test.ts`.** It checks that:
  - `src/` has exactly the constitution's top-level folders;
  - each layer imports only what the layer table allows;
  - `domain/` and `application/` are framework-free: no React, router, SDK or browser API;
  - presentation never imports the SDK's storage, metrics or config (data access stays in infrastructure).
- **Domain and use-case tests:**
  - `test/unit/domain/filters.test.ts` and `views.test.ts`, which was moved from `tickets.test.ts`;
  - `test/unit/application/use-cases.test.ts`, with in-memory repositories: "loads through the repository (passing refresh and the signal), then applies the view and filters", "combines view counts, SLA, filter options and dashboard info".
- **Domain coverage gate.** `.github/scripts/coverage-gate.mjs` also holds every file in `src/domain/` above 90%, the constitution's domain target, on top of the 95% gate.
- **`test/fixtures/dependencies.tsx`:** `testDependencies(overrides)` and `withDependencies(deps, Outer?)`, so tests inject a failing, slow or never-settling repository instead of mocking modules.
- **`test/unit/app/runtime-config-files.test.ts`.** Each shipped `runtime.json` passes the SDK's `RuntimeConfigSchema`. The dev config names `local` and the local web-shell; the image's default names no environment and no sign-in page.
- **Integration: build once, deploy everywhere.** `test/integration/remote-entry.test.tsx` builds the remote with the old `PUBLIC_APP1_URL` / `VITE_APP1_URL` set, and proves that neither value reaches the bundle.

#### Metrics per the Enterprise Platform Observability Standard, #28 (2026-11-05)

- **Three Tier 3 metrics**, through the SDK's `/metrics` (`getServiceMeter({ mfe: 'dashboard' })`) and exported by the shell. They are defined in `METRICS` in `src/infrastructure/telemetry/metrics.ts`, which was `src/metrics.ts` until #32:

  | Metric | Type | Labels | Recorded when |
  |---|---|---|---|
  | `portal_dashboard_ticket_loads_total` | counter | `view` (5 values), `trigger` (`initial`, `refresh`), `outcome` (`success`, `error`) | A ticket-list load finishes. A load superseded by a newer one is not counted |
  | `portal_dashboard_ticket_load_duration_seconds` | histogram | `view`, `outcome` | The same finished loads, timed |
  | `portal_dashboard_step_up_requests_total` | counter | — | The user clicks Re-authenticate on the approval banner |

  - **Labels:** every label has a closed value set, typed through `recordMetric`.
  - **What the SDK does:** it injects `domain` (`portal`, from the manifest's `ownerDomain`), `service` (`dashboard`) and `environment`, and validates every point.
  - **Tiers:** no Tier 1 or Tier 2 metric applies, and none was invented.
  - **Standalone:** there is no manifest, so nothing is recorded; a single warning is logged.
  - **`docs/observability/metrics.md`:** the inventory, proposed recording rules, alerts and SLOs, and a runbook.
  - **`test/unit/metrics/metrics.test.tsx`** checks:
    - the definitions: Tier 3 `portal_dashboard_*`, suffixes, labels, vocabularies, and acceptance by the SDK;
    - that they equal the inventory page;
    - what the code records: success, error, superseded loads, step-up.
- **`dependency-rules.test.ts` guards more SDK territory:**
  - "records metrics with frontend-sdk/metrics in src/infrastructure/telemetry/metrics.ts only, never OpenTelemetry or a Prometheus client directly";
  - "does host-page start-up only on the standalone page, with the SDK, and leaves remotes and auth to the shell": no `loadRemote`, manifest, auth, flags, or starting telemetry in `src/`.

  An audit of every SDK export against `src/` found no reimplementation. `recordMetric` no longer repeats the SDK's run-time label checks.
- **The remote now consumes the shell's SDK `/metrics`** as a shared subpath (`import: false`, like the others). A shell must provide it; web-shell already does.

### Changed

#### Documentation in the structure of iam-org-membership's, #35–#42 (2026-11-06)

- **LLD, README, ARCHITECTURE and `.claude` aligned with `main`** (after #40):
  - **LLD 1.20 and 1.21:**
    - §6.2 and §7.3 name the domain rules and use cases instead of the pre-#32 `ticketsForView` and `kpiCounts`;
    - §6.1 `Member`;
    - §7.4 the loading and failure rows;
    - §12.1 `./src/app/App.tsx`;
    - §14 the suites and today's numbers (168 tests in 30 files);
    - §15 item 1 (`*ApiRepository` replaces the fixtures), new items 18 (docs-only PRs get no required checks) and 19 (repository settings).
  - **CLAUDE.md:** status for `main` and See Also for the top-level docs.
  - **operations.md:** lint and arch-lint in Validate / Quality; the docs-only PR limitation.
  - **architecture.md:** the tree with `.dependency-cruiser.cjs`, `playwright.config.ts`, `docs/observability` and the top-level docs; the basename's real file.
  - **README:** a troubleshooting row.
  - **ARCHITECTURE:** a CONTRIBUTING row.
  - **The two review-fix commits pushed to #40 after it merged:** the metrics link, the layers test title, the test count, and the quoted test names.
- **`ARCHITECTURE.md` rewritten** (#35): 252 → 907 lines, with the sections of iam-org-membership's document, adapted to a remote.
  - **Structure:**
    - layer model and module dependency graph, taken from dependency-cruiser's view of the code (mirroring `.dependency-cruiser.cjs`);
    - mount flow and routing;
    - data flow (hook → `useApi` → use case → repository) and the composition root;
    - domain model;
    - data freshness and caching;
    - access control and concurrency;
    - observability;
    - failure domains (FAIL-1..4) with a degradation matrix;
    - key invariants, each with where it is enforced;
    - deployment and testing strategy;
    - a host conformance checklist and the contract lifecycle;
    - a STRIDE threat model;
    - developer tools, decisions and documentation assets.
  - **Diagrams:** `docs/architecture/mermaid/` gains `module-dependencies`, `mount-flow`, `domain-model`, `observability` and `documentation` (8 diagrams in all), and `layer-model` and `ticket-load` are redrawn for the current code. `test/unit/docs/diagrams.test.ts` keeps each fence equal to its source, and all eight were rendered with mermaid 11 in Chromium before merging; that caught a `;` inside a sequence-diagram note, which ends the statement.
  - *(Previously: 252 lines, three diagrams. After #32 it still placed `ticketsForView` and `kpiCounts` in the fixtures, and named `./src/App.tsx` as the exposed module. A comment in `rsbuild.config.ts` pointed at `src/app/bootstrap/standalone.ts`, where `src/infrastructure/configuration/standalone.ts` is meant.)*
- **`README.md` rewritten** (#36): 190 → 625 lines.
  - **Sections:**
    - mental model (owns / does not own) and why the remote exists;
    - UI overview: routes, the five views, user-management capabilities;
    - errors and input;
    - architecture: annotated tree, dependency rules, runtime and storage, shared libraries;
    - **integrating with web-shell** in eight steps: the manifest entry and `remotes.allowedOrigins`, mounting, permissions, config, telemetry, CSP, upgrades;
    - local development, including running inside a local web-shell, checked against web-shell's `config/remotes.local.json`;
    - troubleshooting;
    - canonical tests and configuration;
    - security, observability, deployment, CI and Docker;
    - cross-service dependencies, with their posture on failure.
  - *(Previously: the README named preset `alpha.4`, a `src/locales/` folder and 158 tests, and its `docker build` lacked the `npm_token` secret that `npm ci` needs.)*
- **`VERSIONING.md` rewritten** (#37): 238 lines.
  - **The runtime contract** now lists:
    - the container and its global;
    - `./App` props;
    - the eight shared SDK subpaths;
    - routes, permissions and `runtime.json` keys;
    - image paths, release assets, metric names and storage keys.
  - **New sections:** retired names (`app2`, `PUBLIC_APP1_URL`, `VITE_APP1_URL`); **platform-package coupling** (an upgrade is never a PATCH); image and bundle verification; pin styles; **deploy and roll back via the manifest entry**; the release process as `release.yml` runs it; pre-release tags; a compatibility matrix.
  - **A finding it records:** `package.json` `version` is not checked against the tag.
  - *(Previously: removing `PUBLIC_APP1_URL` was listed as a future MAJOR, though #32 had already removed it, and only five shared SDK subpaths were listed.)*
- **`CONTRIBUTING.md` rewritten and the PR template updated** (#38): 68 → 369 lines.
  - **How to extend the remote, layer by layer:** a domain rule, a use case, a data source, a page or route, UI text, an access check, a metric, configuration, a platform-package upgrade.
  - **Testing:** the testing requirements, seven canonical tests, and the coverage gate.
  - **Rules:** linting, guardrails, a documentation checklist.
  - **Process:** branch names, the PR checklist, commit style and deployment.
  - **`.github/pull_request_template.md`** now asks for arch-lint, the browser suite when the UI changes, platform packages equal to web-shell's, and SDK storage.
  - *(Previously: CONTRIBUTING and the template both told contributors to add `PUBLIC_*` build variables, which ADR 0006 forbids, and the template still listed the `bcbp.*` `localStorage` keys that #14 replaced with SDK storage.)*
- **This changelog** (#39 and this change):
  - **Intro:** a policy introduction.
  - **`[Unreleased]`:** regrouped into dated, themed subsections with PR numbers, each entry traced with `git log -S`.
  - **New sections:** *Removed* and *Security*, plus *Known gaps* and *Current architecture notes* for `main`.
  - **Detail:** entries now give file paths, test names and *(Previously: …)* notes.
  - **Released sections** are unchanged, because the GitHub Release notes come from them.

#### Frontend Architecture Constitution, #32 (2026-11-06)

- **`src/` is in the constitution's six layers** (ADR 0001). Behaviour and the `./App` contract are unchanged. 133 files changed, most of them moves:

  | Layer | Contents |
  |---|---|
  | `app/` | The composition root: `App.tsx`, `bootstrap/main.tsx` and `remote.ts`, `routes/DashboardRoutes.tsx`, `layouts/AppShellLayout.tsx`, `providers/dependencies.ts`, `configuration/` (`i18n.ts`, `locales/en.json`), `styles/` |
  | `presentation/` | `pages/`, `widgets/dashboard/` (`TicketRow`, `DashboardRightPanel`), `components/`, `features/`, `theme/`, `dependencies.tsx` |
  | `application/` | `use-cases/`, `ports/telemetry.ts` |
  | `domain/` | `entities/`, `value-objects/CalendarDay.ts`, `rules/` (`views`, `filters`, `sla`, `members`), `repositories/` |
  | `infrastructure/` | `fixtures/`, `configuration/standalone.ts`, `storage/themePreference.ts`, `telemetry/metrics.ts`, `auth/signIn.ts` |
  | `shared/` | `constants/app.ts`, `hooks/` (`useDismiss`, `useFocusTrap`, `useNow`), `ui/themes.ts`, `types/appShellContext.ts`, `assets/images/` |

  The assessment, the violations found and the roadmap are in `docs/architecture/constitution-assessment.md`; the decisions are ADRs 0001–0009.
- **Use cases are classes with `execute(query)`:** `LoadTicketQueueUseCase`, `LoadDashboardSummaryUseCase`, `GetDashboardInfoUseCase`, `ListMembersUseCase`.
  - Each takes its repositories in the constructor, with explicit fields: `erasableSyntaxOnly` forbids parameter properties.
  - Each passes the `AbortSignal` through.
  - `createDependencies(overrides)` builds them; `App` creates them once (`useState` initialiser) unless an outer `DependenciesProvider` supplies them.
  - Pages call `useDependencies().useCases.<name>.execute(...)`.
- **Business rules moved into `domain/rules`**, out of `src/mocks/dashboardTickets.ts` and `useDashboardData`: `ticketsInView`, `countByView`, `hasPartialFailure`, `applyFilters`, `matchesDeadline`, `departmentsOf`, `searchTickets`, `slaOverview`, `searchMembers`.
- **Data goes through repository contracts** (`TicketRepository.list` / `filterReference`, `DashboardInfoRepository.get`, `MemberRepository.list`; all asynchronous and cancellable), implemented by `Fixture*Repository` and wired in `app/providers/dependencies.ts`.
  - KPI counts, filter options, the right panel, the notification count and the member list now load asynchronously, as they will from an API.
  - *(Previously: `DashboardPage` and `UserManagementPage` imported sample data directly, and `useDashboardData` held the view and filter rules.)*
- **Telemetry is a port.** `DashboardTelemetry` (`ticketLoadFinished`, `stepUpRequested`) is implemented by `metricsTelemetry` and injected. *(Previously: pages imported `src/metrics.ts`.)*
- **Server and UI state.** Server state stays on the SDK's `useApi` (ADR 0002), not TanStack Query, and UI state stays in React state (ADR 0003), not Zustand. Both are approved deviations from the constitution.
- **Build once, deploy everywhere** (ADR 0006).
  - **Logout:** without a shell, logout goes to the runtime config's `auth.signInUrl` (`src/infrastructure/auth/signIn.ts`), else `/`.
  - **Dev server:** serves `config/runtime.local.json` at `/config/runtime.json`. Its `signInUrl` is `http://localhost:5001/`, the local web-shell.
  - **Removed variables:** see *Removed* below.

#### Platform packages 1.0.0-alpha.6, #31 (2026-11-06)

- **Platform packages `1.0.0-alpha.6`:**
  - **Packages:** `@bcbp-solutions-fzc-llc/frontend-sdk`, `webpack-preset` and `eslint-plugin` are pinned exactly, with the peer at `^1.0.0-alpha.6`.
  - **Shell requirement:** a remote built on alpha.6 needs the shell's SDK `^1.0.0-alpha.6`, and web-shell moved first (web-shell #44). The preset's `SdkVersionPlugin` fails a build whose packages differ. Release and deploy the two together.
- **The two SDK-audit workarounds are gone.** The second SDK audit (#28) found two gaps in the SDK and raised them with platform-reactcommon, which shipped both in alpha.6.
  - **Calendar days** use `formatDate('YYYY-MM-DD')` in `TicketRow` and `DashboardRightPanel`, and the deadline filter compares them as day strings.
  - **The "runtime config unavailable" warning** goes through `getLogger` only.
  - **New rules in `dependency-rules.test.ts`:**
    - "logs with getLogger only, never console (the SDK writes warn and error to the console while logging is off)";
    - "formats calendar days with formatDate('YYYY-MM-DD'), never by building a Date from one", which rejects `calendarDate(` and a `Date` built from a `YYYY-MM-DD` literal.
- **The standalone page takes its environment from `/config/runtime.json`.**
  - **Start-up order:** `startStandalone()` loads the file, with a 5 s timeout. It then calls `initializeCore(standaloneIdentity(config.environment))`, then `setRuntimeConfig`, so one build serves every environment.
  - **Fallback:** without a file, or with a file that has no `environment`, it runs as `prod` in a build and `local` on the dev server (`FALLBACK_ENVIRONMENT`).

#### Dependabot, #29 (2026-11-05)

- **Dependabot can resolve GitHub Packages.** `.github/dependabot.yml` declares the `npm.pkg.github.com` registry with the Dependabot secret `PACKAGES_READ_TOKEN`, and **ignores the three platform packages**: they move by hand, together with web-shell (see VERSIONING.md, platform-package coupling).
  - *(Previously: every weekly npm run failed with `private_source_authentication_failure`. npm.pkg.github.com answered 401 for the three packages, and regenerating `package-lock.json` resolves them too.)*

### Removed

#### Build-time environment values, #31, #32 (2026-11-06)

- **`PUBLIC_APP1_URL` and its deprecated alias `VITE_APP1_URL`** (#32; deprecated in `0.1.0`, see below).
  - **Removed from:**
    - `config/app1Url.ts` and `test/unit/app/app1-url.test.ts`;
    - the Rsbuild `define`;
    - the Dockerfile `ARG`s;
    - the CI and release build args, and the release's `https://` check.
  - **Effect:** the `PUBLIC_APP1_URL` repository variable became unused; it was deleted on 2026-11-06.
  - *(Previously: the standalone logout target, compiled into each build, so every environment needed its own build.)*
- **`PLATFORM_ENVIRONMENT`** (#31), from `rsbuild.config.ts`, `src/env.d.ts` and the Dockerfile `ARG`. The standalone page's environment now comes from `runtime.json`.
- **`calendarDate()`** (`src/lib/dates.ts`, with `test/unit/dashboard/dates.test.ts`) and **the standalone page's `console.warn`** (#31). SDK alpha.6 covers both: `formatDate('YYYY-MM-DD')`, and warnings reaching the console while logging is off.
- **`test/unit/app/standalone-no-config-test-env.test.ts`** (#31). The case it covered, a silent `test` environment, no longer exists with alpha.6's logger.

### Fixed

#### Tender filter, failed-load states, sample dates, #33 (2026-11-06)

- **Tender filter matched inside words.** "IT" listed "IT Infrastructure Modernization" and also "Hospital Campus Redevelopment" (hosp-*it*-al).
  - **Fix:** `titleHasKeyword(title, keyword)` (`src/domain/rules/filters.ts`) matches whole words, case-insensitively. Word characters are Unicode letters and digits (`\p{L}`, `\p{N}`), so "Écoles" and "C++" match too. A blank keyword matches everything.
  - **Test:** `test/unit/domain/filters.test.ts`, "matches the tender keyword as whole words, not inside a word".
  - *(Previously: `tenderTitle.toLowerCase().includes(tender.toLowerCase())`.)*
- **Failed loads besides the ticket list were silent.** `useDashboardSummary`, `useMembers` and `useDashboardInfo` returned only `useApi(...).data`, so an API error disappeared:
  - the KPI cards stayed at "—";
  - the role, department and tender lists held only "All";
  - the right panel never appeared;
  - the member table stayed blank, with no message and no retry.

  **Fix:**
  - **`useLoadable(what, load, deps)`** (`src/presentation/features/useLoadable.ts`) wraps `useApi`, returns `{ data, failed, retry }`, and logs `<what> failed to load` as a `warn` through `getLogger({ mfe: 'dashboard' })`. All three hooks use it.
  - **`DashboardPage`** shows a `role="alert"` under the title, "Ticket counts, filter options and the SLA overview could not be loaded.", with Retry.
  - **`UserManagementPage`** shows the row "Users could not be loaded." with Retry.
  - **The chrome's notification count** shows nothing when its load fails; the failure is logged.

  **New catalog keys:** `dashboard.summaryFailed`, `users.loading`, `users.loadFailed`.

  **Tests:** `test/unit/dashboard/summary-and-members-errors.test.tsx`:
  - "shows an alert with Retry, logs it, and recovers";
  - "shows a loading row and marks the table busy until the members arrive";
  - "shows a failure with Retry, then the members".
- **The member table had no loading state.** While the members loaded, the table body was simply empty. It now shows "Loading users…" and `aria-busy="true"` on the table. The empty-state text appears only once the members have arrived.
- **Sample due days were fixed October 2026 dates.** From November, the "This week" filter showed nothing, and tickets marked on track were weeks past due.
  - **Fix:** `FixtureTicketRepository` stores `dueInDays` offsets and builds due days from the local today (`sampleTicketsAt(now)`), consistent with each SLA state:

    | SLA state | Due |
    |---|---|
    | breached | −2 or −5 days |
    | warning | +1 or +2 days |
    | on track | +5, +7 or +9 days |

  - **Delegation:** `FixtureDashboardInfoRepository` gives a delegation period from two days before today to two days after.
  - **Tests:** "sample tickets > are due relative to today, consistent with their SLA state" (`filters.test.ts`). The delegation-panel test pins the system date (`vi.useFakeTimers({ toFake: ['Date'] })`).

#### Accessibility, layout and routing found by the browser suite, #32 (2026-11-06)

- **Ticket rows at 1280px.** Every title column collapsed to zero width, so the titles were invisible, and the client and the pills wrapped one word per line.
  - **Cause:** the row switched layouts at viewport breakpoints, but the list shares the row with the right panel, so the card was far narrower than the viewport.
  - **Fix:** `TicketRow` is an `@container`, and lays out by its own width (`@4xl:flex-row`, `@lg:grid-cols-4`).
  - *(Previously: `lg:`/`xl:` viewport breakpoints.)*
- **WCAG 2.1 AA contrast:** 11 colour pairs failed, as low as 1.15:1 in the dark theme.
  - **Brand-coloured text** uses new ink tokens in `src/presentation/theme/aura.css`: `--aura-primary-ink`, `--aura-secondary-ink`, and `--aura-*-on-soft` on a soft tint, through `text-[color:var(--aura-primary-ink)]`. `text-aura-primary` and `text-aura-secondary` remain fills and icons only.
  - **Small labels** are `text-slate-500` or darker.
  - **The KPI card text and the error text** get dark-theme overrides.
- **Notifications button.** Its accessible name was the static `header.notifications` text, without the count it showed, which fails "label in name". It is now "{count} unread notifications".
- **Unknown nested path** (`/dashboard/no/such/page`): it rendered an empty page.
  - **Fix:** `DashboardRoutes` has a catch-all `Navigate to=".." relative="route"`, which returns to the dashboard.
  - *(Previously: `<Navigate to=".">`, which resolved to the same unknown path.)*
- **The dev runtime config was rejected as a whole.** `config/runtime.local.json` had `auth.signInUrl` `http://localhost:5001`, without the trailing `/` that the SDK's normal form requires, so the SDK refused the entire file.

#### Second SDK audit, #28 (2026-11-05)

- **Silent config failure in `test`.** A missing or invalid standalone `/config/runtime.json` was silent in the `test` environment.
  - **Cause:** `standalone.ts` assumed the SDK logger writes to the console in `test`, but the SDK's rule was no identity, `local` or `dev` only.
  - **Fix:** it matched the SDK, with a `test` case (`standalone-no-config-test-env.test.ts`). That test was later removed in #31, when alpha.6 changed the logger.
- **The filter drawer** closed on Escape through its own `document` listener.
  - **Fix:** it uses `useDismiss` like the other popups. A press outside closes it too, and focus returns to the Filters button.
  - **Backdrop:** it is no longer a button, since focus never reaches it and the drawer has its own close button. The catalog key `filters.close` is gone.
- **Build-time checks** in `rsbuild.config.ts` and `config/remote-manifest-entry.mjs`:
  - `PLATFORM_ENVIRONMENT` is checked against the SDK's `ENVIRONMENTS`, where an empty value means the default;
  - the manifest entry's `ownerDomain` is checked against `DOMAINS`.
  - *(Previously: a typo reached `initializeCore` or the shell's manifest check at run time. `PLATFORM_ENVIRONMENT` itself was removed in #31.)*

### Security

#### Cross-origin resources and the platform SPA rule, #28 (2026-11-05)

- **`Cross-Origin-Resource-Policy: cross-origin`** on `remoteEntry.js`, the hashed chunks and `/assets/` (`nginx/default.conf`), as platform-reactcommon's guidance for a remote on another origin asks. The smoke script checks it.
- **nginx follows the platform's SPA rule** (platform-reactcommon `examples/cloudfront/spa-rewrite.js`), as CloudFront will.
  - **Only real routes get the document:** paths whose last segment has no static-asset extension.
  - **Everything else is `404`:**
    - a missing file with a static extension;
    - the pass-through prefixes `/api`, `/otel`, `/csp-report`, `/config`, `/remotes`;
    - dotfiles.
  - **`/assets/`** is a `^~` prefix, so it keeps its immutable and CORS headers.
  - **`smoke-tests.sh`** checks eight cases: `200` for `/dashboard/user-management` and `/users/john.doe`; `404` for `/assets/missing.js`, `/missing.css`, `/config/missing.json`, `/remotes/missing`, `/api/v1/missing` and `/.env`.
  - *(Previously: every missing path fell back to `index.html`. A missing chunk, stylesheet or JSON file came back as an HTML page with status 200, which a browser then tried to run or parse.)*

### Known gaps

- **No backend yet.** Tickets, notifications, delegation and members are in-repo fixtures behind repository contracts. The ticket, notification and membership APIs replace them in `src/infrastructure` and `app/providers/dependencies.ts` only ([LLD §15](docs/lld/mfe-dashboard-lld.md#15-open-items) item 1).
- **Not deployed.** The remote ships with web-shell's first release (item 12). At deploy:
  - dev manifests switch the key `app2` → `dashboard` (item 15);
  - each environment's standalone `runtime.json` sets `environment` and `auth.signInUrl` (item 14).
- **Docs-only pull requests cannot satisfy the required checks.** `ci.yml` ignores Markdown-only changes (`paths-ignore: ['**.md']`), so its required checks never report, so such a pull request cannot merge without an override.
- **The `Browser (Playwright, axe)` check is not a required status check yet.** The image push waits for it, but branch protection does not.
- **`package.json` `version` is not checked against the tag.** The release takes its version from the tag (`BUILD_VERSION`); bumping `package.json` is a manual step (VERSIONING.md).
- **A failed notification count is only logged.** The chrome shows no count; there is no visible error.
- **Alerts and SLOs are proposals.** `docs/observability/metrics.md` proposes recording rules, alerts and SLOs; no environment runs them yet.
- **Dev-only advisories are outside the CI audit gate** (`npm audit --omit=dev --audit-level=high`). The image is scanned by Trivy.
- **Repository housekeeping open on 2026-11-06:**
  - create the Dependabot secret `PACKAGES_READ_TOKEN`;
  - make the Browser check required.

### Current architecture notes

- **Remote:** container `dashboard` (`var __platform_mfe_dashboard`, defined synchronously), exposing `./App` with the optional props `userLabel` and `onLogout`, mounted by web-shell at `/t/<slug>/dashboard/*`.
- **Shared from the shell** (strict singletons, never bundled): `react` and `react/jsx-runtime` `^19.0.0`, and the SDK subpaths `auth`, `config`, `i18n`, `logging`, `metrics`, `problem`, `react` and `storage` at `^1.0.0-alpha.6`. `react-router-dom` is not shared.
- **Layers:** `app`, `presentation`, `application`, `domain`, `infrastructure`, `shared`, enforced by `npm run arch-lint` and `layers.test.ts`.
  - Server state is the SDK's `useApi`; UI state is React state.
  - Configuration comes from the runtime only.
- **Image:** `ghcr.io/bcbp-solutions-fzc-llc/mfe-dashboard`, `linux/amd64`, nginx 1.31 unprivileged, listening on 8080, `USER 101`.
  - Bases are digest-pinned: `node:26-bookworm` and `nginxinc/nginx-unprivileged:1.31-alpine` (with `apk upgrade`).
  - Releases are pushed by digest, scanned, signed and then tagged.
- **Tests:** 30 Vitest files and 168 tests, at 99.07% statement coverage, plus 7 Playwright checks.
- **Remotes:** the shell loads this remote; this remote loads no other remotes.

## [0.3.0] - 2026-11-05

The remote is renamed `app2` → `dashboard`. This breaks the shell contract: release and deploy together with web-shell #35, which loads `dashboard`. A shell that asks for `app2` cannot load this release. Dev manifests switch their key to `dashboard`, and the hosting path becomes `/remotes/dashboard/<version>/`.

### Changed

- **Breaking for the shell: the remote is renamed `app2` → `dashboard`.** `app2` was a template leftover. Container `dashboard`, so `remoteEntry.js` defines `var __platform_mfe_dashboard` (chunk global `rspackChunk_platform_mfe_dashboard`). `remote-manifest-entry.json` has the key `dashboard`. `APP_ID` is `dashboard`, which names the SDK message namespace, `storage('dashboard')`, and the `mfe` label on logs and error boundaries. A shell that still asks for `app2` cannot load this build: web-shell switches `DASHBOARD_REMOTE`, its manifest key and any kill-switch entry in the same release (`../web-shell-rename-app2-to-dashboard.md`, frontend workspace). The theme saved under `app2` is not migrated (dev only, so nothing to keep). Hosting path: `/remotes/dashboard/<version>/`. The integration test now derives the container global from `APP_ID`, so the build name and the code name cannot drift apart.

## [0.2.0] - 2026-11-05

Platform packages `1.0.0-alpha.5`: needs web-shell on alpha.5 (web-shell #31; an alpha.4 shell refuses it). Fixes the logo inside web-shell. Once this and web-shell are deployed, each environment's standalone `runtime.json` can set `auth.signInUrl`.

### Added

- The standalone page is its own host page (SDK alpha.5): `src/standalone.ts` sets the page identity (`mfe-dashboard`, `portal`, `PLATFORM_ENVIRONMENT`, `BUILD_VERSION`) and loads `/config/runtime.json` before rendering. It renders anyway when the file is missing or invalid, with a warning. Logout without a shell goes to the config's `auth.signInUrl`, else `PUBLIC_APP1_URL`, so one release can serve every environment. The image ships web-shell's default `config/runtime.json` (no `signInUrl`) and serves it `no-cache` with no SPA fallback, and an environment mounts its own over it. The smoke script checks the file. New Dockerfile `ARG PLATFORM_ENVIRONMENT=prod`.

### Changed

- Platform packages `frontend-sdk`, `webpack-preset` and `eslint-plugin` move to `1.0.0-alpha.5` (pinned exactly, peer `^1.0.0-alpha.5`), the same as web-shell (web-shell #31). A remote built on alpha.5 needs the shell's SDK `^1.0.0-alpha.5`, so web-shell moved first.
- Release: the image is pushed by digest and gets its version tags and `latest` only after the Trivy scan, the provenance export and the Cosign signature (`.github/scripts/tag-signed-image.sh`), so a failed release no longer leaves a tag on an unscanned or unsigned image.

### Fixed

- Reloading a nested standalone route (`/dashboard/user-management`) left a blank page: the standalone HTML inherited the preset's `assetPrefix: 'auto'` and linked `assets/…` relatively, so nginx answered `/dashboard/assets/…` with `index.html`. The standalone environment now uses `assetPrefix: '/'`, and the smoke script loads a nested route's first script. The favicon link is root-absolute too.
- A missing or invalid `/config/runtime.json` in test, staging or prod left no trace (the SDK logger is silent there before logging starts); the standalone page now also writes a `console.warn`. The release runbook has a deploy check for `auth.signInUrl`.
- `smoke-tests.sh` runs locally without `GITHUB_STEP_SUMMARY` or `GITHUB_REPOSITORY`.
- The sidebar logo was broken inside web-shell (found by web-shell's contract suite, web-shell #29). `BrandLogo` used root-relative `/image/…` paths, which resolve on the shell's origin. The logos moved from `public/image/` to `src/assets/images/` and are imported, so they ship as `assets/<name>.<hash>.png` and load from the remote's public path. A source rule and an integration check stop root-relative image paths from coming back.

## [0.1.1] - 2026-11-05

The first published release. The application is the same as 0.1.0; only the release workflow changed.

### Fixed

- Release: the SLSA provenance export (`.github/scripts/export-image-provenance.sh`) asked Cosign for an attestation that does not exist. `build-push-action` stores provenance as a BuildKit attestation inside the image index, so the script now reads it with `docker buildx imagetools inspect`. The `v0.1.0` run pushed its image (`0.1.0`) and then failed before signing it, so `v0.1.0` has no GitHub Release and its image is unsigned. Use `0.1.1`.

## [0.1.0] - 2026-11-05

First release. Built on the platform packages `1.0.0-alpha.4`, so it loads only in a web-shell on alpha.4 (web-shell #23); release the two together. Built with `PUBLIC_APP1_URL=https://app.dev.bcbpsolutions.com`.

### Added

- Module Federation remote `app2` exposing `./App` (`remoteEntry.js`, global `var __platform_mfe_app2`), built with Rsbuild 2 and `@bcbp-solutions-fzc-llc/webpack-preset/rsbuild` (`pluginPlatform({ role: 'remote' })`). React, React DOM, the OTel API and the SDK are strict singletons from the shell.
- Dashboard and user-management UI. Tickets and users are in-repo fixtures (`src/mocks/dashboardTickets.ts`, `src/pages/UserManagementPage.tsx`). Views: My Tickets, Awaiting My Review, Awaiting My Approval, Delegated To Me, All Tenders In Flight. Filters cover status, role, department, deadline, and tender text. The deadline filter (overdue, this week) is applied by local calendar day, and the KPI counts are the rows each view lists.
- Host contract: optional `userLabel` and `onLogout`. Without `onLogout`, logout is the SDK's global sign-out; with no shell it navigates to `PUBLIC_APP1_URL` (default `http://localhost:5001`).
- Standalone routing on port **5002**: `/` and unknown paths redirect to `/dashboard`. Inside the shell's router the same pages are the index route and `user-management`.
- Theme (Aura light/dark plus daisyUI themes) stored as `appTheme` and `themeMode` through the SDK's `storage('app2')`, per workspace and cleared on sign-out.
- Unprivileged nginx image on port **8080** (`GET /healthz` returns `ok`, `remoteEntry.js` is not cached, hashed chunks and `/assets/` are immutable, all with CORS). Build arg `PUBLIC_APP1_URL` (`VITE_APP1_URL` is a deprecated fallback).
- CI (2026-10-27): typecheck and Rsbuild build, Vitest with a 95% coverage gate, production `npm audit`, digest-pinned bases, Hadolint, Trivy, nginx smoke, Cosign on `main`/`master`, changelog check, and a semver release of the image plus `mfe-dashboard_<tag>_dist.tar.gz`.
- Tests under `test/unit`, `test/integration` (the built remote loaded through its container) and `test/e2e`. `npm run test:ci` is the local gate.
- Pre-commit hook (`.githooks/pre-commit`, installed with `npm run hooks:install`): refuses staged `.env` files, HTML entities in workflows, CRLF in pipeline files, an unpinned `FROM`, a missing `.dockerignore`, and a failing `tsc --noEmit`.
- Operator docs: this changelog, [README.md](README.md), [VERSIONING.md](VERSIONING.md), [CONTRIBUTING.md](CONTRIBUTING.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [docs/](docs/README.md).

### Changed

- **Accessibility, error isolation and Node (`2026-11-05`).**
  - The theme picker is a menu of radio items in two labelled groups (`role="menu"`, `menuitemradio`, `aria-checked`): focus starts on the current theme, and arrows, Home, End and Escape work. `useDismiss` handles radio and checkbox menu items.
  - The view cards and view buttons expose the selected view (`aria-pressed`).
  - Loading is announced: a visually hidden `role="status"` that stays on the page reads "Loading your tickets…" while tickets load and empties after; the skeleton is `aria-hidden`.
  - A page's render error replaces only the page: `AppShellLayout` wraps the routed page in the SDK's `MFEErrorBoundary`, reset when the path changes (`resetKeys`), so the sidebar keeps working, in the shell and standalone.
  - `.nvmrc` is `26`, as CI and the image; `engines.node` is `>=22`, the platform packages' minimum. README, CONTRIBUTING, the pipeline doc and `.claude` said 22.
- **Breaking: platform packages `1.0.0-alpha.4` (`2026-11-05`), with web-shell.** `frontend-sdk` (dev and peer `^1.0.0-alpha.4`), `webpack-preset` and `eslint-plugin` are `1.0.0-alpha.4`, as in web-shell. `remoteEntry.js` now defines `var __platform_mfe_app2` (the preset's `containerName`), which only the alpha.4 SDK's `loadRemote` reads: deploy this remote and web-shell alpha.4 together. Lazily loaded CSS is pinned by sha384 like the scripts. Storage keys moved under the SDK's prefix and are not migrated, so a saved theme resets once. Global sign-out is a form POST to Keycloak, which needs web-shell's CSP `form-action` to allow the IdP origin. The smoke and integration tests check the new global and the CSS integrity.
- **Remaining production gaps fixed (`2026-11-04`).**
  - Every build writes `dist/remote-manifest-entry.json`: web-shell's manifest entry with the sha384 integrity of `remoteEntry.js`. The image serves it, releases attach it, and the smoke test compares it with the served file.
  - The deadline filter is applied (overdue / this week, by local day).
  - KPI counts come from the same rows the list shows, and the list heading counts the rows shown.
  - "Last updated" keeps counting.
  - Start and mount only show the stored theme; only a user's choice writes storage (no more ignored-write warnings on the standalone page).
  - A failed ticket load is logged through the SDK (`getLogger`, now a shared `/logging`).
  - The standalone page renders inside the SDK's `MFEErrorBoundary`.
  - The header search has an `aria-label`.
  - Layout classes are logical (RTL-ready).
  - Fonts are `@fontsource-variable/geist` and `/inter`, with web-shell's Tailwind font stack. Inside the shell, the remote's text was falling back to the system font.
  - `overrides.minimatch` `^11.0.4` clears the 11 dev-only audit findings.
- **`PUBLIC_APP1_URL` replaces `VITE_APP1_URL` (`2026-11-04`).** The build is Rsbuild, so the logout target uses Rsbuild's `PUBLIC_` prefix (`config/app1Url.ts`, `import.meta.env.PUBLIC_APP1_URL`, Dockerfile `ARG`, CI and release build args, `.env.example`). `.dockerignore` no longer lists `.mf`, `@mf-types` and `keycloak` (Vite-era paths that no longer exist).
- **Production gaps fixed (`2026-11-04`).**
  - Due dates and the delegation period are local calendar days (`src/lib/dates.ts`). They showed one day early west of UTC.
  - A ticket load that fails with an API error shows an alert with the SDK's `problemMessage` and a Retry button (`loadState: 'error'`). Other exceptions go to the shell's `RemoteBoundary`.
  - Keyboard support: the user menu has arrow, Home, End and Escape keys and returns focus to its trigger; Escape closes the theme picker. The filter drawer traps focus and returns it on close (`useDismiss`, `useFocusTrap`).
  - nginx sends `nosniff` and `Referrer-Policy` everywhere. The document gets a same-origin CSP, `X-Frame-Options: DENY`, `Permissions-Policy` and `X-Robots-Tag: noindex`. gzip is on and `server_tokens` off. The smoke script checks all of these.
  - Fonts are self-hosted (`@fontsource/geist-sans`, `@fontsource/inter`, standalone page only) instead of Google Fonts.
  - `webpack-preset` and `eslint-plugin` are now `1.0.0-alpha.3`, as in web-shell, so the remote requires `^1.0.0-alpha.3` of the shell's SDK. It now also shares `/problem`.
  - `release.yml` fails unless `VITE_APP1_URL` is an `https://` repository variable, and passes it to the tarball build too.
- **Docs aligned with the code (`2026-11-04`).** New [LLD](docs/lld/mfe-dashboard-lld.md) (runtime contract, SDK usage, domain model, flows, failure handling, open items) and `.claude/` (`CLAUDE.md`, `architecture.md`, `operations.md`, `hooks/post-edit.sh`). README (status, layout, consumed shared modules), ARCHITECTURE (SDK map, workspace basename, `useApi` ticket load, `read:tender` instead of a constant, invariants, decisions) and its three diagrams, VERSIONING (consumed singletons; `react-router-dom` is not shared; routes inside web-shell), CONTRIBUTING, the pipeline map and runbooks updated. `test/unit/docs/diagrams.test.ts` keeps ARCHITECTURE.md's fences equal to `docs/architecture/mermaid/*.mmd`.
- **Tests laid out like platform-reactcommon (`2026-11-04`).** `test/unit/<area>` (`app`, `authz`, `dashboard`, `components`, `theme`, `i18n`, `sdk`), `test/integration`, `test/e2e` and `test/fixtures`, with `npm run test:unit`, `test:integration` and `test:e2e` (`test/README.md`). New: the built `remoteEntry.js` loaded and rendered through `init(shareScope)` / `get('./App')` with the shell's singletons; dependency rules that the platform SDK is used, not reimplemented; the `en` catalog checked against the source; the user button, `defaultLogout` and the viewer's empty member list. 78 tests in 17 files, including the diagram check.
- **Platform SDK `1.0.0-alpha.3` (`2026-11-04`).** `@bcbp-solutions-fzc-llc/frontend-sdk` goes to `1.0.0-alpha.3`, the version web-shell provides (peer `^1.0.0-alpha.3`). Its `createTestPlatform` now sets the storage workspace, so `test/setup.ts` no longer mocks `frontend-sdk/storage` and the theme tests use the real `storage()`.
- **Approval MFA banner and counts through the SDK (`2026-11-04`).** The "MFA re-authentication required" banner showed on every visit to Awaiting My Approval; it now shows only when the SDK's `useStepUp()` says the login is older than the tenant's MFA window (`SessionContext.mfaFreshnessSeconds`), with a Re-authenticate button (`reauthenticate()`, which returns to the page). Counts shown outside messages (KPI cards, filter badge, notifications, SLA total, unread comments) use `formatNumber` in the page locale. The unread-notification count is one mock value (`UNREAD_NOTIFICATIONS`) instead of two literals. A read-only tenant (SDK `useReadOnly`: suspended or trial expired) sees the member list without Invite and Edit. The Language menu takes the language name from the `app2` catalog (`language.<locale>`, falling back to the locale code) instead of `Intl.DisplayNames`. Filter options live next to the data they filter (`src/mocks/dashboardTickets.ts`), and departments are derived from it: the hard-coded list had drifted and lacked MEP, Compliance and Estimating. Test fixtures are permission sets, not a copy of web-shell's role map.
- **No platform logic reimplemented here (`2026-11-03`).** Everything platform-reactcommon's SDK already provides now goes through it: the theme is kept in `storage('app2')` (namespaced per workspace, cleared on logout) instead of raw `localStorage` (keys `bcbp.appTheme`/`bcbp.themeMode` become `appTheme`/`themeMode`, so a saved theme resets once); due dates use `formatDate` in the page locale instead of a fixed `en-GB`; "Last updated" uses the SDK's ICU plurals through a new `app2` message namespace (`src/i18n.ts`, `src/locales/en.json`); the Language menu shows the SDK locale (`useLocale`) instead of a hard-coded English; "All Tenders In Flight" is gated by `useHasPermission('read', 'tender')` (every web-shell role has it) instead of a constant; `useDashboardData` loads through `useApi` (still the fixtures); the router basename is computed as web-shell does (`slugFromPath` + `workspacePathPrefix`); the user-management page registers its route template. All UI text is in the `app2` catalog (`src/locales/en.json`, `useT`), including the delegation period, now formatted with `formatDate`. User management follows IAM's rules (iam-org-membership #48, LLD §10.4): the page and sidebar link need `read:members` (any active member) or `manage:members`, and Invite and Edit need `manage:members` (`tenant_admin`, `tenant_owner`); without either the route goes back to the dashboard. Which roles get which permission is web-shell's role map. The standalone page now bundles the SDK and runs on its anonymous defaults (design doc §C2): `rsbuild.config.ts` builds two environments into `dist/`, **remote** (`remoteEntry.js`, SDK from the shell, unchanged contract) and **standalone** (`index.html`, `assets/`). `src/DashboardApp.tsx` and `src/index.ts` are gone; `src/main.tsx` is the standalone entry. `npm run lint` (ESLint with `@bcbp-solutions-fzc-llc/eslint-plugin`, as web-shell) runs in CI; `typescript` is aliased to `@typescript/typescript6` for typescript-eslint while `tsc` stays TypeScript 7 (`@typescript/native`).
- **The remote uses the platform SDK at runtime (`2026-11-03`).** `./App` (`src/App.tsx`) reads the signed-in user with `useCurrentUser()` and signs out with `useSignOut()` (global), from the `@bcbp-solutions-fzc-llc/frontend-sdk` singleton the shell provides; the shell no longer has to pass `userLabel` or `onLogout`, and props it does pass still win. If the shell provides no `signOut`, logout falls back to `VITE_APP1_URL`. The SDK-free dashboard moves to `src/DashboardApp.tsx`, which the standalone entry renders, so `npm run dev` on port 5002 still runs without a shell. `frontend-sdk` is a peer dependency (`^1.0.0-alpha.2`) and a dev dependency pinned to `1.0.0-alpha.2` with `@opentelemetry/api` `1.10.0`, as in web-shell; it is still never bundled. Tests use the SDK's `createTestPlatform`.
- **Breaking: built for the platform SDK shell (`2026-11-03`).** Vite, `@module-federation/vite`, `@tailwindcss/vite` and `autoprefixer` are replaced by Rsbuild 2 and `@bcbp-solutions-fzc-llc/webpack-preset` `1.0.0-alpha.2` (`rsbuild.config.ts`); Tailwind runs through `@tailwindcss/postcss`. The container is a classic-script `var app2` global with Module Federation v1, which is what web-shell's SDK `loadRemote` reads; a Vite/ES-module host can no longer load it. `react-router-dom` is no longer shared: inside web-shell the remote runs its own router under `/t/<slug>/dashboard`. `/mf-manifest.json` is gone. The standalone entry is `src/index.ts` (an async boundary before shared React). Only async chunks are split, and the dev server runs without live reload, so `remoteEntry.js` defines the container synchronously. `.npmrc` maps `@bcbp-solutions-fzc-llc` to GitHub Packages; CI and the Docker build pass `NODE_AUTH_TOKEN` (`packages: read`, BuildKit secret `npm_token`), and this repository needs Actions read access on the `webpack-preset` package. Node 22 → 26 and nginx 1.27 → 1.31-alpine (`apk upgrade`), as in web-shell. Source maps are deleted from the image and the release bundle; the smoke test checks `var app2` and that no `.map` file shipped.
- Dependencies updated to latest (`2026-11-03`): TypeScript 6.0 → 7.0 (`~7.0.2`), `@rsbuild/core` 2.3.1, `@vitejs/plugin-react` 6.2.1, Vitest and `@vitest/coverage-v8` 5.1.0, `postcss` 8.5.32, `@types/node` 26.6.6, `react-router-dom` 7.18.5. Actions: `github/codeql-action` 4.39.1, `hadolint/hadolint-action` 3.5.0, `docker/build-push-action` 7.4.0, `docker/setup-buildx-action` 4.4.1, `docker/login-action` 4.7.0, `actions/upload-artifact` 7.0.2, `actions/download-artifact` 8.0.2. Replaces Dependabot PRs #2–#10.

### Deprecated

- `VITE_APP1_URL` (build env, Dockerfile `ARG`, repository variable): still read when `PUBLIC_APP1_URL` is unset or empty, with a build warning and a release warning. Rename it to `PUBLIC_APP1_URL`; the alias goes in a major release.

### Known gaps

- Ticket and user data is mocked in the browser. There is no backend and no auth in this repo. The shell owns sign-in.
- `countActiveFilters` includes deadline. `useDashboardData` does not filter on it.
- No cluster deploy step. Publishing the image does not roll it out.
- Dev-dependency audit is outside the CI gate (`npm audit --omit=dev`).
- The production manifest entry for `app2` in web-shell needs this build's `remoteEntry.js` integrity (`sha384-…`); nothing computes or publishes it yet.
- Standalone deep links (`/dashboard/user-management` opened directly on port 5002 or the image) load the entry script relative to the path. Inside the shell they work.
- Pre-v1: the contract in [VERSIONING.md](VERSIONING.md) is descriptive until the first tag.

### Current architecture notes

- Image: `ghcr.io/bcbp-solutions-fzc-llc/mfe-dashboard`, `linux/amd64`, listen 8080, `USER 101`.
- Bases (digest-pinned 2026-11-03): `node:26-bookworm` and `nginxinc/nginx-unprivileged:1.31-alpine`, with `apk upgrade` at build time.
- The shell loads this remote. This remote does not load other remotes.
