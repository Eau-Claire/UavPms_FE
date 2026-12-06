---
name: pr-review-judge
description: Independent LLM-as-Judge PR review rubric to run in a clean session against git diff and the feature spec before human approval.
---

# Independent PR Review Judge

Run in a **separate, clean session** (never the session that wrote the code). Inputs: `git diff origin/main...HEAD`, `specs/<REQ-ID>/{spec,acceptance}.md`, `docs/contracts/{api-index,rbac-matrix}.md`.

## Review Rubric (in order)

1. **Scope**: files outside the spec/task, drive-by refactors, diff > ~450 lines (excluding lockfiles), WIP leaks.
2. **Correctness**: every acceptance criterion vs implementation and tests; race conditions, stale signal reads, missing `track`, unhandled `401/403/404`/empty/null.
3. **Test integrity**: tests fail when core logic breaks; no mock-everything or trivial-render asserts; locked tests unchanged in `CODE` phase.
4. **Contract & errors**: routes exist in `api-index.md` (not `W-xx` legacy) with roles from `rbac-matrix.md`; no swallowed HTTP errors, no invented default values.
5. **Security & Angular**: `uav-security-gate` checks (local-only maps, RBAC, MQTT lifecycle/ACL, no secret/PII logs, no unsanitized HTML); no `any`, `OnPush`, signals, `inject()`, no cross-feature imports.
6. **Readability (`C-06`)**: flag clever one-liners, nested ternaries, > 2 nesting levels, magic strings, copy-pasted helpers. If a developer cannot explain a function line by line in a live inspection, it is blocking.
7. **Pragmatic ceiling**: graduation project / operational MVP, not banking SRE. Block only real defects (broken mainflow/acceptance, real P0 security/RBAC/PII/online-map/XSS, compile/runtime bugs, perpetually-green tests). Hypothetical enterprise scenarios → non-blocking. Max 1 fix round; respect Human Owner accept-risk decisions.

## Defense Walkthrough (required from the coding session)

The PR must include **"Tóm tắt luồng để bảo vệ code"** (5–8 plain Vietnamese bullets):
- Files changed and the role of each.
- Data flow step by step (button/endpoint → processing → result).
- Important edge cases blocked and the exact function holding each guard.
- Which `FR-xxx`/`HC-xx` each change satisfies.
Missing or vague walkthrough → `CHANGES_REQUESTED`.

## Output

Verdict **`APPROVE_FOR_HUMAN_REVIEW`** or **`CHANGES_REQUESTED`**, then:
- Blocking issues (file:line + why + concrete fix)
- Non-blocking suggestions (max 3)
- Uncovered acceptance criteria (if any)
