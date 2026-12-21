# mfe-dashboard — Low-Level Design

## Tender Management SaaS Platform — Dashboard Remote (`dashboard`)

| | |
|---|---|
| Repository | `BCBP-SOLUTIONS-FZC-LLC/mfe-dashboard` (private) |
| Deliverables | Container image `ghcr.io/bcbp-solutions-fzc-llc/mfe-dashboard` and the release `dist` tarball. `package.json` is private (`0.4.0`); nothing is published to npm |
| Version | `0.4.0`, released 2026-11-06 ([GitHub Release](https://github.com/BCBP-SOLUTIONS-FZC-LLC/mfe-dashboard/releases/tag/v0.4.0), [CHANGELOG.md](../../CHANGELOG.md)); SemVer rules in [VERSIONING.md](../../VERSIONING.md) |
| Host | `web-shell` (`app1`), which loads this remote as `DASHBOARD_REMOTE = 'dashboard'` (`web-shell/src/App.tsx`) |
| Platform SDK | `@bcbp-solutions-fzc-llc/frontend-sdk` `1.0.0-alpha.12` on `main` (peer `^1.0.0-alpha.12`, provided by the shell); `webpack-preset` and `eslint-plugin` `1.0.0-alpha.12` (§12). The released `0.4.0` is on alpha.6 |
| Runtime | React 19, React Router 7, Tailwind 4 (web-shell's master CSS supplies tokens); built with Rsbuild 2 (Rspack); served by nginx 1.31 on port 8080 |
| Narrative | [ARCHITECTURE.md](../../ARCHITECTURE.md) (diagrams, failure domains, decisions) |
| Upstream contracts | platform-reactcommon LLD and design doc (`docs/lld/platform-reactcommon-lld.md`, `docs/design/frontend-sdk-design.md`); iam-org-membership LLD §5.4 P-35 and §10.4 (roles, member rights); **Workflow Product and Screen Specification v0.1** (`workflow-product-screen-spec.md`, 1 Dec 2026, frontend workspace: B1 task part, B2 drawer, §7 shared components, §8 live updates, §9 errors); the Workflow Swagger in `docs/workflow-swagger/` (`workflow-execution-service.yaml`, `workflow-definition-service.yaml`, `workflow-stream-gateway.yaml`, each `1.0.0`); `mfe-admin` LLD 0.1.17 (user management, E2a) |

### Revision history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-04 | First LLD, written from `main` after #11–#16 (dependencies, platform SDK adoption, member access, step-up, SDK `1.0.0-alpha.3`) and #17 (test layout, integration and rule suites) |
| 1.35 | 2026-12-16 | Local stack (`docker-compose.yml`): an Envoy gateway (`dev/envoy/envoy.yaml`) that sets the identity headers and routes to a mock Workflow and IAM API (`scripts/mock-workflow-api.mjs`, checked against the pinned Swagger by `test/contract/mock-api.contract.test.ts`), plus the remote on nginx. For the switch to the API (§15 items 23, 28); nothing in the app uses it yet |
| 1.34 | 2026-12-16 | Tests aligned with mfe-operator's (§14): the smoke suite `test/smoke` (image and live modes, wired into `smoke-tests.sh`), the browser suite on `test/browser/server.mjs` (the image's CSP plus Trusted Types) in Chromium, Firefox and WebKit with axe `best-practice`, `typecheck` and `metrics-check` scripts. Fixes the browsers found: the SLA donut is SVG (a WebKit `style-src-attr` violation), and the drawers are `div role="dialog"` |
| 1.33 | 2026-12-02 | One page style: `presentation/theme/styles.ts` (card, table, field, title, buttons, drawer) mirrors mfe-admin's `styles.ts` and is used by the Dashboard, User management, the search field and both drawers (`btnPrimary` is `bg-aura-secondary` for contrast) |
| 1.32 | 2026-12-02 | **Frame dropped** (§15 item 21): `AppShellLayout` becomes `PageLayout` (the page outlet only, `min-h` under `--shell-header-height`, as mfe-admin's `AdminLayout`); each page owns its search box (`SearchField`); the theme picker, theme storage, logo, notification bell, user menu, sign-out, `GetDashboardInfoUseCase` and `useDashboardInfo` are removed; the SDK `/storage` module is no longer consumed. The standalone page has no frame |
| 1.32 | 2026-12-18 | **Evidence tier** on task rows (from the LLM screen spec §2.3, §2.9): `TicketItem.evidenceGrade?: string` is now `evidenceTier?: EvidenceTier` (`SUPPORTED`, `PARTIAL`, `INSUFFICIENT`, `NOT_COMPUTED`; absent = no AI draft). `normalizeEvidenceTier` (`domain/rules/evidence.ts`) maps any outside value: absent or null → no badge, the four → themselves, anything else → `NOT_COMPUTED`, so an unknown value never reads as passing. `TicketRow` shows it first among the chips (green, amber, red, grey outline) with a text label, apart from the SLA chip. §7 says why `llm.*` frames are ignored. Platform packages and all dependencies to latest (`1.0.0-alpha.12`; item 22 done on `main`); `npm audit` 0 |
| 1.31 | 2026-12-02 | Theme aligned with web-shell's: Inter only (Geist and its package removed), `tailwind.config.js` identical, 14px base size, canvas `#f5f6f8` and `--shell-canvas`, and the shell's page rules (placeholder, primary buttons, highlight pink, selected tab) mirrored under `#app` for the standalone page. The ink tokens stay (WCAG) |
| 1.30 | 2026-12-02 | Build step 7: metrics (`ticket_join_failures`, `task_actions`, load trigger `automatic`) in `docs/observability/metrics.md` and the code, an end-to-end suite on the real adapters against a stateful fake Execution, Definition and IAM (`test/e2e/workflow-api.test.tsx`), and the as-built text of §6.4, §7.9–§7.11. The Workflow work of the implementation prompt (phase 1a) is built and switched off: the open items are §15 items 20–28 |
| 1.29 | 2026-12-01 | Build step 6: §7.11's phase-1a freshness is built: window focus, tab visibility and a 30 s poll (`createPollingTaskEventSource`) as a `TaskEventSource`, and the reducer applied to the queue (`applyEventToTickets`, batched every 250 ms). Differences: a poll reload is counted as an `initial` load in `portal_dashboard_ticket_load` (the label set has no `poll` value; build step 7 decides); "Live updates paused" is not shown, because there is no stream to pause; `WorkflowTaskClaimed` and the instance events do nothing on the queue (the drawer re-reads; All Tenders is unbuilt) |
| 1.28 | 2026-12-01 | Build step 5: the B2 task drawer is built (§7.10): read, people and history, Open in tender (`navigate('tenders', '/t/<slug>/tenders/<tender>')`), Claim and Send back with the §11 error mapping, `?task=` and row entry, `act:tasks` and read-only gating. Mark complete and Reassign stay unbuilt. The drawer's actions need the signed-in user's IAM ID to know which assignment is mine (`Dependencies.currentUserId`, open: §15 item 28), so with the API switch off the standalone page shows the drawer with no actions. Send back is hidden only after `409 INVALID_TASK_STATE` (the first step cannot be known beforehand). The `QueryClient` is provided by `App` and shared with the join's cache |
| 1.27 | 2026-12-01 | Build step 4: the dashboard views on Execution tickets are built (§6.3, §6.4): rows first with skeleton text, "Details unavailable", "n+" counts and the loaded-tickets note, SLA `none`, due time in the user's zone. **Differs from §6.4:** the deadline (and department) filters run on the loaded rows (local day of `dueAt`), not as server-side `due_before` / `department_id`, because the filter UI holds department names, not IDs; the note "Showing matches in loaded tickets" covers every filter and the search when there are more rows than were loaded. The summary and the list each run the join (the cached reads are shared). Not built: hiding or "Coming soon" on Delegated To Me (it needs to know the source) |
| 1.26 | 2026-12-01 | Build step 3: `TaskTicketSource` (the §7.9 join behind `TicketRepository`), the `ImmutableCache` port over TanStack Query (ADR 0010), `mapPool`, Workflow fixtures and per-repository fixture/API wiring in `dependencies.ts` are built. The dashboard still runs on fixture tickets: the switch and the user's IAM ID (§15 items 23, 28) are open. Deadline and role filters are still applied client-side on `dueDate`, which API tickets leave empty (build step 4 moves deadline to `due_before`) |
| 1.25 | 2026-12-01 | Build step 2: the Workflow ports, the SDK-client adapters, the problem adapter and `test/contract` with pinned Swagger copies are built (§3, §14). Nothing is wired into `dependencies.ts` yet (step 3). Findings: `deferTask` answers `200` where claim, complete and reassign answer `202`; `TaskActionResult` may omit `assignee_count`; Execution's `override_map` is `nullable` without a `type` (invalid for a strict validator); the SDK `ProblemError` carries Workflow's `code` and `trace_id` only in `extensions` |
| 1.24 | 2026-12-01 | Build steps 0–1 of the Workflow work: platform packages `1.0.0-alpha.10` (item 22), ADR 0010 chooses TanStack Query for the task join (item 26), and the domain half of §3/§6.4 is built (`entities/task.ts`, `rules/tasks.ts`, SLA `none`, `stageType` views, `detailsUnavailable`). Ports, adapters and the join are still Planned (WF) |
| 1.23 | 2026-12-01 | Aligned with the **Workflow Product and Screen Specification v0.1** (B1, B2, §7, §8, §9) and the Workflow Swagger (Execution, Definition, Stream Gateway `1.0.0`), and checked against `mfe-admin` LLD 0.1.17 and web-shell `0.5.0`. Design only, no code: sections marked **Planned (WF)** (§2, §3, §4.4, §5, §6.4, §7.9–§7.11, §8, §10, §11, §13, §14) describe the move from fixtures to Execution tasks. Corrections to the text as it stood: the User management sidebar link is gone and the sidebar has an Admin group (§2.1, §7.4, from `[Unreleased]`); web-shell's role map is `src/domain/rules/permissions.ts` (§2.2); "All Tenders In Flight" will need `manage:workflow-runs`, not `read:tender` (§8). Item 1 rewritten; new open items 20–28 |
| 1.22 | 2026-11-06 | Release `v0.4.0` (platform packages alpha.6, needs web-shell #44 or later); open item 16 at its deployment step, item 12 now names `v0.4.0` |
| 1.21 | 2026-11-06 | Aligned with `main` after #35–#40 (ARCHITECTURE, README, VERSIONING, CONTRIBUTING and CHANGELOG rewritten in iam-org-membership's structure): §6.1 `Member`, §6.2 and §7.3 name the domain rules and use cases (`ticketsInView`, `applyFilters`, `countByView`, `LoadTicketQueueUseCase`) instead of the pre-#32 `ticketsForView` / `kpiCounts`, §7.4 loading and failure rows, §12.1 `./src/app/App.tsx`, §12.5 arch-lint, §14 suites and today's numbers, §15 items 1, 18 and 19 |
| 1.20 | 2026-11-06 | #33: architecture lint (`npm run arch-lint`, `.dependency-cruiser.cjs`; §3); tender filter by whole words (`titleHasKeyword`; §6.2); `useLoadable` failure and loading states for the summary, members and shell info (§6.3, §11); sample due days relative to today (§6.3) |
| 1.19 | 2026-11-06 | Use-case classes injected by the composition root; `app/routes`; runtime config in `infrastructure/configuration`; `CalendarDay` value object (§3). Playwright journeys and axe WCAG 2.1 AA in CI (§14, ADR 0009), with the fixes they found: ticket-row layout, contrast tokens, notifications label, catch-all route, the dev `runtime.json` sign-in URL in normal form |
| 1.18 | 2026-11-06 | Frontend Architecture Constitution: layered `src/` (§3), repositories and use cases, runtime configuration only (`PUBLIC_APP1_URL` removed; §7.2, §7.6, §11, §12.3, §12.4, §12.5), ADRs 0001–0008 |
| 1.17 | 2026-11-06 | Platform packages `1.0.0-alpha.6` (after web-shell #44): `formatDate('YYYY-MM-DD')` replaces `calendarDate()`, the SDK logger replaces the standalone `console.warn`, and the standalone page takes its environment from `runtime.json` (`PLATFORM_ENVIRONMENT` removed) (§5, §6.1, §7.2, §11, §12.3, §12.4; open items 14, 16) |
| 1.16 | 2026-11-05 | Open item 13 closed: the unsigned `0.1.0` image was deleted from GHCR |
| 1.15 | 2026-11-05 | Metrics per the Enterprise Platform Observability Standard: three Tier 3 `portal_dashboard_*` metrics through SDK `/metrics` (§5, §15 item 10), CI validation in `test/unit/metrics`; SDK and platform-reactcommon audit (§5), nginx follows the platform SPA rule (§12.3); second audit fixes (standalone `test` logging, `useDismiss`, build-time `ENVIRONMENTS`/`DOMAINS` checks, CORP) |
| 1.14 | 2026-11-05 | Release `v0.3.0` (remote `dashboard`); open item 15 at its deployment step |
| 1.13 | 2026-11-05 | Remote renamed `app2` → `dashboard` (container, global `__platform_mfe_dashboard`, manifest key, message namespace, storage, log label; §4, §5, §9, §10); open item 15 (switch together with web-shell) |
| 1.12 | 2026-11-05 | Release `v0.2.0` (alpha.5); open item 14 at its last step |
| 1.11 | 2026-11-05 | Platform packages `1.0.0-alpha.5`; the standalone page sets its identity and loads `/config/runtime.json`, and logout uses `auth.signInUrl` (§5, §7.2, §7.6, §11, §12.3, §12.4); open item 14 at step 3. Standalone `assetPrefix: '/'` so nested routes reload (§12.1, §11); a config failure is visible on the console in staging and prod (§11) |
| 1.10 | 2026-11-05 | Logos imported from `src/assets/images` instead of `public/image` (§3, §4.1) |
| 1.9 | 2026-11-05 | Release tags are added after scan, provenance and signature (§12.5); open item 14 (runtime logout target) |
| 1.8 | 2026-11-05 | `v0.1.1` published (GitHub Release, signed image `sha256:c9e10c06…`); release pipeline described in §12.5; supply chain (§13); open item 13 (the unsigned `0.1.0` tag). web-shell has the same release-script fixes (web-shell #27) |
| 1.7 | 2026-11-05 | `v0.1.1`: the release workflow's provenance export fixed; `v0.1.0` was not published |
| 1.6 | 2026-11-05 | First release `v0.1.0`, together with web-shell on alpha.4; open item 7 (tag and `PUBLIC_APP1_URL`) closed |
| 1.5 | 2026-11-05 | Theme picker as a menu of radio items and `aria-pressed` on the view switches (§7.8); loading announced as a busy status (§6.3); a page error boundary that resets on navigation (§5, §11); Node 26 / `engines >=22` (§12.2) |
| 1.4 | 2026-11-05 | Platform packages `1.0.0-alpha.4`: container global `__platform_mfe_app2` (§4.1), lazily loaded CSS pinned by sha384 (§4.1), sign-out as a form POST that needs the shell's CSP `form-action` (§7.6), storage keys renamed so a saved theme resets once (§7.7), deploy together with web-shell (§12.1) |
| 1.3 | 2026-11-04 | Remote manifest entry with `remoteEntry.js` integrity (§4.1, §12.1); deadline filter applied and KPI counts from the rows (§6.2); load errors logged (§5); "Last updated" keeps counting (§7.3); standalone `MFEErrorBoundary` (§7.2, §11); logical (RTL-ready) layout classes and labelled search (§7.8); fonts and Tailwind stack identical to web-shell (§12.2); `minimatch` override (§12.2) |
| 1.2 | 2026-11-04 | `VITE_APP1_URL` renamed `PUBLIC_APP1_URL` with the old name as a deprecated fallback (§12.4) |
| 1.1 | 2026-11-04 | Production gaps: ticket-load error state (§6.3, §7.3, §11), local calendar dates (§6.1), keyboard and focus handling (§7.8), nginx security headers, gzip and self-hosted fonts (§12.3, §13), `webpack-preset` / `eslint-plugin` `1.0.0-alpha.3` (§4.2, §12.2), release guard for `PUBLIC_APP1_URL` (§12.4) |

### Table of Contents

1. [Document Overview](#1-document-overview)
2. [Responsibilities and Boundaries](#2-responsibilities-and-boundaries)
3. [Architecture and Source Layout](#3-architecture-and-source-layout)
4. [Runtime Contract with the Shell](#4-runtime-contract-with-the-shell)
5. [Platform SDK Usage](#5-platform-sdk-usage)
6. [Domain Model](#6-domain-model)
7. [Key Flows](#7-key-flows)
8. [Authorization (UI hints)](#8-authorization-ui-hints)
9. [i18n](#9-i18n)
10. [State and Storage](#10-state-and-storage)
11. [Failure Handling](#11-failure-handling)
12. [Build, Image, Configuration and Release](#12-build-image-configuration-and-release)
13. [Security](#13-security)
14. [Testing](#14-testing)
15. [Open Items](#15-open-items)

---

## 1. Document Overview

This LLD records how the remote is built and what it promises its host: the exposed module and its props, routes, shared modules, the SDK APIs it depends on, the data it shows, and how it fails. Where this document and the code disagree, the code is right and this document has a bug.

The remote has no backend of its own yet. Tickets, KPI counts, notifications, delegation and users are fixtures in `src/infrastructure/fixtures/` and `src/presentation/pages/UserManagementPage.tsx`. §15 lists what replaces them.

Sections marked **Planned (WF)** record how the ticket dashboard moves onto the Workflow services, aligned with the Workflow Product and Screen Specification v0.1 ("the workflow spec") and the Workflow Swagger. They are design, not code. Where they and the workflow spec disagree on a Workflow matter, the spec wins (it was written from the Swagger and the service code); where the Swagger and the spec disagree, §15 item 28 lists it. Maturity labels (**Built**, **Designed**, **Proposed**) are the spec's (§0.2): every Execution, Definition and Stream Gateway route used here is **Built**; Tender's batch read is **Proposed**.

## 2. Responsibilities and Boundaries

### 2.1 In scope

| Concern | Where |
|---|---|
| The ticket dashboard: five views, KPI cards, filters, search, refresh, load states, right panel (delegation, notifications, SLA overview, tender-details error) | `src/presentation/pages/DashboardPage.tsx`, `src/presentation/widgets/dashboard/`, `src/presentation/features/tickets/useDashboardData.ts` |
| User management: member table, search, Invite and Edit for managers. **Leaving:** moves to `mfe-admin` (E1/E2, real IAM); a redirect for one release, then deleted (§7.4, §15 item 20) | `src/presentation/pages/UserManagementPage.tsx`, `src/presentation/features/members/useMemberAccess.ts` |
| The page outlet (no frame: web-shell draws the sidebar, header, user menu, theme and sign-out; §15 item 21) and each page's own search box | `src/app/layouts/PageLayout.tsx`, `src/presentation/components/SearchField.tsx` |
| Routing under the shell's workspace prefix, and standalone | `src/app/App.tsx` |
| The `dashboard` message catalog | `src/app/configuration/i18n.ts`, `src/app/configuration/locales/en.json` |
| Theme mode and shared classes (tokens: web-shell's master CSS; standalone page: `src/app/styles/standalone-tokens.css`) | `src/presentation/theme/` |
| Static hosting of `remoteEntry.js`, chunks and the standalone page | `nginx/default.conf`, `Dockerfile` |
| **Planned (WF)** B1, the task part: tickets from Execution `GET /api/v1/tasks`, joined with the instance, the plan node, the tender and people (workflow spec §6 B1) | `infrastructure/api/` (new), `domain/rules/tasks.ts` (new), `LoadTicketQueueUseCase` (§6.4, §7.9) |
| **Planned (WF)** B2, the task detail drawer (new; `?task=<taskId>`): people, history, Claim, Mark complete, Send back, Reassign (admin) | `presentation/widgets/dashboard/TaskDrawer.tsx` (new) (§7.10) |
| **Planned (WF)** Applying live task events to the queue (a consumer of the shared live-update client, workflow spec §7.1) | `presentation/features/tickets/` (§7.11) |

### 2.2 Out of scope (owned elsewhere)

| Concern | Owner |
|---|---|
| Sign-in, tokens, session, sign-out, workspace switch | platform SDK `/auth` in web-shell (Keycloak) |
| Which roles a user has; whether an action is allowed | IAM (session context P-35) and the backend services; the gateway authorises every request |
| Role → UI permission map | web-shell `src/domain/rules/permissions.ts` (`0.5.0`) (`setAuthorizer(roleMapAuthorizer(...))`) |
| Permission checks, storage, formatting, messages, data loading, route templates, step-up | platform SDK (platform-reactcommon). This repo uses them and must not reimplement them (§5) |
| The remote manifest (`/remotes/manifest.json`), SRI, kill switch, loading the container | web-shell + SDK `/mfe` (`loadRemote`) |
| Telemetry export, error boundary around the remote | SDK (`RemoteBoundary`, `/tracing`, `/logging`) in the shell |
| Hosting in an environment (CloudFront / S3 path) | Platform deployment. This repo ships an image and a tarball only |
| User management (E1, E2) and the E2a impact review (step 1 Workflow, step 2 IAM) | `mfe-admin` (`/t/<slug>/admin/*`) |
| C7 Stages and workflows, C7a instance activity, C7b admin interventions | `mfe-tender` (workflow spec §4.2) |
| D1–D6 Workflow designer | `mfe-workflow-designer` (remote `workflows`, `/t/<slug>/workflows/*`) |
| The SSE connection: ticket mint, one connection per browser, `Last-Event-ID`, backfill, `resync-required`, fallback poll | the shared live-update client (workflow spec §7.1; home undecided, §15 item 24). This remote only subscribes |
| Tender content behind a task (Section, Deliverable, documents, comments) and completing review and approval steps (approval through Tender's signing step) | `mfe-tender` and the Tender Service (workflow spec WF-UX-9, §5.4) |

## 3. Architecture and Source Layout

The Frontend Architecture Constitution's layers (ADR [0001](../adr/0001-layered-structure.md); assessment in [`../architecture/constitution-assessment.md`](../architecture/constitution-assessment.md)):

```
src/
├── app/                              composition root (may import every layer)
│   ├── App.tsx                       exposed ./App and standalone root: SDK user/sign-out, own router, DependenciesProvider
│   ├── routes/DashboardRoutes.tsx    layout, dashboard, User management, catch-all; workspaceBasename()
│   ├── bootstrap/                    main.tsx (standalone entry: runtime config, then render), remote.ts (placeholder entry)
│   ├── layouts/PageLayout.tsx        the page outlet and MFEErrorBoundary (no frame)
│   ├── providers/dependencies.ts     which implementation backs each contract (fixtures today) and the use cases built on them
│   ├── configuration/                i18n.ts (registerMessages), locales/en.json (every UI string)
│   └── styles/index.css              Tailwind entry; standalone-tokens.css (standalone page only)
├── presentation/                     UI (application, domain, shared)
│   ├── pages/                        DashboardPage, UserManagementPage
│   ├── widgets/dashboard/            TicketRow (container queries), DashboardRightPanel
│   ├── components/                   SearchField, DashboardIcons
│   ├── features/                     tickets/useDashboardData, summary/useDashboardSummary,
│   │                                 members/useMembers + useMemberAccess (useCases.*.execute through the SDK's useApi;
│   │                                 useLoadable adds failed + retry)
│   ├── theme/                        themeMode.ts (show a theme, surface classes), styles.ts (shared classes)
│   └── dependencies.tsx              Dependencies { useCases, telemetry }, DependenciesProvider, useDependencies
├── application/                      use cases, no React or browser (domain, shared)
│   ├── use-cases/                    LoadTicketQueueUseCase, LoadDashboardSummaryUseCase,
│   │                                 ListMembersUseCase (classes with execute())
│   └── ports/telemetry.ts            DashboardTelemetry
├── domain/                           pure TypeScript (nothing)
│   ├── entities/                     ticket.ts (TicketItem, DashboardView, DashboardFilters, SlaOverview, FilterOptions), member.ts, dashboardInfo.ts
│   ├── value-objects/CalendarDay.ts  a YYYY-MM-DD day: parse, fromLocalDate, addDays, isBefore
│   ├── rules/                        views.ts (ticketsInView, countByView, hasPartialFailure), filters.ts (applyFilters,
│   │                                 matchesDeadline, departmentsOf, searchTickets), sla.ts (slaOverview), members.ts (searchMembers),
│   │                                 evidence.ts (normalizeEvidenceTier)
│   └── repositories/                 TicketRepository, DashboardInfoRepository, MemberRepository (contracts)
├── infrastructure/                   implementations (application, domain, shared)
│   ├── fixtures/                     FixtureTicketRepository, FixtureDashboardInfoRepository, FixtureMemberRepository (sample data)
│   ├── configuration/standalone.ts   the standalone page: load runtime.json, initializeCore(environment), setRuntimeConfig
│   ├── telemetry/metrics.ts          Tier 3 metrics; metricsTelemetry (the DashboardTelemetry adapter)
│   ├── telemetry/tracing.ts          spans through the SDK's withSpan (ticket load, task claim, send back)
│   └── auth/signIn.ts                goToSignIn(): runtime config auth.signInUrl, else /
└── shared/                           depends on nothing of ours
    ├── constants/app.ts              APP_ID = 'dashboard'
    ├── hooks/                        useDismiss, useFocusTrap, useNow
    ├── ui/themes.ts                  theme vocabulary
    ├── types/appShellContext.ts      outlet context { search }
    └── assets/images/                logos (imported; emitted as assets/<name>.<hash>.png)
```

`npm run arch-lint` (dependency-cruiser, `.dependency-cruiser.cjs`; CI step `Architecture lint`) and `test/unit/architecture/layers.test.ts` enforce the import directions in brackets and reject import cycles (arch-lint), keeps `domain/` and `application/` free of React, the SDK and browser APIs, and keeps the SDK's storage, metrics and config out of `presentation/`. `test/unit/sdk/dependency-rules.test.ts` enforces the SDK rules in §5.

**Planned (WF) additions** (layer rules unchanged):

| Layer | Adds |
|---|---|
| `domain/entities` | `task.ts`: `WorkflowTask` (engine fields), `TaskStatus`, `InstanceStatus`, `AssignmentRecord`, `PlanNode`, `InstanceRow` (the All Tenders view); `TicketItem` changes as in §6.4 |
| `domain/rules` | `tasks.ts`: `toTicket` (the join), `slaStateOf`, `viewOf` (by `stageType`), `applyTaskEvent` (the live-event reducer), `assignmentLabel` |
| `domain/repositories` | `TaskRepository` (list, get, claim, complete, defer, reassign), `InstanceRepository`, `PlanRepository` (version nodes), `TenderRepository` (**Proposed** route), `PeopleRepository` (`users:batch`), `DepartmentCatalog`, `TaskEventSource` |
| `application/use-cases` | `LoadTicketQueueUseCase` becomes the join (§7.9); `GetTaskDetailUseCase`, `ClaimTaskUseCase`, `CompleteTaskUseCase`, `DeferTaskUseCase`, `ReassignTaskUseCase`, `LoadTendersInFlightUseCase` |
| `infrastructure/api` | `ExecutionTaskApiRepository`, `ExecutionInstanceApiRepository`, `DefinitionPlanApiRepository`, `IamPeopleApiRepository`, `TenderBatchApiRepository` (off until the route exists), `problem.ts` (the Workflow problem adapter, workflow spec §7.9), an ID-keyed cache for immutable data (§15 item 26) |
| `infrastructure/live` | the adapter from the shared live-update client to `TaskEventSource` |
| `app/providers/dependencies.ts` | switches each repository from fixture to API independently |

## 4. Runtime Contract with the Shell

This is the SemVer surface ([VERSIONING.md](../../VERSIONING.md)).

### 4.1 Container

| Item | Value |
|---|---|
| Container name / global | `dashboard`, defined synchronously by `remoteEntry.js` as `var __platform_mfe_dashboard` (Module Federation v1). Since `1.0.0-alpha.4` the preset's `containerName('dashboard')` and the SDK's `loadRemote` both use `__platform_mfe_<name>`; a bare global could collide with an element `id` or a browser global. An entry built with an older preset defines `var dashboard`, which the alpha.4 SDK does not read |
| Exposed module | `./App` → `src/app/App.tsx` (default export `App`, named export `workspaceBasename`) |
| Chunk loading | Relative to `remoteEntry.js` (`self.rspackChunk_platform_mfe_dashboard`); CSS is a lazy chunk under `assets/async/` |
| Images and fonts | Imported from `src/`, so they are emitted under `assets/` and resolved against the remote's public path (where `remoteEntry.js` came from). Never root-relative: inside web-shell `/image/…` resolves on the shell's origin (web-shell #29 found the logo broken this way). `public/` holds only the standalone favicons. `dependency-rules.test.ts` and `remote-entry.test.tsx` check it |
| Split chunks | Async only (`splitChunks: { preset: 'none', chunks: 'async' }`); a split entry would make `window.__platform_mfe_dashboard` a Promise, which `loadRemote` refuses |
| Manifest entry (shell side) | `"dashboard": { "entry": ".../remoteEntry.js", "version": ..., "ownerDomain": "portal", "integrity": "sha384-..." }`; `integrity` required outside local and dev. Every build writes it to `dist/remote-manifest-entry.json` (`config/remote-manifest-entry.mjs`, the preset's `integrityOf` over the built `remoteEntry.js`); the image serves it at `/remote-manifest-entry.json` and each release attaches it as `mfe-dashboard_<tag>_remote-manifest-entry.json`. The deploy makes `entry` absolute |
| Chunk integrity | Every lazy chunk, scripts and (since `1.0.0-alpha.4`) stylesheets, is pinned by sha384 inside `remoteEntry.js` (the preset's `ChunkIntegrityPlugin`; the runtime sets `link.integrity` for CSS); a swapped chunk is refused |

### 4.2 Shared modules

The preset's `sharedFor('remote')` configures `react`, `react/jsx-runtime`, `react/jsx-dev-runtime`, `react-dom`, `react-dom/client`, `@opentelemetry/api` and every SDK subpath as strict singletons. The build consumes only what `src/` imports; `remoteEntry.js` contains:

| Share key | `requiredVersion` | Notes |
|---|---|---|
| `react`, `react/jsx-runtime` | `^19.0.0` | strict singleton |
| `@bcbp-solutions-fzc-llc/frontend-sdk/{auth,config,i18n,logging,metrics,problem,react,storage,tracing}` | `^1.0.0-alpha.6` (the preset's SDK version) | `import: false`: never bundled, no fallback; the load fails without the shell's copy |

`react-dom` is used only by the standalone entry (`main.tsx`), and `@opentelemetry/api` not at all, so neither appears in the remote. `react-router-dom` is **not** shared; the remote brings its own router (§7.1). `test/integration/remote-entry.test.tsx` checks that every share key is one the shell provides and that no SDK code is in the bundle.

### 4.3 Props

| Prop | Type | Default |
|---|---|---|
| `userLabel` | `string?` | `useCurrentUser()` email, then name, then the catalog's `User` |
| `onLogout` | `() => void?` | `useSignOut()()` (global sign-out); when it rejects (no shell `signOut`), `goToSignIn()` → `auth.signInUrl`, else `/` |

web-shell passes neither today. A new required prop is a MAJOR change.

### 4.4 Routes

| Mounted | Router | Paths |
|---|---|---|
| By web-shell | The remote's `BrowserRouter`, `basename = workspaceBasename(location.pathname)` = `workspacePathPrefix + slugFromPath(...)` (e.g. `/t/acme`) | `/t/<slug>/dashboard`, `/t/<slug>/dashboard/user-management` |
| By a host that already has a router (`useInRouterContext()`) | The host's | index → dashboard, `user-management`, relative to the host route |
| Standalone (`npm run dev`, the image's `/`) | `BrowserRouter`, no basename (no runtime config) | `/dashboard`, `/dashboard/user-management`; `/` and unknown paths → `/dashboard` |

`UserManagementRoute` registers the route template `/t/:slug/dashboard/user-management` with `useRouteTemplate` (telemetry names the route by template, not by slug). Sidebar links are absolute (`/dashboard`, `/dashboard/user-management`) under the basename.

**Planned (WF):** `?task=<taskId>` on `/t/<slug>/dashboard` opens the B2 drawer (workflow spec §4.2; notification links use it). The drawer's state is the query parameter, so Back closes it and a link reopens it. "Open in tender" leaves this remote for `mfe-tender` through SDK `/nav` `navigate('tenders', …)`; the Section / Deliverable deep-link path is Tender's to define (§15 item 27). `/dashboard/user-management` becomes a redirect to `/admin/users` (§7.4).

## 5. Platform SDK Usage

The rule: anything the SDK provides is used from the SDK, through public subpaths only. `npm run lint` (`@bcbp-solutions-fzc-llc/eslint-plugin`: `no-raw-storage`, `no-sdk-deep-import`, `no-sdk-root-import`, `no-unsafe-html`, `no-identity-headers`, `no-eval`, …) and `test/unit/sdk/dependency-rules.test.ts` enforce it. The latter also keeps metrics in `src/infrastructure/telemetry/metrics.ts` through `/metrics` (no OpenTelemetry or Prometheus client), host-page start-up (`initializeCore`, runtime config) in `src/infrastructure/configuration/standalone.ts`, shell-only APIs (manifest, `loadRemote`, auth, flags, telemetry start) out of `src/`, and `console` out except for the standalone config warning.

Audit (2026-11-05), every SDK export against `src/`: nothing the SDK provides is reimplemented. Our own helpers have no SDK counterpart: `workspaceBasename` (composes `slugFromPath` and `workspacePathPrefix`), `useNow`, `useDismiss`, `useFocusTrap`, the theme (stored with `storage()`), and `defaultLogout`'s full navigation to an absolute sign-in URL (`navigate()` takes same-origin paths only). `recordMetric` used to check label values again after the SDK; it now leaves run-time validation to the SDK. The two gap-fillers this audit found (a `calendarDate()` helper, because `formatDate` took only instants; a `console.warn` in `standalone.ts`, because the SDK logger was silent before logging outside local and dev) were raised with platform-reactcommon, which shipped both in `1.0.0-alpha.6` (`formatDate('YYYY-MM-DD')`; warn and error reach the console while logging is off). Both are gone from this repo, and `dependency-rules.test.ts` now rejects `calendarDate(`, a `Date` built from a `YYYY-MM-DD` literal, and any `console` call. The rest of platform-reactcommon: `webpack-preset` is used for the build (`pluginPlatform`), the container name and SRI (`containerName`, `integrityOf` in `config/remote-manifest-entry.mjs`; the preset has no manifest-entry generator); `eslint-plugin` as is; the SDK's `/testing` for every test; the observability registry is read from the SDK, not copied. One divergence was fixed: nginx's SPA fallback now follows `examples/cloudfront/spa-rewrite.js` (§12.3). An independent second audit (library source and docs, not only its types) found and fixed: `standalone.ts` treated `test` as an environment where the SDK logger writes to the console, so a config failure in `test` was silent (moot since alpha.6); `DashboardPage` closed the filter drawer with its own Escape listener instead of `useDismiss`; `ownerDomain` is checked against the SDK's `DOMAINS` at build time (and the build-time environment against `ENVIRONMENTS`, until alpha.6 moved the environment into `runtime.json`); remote assets send `Cross-Origin-Resource-Policy: cross-origin`. Kept on purpose: `src/infrastructure/telemetry/metrics.ts` makes instruments per call, not once at module scope (the SDK binds an instrument to the runtime it was made in, so module-scope instruments would outlive a test platform or a standalone start-up; the SDK keeps one per name). Copies the library only offers as examples, not as code to import: nginx's SPA lists (`spa-rewrite.js`, checked by the smoke script) and the standalone page's CSP (stricter than none, but not `buildCsp()`'s: no Trusted Types policy or `/csp-report` on the standalone page, which is not deployed behind CloudFront). The CI scripts under `.github/scripts/` started as copies of platform-reactcommon's; they are this repository's own CI (its workflows are for its pnpm monorepo, not published for reuse).

| Concern | SDK API | Used in |
|---|---|---|
| Signed-in user | `useCurrentUser` (`/react`) | `app/App.tsx` |
| Sign-out | `useSignOut` (`/react`) | `app/App.tsx` |
| Workspace basename | `slugFromPath` (`/auth`), `tryGetConfig().auth.workspacePathPrefix` (`/config`) | `app/App.tsx` `workspaceBasename` |
| Route naming | `useRouteTemplate` (`/react`) | `app/App.tsx` |
| Permissions | `useHasPermission('read','tender')`, `('read','members')`, `('manage','members')` (`/react`) | `presentation/pages/DashboardPage.tsx`, `presentation/features/members/useMemberAccess.ts` |
| Read-only tenant | `useReadOnly` (`/react`) | `presentation/features/members/useMemberAccess.ts` |
| Step-up MFA | `useStepUp` (`needed`, `reauthenticate()`) (`/react`) | `DashboardPage.tsx` |
| Data loading | `useApi(loader, deps)` (run on change, abort superseded loads, `reload`) (`/react`) | `presentation/features/*` (running the use cases; ADR 0002) |
| API errors | `isProblemError` (`/problem`), `problemMessage` (`/i18n`) | `DashboardPage.tsx` |
| Logs | `getLogger({ mfe: 'dashboard' })` (`/logging`): a failed ticket load is a `warn` with the error and view (redacted by the SDK, exported by the shell) | `useDashboardData.ts` |
| Render errors | `MFEErrorBoundary` (`/react`): around the routed page with `resetKeys={[pathname]}` (embedded and standalone), and around `App` standalone | `app/layouts/AppShellLayout.tsx`, `app/bootstrap/main.tsx` |
| Messages and plurals | `registerNamespace` (`/i18n`), `useT('dashboard')`, `useLocale` (`/react`) | `app/configuration/i18n.ts`, every component |
| Dates and numbers | `formatDate`, `formatNumber` (`/i18n`) | `TicketRow`, `DashboardRightPanel`, `DashboardPage`, `AppShellLayout`, `UserManagementPage` |
| Standalone host page | `loadRuntimeConfig`, then `initializeCore` (`/core`) with the file's `environment` (since `1.0.0-alpha.6`), then `setRuntimeConfig` (`/config`) | `infrastructure/configuration/standalone.ts` (from `main.tsx` only; never in the remote) |
| Standalone logout target | `tryGetConfig()?.auth.signInUrl` (`/config`) | `infrastructure/auth/signIn.ts` `goToSignIn` |
| Metrics | `getServiceMeter({ mfe: 'dashboard' })` (`/metrics`): Tier 3 `portal_dashboard_ticket_loads_total`, `portal_dashboard_ticket_load_duration_seconds`, `portal_dashboard_step_up_requests_total`; the SDK injects `domain`, `service`, `environment` and enforces the observability standard; the shell exports. Inventory and rules: [`docs/observability/metrics.md`](../observability/metrics.md) | `infrastructure/telemetry/metrics.ts` (through the `DashboardTelemetry` port) |
| Tests | `createTestPlatform` (`/testing`) | `test/fixtures/platform.ts`, `test/setup.ts` |

Not used yet, and the place to start when the need arrives: `useApiClient` / `createApiClient` (real APIs, §15), `useFeatureFlag`, `Can`, `useAppUpdate`, `useOnlineStatus`. **Planned (WF):** `useApiClient` / `createApiClient({ mfe: 'dashboard' })` with route templates from `/v1/…` for Execution, Definition and IAM, as `mfe-admin` does (§5 there; mind its `/users:batch` finding, mfe-admin §15 #18); `useHasPermission('act','tasks')` and `('manage','workflow-runs')`; `useOnlineStatus` to hold the join pool offline; SDK `/nav` `navigate` for the redirect and "Open in tender". `mfe-admin` and web-shell are on `1.0.0-alpha.12`; this remote is on alpha.12 on `main` (§15 item 22).

Standalone, with no shell, every SDK API answers with its anonymous defaults (design doc §C2): no user, `denyAll`, the default locale, and `storage()` writes nothing. The standalone page does set the page identity and runtime config itself (§7.2), as the SDK allows a remote's own page with no shell since `1.0.0-alpha.5`.

## 6. Domain Model

### 6.1 Types (`src/domain/entities/ticket.ts`)

| Type | Values / fields |
|---|---|
| `DashboardView` | `my-tickets`, `awaiting-review`, `awaiting-approval`, `delegated`, `all-tenders` |
| `SlaState` | `on_track`, `warning`, `breached` |
| `TicketItem` | `id`, `tenderTitle`, `client`, `stage`, `deliverable`, `section`, `department`, `roleLevel`, `dueDate` (ISO), `slaState`, `restricted?`, `evidenceTier?`, `delegatedFrom?`, `unreadComments`, `tenderDetailsUnavailable?`, `status` |
| `DashboardFilters` | `status`, `role`, `department`, `deadline`, `tender` (each `'all'` or a value) |
| Calendar dates | `dueDate` and the delegation period are `YYYY-MM-DD` days: `formatDate('YYYY-MM-DD')` (SDK alpha.6) shows that day in every time zone, and the deadline filter compares them as day strings with the local today (`matchesDeadline`). No `Date` is built from a calendar day |
| `Member` (`src/domain/entities/member.ts`) | `id`, `name`, `email`, `role`, `department`, `status: 'Active' \| 'Invited' \| 'Disabled'` |

### 6.2 Views (`ticketsInView`, `src/domain/rules/views.ts`)

| View | Rows | Visible to |
|---|---|---|
| `my-tickets` | `status === 'open'`, not delegated; sorted by SLA, then due date | everyone |
| `awaiting-review` | `status === 'review'` | everyone |
| `awaiting-approval` | `status === 'approval'` | everyone; step-up banner when `useStepUp().needed` |
| `delegated` | `delegatedFrom` set | everyone |
| `all-tenders` | every row when `canSeeAllTenders`, otherwise `[]` | `read:tender` |

Filter options come from `LoadDashboardSummaryUseCase`: departments from the tickets (`departmentsOf`), role levels and tender keywords from `TicketRepository.filterReference` (reference data that will come from IAM and the tender service). `LoadTicketQueueUseCase` applies status, department, role (`roleLevel.includes`) and tender (whole words of the title, case-insensitive: `titleHasKeyword`, so "IT" does not match "Hospital") through `applyFilters`. Deadline is applied by local calendar day (`matchesDeadline`): `overdue` is before today, `week` is today and the next six days. The header search then filters title, client and department.

KPI numbers are `countByView()`: each view's row count before filters, from the same tickets the list shows. The list heading shows the rows actually listed (after filters and search). The SLA overview counts `my-tickets` rows by `slaState`, and its total is their sum.

**Planned (WF):** with Execution as the source, `status` no longer says review or approval: those views key on the plan node's `stage_type`, and `all-tenders` lists instances, not tickets (§6.4).

### 6.3 Load states (`useDashboardData`)

| State | When |
|---|---|
| `loading` | No data for the current query key (`JSON.stringify([view, filters, canSeeAllTenders])`). A visually hidden `role="status"`, always on the page, reads "Loading your tickets…" while loading and is empty otherwise (a live region inserted with its text is often not announced); the skeleton is `aria-hidden` |
| `error` | The load failed with an SDK `ApiError` (problem, timeout, network). `useApi` drops the rows; `error` is returned until a reload succeeds. Any other exception is rethrown by `useApi` to the page's `MFEErrorBoundary` in `AppShellLayout` (only the page is replaced; it clears when the path changes) |
| `partial_failure` | View `my-tickets` and a row has `tenderDetailsUnavailable` (fixture `T-1015`) |
| `empty` | Zero rows |
| `ready` | Otherwise |

`refreshing` is true while a reload of the same key runs; the last rows stay on screen. The fixture loader waits 700 ms (400 ms on refresh) on an abortable delay, so a superseded load is aborted by `useApi`. The sample due days are offsets from the local today (`sampleTicketsAt`), consistent with each SLA state (breached: past due; warning: due in 1–3 days; on track: 5 or more), so the demo always has overdue and this-week rows; the sample delegation runs from two days before today to two days after.

The other loads (`useDashboardSummary`, `useMembers`) go through `useLoadable` (`src/presentation/features/useLoadable.ts`): `useApi` plus `failed` and `retry`, and a `warn` through the SDK logger (`<what> failed to load`) on an API error.

### 6.4 Workflow tasks — Built (WF), switched off

**As built (build steps 1, 4):** the domain rules (`toTicket`, `slaStateOf`, `viewOfStageType`, `assignmentLabel`, `applyTaskEvent`, `applyEventToTickets`, `historyKindOf`, `taskActionsFor`) are in `domain/rules/tasks.ts`; the queue shows rows first with skeleton text, "Details unavailable", "n+" counts and the SLA chip with `none`. **Differs from the text below:** deadline and department filters run on the loaded rows (local day of `dueAt`, the department's name), not as server-side `due_before` and `department_id`, because the filter UI holds names; "Delegated To Me" is not hidden; `all-tenders` is unbuilt (phase 3).


From the workflow spec (§2.2, §6 B1) and the Swagger schemas `TaskSummary`, `TaskDetail`, `InstanceDetail` (Execution) and `VersionNodes` / `PlanNode` (Definition). Execution returns IDs only and nothing enriches them, so one row is assembled by a join (WF-UX-2); the UI never shows a UUID.

| `TicketItem` field (today) | Planned source | Call | Notes |
|---|---|---|---|
| `id` | task `id` | Execution `GET /api/v1/tasks` (`listTasks`) | Add `instanceId` (`workflow_instance_id`), `nodeKey`, `recordVersion` (≥ 1, sent back on every action), `assigneeMode` (`single` / `all`), `assigneeCount`, `taskStatus` |
| `status` (`open` / `review` / `approval`) | task `status`: `READY` and `IN_PROGRESS` are both "Open"; any other status leaves the queue | same | Review and approval move to `stageType` |
| `dueDate` (`YYYY-MM-DD`) | task `due_at` (UTC instant, nullable) | same | Becomes `dueAt`, rendered in the profile time zone (WF-UX-14); §6.1's calendar-day rule stays for the delegation period only |
| `department` | task `department_id` (IAM UUID) → name | IAM `GET /departments` | Fallback "Department" |
| `roleLevel`; new `stageType`, `stepName` | plan node with the task's `node_key`: `role_level`, `stage_type`, `name` | Definition `GET /api/v1/workflows/:wid/versions/:vid/nodes` | Once per version (immutable). Level shown with the tenant's labels (IAM P-12) |
| `stage` | instance `business_key` | Execution `GET /api/v1/instances/:id` | Once per instance: `workflow_id`, `workflow_version_id`, `subject_id`, `business_key` never change |
| `tenderTitle`, `client`, `deliverable`, `section`, `restricted`, `evidenceTier`, `unreadComments` | Tender, by the instance's `subject_id` | `GET /tenders:batch?ids=` (**Proposed**) | Optional fields until the route exists: "Tender details unavailable" |
| `evidenceTier` | Tender's ticket or Section read (**Proposed**); never R&G | — | Closed set mapped by `normalizeEvidenceTier`; absent until the read exists. Fixtures carry the four values |
| `delegatedFrom` | the active assignment's `reason = delegation:<id>` | `GET /tasks/:id` per row | Not practical per row (WF-FE-Q15): left empty in the list, shown in B2 |
| `slaState` | the SLA rule below | — | Adds `none` (no chip) |
| `tenderDetailsUnavailable` | generalised to `detailsUnavailable` (instance, plan, tender or people join failed) | — | The row stays: "Details unavailable" |
| assignee names (B2) | `assignments[].user_id` | IAM `POST /users:batch` | "Unknown user" fallback |

| View | Query | Rule after the join |
|---|---|---|
| `my-tickets` | `GET /tasks?assignee_user_id=<me>&status=READY`, and again with `IN_PROGRESS` (one status per call, WF-FE-Q2); server-side `department_id`, `due_before` | Every open task. Delegated tasks are included: the list cannot tell them apart (WF-FE-Q15) |
| `awaiting-review` | the same rows | `stageType === 'review'` |
| `awaiting-approval` | the same rows | `stageType === 'approve'`; the step-up banner (§7.5) |
| `delegated` | none | Hidden, or "Coming soon", until WF-FE-Q15 (§15 item 25) |
| `all-tenders` | `GET /instances?status=RUNNING`, `PAUSED`, `DEGRADED` (three calls) | `InstanceRow`s grouped by `subject_id`, with the instance status chip (Running, Paused, Needs attention). Needs `manage:workflow-runs` (§8) |

`<me>` is the signed-in user's IAM user ID, the value the gateway sends as `x-user-id` (§15 item 28).

Rules:

- **SLA** (`slaStateOf`): no `dueAt` → `none`; `now > dueAt` → `breached`; a `WorkflowTaskSlaWarning` received this session for the task → `warning`; `WorkflowTaskSlaBreached` → `breached`; otherwise `on_track`. The fixture rule (warning when due in 1–3 days) goes. `due_at` is set only when the BPMN task has an absolute `dueDate`, so until WF-FE-Q3 most rows have no chip. The SLA overview counts the three states and leaves `none` out of its total.
- **Filters:** status (which of the two calls), department (`department_id`) and deadline (`due_before`) are server-side: `overdue` sends now, `week` the end of the local day six days ahead, as UTC; a task without `due_at` matches no deadline filter. Role and tender are client-side after the join, and the list says "Showing matches in loaded tickets".
- **Paging:** `cursor` + `limit` (default 25, clamped at 100). A list ends **only** when `next_cursor` is absent; a short or empty page is not the end (WF-UX-3). Proposed budget: 100 rows per status call before "Load more".
- **KPI counts:** `countByView` over the loaded rows; while a list has a `next_cursor` the card shows the count with "+".
- **Join cost:** a page of up to 100 tasks can need up to 100 instance reads and one node read per version. Render the task rows first with skeleton text for joined fields, run the joins in a pool of 6, and cache instance core fields and version nodes by ID (immutable). v0.2's ≤ 2 s for 50 tickets is not reachable on a cold cache (WF-FE-Q1).
- **Load states (§6.3):** `partial_failure` applies to every view when any row's join failed. While the Tender batch route does not exist (spec phase 1a), tender fields read "Tender details unavailable" on every row without the partial-failure banner: a known gap, not a failure.

## 7. Key Flows

### 7.1 Mount inside web-shell

1. The shell resolves `dashboard` from its manifest, injects `remoteEntry.js` (with SRI), calls `dashboard.init(shareScope)` and `dashboard.get('./App')` (SDK `loadRemote`), and renders `App` inside `RemoteBoundary` at `/t/:slug/dashboard/*`.
2. Importing `./App` imports `./i18n`, which calls `registerNamespace('dashboard', loader)`.
3. `App` reads the user (`useCurrentUser`) and builds `onLogout` from `useSignOut`.
4. No router context (the shell does not share `react-router-dom`), so `App` mounts `BrowserRouter` with `workspaceBasename(location.pathname)`, e.g. `/t/acme`.
5. `PageLayout` renders the page outlet only (no frame: the shell has drawn it); the index route renders `DashboardPage`, which owns its search state.

### 7.2 Standalone

`src/app/bootstrap/main.tsx` applies the stored theme (`readStoredAppTheme` from `infrastructure/storage` → `showAppTheme`), throws if `#app` is missing, then awaits `startStandalone()` (`src/infrastructure/configuration/standalone.ts`) and renders `<App />` on `#app`. `startStandalone` is the host-page start a shell would do, in the SDK's order (alpha.6): `loadRuntimeConfig({ timeoutMs: 5000 })` (`/config/runtime.json`), then `initializeCore({ serviceName: 'mfe-dashboard', domain: 'portal', environment: <the file's environment>, buildVersion: BUILD_VERSION })`, then `setRuntimeConfig`. One build serves every environment: each deployed `runtime.json` names its own. Without a file, or a file without `environment`, the page runs as `local` on the dev server and `prod` in a build. Any failure (no file, bad JSON, schema, timeout) is a `warn` through the SDK logger, which writes it to the console while logging is off; the page still renders without a config, and it never rejects. The basename is empty, the user is anonymous, permissions deny all (User management and All Tenders are hidden), and logout goes to `auth.signInUrl` when the config has one, else `/`. `App` renders inside the SDK's `MFEErrorBoundary` (the shell's `RemoteBoundary` does this job when embedded).

### 7.3 Ticket load and refresh

`DashboardPage` → `useDashboardData({ view, filters, canSeeAllTenders })` → `useApi` loader → `useCases.loadTicketQueue.execute(...)` (`TicketRepository.list`, then `ticketsInView` → `applyFilters` → `hasPartialFailure`) → load state (§6.3) → search filter → `TicketRow` list. Refresh sets a ref so the next load uses the 400 ms delay, then calls `reload()`. The "Last updated" label uses the `lastUpdated.ago` plural with whole minutes since `cachedAt` (at least 1), and keeps counting: `useNow` refreshes it every 30 s. On `error` the page shows an alert (`role="alert"`) "Tickets could not be loaded.", followed by `problemMessage(error)` for a `ProblemError` (never the server's `detail`), and a Retry button that calls `refresh()`.

### 7.4 User management access

`useMemberAccess()` returns `canView = read:members || manage:members` and `canManage = manage:members && !useReadOnly()`. Since `[Unreleased]` (2026-11-25) the sidebar no longer links the page: its **Admin** group links `mfe-admin`'s sections (Users, Departments, Group mappings, Settings, Audit log, each by its permission) through SDK `navigate`, and web-shell `0.5.0`'s header links Admin too. `UserManagementRoute` renders the page on `canView`, otherwise `<Navigate to=".." relative="path" replace />` back to the dashboard. Invite, the Actions column and Edit render on `canManage`; the full-width rows (`colSpan` 6 with actions, 5 without) are "Loading users…" while `useMembers()` loads (the table `aria-busy`), "Users could not be loaded." with Retry when it fails, and "No users match your search." when the search matches nobody.

**Moving to `mfe-admin`.** E1 and E2 are built there on the real IAM routes (`/t/:slug/admin/users`, mfe-admin LLD §2.1). When it is deployed, `/dashboard/user-management` becomes a redirect for one release with SDK `/nav` `navigate('admin', '/t/<slug>/admin/users', { replace: true })` (mfe-admin LLD §4.4: through the shell's router, not this remote's `Navigate`), and then the page and its member code are deleted (§15 item 20).

### 7.5 Approval step-up

On `awaiting-approval`, when `useStepUp().needed` (login older than the tenant's `mfaFreshnessSeconds`), a banner shows with **Re-authenticate**, which calls `stepUp.reauthenticate()`. The SDK redirects to the identity provider and back to this page. The approval itself is authorised by the API, not by this banner. **Planned (WF):** review and approval steps are completed in Tender's screens (approval through Tender's signing step with step-up, IAM §7.4), never from this dashboard (workflow spec §5.4, WF-UX-9); the banner stays as a hint before "Open in tender".

### 7.6 Sign-out

Sidebar and user-menu **Logout** call `onLogout`. Inside web-shell that is the SDK's global sign-out (ends the Keycloak session; the SDK clears `storage()` for the workspace). Since `1.0.0-alpha.4` it POSTs to Keycloak's end-session endpoint with a hidden form, so **web-shell's CSP `form-action` must allow the IdP origin**; otherwise the browser blocks the POST and the SSO session stays alive. That is web-shell's header; this image's own CSP (`form-action 'self'`) only covers the standalone page, which has no shell sign-out. If `signOut()` rejects because no shell provides it, `goToSignIn()` (`src/infrastructure/auth/signIn.ts`) runs `window.location.assign` of the runtime config's `auth.signInUrl` without a trailing slash, else `/`. Inside web-shell the shell's config has no `signInUrl` (the shell is the sign-in page).

### 7.7 Theme

The theme is the page's: web-shell sets `data-theme` on `<html>` (the Aura tokens in web-shell's master CSS follow it), and this remote has no theme picker and stores nothing.

### 7.8 Keyboard and focus

| Popup | Behaviour |
|---|---|
| User menu (`role="menu"`) | Opens with focus on the first item; ArrowDown / ArrowUp wrap, Home / End jump; Escape or an outside press closes; Escape returns focus to the trigger (`useDismiss`, `menu: true`) |
| Theme picker (`role="menu"`, two labelled `group`s of `menuitemradio` with `aria-checked`) | Opens with focus on the current theme; ArrowDown / ArrowUp wrap, Home / End jump; Escape or an outside press closes; Escape returns focus to the trigger (`useDismiss`, `menu: true`) |
| View cards and view buttons | `aria-pressed` marks the selected view |
| Filter drawer (`role="dialog"`, `aria-modal`) | Focus moves inside on open, Tab and Shift+Tab wrap inside, Escape or the overlay closes, focus returns to the Filters button (`useFocusTrap`) |
| Header search | `type="search"` with an `aria-label` (the placeholder text), so screen readers name it |

### 7.9 Ticket queue from Execution — Built (WF), switched off

**As built (build steps 3–4, 6):** `TaskTicketSource` (`src/application/use-cases/TaskTicketSource.ts`) is a `TicketRepository`, so `LoadTicketQueueUseCase` runs on it unchanged; the join is `TaskJoiner` (`taskJoin.ts`), shared with the drawer; the cache is the `ImmutableCache` port over the mount's TanStack Query client (ADR 0010, `src/app/providers/queryCache.ts`). Each Workflow repository is a fixture or an API adapter, chosen in `app/providers/dependencies.ts`; the dashboard still runs on fixture tickets (nothing passes `workflow`) until the user's IAM ID and the switch are settled (§15 items 23, 28). Differences from the text below: there is no `listOpen`, the source calls `TaskRepository.list` once per status; department names come from IAM `GET /departments` through the cache; the tender repository names nothing, so every row reads "Tender details unavailable" without the banner; deadline and department filters run on the loaded rows (§6.4 note); the summary and the list each run the join.


1. `LoadTicketQueueUseCase` calls `TaskRepository.listOpen` for the signed-in user: two `listTasks` calls (`READY`, `IN_PROGRESS`) with the server-side filters, each followed by `next_cursor` up to the page budget (§6.4). `useApi`'s signal aborts a superseded load.
2. Task rows render at once (status, due, department name); joined fields show skeleton text.
3. The join loader reads the distinct `workflow_instance_id`s (`getInstance`), then the distinct `workflow_version_id`s (`getVersionNodes`), the distinct `subject_id`s (Tender batch, **Proposed**) and department names, through a pool of 6 and the ID-keyed caches.
4. `toTicket` builds each `TicketItem`; `ticketsInView` and `applyFilters` run as today.
5. A `listTasks` failure is the existing `error` state; a join failure keeps the row with "Details unavailable".

Refresh re-reads the task lists only; cached instances and nodes stay. "All Tenders In Flight" runs `LoadTendersInFlightUseCase` (three `listInstances` calls) instead.

### 7.10 Task detail drawer (B2) — Built (WF), partly

**As built (build step 5):** `TaskDrawer` (`presentation/widgets/dashboard`), `GetTaskDetailUseCase`, `ClaimTaskUseCase`, `DeferTaskUseCase`, `useTaskDetail` and `useTaskActions` (TanStack Query, `presentation/features/tasks`). **Not built:** Mark complete (waits for WF-FE-Q6), Reassign (phase 3), the collapsed "Technical details" for admins. Open in tender goes to `/t/<slug>/tenders/<tender>` (the subject ID is the tender ID) until Tender defines a deep link. Send back is shown to the task's actor and hidden after `409 INVALID_TASK_STATE`. Actions need the signed-in user's IAM ID to know which assignment is mine (`Dependencies.currentUserId`, §15 item 28) and `act:tasks` (§15 item 23).


Opened from a row, a notification link or `?task=<id>`. `GetTaskDetailUseCase` reads `GET /api/v1/tasks/:id` (`payload_json`, `assignments[]`). Header: step name, stage-type badge, department and level, tender and Stage, status chip, due / SLA chip, **Open in tender** (primary). People: current assignee(s), with the lead marked on `all` tasks; history from `assignments[]`: "Assigned by the workflow" (`assigned_by` null), "Reassigned by {admin}", "Covering for {delegator}" (`delegation:<id>`), "Returned after delegation" (`delegation_ended`), "Automation". `payload_json` is the instance's start context and is never rendered raw; connector `resolved_inputs` / `output_mapping` (returned to admins only) go in a collapsed "Technical details".

| Action | Shown when | Call | Answer |
|---|---|---|---|
| Open in tender | always | SDK `navigate('tenders', …)` | — |
| Claim | `assigneeMode = all`, I hold an active assignment, I am not the lead | `POST /tasks/:id/claim {record_version}` | `202`, already committed |
| Mark complete | I may act (only assignee, or the lead) **and** the step needs nothing from Tender. Hidden until WF-FE-Q6 says which steps those are | `POST /tasks/:id/complete {record_version, result_json}` | `202`, not yet applied: "Submitting…" until the event or a re-read |
| Send back | I may act; not the first step | `POST /tasks/:id/defer {record_version, reason ≤ 500}` | `200`, applied (`DEFERRED`); hide after `409 INVALID_TASK_STATE` "no completed step" |
| Reassign | `manage:workflow-runs`, task open, a human task | `POST /tasks/:id/reassign {new_user_id, record_version}` (no reason field) | `202`. Picker: IAM P-9 for the task's department, filtered to the node's `role_level` |

Every action sends the task's `record_version` and a fresh `Idempotency-Key` per click (reused on automatic retry) (WF-UX-4, WF-UX-6). Errors: §11.

### 7.11 Live task updates — Built (WF), phase 1a

**As built (build step 6):** no stream. `createPollingTaskEventSource` (`infrastructure/live`) is the `TaskEventSource`: a reload on window focus, on the tab becoming visible, and every 30 s while visible. `useLiveTasks` and `applyEventToTickets` apply events when a source emits them (rows leave, SLA chips move, a row that needs the join reloads, batched every 250 ms); a resync reloads the view and re-reads an open drawer. The shared live-update client (§15 item 24) later replaces the source in `dependencies.ts`. The text below is the target.


The remote subscribes through the shared live-update client (workflow spec §7.1, `subscribe(eventTypes, handler)`) and never opens its own `EventSource` (5 streams per user, 10 ticket mints a minute). Events carry IDs only; `applyTaskEvent` updates the queue and new rows go through the §7.9 join.

| SSE `event:` | Effect |
|---|---|
| `workflow.WorkflowTaskCreated` | Add the row when `assignee_user_ids` names me |
| `workflow.WorkflowTaskCompleted`, `…Superseded`, `…Failed`, `…Deferred` | Remove the row; resolve "Submitting…" |
| `workflow.WorkflowTaskReassigned` | Add for `new_user_id`, remove for `old_user_id` |
| `workflow.WorkflowTaskClaimed` | Update the lead (B2) |
| `workflow.WorkflowTaskSlaWarning` / `…SlaBreached` | SLA chip |
| `workflow.WorkflowInstance*` | All Tenders In Flight rows (admins receive every workflow event of the tenant) |
| `resync-required`, or the client's "refetch" | Reload the visible view |
| `llm.*` | Ignored here: not listed in `events`; generation progress is shown by mfe-drafting (C11) and the notification bell |

Every frame is an idempotent fact (duplicates happen). An admin's connection carries every task event in the workspace, so re-renders are batched about every 250 ms. If live updates fail, the client polls every 30 s and shows "Live updates paused". Until the client exists (§15 item 24), phase 1a reloads on window focus and polls every 30 s while the page is visible.

## 8. Authorization (UI hints)

All checks here are UI hints. IAM and the APIs decide (SDK `/authz`: "UI gating only").

| UI | Permission | Granted by web-shell's map to |
|---|---|---|
| "All Tenders In Flight" view | `read:tender` today; **Planned (WF): `manage:workflow-runs`** | Today `member` and above. Planned: `tenant_admin`, `tenant_owner` (workflow spec §4.3), and Tender Admin once WF-FE-Q5 / Q16 are answered. Execution lists every instance only for admins, so others would see a partial list |
| User management page and sidebar link | `read:members` or `manage:members` | any active member (`read:members`); `tenant_admin`, `tenant_owner` (`manage:members`) |
| Invite, Edit, Actions column | `manage:members`, and not `useReadOnly()` | `tenant_admin`, `tenant_owner` |
| **Planned (WF)** B2 Claim, Mark complete, Send back | `act:tasks`, and not `useReadOnly()` | Every role; Execution checks the active assignment and, live, IAM eligibility |
| **Planned (WF)** B2 Reassign | `manage:workflow-runs`, and not `useReadOnly()` | `tenant_admin`, `tenant_owner` |

Neither `act:tasks` nor `manage:workflow-runs` is in web-shell `0.5.0`'s role map yet (§15 item 23).

Role names never appear in this repo (IAM's closed set is `member`, `tenant_owner`, `tenant_admin`, `tender_admin`; `preparator` / `reviewer` / `approver` are department levels). `dependency-rules.test.ts` fails on a role-name literal in `src/`. The ownership split is recorded in `../user-management-permission-ownership.md` (frontend workspace).

## 9. i18n

- Namespace `dashboard` (`APP_ID`). `registerMessages()` registers a loader that returns `en.json` for any `en*` locale and `{}` otherwise, so other locales fall back to English through the SDK, then to the key.
- Every UI string is a key in `src/app/configuration/locales/en.json`. Fixture data (tickets, users), brand and theme names are not translated.
- Keys built at runtime come from closed sets: `views.<view>.label|subtitle`, `sla.<state>`, `users.status.<status>`, `language.<locale>` (the language name; the locale code when missing).
- ICU-lite: placeholders (`{count}`, `{view}`, …) and `plural` (`lastUpdated.ago`). Numbers inside text go through `formatNumber`, dates through `formatDate`, both in the page locale.
- `test/unit/i18n/catalog.test.ts` fails on a missing key, an unused key, or a message that does not format.

## 10. State and Storage

| State | Where | Lifetime |
|---|---|---|
| Search text | The page's own state (`DashboardPage`, `UserManagementPage`) | The page |
| View, filters, drawer | `DashboardPage` state | The mount |
| Tickets | `useApi` data, keyed by query | The mount |
| **Planned (WF)** Instance core fields, version nodes, department names, level labels | ID-keyed cache in `infrastructure/api` | The mount (immutable data; the spec allows the session) |
| **Planned (WF)** SLA warnings received | the live-event reducer | The mount |
| **Planned (WF)** Pending actions ("Submitting…") with their `Idempotency-Key` | drawer and row state | Until the live event or a re-read |
| SSE ticket and last event ID | the shared live-update client, not this repo | — |

No tokens, user data or permissions are stored by this repo. Raw `localStorage` / `sessionStorage` / IndexedDB are rejected by lint and the rules test.

## 11. Failure Handling

| Failure | Behaviour |
|---|---|
| A row's tender details unavailable | `partial_failure`: banner "Tickets are retained below", right-panel error card; rows stay |
| Filters match nothing / search matches nothing | "No tickets found" with Clear Filters / "No matching tickets" |
| No `read:members` / `manage:members` | Link hidden; route redirects to the dashboard |
| No shell `signOut` | Fallback navigation to `auth.signInUrl`, else `/` |
| Standalone `/config/runtime.json` missing, invalid or slow (> 5 s) | `warn` through the SDK logger (on the console in every environment while logging is off, alpha.6); the page renders with no config, as `prod` (`local` on the dev server), and logout goes to `/` (no `auth.signInUrl`). Deploy check in `docs/runbook-release.md` |
| Reload of a nested standalone route (`/dashboard/user-management`) | Works: the standalone HTML links `/assets/…` and `/favicon.png` root-absolute (`assetPrefix: '/'`); the CI smoke script checks it |
| `#app` missing (standalone) | `main.tsx` throws before render |
| Ticket load fails with an API error | `error` state: alert with the SDK's problem message and Retry; rows cleared |
| Dashboard summary fails (KPI counts, filter options, SLA overview, notifications) | Alert under the title with Retry; KPI cards show "—", the filter lists only "All", no right panel; logged |
| Member list fails / is loading | Table row "Users could not be loaded." with Retry / "Loading users…" with `aria-busy` on the table; logged on failure |
| Shell info (notification count, delegation) fails | No count shown; logged |
| Ticket loader throws anything else (a bug) | `useApi` rethrows; the page's `MFEErrorBoundary` in `AppShellLayout` (only the page is replaced; it clears when the path changes) shows its fallback and logs it |
| Shell does not provide a shared SDK subpath | `get('./App')` rejects ("Shared module … doesn't exist in shared scope default"); the shell's `RemoteBoundary` shows its error |
| Shell's SDK outside `^1.0.0-alpha.6`, or React outside `^19.0.0` | Strict singleton check fails at load; the shell shows its error |
| A render error in a page | the page's `MFEErrorBoundary` in `AppShellLayout` (only the page is replaced; it clears when the path changes); the sidebar still navigates |
| A render error outside the page (the app itself) | Embedded: the shell's `RemoteBoundary`. Standalone: the SDK's `MFEErrorBoundary` in `main.tsx` (logged, fallback shown) |
| **Planned (WF)** A join fails (instance, plan, tender, people) | The row stays with "Details unavailable" (never hidden); `partial_failure` |
| **Planned (WF)** `403 NOT_AUTHORIZED_FOR_RESOURCE` on `getTask` | Drawer: "You don't have access to this task" (not an error page) |
| **Planned (WF)** `403 NOT_ASSIGNEE` | "This task isn't assigned to you any more"; the row is removed |
| **Planned (WF)** `409 RECORD_VERSION_CONFLICT`, `INVALID_TASK_STATE` | Re-read the task and show its new state; never retry blindly |
| **Planned (WF)** `409 TASK_ALREADY_CLAIMED` | "{name} is leading this step" |
| **Planned (WF)** `409 INVALID_INSTANCE_STATE`, `INSTANCE_ALREADY_TERMINAL` | "This workflow is paused or stopped" |
| **Planned (WF)** `409 IDEMPOTENCY_KEY_REPLAY`, `IDEMPOTENCY_REQUEST_IN_PROGRESS` | Wait and re-read; never resubmit with a new key |
| **Planned (WF)** `422 ASSIGNEE_INELIGIBLE` | "You're no longer eligible for this step — ask an administrator" |
| **Planned (WF)** `400 OVERRIDE_NO_OP` (reassign) | "Already assigned to them" |
| **Planned (WF)** `503 UPSTREAM_UNAVAILABLE` | "Nothing was changed. Try again"; never shown as success. Retries only on `429` / `503`, only for reads or keyed calls |
| **Planned (WF)** Live updates unavailable, or more than 5 tabs | The shared client polls every 30 s and shows "Live updates paused" |
| **Planned (WF)** Workflow problem bodies | One adapter reads `code ?? errorCode`, `invalid_params ?? validationErrors`, `trace_id ?? traceId` (workflow spec §9.1, WF-FE-Q10); the text comes from the message keys, never the server's `detail` |

## 12. Build, Image, Configuration and Release

### 12.1 Build (`rsbuild.config.ts`)

One `rsbuild build` makes two environments into `dist/` (`npm run build` runs `tsc`, empties `dist/`, then builds; `cleanDistPath: false`):

| Environment | Entry | Output | SDK |
|---|---|---|---|
| `remote` | `src/app/bootstrap/remote.ts` (placeholder) + `pluginPlatform({ role: 'remote', name: 'dashboard', exposes: { './App': './src/app/App.tsx' } })` | `remoteEntry.js`, chunks next to it, CSS under `assets/` | from the shell (`import: false`) |
| `standalone` | `src/app/bootstrap/main.tsx`, `index.html` | `index.html`, `assets/` | bundled |

The preset's `SdkVersionPlugin` (since `1.0.0-alpha.4`) fails the build when the installed `frontend-sdk` is not the preset's own version, so the three platform packages move together. Because the container global (§4.1) and the shared range come from that version, a platform upgrade ships as one release with web-shell: a remote built with the alpha.3 preset does not load in an alpha.4 shell, and the reverse.

The preset sets `assetPrefix: 'auto'`: the remote's chunks and images resolve from wherever `remoteEntry.js` was loaded. The `standalone` environment overrides it with `'/'`, because in its HTML `'auto'` becomes relative (`assets/…`) and breaks a reload of a nested route; `test/unit/app/standalone-build.test.ts` and the smoke script check it.

`inlineScripts`/`inlineStyles` are off (CSP `script-src 'self'`). The dev server (port 5002, `strictPort`, CORS `*`) runs without HMR or live reload, which would otherwise be injected into `remoteEntry.js`.

### 12.2 Dependencies

| Package | Version | Note |
|---|---|---|
| Node | `26` (`.nvmrc`, CI, the Dockerfile's builder); `engines.node` `>=22` | `>=22` is the platform packages' minimum |
| `@bcbp-solutions-fzc-llc/frontend-sdk` | dev `1.0.0-alpha.6`, peer `^1.0.0-alpha.6` | Same version as web-shell; never a runtime dependency (checked by `dependency-rules.test.ts`) |
| `@bcbp-solutions-fzc-llc/webpack-preset` | `1.0.0-alpha.6` | Same as web-shell |
| `@bcbp-solutions-fzc-llc/eslint-plugin` | `1.0.0-alpha.6` | Same as web-shell |
| `@fontsource-variable/inter` | `5.3.0` | Standalone page only (CSP `font-src 'self'`). The same package and family name (`Inter Variable`) as web-shell, which dropped Geist (2026-12): `tailwind.config.js` is byte-identical to the shell's. Inside the shell the shell's copy is used |
| `overrides.minimatch` | `^11.0.4` | Dev-only toolchain (ESLint, typescript-eslint): fixes GHSA-g3hv-75wg-m249 without downgrading ESLint; `npm audit` reports 0 |
| `typescript` | `npm:@typescript/typescript6` | for typescript-eslint; `tsc` is `@typescript/native` (TypeScript 7) |
| Registry | GitHub Packages (`.npmrc`, `NODE_AUTH_TOKEN` with `read:packages`) | CI and the Docker build pass the token (`packages: read`, BuildKit secret `npm_token`) |

### 12.3 Image

`node:26-bookworm` builder → `nginxinc/nginx-unprivileged:1.31-alpine` (both digest-pinned, `apk upgrade`), uid 101, port 8080, source maps deleted. Build args: `BUILD_VERSION`, `SOURCE_DATE_EPOCH`. Nothing environment-specific is a build arg: the environment and sign-in URL come from `runtime.json` (ADR 0006).

| Path | Behaviour (`nginx/default.conf`) |
|---|---|
| `/healthz` | `200 ok` |
| `/` | standalone document (`id="app"`) |
| `/remoteEntry.js` | `Cache-Control: no-cache`, `Access-Control-Allow-Origin: *`, `Cross-Origin-Resource-Policy: cross-origin` |
| hashed chunks next to the entry, `/assets/*` (`^~`) | immutable, 1 year, CORS, `Cross-Origin-Resource-Policy: cross-origin` (platform guidance for a remote on another origin; `*` rather than the shell's origin because loads carry no credentials); `404` when absent |
| `/config/runtime.json` | The standalone page's SDK runtime config, `no-cache`; `404` when absent, never the SPA fallback. The image ships `public/config/runtime.json` (web-shell's defaults, no `signInUrl`); each environment mounts its own over it |
| `/api`, `/otel`, `/csp-report`, `/config`, `/remotes` (other files), and any dotfile (`/.env`, `/.git/…`) | `404` |
| a path whose last segment ends in a static-asset extension (`.js`, `.css`, `.json`, `.png`, `.woff2`, … : the list in `spa-rewrite.js`) | the file, `no-cache` (favicons, `remote-manifest-entry.json`); `404` when absent, never `index.html` |
| any other path (app routes, including dotted ones such as `/users/john.doe`) | `index.html` |

The last three rows are the platform's SPA rule, as CloudFront applies it (platform-reactcommon `examples/cloudfront/spa-rewrite.js`); the CI smoke script checks them. Until 0.3.0 this image fell back to `index.html` for every missing path, so a missing chunk or JSON file came back as HTML.
| every response | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` (`nginx/security-headers.conf`) |
| the document (`/`, `/index.html`, the fallback) | CSP `default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Permissions-Policy`, `X-Robots-Tag: noindex, nofollow`, `no-cache` (`nginx/document-headers.conf`) |

`server_tokens off`; gzip for text, CSS, JS, JSON and SVG over 1 kB. The CI smoke script asserts the document headers, the absence of the nginx version, and `remoteEntry.js`'s `nosniff`, CORS and gzip.

### 12.4 Configuration

| Variable | When | Default | Note |
|---|---|---|---|
| `auth.signInUrl` | run time (`/config/runtime.json`, SDK `1.0.0-alpha.5`+; standalone page only) | none | Standalone logout target per environment (else `/`). Absolute `https` (`http` only for local, dev and test) |
| `environment` in `/config/runtime.json` | run time (SDK `1.0.0-alpha.6`; standalone page only) | none: `prod` in a build, `local` on the dev server | The standalone page identity's environment. One build serves every environment; also decides whether `http` origins in the runtime config are accepted |
| `BUILD_VERSION` | build (release and Dockerfile; else the `package.json` version) | `npm_package_version` | The standalone page identity's build version |

### 12.5 Release

A tag `vX.Y.Z` (or a manual run with a tag input) runs `.github/workflows/release.yml`. Runbook: [`docs/runbook-release.md`](../runbook-release.md).

| Job | Does | Fails when |
|---|---|---|
| `validate-test`, `validate-quality` | Same as CI | Tests, the 95% and domain gates, the build, lint, arch-lint, audit |
| `build` | `verify-release-tag.sh` (tag equals the checked-out HEAD), `verify-changelog-entry.sh`, `prepare-release-asset.sh` (`dist` tarball, checksum, `remote-manifest-entry.json`) | The tag is not HEAD; no `## [X.Y.Z]` section |
| `docker` | `build-push-action` pushes **by digest only** (`push-by-digest=true`, `provenance: mode=max`, `sbom: true`); Trivy CRITICAL/HIGH and the CycloneDX SBOM on that digest; `export-image-provenance.sh`; Cosign keyless sign and verify; then `tag-signed-image.sh` adds `X.Y.Z`, `X.Y`, `X` and `latest` (no `-` in the tag) with `docker buildx imagetools create` and checks that each resolves to the signed digest | Trivy finds a fixable CRITICAL/HIGH; no provenance in the image index; signing fails; a tag resolves to another digest |
| `publish` | `extract-release-notes.sh` (the CHANGELOG section plus image and digest), then `create-github-release.sh` | Any asset missing |

Release assets: `mfe-dashboard_<tag>_dist.tar.gz`, `mfe-dashboard_<tag>_remote-manifest-entry.json`, `checksums.txt` (sha256 of those two), `provenance.slsa.json`, `sbom.cyclonedx.json`.

Provenance is a BuildKit attestation stored in the image index, not a Cosign attestation. `export-image-provenance.sh` reads it with `docker buildx imagetools inspect --format '{{ json .Provenance }}'` (an SLSA v1 predicate: `buildDefinition`, `runDetails`). Check it with the same command; check the signature with `cosign verify` and the tag identity in the runbook.

Tags are added last, so a failed scan, provenance export or signature leaves only an untagged digest in GHCR: no version tag, no `latest`, no GitHub Release. (`v0.1.0` predates this and left an unsigned `0.1.0` tag, since deleted.) A rerun checks out the same tag and scripts, so a fix to the workflow ships as the next patch version.

There is no deploy job. To deploy, copy the `dashboard` object from the release's `remote-manifest-entry.json` into the environment's manifest, with `entry` made absolute, and release together with a web-shell on the same platform packages (§12.1).

## 13. Security

| Item | Handling |
|---|---|
| Tokens | Never seen: the SDK holds them in memory in the shell; `dependency-rules.test.ts` rejects `document.cookie`, `atob(`, JWT libraries and `Authorization` headers in `src/` |
| Identity headers | Never set (lint `no-identity-headers`); the gateway injects them |
| HTML injection | No `dangerouslySetInnerHTML` (lint `no-unsafe-html`); all text is React-escaped |
| CSP | No inline scripts or styles in the build; no `eval` / `new Function` (lint); no third-party origins (fonts self-hosted). The image's document CSP is same-origin only and was checked in Chrome with no violations |
| Clickjacking, sniffing, indexing | `frame-ancestors 'none'` + `X-Frame-Options: DENY`, `nosniff`, `X-Robots-Tag: noindex` on the demo document |
| Supply chain | Base images digest-pinned; Trivy (CRITICAL/HIGH/UNKNOWN on PRs, CRITICAL/HIGH on tags); CycloneDX SBOM; BuildKit SLSA provenance in the image index, exported to the GitHub Release; Cosign keyless signature (§12.5); the shell pins `remoteEntry.js` by SRI in its manifest |
| Fixture data | Sample names and emails only; not accounts |
| **Planned (WF)** Retries and duplicates | One `Idempotency-Key` (a UUID) per user intent on every Workflow mutation, reused on automatic retry |
| **Planned (WF)** Task payloads | `payload_json` is never rendered raw; connector inputs only for admins, collapsed |

## 14. Testing

Laid out like platform-reactcommon's `test/` ([test/README.md](../../test/README.md)). Vitest 5, happy-dom, Testing Library; every test runs against a fresh `createTestPlatform` runtime (`test/setup.ts`).

| Suite | Command | Covers |
|---|---|---|
| `test/unit/<area>` (`architecture`, `domain`, `application`, `app`, `authz`, `dashboard`, `components`, `theme`, `i18n`, `metrics`, `sdk`, `docs`) | `npm run test:unit` | One area of `src/` each; the layer, catalog, SDK-rule, metrics and diagram checks |
| `test/integration` | `npm run test:integration` | The built `remoteEntry.js` (temp Rsbuild build of the `remote` environment) loaded through `init(shareScope)` / `get('./App')` and rendered with the shell's React and SDK |
| `test/e2e` | `npm run test:e2e` | User flows through the whole `App` |
| `test/browser` | `npm run test:browser` (CI `Browser (Playwright, axe)`) | Chromium against the production build of the standalone page: views, filters (Escape, focus return), clear and search, nested-route reload and the catch-all, logout to `auth.signInUrl`; axe-core WCAG 2.1 A/AA on the dashboard, the open drawer and the dark theme (ADR 0009) |
| Image smoke | CI `smoke` job (`.github/scripts/smoke-tests.sh`) | Size ≤ 200 MB, `/healthz`, `/`, `remoteEntry.js` starts with `var __platform_mfe_dashboard`, no `.map` files, `/config/runtime.json` served as JSON, the platform SPA rule (8 cases), security headers, no nginx version, gzip |

Gate: 95% statements, branches, functions and lines on `src/` (`.github/scripts/coverage-gate.mjs`); today 99.07% / 97.64% / 100% / 99.37% with 168 tests in 30 files; every `src/domain/` file above 90%. `npm run arch-lint` (`.dependency-cruiser.cjs`) checks the layer rules in CI as well.

**Planned (WF):** a `test/contract` suite as in `mfe-admin` §14: each Workflow adapter run through the real SDK client with a stubbed `fetch` against vendored, SHA-256-pinned copies of `workflow-execution-service.yaml`, `workflow-definition-service.yaml` and `workflow-stream-gateway.yaml` (from `docs/workflow-swagger/`); every request must exist in the Swagger and every fixture must be a valid answer. Domain tests for `toTicket`, `slaStateOf`, the view rules and `applyTaskEvent`, each on both paths; e2e against a fake Execution (a `202`, then the event).

## 15. Open Items

| # | Item | Owner |
|---|---|---|
| 1 | Tickets, KPI counts, notifications, delegation and users are fixtures. **The ticket API now exists:** Execution `GET /api/v1/tasks` is Built (the workflow spec §12 closes v0.2 FE-Q2). §6.4 and §7.9–§7.11 replace `FixtureTicketRepository` in the spec's phase 1a (B1 My Tickets / Review / Approval; B2 read, claim, send back). Unlike the earlier plan, layers above infrastructure **do** change: `TicketItem` gains engine fields and loses the calendar `dueDate`, the views key on `stageType`, and `all-tenders` lists instances. Notifications still have no API; members leave for `mfe-admin` (item 20) | mfe-dashboard, Workflow |
| 3 | Eight controls have no action yet (Invite user, Edit, View details ×2, View all, View Ticket, Notifications, Available) and ticket rows open nothing: they need the ticket, notification and membership APIs and product flows | mfe-dashboard, product |
| 4 | Only an English catalog | mfe-dashboard, when locales are agreed |
| 5 | `tender_admin`'s tender permissions in web-shell's map await Tender Service confirmation | web-shell, Tender Service |
| 6 | The image serves the remote from nginx; the platform's CloudFront/S3 layout (`/remotes/dashboard/<version>/`) is not yet wired | Platform deployment |
| 8 | The remote ships its own Tailwind preflight, every daisyUI theme (~180 kB CSS, a 78 kB theme chunk) and `html, body` styles, and `applyAppTheme` sets `data-theme` on the shell's `<html>`. Theme ownership and shared CSS need a decision with web-shell: options in `../mfe-dashboard-theme-and-css-ownership.md` (frontend workspace) | web-shell, mfe-dashboard |
| 9 | Layout uses logical classes (`ps/pe`, `ms/me`, `start/end`, `border-s/e`, `text-start/end`, `rtl:` for the sidebar slide), so it follows `dir`. Still needed for RTL: the shell setting `<html dir>` for the locale, an Arabic catalog, and a check of directional icons (chevrons) | web-shell, mfe-dashboard |
| 10 | Logs: failed loads only. Metrics: three Tier 3 metrics (ticket loads, load duration, step-up requests; `docs/observability/metrics.md`); the proposed recording rules, alerts and SLOs there need an owner in the platform's Prometheus/Grafana. Source maps are deleted rather than uploaded for symbolication | mfe-dashboard, platform observability |
| 11 | No test loads the real `remoteEntry.js` inside the real web-shell in a browser: each repo stubs the other (web-shell's e2e stubs `__platform_mfe_dashboard`; `remote-entry.test.tsx` builds the share scope itself). Until a joint Playwright test exists (`../web-shell-mfe-dashboard-cross-repo-test.md`, frontend workspace), check platform upgrades by hand with both dev servers | web-shell, mfe-dashboard |
| 12 | Web-shell's CSP (CloudFront) must allow the IdP origin in `form-action` for the alpha.4 global sign-out POST (§7.6). Deploying `v0.4.0` waits for web-shell's tag, which is blocked on the IAM endpoints, environment setup (interim CloudFront substitute), the Privacy and Terms URLs and Keycloak password-reset email | web-shell, platform deployment |
| 14 | Deployed `runtime.json` for the standalone image: set `auth.signInUrl` (since alpha.5) and, once this remote runs alpha.6, `environment` (earlier SDKs refuse the unknown key). Deploy check in `docs/runbook-release.md`. Until then standalone logout returns to `/` and the page runs as `prod` | platform deployment |
| 15 | Rename `app2` → `dashboard`: done in both repos (this repo #26, web-shell #35) and released in `v0.3.0`. Left: each dev environment's `/remotes/manifest.json` switches its key to `dashboard` (entry and integrity from `mfe-dashboard_v0.3.0_remote-manifest-entry.json`), the files are served under `/remotes/dashboard/<version>/`, and any kill-switch entry says `dashboard`; deploy together with web-shell | platform deployment |
| 16 | Platform packages `1.0.0-alpha.6`: web-shell moved first (web-shell #44); released here as `v0.4.0`. Left: deploy it together with a web-shell on alpha.6, with the manifest entry from `mfe-dashboard_v0.4.0_remote-manifest-entry.json` | platform deployment |
| 17 | Constitution follow-ups (`docs/architecture/constitution-assessment.md` §6): contract tests with the first API repository; axe on the daisyUI themes in the theme picker (Aura light and dark pass); `platform-design-system` components when published; revisiting ADR 0002/0003 when the APIs arrive | mfe-dashboard, platform |
| 18 | Markdown-only pull requests cannot satisfy `main`'s required checks: `ci.yml` has `paths-ignore: ['**.md']`, so its checks never report and the PR needs an override. Options: required checks that pass on docs-only changes, or a docs path in `ci.yml` | repository admins, mfe-dashboard |
| 19 | Repository settings: make `Browser (Playwright, axe)` a required check; create the Dependabot secret `PACKAGES_READ_TOKEN`. `package.json` `version` is not checked against the release tag (VERSIONING.md) | repository admins |
| 20 | **User management moves to `mfe-admin`** (E1/E2 built there on real IAM). Here: redirect `/dashboard/user-management` → `/admin/users` for one release with SDK `/nav` `navigate('admin', …, { replace: true })`, then delete `UserManagementPage`, `useMembers`, `useMemberAccess`, `ListMembersUseCase`, `MemberRepository`, `FixtureMemberRepository` and their catalog keys. The sidebar link is already gone (`[Unreleased]`) | mfe-dashboard, mfe-admin |
| 21 | **Frame — done 2026-12-02.** This remote draws no sidebar, header, logo, user menu, theme picker, notification bell, availability control, language item or sign-out; web-shell's frame (`0.5.0`) does, as for `mfe-admin`. Consequences: the standalone page has no frame and no logout; the theme is the page's (the shell's); the header's notification count is gone (the right panel still shows it); `./App`'s `userLabel` and `onLogout` props are accepted and ignored. `useAdminMenu` is left unused (the shell draws the Admin sub-menu) | web-shell, mfe-dashboard |
| 22 | **Platform packages.** *Done on `main`:* all three are on `1.0.0-alpha.12`, the web-shell version (alpha.10 in the Workflow build, alpha.12 with the evidence-tier change). The released `0.4.0` stays on alpha.6; the next release must ship with a web-shell on alpha.12 | mfe-dashboard |
| 23 | **UI permissions** `act:tasks` (every role) and `manage:workflow-runs` (`tenant_admin`, `tenant_owner`) from the workflow spec §4.3 are not in web-shell's role map (`src/domain/rules/permissions.ts`, checked 2026-12-01). "All Tenders In Flight" moves from `read:tender` to `manage:workflow-runs` | web-shell |
| 24 | **Shared live-update client and join loader** (workflow spec §7.1, §7.3): one SSE connection per browser belongs in the shell or the SDK, not a remote. Home, package and owner are undecided; tied to `mfe-admin` §15 #5 (shared identity package: user chip, member / eligible-person picker, the `users:batch` batcher), which this remote now also needs. Until then: reload on focus and a 30 s poll | platform-reactcommon, web-shell |
| 25 | **Workflow gaps that change this screen** (workflow spec §14): WF-FE-Q1 (display fields on the task; without them a cold page misses the ≤ 2 s target, or a dashboard BFF, v0.2 FE-Q16), Q2 (several statuses per call), Q3 (relative SLA into `due_at` / `follow_up_at`; until then most rows have no SLA chip), Q6 (which steps the browser may complete; Mark complete stays hidden), Q13 (claim stays low-key), Q15 (Delegated To Me hidden), Q16 (All Tenders for Tender Admin) | Workflow, Tender |
| 26 | **Server state for the join.** ADR 0002 uses the SDK's `useApi`, which has no cache; the join needs ID-keyed caches shared by B1 and B2 and updated by live events. Either a cache behind the repositories or TanStack Query as `mfe-admin` (its ADR 0001). Decide in an ADR before §7.9 is built (with item 17) | mfe-dashboard, architecture review |
| 27 | **Tender dependencies** (**Proposed**): `GET /tenders:batch?ids=` for the row's tender fields, and the deep-link path for "Open in tender" in `mfe-tender`. Until then: "Tender details unavailable" and a link to the tender | Tender Service, mfe-tender |
| 28 | **Swagger and spec to reconcile** (Execution `1.0.0`): `AssigneeMode` says "all: every assigned user must complete their assignment", the spec (§2.3) says the lead completes for the group; Execution's examples use `node_key` `review_stage_1`, Definition's `PlanNode` `<department id>/<node id>`; confirm that the SDK's current user carries the IAM user ID the gateway sends as `x-user-id`, which `assignee_user_id` must match | Workflow, mfe-dashboard |
