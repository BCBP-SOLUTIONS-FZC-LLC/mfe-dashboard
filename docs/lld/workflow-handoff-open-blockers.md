# Handoff: three open blockers for the Workflow tasks work in `mfe-dashboard`

**From:** mfe-dashboard team (requester: Balaji, git user of this repo)
**Date:** 2026-12-01
**Context:** [implementation-prompt.md](implementation-prompt.md), LLD §15 items 22–28. Build steps 0–1 are done (alpha.10, ADR 0010, domain rules). Step 2 (ports and adapters) needs the answers below.

Individual names are not recorded in any repo: git history shows only the requester, and `CODEOWNERS` names GitHub teams. Fill in the **Contact** column when you route each ask.

| # | Ask | Owner (team) | Contact | Blocks |
|---|---|---|---|---|
| 1 | Add `act:tasks` (and `manage:workflow-runs`) to the role map | web-shell (`../web-shell`) | _to fill_ | Claim and Send back (build step 5); All Tenders In Flight (phase 3) |
| 2 | Confirm the signed-in user's IAM user ID in the SDK | platform-reactcommon (SDK), with IAM | _to fill_ | `listTasks?assignee_user_id=` (build step 2–3) |
| 3 | Reconcile `AssigneeMode` and `node_key` between Swagger and spec | Workflow Execution and Definition services | _to fill_ | The claim/lead UI and plan-node matching (build steps 3–5) |

---

## 1. `act:tasks` is not in web-shell's role map

**Finding.** `web-shell/src/domain/rules/permissions.ts` defines `member`, `tender_admin`, `tenant_admin` and `tenant_owner` lists. Neither `act:tasks` nor `manage:workflow-runs` appears in `web-shell/src`.

**Spec.** Workflow spec §4.3:

| UI permission | Roles | Used by |
|---|---|---|
| `act:tasks` | all | B2 claim / complete / send back (the service checks the assignment) |
| `manage:workflow-runs` | `tenant_admin`, `tenant_owner` | C7b, B2 reassign, B1 "All Tenders In Flight" |

**Effect here.** `useHasPermission('act','tasks')` is false for everyone, so the dashboard would hide Claim and Send back for all users. We keep the actions behind the check and do **not** hard-code a role (CLAUDE.md: access by permission, never by role name).

**Ask of web-shell.**
1. Add `act:tasks` to every role's list (`MEMBER` and above).
2. Add `manage:workflow-runs` to `TENANT_ADMIN` and `TENANT_OWNER`.
3. Update the shell's permission tests (the test that proves every admin role holds the shared grants) and CHANGELOG.
4. Release a web-shell version that carries both, before this remote's Claim and Send back are enabled in an environment.

Draft, not applied (sibling repos are read-only from here):

```ts
// web-shell/src/domain/rules/permissions.ts
// MEMBER (and so every role that spreads it) gets:      'act:tasks'
// TENANT_ADMIN / TENANT_OWNER also get:                  'manage:workflow-runs'
```

**Open question for the owner.** Should `tender_admin` get `manage:workflow-runs`? Spec §4.3 says it is added once WF-FE-Q5/Q16 are answered.

## 2. The signed-in user's IAM user ID

**Need.** `GET /tasks?assignee_user_id=<me>` takes the IAM user ID, the value the gateway sends as `x-user-id`.

**Finding (SDK `1.0.0-alpha.10`, checked in `node_modules`).**
- `useCurrentUser()` returns `SessionUser | undefined` with `sub`, `name?`, `email?`, `tenantId?`, `authTime?`. There is no `userId` field.
- `useSessionContext()` (`SessionContext`) has `tenantId`, `slug`, `roles`, `departments`, `plan?`, `featureFlags`, `readOnly`, `mfaFreshnessSeconds?`, `locale?`. No user ID.
- `x-user-id` is in the SDK's `FORBIDDEN_REQUEST_HEADERS`: remotes must never send it, so the gateway derives it from the token.

**Ask of platform-reactcommon / IAM.** Confirm in writing that `SessionUser.sub` **is** the IAM user ID the gateway sets as `x-user-id` (and equals `user_id` in `assignments[]` and `users:batch`), in paid and trial workspaces. If it is not, expose the IAM user ID on `SessionUser` (or `SessionContext`).

**Until answered.** We would not use `sub` as the assignee filter. Step 2 builds the adapters; the `my-tickets` call stays on fixtures.

## 3. Swagger and spec differences to reconcile

### 3a. `AssigneeMode`: who completes an `all` task

| Source | Text |
|---|---|
| Execution Swagger, `AssigneeMode` (`workflow-execution-service.yaml:212–217`) | `all`: "every assigned user must complete their assignment before the task advances." `single`: "the first user to claim and complete the task satisfies it." |
| Execution Swagger, `AssignmentRecord.is_lead` | "the one user whose claim/complete drives the task forward among multiple assignees" |
| Workflow spec §2.3 | `all` means every assigned person takes part, and the **lead** completes or sends back for the group. With no lead, nobody can complete. |

**Why it matters.** The UI differs: under the Swagger wording each assignee completes their own part; under the spec only the lead's button is active and others see "X is leading this step".

**Ask of the Workflow Execution owner.** Say which is right, then fix the Swagger description or the spec §2.3. Also say whether completing by a non-lead on an `all` task returns `403 NOT_ASSIGNEE` or another code (LLD §11 maps `403 NOT_ASSIGNEE`).

### 3b. `node_key` format

| Source | Format |
|---|---|
| Execution Swagger, `NodeKeyPath` and `node_key` (`workflow-execution-service.yaml:155`, `:307`) | example `"review_stage_1"`; "BPMN node key in the compiled plan" |
| Workflow spec §2.1 (Node row) | `node_key` is `<department id>/<node id>`, with `node_id` the BPMN element id |
| Workflow spec §6 B1 | the progress graph uses the `node_id` half of `current_node_keys` |

**Why it matters.** We match a task's `node_key` to a plan node from Definition `GET …/versions/:vid/nodes` to get step name, role level and stage type, which drives the review and approval views. A wrong assumption puts every task in the wrong queue.

**Ask of the Workflow owners.** State the real format, and give a Swagger example that shows it. Confirm that `PlanNode.node_key` in Definition equals a task's `node_key` in Execution byte for byte, with no splitting by the client.

---

## What we do meanwhile
- Keep every Workflow repository switchable between fixtures and the API (build step 3), so none of this blocks merging.
- Do not guess a role, a user-ID source or a key format.
- Record each answer in LLD §15 items 23 and 28 and the revision history when it arrives.
