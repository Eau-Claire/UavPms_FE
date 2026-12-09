# UAV-PMS Frontend — AI-Native Engineering Map

Angular 21 frontend for UAV Powerline Monitoring System (UAV-PMS). Backend: `D:\UavPms_BEE`.
This file is the always-on entry point (Layer 1). Scoped rules (Layer 2) live in `.claude/rules/`, on-demand skills (Layer 3) in `.agents/skills/`, single source of truth (Layer 4) in `.specify/` + `docs/`.

**Antigravity / agent không có hook:** BẮT BUỘC theo `.agent/rules/10-phase-gate.md` — Fast Lane: 1 REQ = 1 phiên BUILD (PLAN → dừng duyệt → TEST khóa → CODE → VERIFY) + 1 phiên JUDGE độc lập; in STATUS mỗi bước.

**Phạm vi dự án (Human Owner, 2026-12-07):** Đây là **đồ án capstone**, không phải hệ thống production/enterprise. Ưu tiên số 1: **luồng chính chạy đúng và giao diện dùng mượt** (không lỗi console, không màn trắng, lỗi BE hiện thông báo rõ). Giữ các bất biến cốt lõi trong constitution (route theo role, không mock/dữ liệu giả, không nuốt lỗi, GIS local). **Không** tự mở rộng sang edge case sâu (race condition hiếm, kịch bản tấn công giả định, chuỗi lỗi lồng nhiều tầng, hardening bảo mật ngoài spec): ghi vào "Quyết định tạm"/backlog, không chặn slice, không tự thêm FR. JUDGE chỉ Blocking khi sai spec FROZEN, vỡ luồng chính/UI, hoặc vi phạm constitution rõ ràng.

## 1. Fast Verification Commands

Run the narrowest check while iterating; run `npm run verify:all` once before any PR / Judge review.

```bash
npm run verify:all                                  # policy + arch + lint:changed + unit tests + build
npm run check:policy                                # UAV security guard (no online maps, secret/log leaks)
npm run check:arch                                  # Feature/layer import boundary check
npm run lint:changed                                # ESLint on changed files only
npx ng test --watch=false --include=<spec-path>     # Targeted Vitest spec
npx ng test --watch=false                           # Full Vitest suite
npm run build                                       # Production bundle check
npm run test:e2e                                    # Playwright E2E suite
```

## 2. Where to Look (Routing Table)

| Need | Read |
|---|---|
| Immutable invariants `C-01..C-07` | `.specify/memory/constitution.md` |
| Business flows, roles, state machines | `docs/MASTER_SYSTEM_SPEC.md` |
| Route lookup before calling/changing an API | `docs/contracts/api-index.md` (+ `W-xx` legacy warnings) |
| Request/response schema | `docs/contracts/openapi.json` |
| Who may call what (role × endpoint, region/assignment) | `docs/contracts/rbac-matrix.md` |
| SignalR notification events, MQTT telemetry lifecycle | `docs/contracts/realtime-events.md` |
| Open BE ↔ FE deltas and Human Owner decisions | `docs/contracts/HANDOFF.md` |
| FE-First routes not yet in BE | `docs/contracts/openapi.draft.yaml` |
| Layer structure, Angular conventions | `docs/ANGULAR_ARCHITECTURE.md` |
| UX/UI Rulebook (always-on, EVN/PMIS v3) | `.agent/rules/20-ux-ui-standards.md` & `docs/UI_DESIGN_TOKENS.md` |
| Security & data classification | `docs/AI_SECURITY_AND_GOVERNANCE.md` |
| Feature specs & traceability | `specs/<REQ-ID>/{spec,acceptance}.md`, `specs/RTM.md` |

Files under `docs/contracts/` except `HANDOFF.md` and `openapi.draft.yaml` are copied verbatim from BE — never hand-edit them in FE.

## 3. Repository Map

- `src/app/core/` — Auth (`authGuard`, `roleGuard`, JWT interceptor, silent refresh), facility store, HTTP interceptors, layout shell, SignalR notification service.
- `src/app/models/` — Strict domain interfaces (no Angular/UI imports).
- `src/app/shared/` — Reusable UI, pipes, error/status mappers, `utils/` (payload parsing, UTC → UTC+7 dates). Must NOT import from `features/`.
- `src/app/features/<domain>/` — Lazy-loaded features:
  - `data-access/` — the ONLY layer that injects `HttpClient`, parses raw payloads, owns signal stores.
  - `pages/` & `components/` — presentation (`OnPush`, signals). Features must NOT cross-import.
- `.claude/` — hooks (`PreToolUse` exit 2 by `SDD_PHASE=SPEC|RED|CODE`), `locked-tests.txt`, scoped `rules/`, `spec-checker` agent.
- `specs/` — EARS specs from `specs/_template/`, `RTM.md`.

## 4. Contract-First & Zero Error Swallowing

- **Before calling or changing any API**, look the route up in `docs/contracts/api-index.md` and its roles in `docs/contracts/rbac-matrix.md`. Use the standard route named in a `W-xx` row; never add calls to legacy routes. A route missing from BE goes into `openapi.draft.yaml` with `x-req-id` + `x-status: proposed` and a `HANDOFF.md` line.
- **Never** turn `401/403/404/5xx` into empty arrays, "0 lỗi", or success UI (no `catchError(() => of([]))`). Surface the real error via toast / error state.
- **Never** invent fallback values for missing BE fields (`new Date()`, `'Pending'`, `'Active'`, `'Inspector'`, fake BBox/percent). Keep `null` and render `—` / `Thiếu dữ liệu`.
- Never add a silent fallback endpoint to dodge a BE RBAC/contract bug — log it in `HANDOFF.md`.
- Only exception: a documented FE-First draft route returning `404`/`501` because BE has not built it yet.

