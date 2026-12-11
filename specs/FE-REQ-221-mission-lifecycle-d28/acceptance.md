# FE-REQ-221 — Gate 5 / D-28

**Status:** FROZEN (Human Owner, 2026-12-11). BE contract 1f0be1b31f466f4ca48bfde5c6d8db8cbdfe723f; FE baseline a98bc53.

| Gate | Evidence to add |
|---|---|
| FR-001 | Vitest: ordered create/Dispatch on one click; standalone Save Draft; on 409/network error opens same Draft; retry only dispatches same ID; cannot duplicate while request is in flight. Browser: pass and fail/retry using authorized UAT fixtures. |
| FR-002 | Vitest: manager and member Postpone route/role separation; refuse Confirmed/Ready and alternative states in UI and handler. Browser: PendingAcceptance only. |
| FR-003 | Vitest: exact two-field UTC body; within MF01 boundaries/validity; denied direct scope and wrong role; no exposure while permissions are pending or stale. Success keeps same ID with BE readback; 400/401/403/404/409/5xx preserve old details, no fake success. Browser: valid reschedule/reconfirm and rejected reschedule visibly preserve data. |
| FR-004 | Vitest: Confirmed/Ready no roster/date mutations; guidance; Suspend/Resume requires StartedAt; legacy Suspended only Cancel. Browser: before Start forbidden and after Start normal cycle. |
| FR-005 | Vitest: retain D-27 Complete, Start, GPS/Cancel and invalidate local check-in on new schedule. Browser: reconfirmation leads to new GPS requirement, then Complete D-27 works with valid media. |
| HC-01 | Check locked test diff, stage allowlist; CI=true VITEST_MAX_WORKERS=2 npm run verify:all; independent JUDGE of the exact final diff; isolated browser UAT with runtime D-28 verified via Swagger. |

## RED plan

Add new D-28 specs for API (shape), create sequencing/retry and detail/inspector action guards and reschedule. Existing locks include mission-detail-205.spec.ts and mission-detail-d27.spec.ts and must stay unchanged. Record actual RED/LOCK/GREEN evidence after formal approval. The only permitted TEST commit is the separate RED lock per phase gate; no implementation commit before all acceptance evidence.

## VERIFY / JUDGE / UAT evidence

- RED: `fc7d81065ba4f15901d46e8af6c898cde074242f`. Harness and full Angular suite with `CI=true VITEST_MAX_WORKERS=2 npm run verify:all`: 150 test files, 1,254 passing tests; production build 887.47 kB initial.
- Independent JUDGE: PASS, including the reschedule form layout fix found in Browser UAT. C-07 delta is limited to the approved `Schedule` type-to-interface lint correction; existing D-27 and FE-REQ-205 assertions and FE contract snapshots are unchanged.
- Browser UAT on the isolated D-28 stack, BE `1f0be1b31f466f4ca48bfde5c6d8db8cbdfe723f`: Draft → explicit Dispatch; real booking 409 kept the Draft and retry sent the same ID with one create request; valid reschedule used the two UTC fields; real outside-MF01 409 preserved the original schedule and was surfaced inline. Confirmed hid timing/roster changes, check-in and Start were followed by Suspend/Resume with the original start time. Manager-only Complete stayed hidden; an Inspector with direct scope and active assignment saw the missing-media blocker, then Completed with reviewed media and read back Inspected targets.
- Gateway UAT additionally verified all three assignees received reconfirmation after rescheduling and pre-Start Suspend was rejected. No production deploy or live MQTT broker verification in this slice.
