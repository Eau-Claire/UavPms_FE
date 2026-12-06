---
name: angular-feature
description: Standard procedure for implementing or refactoring Angular 21 features in UAV-PMS Frontend (SDD_PHASE=CODE) following strict layer boundaries, signals, and contract-first data access.
---

# UAV-PMS Angular 21 Feature Skill (pha `CODE`)

Load this skill when adding or refactoring code under `src/app/features/<domain>/`. Tests are written beforehand by `tdd-red-author`; this skill does not change locked tests.

## Before Coding

1. Read the `FROZEN` `specs/<REQ-ID>/spec.md` and implement only its `FR-xxx`/`HC-xx`.
2. Look up every route in `docs/contracts/api-index.md` and its roles in `docs/contracts/rbac-matrix.md`; read schemas in `docs/contracts/openapi.json`.

## Layering Contract (Enforced by ESLint & Arch Check)

1. **`src/app/models/<domain>.models.ts`**:
   - Strict domain interfaces and union types. No Angular/UI imports.
2. **`src/app/features/<domain>/data-access/`**:
   - `*-api.ts`: Owns `HttpClient` calls and normalization (`unknown` → domain model) using `src/app/shared/utils/`. Validate ranges, nulls, and coordinates here so one malformed record never breaks a valid snapshot. Propagate `401/403/404/5xx` — never map them to empty data.
   - `*-store.ts`: Owns signal state (`loading`, `error`, `data`, `stale`), `computed()` selectors, and async actions.
3. **`src/app/features/<domain>/pages/` & `components/`**:
   - Standalone components (omit `standalone: true`), `changeDetection: ChangeDetectionStrategy.OnPush`, `inject()`, `input()`, `output()`.
   - Never inject `HttpClient` or parse raw API envelopes in components.
   - Always render explicit **loading**, **empty**, **error**, and **403 forbidden** states.
   - Use native `@if`, `@for` (with `track`), `@switch`, `[class.*]`, `[style.*]`, and `host: {}` metadata.
   - UI follows `docs/UI_DESIGN_TOKENS.md` (CSS tokens, Quiet Chrome, plain-text status).
4. **Readability (`C-06`)**:
   - Linear `if/return`, max 2 nesting levels, no nested ternaries or dense chains, named constants instead of magic strings/numbers.
   - Reuse `src/app/shared/utils/` instead of copy-pasting `record`/`stringValue`/`parseDate` helpers; extract a helper only if used 2+ times or it names a real business rule.

## Done

- Targeted locked specs turn GREEN: `npx ng test --watch=false --include=src/app/features/<domain>/**/*.spec.ts`.
- `npm run lint:changed`, `npm run check:arch`, `npm run check:policy` pass.
- Hand off to `qa-contract-verifier` and `pr-review-judge` in clean sessions.