## 5. Angular 21 & TypeScript

- Strict TS; never `any` (use `unknown` + validation in `data-access/`).
- Standalone components (do NOT write `standalone: true`), `ChangeDetectionStrategy.OnPush`, `inject()`, `input()`/`output()`/`computed()`, signals `.set()`/`.update()` (never `.mutate()`).
- Templates: `@if`/`@for` (with `track`)/`@switch`; `[class.*]`/`[style.*]` (no `ngClass`/`ngStyle`); `host` metadata (no `@HostBinding`/`@HostListener`); Reactive Forms; `NgOptimizedImage` for static images; no unguarded globals.
- Accessibility: WCAG 2.2 AA (keyboard, focus, contrast, ARIA, semantic roles).
- Status labels: plain semantic-colored text, never bordered/filled pills; Mission `Completed` = `Hoàn thành`. Details: `docs/UI_DESIGN_TOKENS.md` §7.

## 6. Code Discipline (`C-06`) & Locked TDD (`C-07`)

- `C-06`: linear `if/return`, max 2 nesting levels, no nested ternaries or dense one-liners, no magic strings/numbers; reuse `src/app/shared/utils/` (no copy-pasted `record`/`stringValue`/`parseDate`); short comments explaining business *WHY*.
- `C-07`: only implement `FR-xxx`/`HC-xx` of a `FROZEN` `spec.md`. Tier 1 slices follow `RED -> LOCK -> GREEN`: write failing tests (`SDD_PHASE=RED`), append their paths to `.claude/locked-tests.txt`, then code in `SDD_PHASE=CODE` without touching locked assertions.
- Coding agents never edit `specs/`, the constitution, locked tests, or read `../UavPms_Holdout/`.

## 7. Security & High-Risk Boundaries

- Sensitive data: GIS coordinates, UAV images, defects, maintenance tickets, emails, JWTs. Never send to third-party AI/map/analytics services or log raw payloads.
- Local-only GIS (`C-01`): local PMTiles / GeoJSON / schematic fallback. No Google Maps, OSM, Mapbox, Carto, ArcGIS or CDN tiles.
- RBAC (`C-02`): exactly `SystemAdmin`, `Manager`, `Inspector`, `Analyst`, `Technician`; BE is the authority. `SystemAdmin` gets `403` on Technician-only ticket work (start/proof/materials/submit) — HANDOFF D-07.
- Telemetry (`C-04`): MQTT over WSS, RAM-only, connect only while mission is `InProgress` on the overview screen; disconnect + clear memory on leave/`Completed`. Broker ACL must limit each user to permitted mission topics; no long-lived shared credential in FE build vars (HANDOFF D-02). SignalR is for `/hubs/notifications` only.
- Human-approval zones (stop & confirm a plan first): `src/app/core/auth/**`, `src/app/features/gis/**`, `docs/AI_SECURITY_AND_GOVERNANCE.md`, `.github/workflows/**`.

## 8. Execution Workflow

1. **Demo first**: ask the nearest deadline; reproduce real bugs (screenshot / Network / Console) before proposing refactors.
2. **Explore → Plan → Code → Verify**: read target files, state scope & non-goals, get approval for non-trivial changes.
3. **Right-sized Gate 5**: core/mainflow/security work needs `specs/<REQ-ID>/` + locked acceptance tests before code and an `RTM.md` row. Small UI hotfixes: 1 chat + targeted test + manual browser check.
4. **Small batches**: one feature/fix per slice (~250–450 lines); park unrelated WIP on `wip/*`.
5. **Independent Judge**: never self-approve Tier 1 (Auth, GIS, RBAC, Upload, State machine). Run `pr-review-judge` in a clean session, max 1 fix round.
6. **Docs sync**: sync context docs from BE on a dedicated branch, in the right SDD phase, merging selectively — never overwrite the whole set.

## 9. On-Demand Skills (`.agents/skills/`)

Load only the skill that matches the current phase:

| Skill | Load when |
|---|---|
| `spec-contract-architect` | Turning a request into `specs/<REQ-ID>/` (`SDD_PHASE=SPEC`, read-only code) |
| `tdd-red-author` | Writing failing Vitest/Playwright tests and locking them (`SDD_PHASE=RED`) |
| `angular-feature` | Implementing/refactoring a feature in `src/app/features/<domain>/` (`SDD_PHASE=CODE`) |
| `cross-stack-bugfix` | A BE↔FE integration bug: unexpected `403`, missing DTO field, realtime/status drift |
| `uav-security-gate` | Touching auth, GIS, upload, logging, telemetry, or AI-review flows |
| `playwright-e2e` | Adding/updating role-based E2E or WCAG AA tests under `e2e/` |
| `qa-contract-verifier` | Clean session after coding: verify `data-access/` against `openapi.json`, run tests |
| `pr-review-judge` | Clean session: independent review of a slice diff against its spec |
