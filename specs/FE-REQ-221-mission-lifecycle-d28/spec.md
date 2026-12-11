# FE-REQ-221 — Mission lifecycle / D-28

- **Status:** FROZEN (Human Owner, 2026-12-11)
- **Tier:** 1 — state machine, role/scope, booking UI
- **FE baseline:** spec/v3-scope @ a98bc5387f2dd1c0d8164cd169b74f099c39dc1e
- **Authoritative BE:** 1f0be1b31f466f4ca48bfde5c6d8db8cbdfe723f, FROZEN BE-REQ-217, HANDOFF D-28 / OpenAPI / RBAC. D-27 remains in force.

| ID | Behavior |
|---|---|
| FR-001 | Create from MF01 persists a Draft only. Save Draft makes no Dispatch request. “Tạo và gửi xác nhận” submits create once, then Dispatches the returned ID. Dispatch errors open the persisted Draft, show the error, and retry by ID without creating again. Keep existing idempotency key and confirmation deadline rules. |
| FR-002 | Whole-mission Postpone by Manager/Admin and member assignment Postpone are distinct routes. Only expose or submit these actions in PendingAcceptance, honoring existing assignment checks. Keep accept behavior separate. |
| FR-003 | Only SystemAdmin or a Manager directly scoped to the Mission region may submit scheduling changes in Postponed with no StartedAt; reuse authoritative self scopes and session isolation, fail closed while unknown. Read the linked MF01 window and validity. Use VN UTC+7 date/time on screen, send only plannedStart and plannedEnd in UTC. Require now < start < end, inclusive MF01 window and ValidUntil > start. On 200 reload the same Mission and show waiting for reconfirmation. On refusal keep the existing details and input, with an actionable error. No fallback to updating metadata. |
| FR-004 | In Confirmed or Ready lock schedule and roster mutation controls and handlers; guide users to authorized Cancel and creation of a replacement Mission. InProgress with StartedAt may Suspend; Suspended with StartedAt may Resume. Legacy Suspended without StartedAt offers only Cancel as a lifecycle action. |
| FR-005 | Preserve Start, GPS check-in, Complete D-27 (scope, assignment, media requirements) and Cancel behavior. Clear stale local check-in state on successful reschedule or authoritative notification of changed schedule, then let the normal flow require check-in again. Do not enable check-in before its current state gate. |

## Contract and implementation map

- mission-create.ts and its existing draft editor: create-mission then POST /missions/{id}/dispatch; do not re-enter create on retry. Read Draft through current route. BE normalizes create to Draft even with a legacy saveAsDraft value.
- missions-api.ts and missions.models.ts: typed reschedule via PUT /missions/{id}; safe refresh via GET /missions/{id}. Read MF01 through standard GET /pre-mission-assessments/{id} using existing layers; never infer the MF01 window from Mission dates. Role from full role list and direct self scope, not the selected display region. Do not change core/auth or GIS.
- mission-detail.ts/html and mission-inspector.ts/html: state and role gates, postpone variants, schedule UI, recovery and readback. Preserve existing unrelated HTML/SCSS WIP by separate hunks or audited isolated workspace. Update the shared business error map for D-28 without touching unrelated errors.
- No route additions, manual edits to BE-owned contract files, BE edits, or FE dependency additions. Record the BE SHA and D-28 in this plan; if approved for snapshot sync, only verbatim BE copies, scoped separately from any existing contract deltas.
- Existing locked D-27 and 205 tests stay unchanged. Add new D-28 Vitest tests before CODE; if any existing locked assertion fails, report the exact case and request supersede separately.
- UAT requires isolated local data and a Gateway serving exact BE 1f0be1b with the D-28 PUT schema. Do not reuse or mutate the running D-27 stack, its DB, or production. Keep UAT config/data outside commit. Do not commit slice implementation before VERIFY + JUDGE + UAT PASS.
